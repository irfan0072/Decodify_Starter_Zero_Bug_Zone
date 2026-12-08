import Phaser from 'phaser';
import { DEPTH, GAME, SCENES, UI } from '@/config/game';
import { TUNING } from '@/config/physics';
import { resolveTheme } from '@/config/theme';
import { createBackground } from '@/core/background';
import { bus } from '@/core/EventBus';
import { musicForTheme, sfx } from '@/core/sfx';
import { TEX } from '@/core/textures';
import { createPlayer, PLAYER_SPEC } from '@/content/player';
import { keeperTalk } from '@/ai/keeperTalk';
import { GLITCH_ID } from '@/ai/glitchRoom';
import type { Boss } from '@/entities/Boss';
import { Echo } from '@/entities/Echo';
import type { Glyph } from '@/entities/Glyph';
import { GhostPlayback, GhostRecorder, formatDelta, ghosts } from '@/systems/GhostRecorder';
import { STARTING_LIVES } from '@/systems/GameState';
import { earnedBadges, profile, BADGES, currentStreak, type BadgeId } from '@/systems/progression';
import { settings } from '@/systems/settings';
import type { Checkpoint } from '@/entities/Checkpoint';
import type { Bolt } from '@/entities/Bolt';
import type { Coin } from '@/entities/Coin';
import type { Secret } from '@/entities/Secret';
import { levelStats } from '@/utils/levelStats';
import { oracle, type OracleHint } from '@/ai/oracle';
import { computeRank, defaultParMs } from '@/systems/rank';
import type { CorruptionWave } from '@/entities/CorruptionWave';
import type { Firewall } from '@/entities/Firewall';
import type { DashCrystal } from '@/entities/DashCrystal';
import { Drone } from '@/entities/enemies/Drone';
import type { Enemy } from '@/entities/Enemy';
import type { MovingPlatform } from '@/entities/MovingPlatform';
import type { Npc } from '@/entities/Npc';
import type { Player } from '@/entities/Player';
import type { Spring } from '@/entities/Spring';
import { WORLDS, getLevel, glitchDaily, nextLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { input } from '@/systems/InputManager';
import { LevelManager } from '@/systems/LevelManager';
import { save } from '@/systems/SaveManager';
import { TuningPanel } from '@/ui/TuningPanel';
import type { DeathCause, LevelDef, RunResult } from '@/types';

export interface WorldGroups {
  coins: Phaser.Physics.Arcade.Group;
  enemies: Phaser.Physics.Arcade.Group;
  npcs: Phaser.Physics.Arcade.StaticGroup;
  springs: Phaser.Physics.Arcade.StaticGroup;
  hazards: Phaser.Physics.Arcade.StaticGroup;
  platforms: Phaser.Physics.Arcade.Group;
  checkpoints: Phaser.Physics.Arcade.StaticGroup;
  glyphs: Phaser.Physics.Arcade.Group;
  bolts: Phaser.Physics.Arcade.Group;
  lasers: Phaser.Physics.Arcade.StaticGroup;
  secrets: Phaser.Physics.Arcade.StaticGroup;
}

/**
 * The attempt being recorded. Module-level on purpose: a respawn restarts the
 * scene, but the recording (like the level timer) carries on.
 */
let recording: GhostRecorder | null = null;
/** Split delta at the last checkpoint vs the echo, for GL1TCH to comment on. */
let lastSplitDelta: number | null = null;

interface GameSceneData {
  levelId?: string;
  /** True when restarting after a death: keep the checkpoint and the timer. */
  respawn?: boolean;
}

/**
 * The level scene: builds the world, owns the player, and resolves every
 * interaction (collect, stomp, hurt, bounce, finish).
 *
 * Deliberately flat — you can read it top to bottom. Systems live in
 * `src/systems` so this file stays about *rules*, not plumbing.
 */
export class GameScene extends Phaser.Scene {
  groups!: WorldGroups;
  level!: LevelManager;
  player!: Player;
  levelDef!: LevelDef;
  /** The level's Corruption Wave, if it has one (set by its factory). */
  wave?: CorruptionWave;
  /** The level's boss, if it has one (set by its factory). */
  boss?: Boss;
  bossDefeated = false;
  /** The exit stays closed while a boss is alive. */
  private goalLocked = false;
  private playback: GhostPlayback | null = null;
  private unsubscribeSettings?: () => void;

  private finished = false;
  private dying = false;
  private tuning?: TuningPanel;
  /** Last-seen platform positions, so we can compute their per-frame motion. */
  private platformPrev = new Map<MovingPlatform, { x: number; y: number }>();

  constructor() {
    super(SCENES.GAME);
  }

  create(data: GameSceneData): void {
    const levelId = data.levelId ?? gameState.currentLevelId;
    const def = getLevel(levelId);
    if (!def) {
      this.scene.start(SCENES.LEVEL_SELECT);
      return;
    }

    this.levelDef = def;
    this.finished = false;
    this.dying = false;
    this.platformPrev.clear();
    this.wave = undefined;
    this.boss = undefined;
    this.bossDefeated = false;
    this.goalLocked = false;
    this.pendingVsBest = null;
    this.pendingNewEcho = false;
    this.pendingBadges = [];
    // A hitstop may have been running when the scene restarted.
    this.physics.resume();
    // A respawn already rolled the run back to the checkpoint (killPlayer).
    // Anything else is a fresh attempt from the level start.
    if (!data.respawn) {
      gameState.restartLevel(def.id);
      if (def.refillLives && gameState.lives < STARTING_LIVES) {
        gameState.lives = STARTING_LIVES;
        bus.emit('lives:changed', { lives: gameState.lives });
      }
      recording = new GhostRecorder(def.id);
      lastSplitDelta = null;
    }
    if (!recording || recording.levelId !== def.id) recording = new GhostRecorder(def.id);
    input.clearTransient();

    this.physics.world.gravity.y = TUNING.gravity;
    this.applySettings();
    this.unsubscribeSettings = settings.onChange(() => this.applySettings());
    sfx.startMusic(def.music ?? musicForTheme(def.theme));

    const theme = resolveTheme(def.theme);
    createBackground(this, theme, (def.map[0]?.length ?? 0) * GAME.TILE_SIZE);

    this.groups = {
      coins: this.physics.add.group({ allowGravity: false }),
      enemies: this.physics.add.group(),
      npcs: this.physics.add.staticGroup(),
      springs: this.physics.add.staticGroup(),
      hazards: this.physics.add.staticGroup(),
      platforms: this.physics.add.group({ allowGravity: false }),
      checkpoints: this.physics.add.staticGroup(),
      glyphs: this.physics.add.group({ allowGravity: false }),
      bolts: this.physics.add.group({ allowGravity: false }),
      lasers: this.physics.add.staticGroup(),
      secrets: this.physics.add.staticGroup(),
    };

    this.level = new LevelManager(this, def);
    this.level.build((uid) => gameState.isCollected(uid));

    const active = gameState.checkpoint;
    for (const child of this.groups.checkpoints.getChildren()) {
      const beacon = child as Checkpoint;
      if (active && beacon.uid === active.id) beacon.light(false);
    }

    const spawn = active ?? this.level.tileToWorld(def.playerStart.x, def.playerStart.y);
    this.player = createPlayer(this, spawn.x, spawn.y);
    (this.player as unknown as Partial<Glyph>).applySkin?.(profile.skin);

    if (this.boss && !this.bossDefeated) this.lockGoal();
    this.setupEcho(def.id);
    this.setupKeepers(def.id, Boolean(data.respawn));
    // Walls at the left and right edge of the level; top and bottom stay open
    // (springs may launch above the map, and falling off the bottom kills).
    this.physics.world.setBoundsCollision(true, true, false, false);
    this.player.body.setCollideWorldBounds(true);
    this.player.on('jump', () => this.flipCipher());
    this.player.on('land', (impact: number) => {
      if (impact > 420) this.dust(this.player.x, this.player.body.bottom);
    });

    this.setupCamera();
    this.setupCollisions();

    // HUD is a parallel scene so it never scrolls or fades with the camera.
    this.scene.launch(SCENES.HUD, { levelId: def.id, intro: !data.respawn });
    this.scene.bringToTop(SCENES.HUD);

    bus.emit('level:started', {
      levelId: def.id,
      name: def.name,
      hint: def.hint,
      lives: gameState.lives,
      coins: gameState.coins,
      score: gameState.score,
    });

    this.bindKeys();
    if (data.respawn) this.consultOracle(def.id);

    this.events.once('shutdown', () => {
      this.scene.stop(SCENES.HUD);
      this.tuning?.destroy();
      this.tuning = undefined;
      this.unsubscribeSettings?.();
      this.unsubscribeSettings = undefined;
    });
  }

  override update(time: number, delta: number): void {
    if (!this.level || !this.player) return;

    // Live-tunable gravity.
    this.physics.world.gravity.y = TUNING.gravity;

    if (this.finished || this.dying) return;

    // Assist Mode: physics, tweens and timers are slowed in applySettings();
    // the hero's controller and the level clock use the scaled delta too.
    const scaled = delta * settings.value.speed;
    if (settings.assisted) gameState.assisted = true;
    gameState.tick(scaled);
    this.player.update(time, scaled);
    recording?.record(gameState.levelTimeMs, {
      x: this.player.x,
      y: this.player.y,
      frame: Number(this.player.frame.name) || 0,
      flip: this.player.flipX,
    });
    this.carryRiders();
    if (this.level.cipher.present) this.level.cipher.update(this.playerBox(), time);

    if (this.player.y > this.level.heightPx + 120) this.killPlayer('fall');
    if (this.wave && this.player.body.left < this.wave.edgeX) this.killPlayer('wave');
  }

  /* ------------------------------------------------------------- setup */

  private setupCamera(): void {
    const cam = this.cameras.main;
    cam.setBounds(0, 0, this.level.widthPx, Math.max(this.level.heightPx, GAME.HEIGHT));
    cam.startFollow(this.player, true, 0.14, 0.14);
    cam.setDeadzone(150, 90);
    cam.fadeIn(220, 0, 0, 0);
  }

  private setupCollisions(): void {
    this.physics.add.collider(this.player, this.level.solids);
    this.physics.add.collider(this.player, this.level.oneways);
    this.physics.add.collider(this.player, this.groups.platforms);
    this.physics.add.collider(this.player, this.level.cipher.group);

    this.physics.add.collider(this.groups.enemies, this.level.solids);
    this.physics.add.collider(this.groups.enemies, this.level.oneways);
    this.physics.add.collider(this.groups.enemies, this.groups.platforms);
    this.physics.add.collider(this.groups.enemies, this.level.cipher.group);
    this.physics.add.collider(this.groups.enemies, this.groups.enemies);

    this.physics.add.overlap(this.player, this.groups.coins, (_p, object) => {
      this.handleCoin(object as Coin);
    });

    this.physics.add.overlap(this.player, this.groups.enemies, (_p, object) => {
      this.handleEnemy(object as Enemy);
    });

    this.physics.add.overlap(this.player, this.groups.hazards, () => {
      this.killPlayer('spike');
    });

    this.physics.add.overlap(this.player, this.groups.lasers, (_p, object) => {
      if ((object as Firewall).lethal) this.killPlayer('firewall');
    });

    this.physics.add.overlap(this.player, this.groups.bolts, (_p, object) => {
      const bolt = object as Bolt;
      if (!bolt.active || this.player.dead) return;
      const fromX = bolt.x;
      bolt.pop();
      this.damagePlayer(fromX, bolt.cause);
    });
    const popBolt = (object: unknown) => (object as Bolt).pop();
    this.physics.add.collider(this.groups.bolts, this.level.solids, (b) => popBolt(b));
    this.physics.add.collider(this.groups.bolts, this.level.cipher.group, (b) => popBolt(b));

    this.physics.add.overlap(this.player, this.groups.secrets, (_p, object) => {
      const secret = object as Secret;
      if (secret.found || this.dying || !gameState.markCollected(secret.uid)) return;
      secret.reveal();
      gameState.foundSecret();
      sfx.play('checkpoint');
      this.burst(secret.x, secret.y, 0xb6ff5c, 14);
      bus.emit('toast', { text: 'SECRET PACKET FOUND  +250' });
    });

    this.physics.add.overlap(this.player, this.groups.glyphs, (_p, object) => {
      this.handleGlyph(object as DashCrystal);
    });

    this.physics.add.overlap(this.player, this.groups.checkpoints, (_p, object) => {
      this.handleCheckpoint(object as Checkpoint);
    });

    this.physics.add.overlap(this.player, this.groups.springs, (_p, object) => {
      this.handleSpring(object as Spring);
    });

    this.physics.add.overlap(this.player, this.groups.npcs, (_p, object) => {
      (object as Npc).talk(this.time.now);
    });

    if (this.level.goal) {
      this.physics.add.overlap(this.player, this.level.goal, () => {
        this.completeLevel();
      });
    }
  }

  private bindKeys(): void {
    this.input.keyboard?.on('keydown-ESC', () => this.requestPause());
    this.input.keyboard?.on('keydown-P', () => this.requestPause());
    this.input.keyboard?.on('keydown-R', () => {
      if (!this.finished) this.scene.restart({ levelId: this.levelDef.id });
    });
    this.input.keyboard?.on('keydown-BACKTICK', () => {
      if (!this.tuning) this.tuning = new TuningPanel(this);
      this.tuning.toggle();
    });
  }

  /* ------------------------------------------------------- interaction */

  private handleCoin(coin: Coin): void {
    if (!coin.collect()) return;
    if (!gameState.markCollected(coin.uid)) return;
    gameState.addCoin();
    sfx.play('coin', 1 + Math.min(gameState.levelCoins % 8, 7) * 0.04);
    this.burst(coin.x, coin.y, 0xffd166, 6);
  }

  private handleEnemy(enemy: Enemy): void {
    if (!enemy.alive) return;

    const player = this.player;
    const stomping = player.body.velocity.y > 40 && player.body.bottom <= enemy.body.top + 18;

    if (stomping) {
      enemy.kill();
      player.bounce();
      sfx.play('stomp');
      this.hitstop(55);
      gameState.addScore(enemy.points);
      this.burst(enemy.x, enemy.y, 0x9a6cff, 8);
      this.shake(70, 0.0035);
      return;
    }

    this.damagePlayer(enemy.x, enemy instanceof Drone ? 'drone' : 'enemy');
  }

  /**
   * A hit from an enemy or a shot. Costs a life; the last life is a real
   * death (same animation, same game-over path).
   */
  private damagePlayer(fromX: number, cause: DeathCause): void {
    const player = this.player;
    if (this.dying || this.finished || player.dead || player.isInvulnerable(this.time.now)) return;

    if (settings.value.invincible) {
      // Assist: a harmless flash so the hit still reads, no life lost.
      if (player.hurt(fromX, this.time.now)) sfx.play('hurt');
      return;
    }

    if (gameState.lives <= 1) {
      this.killPlayer(cause);
      return;
    }

    if (!player.hurt(fromX, this.time.now)) return;
    sfx.play('hurt');
    this.hitstop(80);
    this.burst(player.x, player.y, 0xff6b6b, 5);
    this.shake(90, 0.004);
    gameState.loseLife();
  }

  private handleGlyph(glyph: DashCrystal): void {
    if (!glyph.ready || this.dying || this.finished) return;
    if (!this.player.refillDash()) return;
    glyph.consume();
    sfx.play('refill');
    this.burst(glyph.x, glyph.y, 0x5cf2ff, 8);
  }

  /** Every grounded jump flips the cipher phase (if the level has blocks). */
  private flipCipher(): void {
    const cipher = this.level.cipher;
    if (!cipher.present || this.dying || this.finished) return;
    const phase = cipher.flip(this.playerBox());
    sfx.play('phase', phase === 'A' ? 1 : 1.25);
    bus.emit('phase:changed', { phase, present: true });
  }

  /** The hero's collision box, in pixels. */
  playerBox(): { left: number; top: number; right: number; bottom: number } {
    const b = this.player.body;
    return { left: b.left, top: b.top, right: b.right, bottom: b.bottom };
  }

  private handleCheckpoint(beacon: Checkpoint): void {
    if (this.dying || this.finished) return;
    if (!gameState.activateCheckpoint(beacon.uid, beacon.spawnX, beacon.spawnY)) return;

    for (const child of this.groups.checkpoints.getChildren()) {
      const other = child as Checkpoint;
      if (other !== beacon) other.dim();
    }
    beacon.light(true);
    sfx.play('checkpoint');
    this.burst(beacon.x, beacon.y - 52, 0x5cf2ff, 12);
    bus.emit('checkpoint:reached', { id: beacon.uid });
    recording?.split(beacon.uid, gameState.levelTimeMs);
    const delta = gameState.assisted
      ? null
      : (this.playback?.delta(beacon.uid, gameState.levelTimeMs) ?? null);
    if (delta !== null) {
      lastSplitDelta = delta;
      bus.emit('toast', {
        text: `Relay online  ·  ECHO ${formatDelta(delta)}`,
        color: delta <= 0 ? UI.lime : UI.amber,
      });
    } else {
      bus.emit('toast', { text: 'Relay online — checkpoint saved', color: UI.lime });
    }
  }

  private handleSpring(spring: Spring): void {
    const player = this.player;
    // Only launch when not already travelling upward: avoids re-triggering.
    if (player.body.velocity.y < -50 || !spring.canTrigger()) return;
    spring.trigger();
    player.springBounce();
    sfx.play('spring');
    this.burst(spring.x, spring.y - 8, 0xff8ba5, 6);
  }

  /* ------------------------------------------------------------- state */

  private killPlayer(cause: DeathCause): void {
    if (this.dying || this.finished) return;
    if (settings.value.invincible && cause !== 'fall' && cause !== 'wave') return;
    this.dying = true;

    gameState.recordDeath(cause, this.player.x, this.player.y);
    bus.emit('player:died', { cause, deaths: gameState.deaths });

    this.player.kill();
    sfx.play('death');
    this.burst(this.player.x, this.player.y, 0xff3d6e, 14);
    // Assist invincibility: falls and the wave still send you back, for free.
    const alive = settings.value.invincible ? true : gameState.loseLife();
    this.shake(140, 0.009);

    this.time.delayedCall(780, () => {
      if (alive) {
        gameState.respawn();
        this.scene.restart({ levelId: this.levelDef.id, respawn: true });
      } else {
        this.finishRun('gameover');
      }
    });
  }

  private completeLevel(): void {
    if (this.finished || this.dying || this.goalLocked) return;
    this.finished = true;

    this.player.body.setVelocity(0, 0);
    this.player.body.enable = false;

    const id = this.levelDef.id;
    const assisted = gameState.assisted;
    const previous = save.bestFor(id);
    const timeMs = Math.round(gameState.levelTimeMs);
    const hadEcho = ghosts.get(id) !== null;
    let newEcho = false;
    if (!assisted) {
      save.recordBest(id, {
        coins: gameState.levelCoins,
        score: gameState.score,
        timeMs,
        rank: this.currentRank(),
      });
      const run = recording?.finish(timeMs);
      newEcho = run ? ghosts.offer(run) : false;
    } else {
      // Assisted clears still count as cleared (for progress), without records.
      save.recordBest(id, { coins: 0, score: 0 });
    }
    profile.recordSecrets(id, gameState.levelSecrets);
    this.pendingVsBest = previous?.timeMs && !assisted ? timeMs - previous.timeMs : null;
    this.pendingNewEcho = newEcho;
    this.pendingBadges = this.awardBadges(hadEcho && newEcho, assisted);

    const next = nextLevel(id);
    if (next) save.unlock(next.id);

    bus.emit('level:complete', {
      levelId: this.levelDef.id,
      coins: gameState.levelCoins,
      score: gameState.score,
      lives: gameState.lives,
    });

    sfx.play('goal');
    this.burst(this.player.x, this.player.y - 24, 0x5cf2ff, 18);
    recording = null;
    this.cameras.main.flash(180, 255, 255, 255);

    this.time.delayedCall(550, () => this.finishRun('complete'));
  }

  private currentRank(): RunResult['rank'] {
    const stats = levelStats(this.levelDef);
    const par = this.levelDef.par;
    return computeRank({
      timeMs: gameState.levelTimeMs,
      parMs: typeof par === 'number' && par > 0 ? par * 1000 : defaultParMs(this.level.widthTiles),
      deaths: gameState.deaths,
      shards: gameState.levelCoins,
      shardsTotal: stats.shards,
      secrets: gameState.levelSecrets,
    });
  }

  private finishRun(outcome: RunResult['outcome']): void {
    this.finished = true;
    const stats = levelStats(this.levelDef);
    const complete = outcome === 'complete';
    let dailyPlace: number | undefined;
    if (complete && !gameState.assisted && this.levelDef.id === GLITCH_ID && glitchDaily()) {
      dailyPlace = profile.recordDaily(todayKey(), gameState.levelTimeMs);
      // The streak may have just reached a badge.
      this.pendingBadges.push(...this.awardBadges(false, false, true));
    }

    const result: RunResult = {
      outcome,
      levelId: this.levelDef.id,
      coins: gameState.coins,
      levelCoins: gameState.levelCoins,
      shardsTotal: stats.shards,
      secrets: gameState.levelSecrets,
      secretsTotal: stats.secrets,
      score: gameState.score,
      lives: outcome === 'gameover' ? 0 : gameState.lives,
      timeMs: gameState.levelTimeMs,
      deaths: gameState.deaths,
      rank: complete ? this.currentRank() : undefined,
      assisted: gameState.assisted,
      vsBestMs: complete ? this.pendingVsBest : null,
      newEcho: complete && this.pendingNewEcho,
      badges: complete ? [...this.pendingBadges] : [],
      dailyPlace,
    };

    this.scene.stop(SCENES.HUD);
    this.scene.start(SCENES.RESULT, result);
  }

  /**
   * After a respawn, ask ORACLE whether the recent deaths form a pattern.
   * The offline hint shows at once; an AI rephrasing (if configured) may
   * replace it moments later. Nothing here ever blocks the game.
   */
  private consultOracle(levelId: string): void {
    const deaths = gameState.deaths;
    let latest: OracleHint | null = null;
    let hudReady = false;
    const show = (hint: OracleHint) => {
      // Stale: another death (and another consult) happened, or the level ended.
      if (gameState.currentLevelId !== levelId || gameState.deaths !== deaths) return;
      if (this.finished) return;
      bus.emit('oracle:hint', { text: hint.text, source: hint.source });
    };
    latest = oracle.hintFor(levelId, gameState.deathLog, (upgrade) => {
      latest = upgrade;
      if (hudReady) show(upgrade);
    });
    if (!latest) return;
    // The HUD is launched this frame; give it a moment to subscribe. By then
    // a fast AI reply may already have replaced the offline text.
    this.time.delayedCall(350, () => {
      hudReady = true;
      if (latest) show(latest);
    });
  }

  /** Pause unless the level is ending or the player is mid-death. Used by the HUD button too. */
  requestPause(): void {
    if (this.finished || this.dying || !this.scene.isActive()) return;
    this.scene.pause();
    this.scene.launch(SCENES.PAUSE, { levelId: this.levelDef.id });
    // Above the HUD, so a hint toast never draws over the pause menu.
    this.scene.bringToTop(SCENES.PAUSE);
  }

  /* ------------------------------------------------ echo, keepers, boss */

  private pendingVsBest: number | null = null;
  private pendingNewEcho = false;
  private pendingBadges: string[] = [];

  /** Replay the best run of this level as a ghost, if there is one. */
  private setupEcho(levelId: string): void {
    this.playback = null;
    const run = ghosts.get(levelId);
    if (!run) return;
    try {
      this.playback = new GhostPlayback(run);
    } catch {
      ghosts.forget(levelId);
      return;
    }
    if (settings.value.echo) new Echo(this, this.playback, PLAYER_SPEC.texture);
  }

  /**
   * Give every NPC lines that react to this run (AI demo A). Offline lines
   * appear at once; an AI rewrite replaces them if it arrives in time.
   */
  private setupKeepers(levelId: string, respawn: boolean): void {
    if (!respawn && !this.playback) return;
    const stats = levelStats(this.levelDef);
    for (const child of this.groups.npcs.getChildren()) {
      const npc = child as Npc;
      const lines = keeperTalk.linesFor(
        {
          levelId,
          npcName: npc.npcName,
          deaths: gameState.deaths,
          shards: gameState.levelCoins,
          shardsTotal: stats.shards,
          secrets: gameState.levelSecrets,
          echoDelta: lastSplitDelta,
          elapsedS: Math.round(gameState.levelTimeMs / 1000),
        },
        npc.lore,
        (upgraded) => {
          if (npc.active && gameState.currentLevelId === levelId) npc.setLines(upgraded);
        },
      );
      npc.setLines(lines);
    }
  }

  /** Badges earned by this clear (and the daily streak). Announces each one. */
  private awardBadges(beatEcho: boolean, assisted: boolean, dailyOnly = false): string[] {
    const owned = profile.badges;
    const sectors = WORLDS.find((w) => w.id === 1)?.levels.map((l) => l.id) ?? [];
    let secretsFound = 0;
    let secretsTotal = 0;
    for (const id of sectors) {
      secretsFound += profile.secretsFor(id);
      secretsTotal += levelStats(getLevel(id)).secrets;
    }
    const ranks: Record<string, RunResult['rank']> = {};
    const cleared: string[] = [];
    for (const id of sectors) {
      const best = save.bestFor(id);
      if (best) cleared.push(id);
      ranks[id] = best?.rank;
    }
    const stats = levelStats(this.levelDef);
    const earned = earnedBadges(
      {
        levelId: dailyOnly ? '' : this.levelDef.id,
        deaths: dailyOnly ? 1 : gameState.deaths,
        shards: dailyOnly ? 0 : gameState.levelCoins,
        shardsTotal: dailyOnly ? 0 : stats.shards,
        rank: dailyOnly ? undefined : this.currentRank(),
        beatEcho,
        assisted,
        boss: !dailyOnly && this.bossDefeated,
        glitch: !dailyOnly && this.levelDef.id === GLITCH_ID,
      },
      {
        sectors,
        ranks,
        cleared,
        secretsFound,
        secretsTotal,
        dailyStreak: currentStreak(profile.daily, todayKey()),
      },
      owned,
    );
    profile.award(earned as BadgeId[]);
    for (const id of earned) {
      const badge = BADGES.find((b) => b.id === id);
      if (badge) bus.emit('badge:earned', { id, name: badge.name });
    }
    return earned;
  }

  private lockGoal(): void {
    this.goalLocked = true;
    this.level.goal?.setAlpha(0.18).setTint(0xff3d8b);
  }

  /** Called by the boss when it is destroyed. */
  unlockGoal(): void {
    this.goalLocked = false;
    const goal = this.level.goal;
    if (!goal) return;
    goal.clearTint();
    this.tweens.add({ targets: goal, alpha: 1, duration: 500 });
    this.burst(goal.x, goal.y - 30, 0xb6ff5c, 18);
  }

  /** Damage from the boss (or any custom entity). */
  hurtPlayer(fromX: number, cause: DeathCause): void {
    this.damagePlayer(fromX, cause);
  }

  /** Camera shake that respects the screen-shake setting. */
  shake(durationMs: number, intensity: number): void {
    if (settings.value.screenShake) this.cameras.main.shake(durationMs, intensity);
  }

  /** Apply speed and music settings (on create and whenever they change). */
  private applySettings(): void {
    const speed = settings.value.speed;
    // Arcade: a higher timeScale runs the simulation slower.
    this.physics.world.timeScale = 1 / speed;
    this.time.timeScale = speed;
    this.tweens.timeScale = speed;
    sfx.setMusicEnabled(settings.value.music);
  }

  /* -------------------------------------------------------- platform ride */

  /**
   * Carry whoever stands on a moving platform by its per-frame motion.
   *
   * We cannot use `platform.body.deltaX()` here: Arcade resets its delta after
   * the physics step, so by the time the scene's `update` runs it is always 0.
   * Instead we remember where each platform was last frame and move the rider
   * by the difference.
   */
  private carryRiders(): void {
    const body = this.player.body;
    const seen = new Set<MovingPlatform>();

    for (const child of this.groups.platforms.getChildren()) {
      const platform = child as MovingPlatform;
      const platformBody = platform.body;
      if (!platformBody || !platformBody.enable) continue;

      seen.add(platform);
      const prev = this.platformPrev.get(platform);
      const dx = prev ? platform.x - prev.x : 0;
      const dy = prev ? platform.y - prev.y : 0;
      this.platformPrev.set(platform, { x: platform.x, y: platform.y });
      if (dx === 0 && dy === 0) continue;

      if (!body.blocked.down) continue;
      if (Math.abs(body.bottom - platformBody.top) > 8) continue;
      if (body.right <= platformBody.left || body.left >= platformBody.right) continue;

      this.player.x += dx;
      this.player.y += dy;
    }

    for (const platform of this.platformPrev.keys()) {
      if (!seen.has(platform)) this.platformPrev.delete(platform);
    }
  }

  /* ------------------------------------------------------------ effects */

  /**
   * Freeze physics for a few frames so a hit or stomp "lands". The scene
   * clock keeps running, so the resume always fires (and create() resumes
   * too, in case the scene restarts mid-freeze).
   */
  hitstop(ms: number): void {
    if (this.physics.world.isPaused) return;
    this.physics.pause();
    this.time.delayedCall(ms, () => this.physics.resume());
  }

  /** Small puff of dust at the hero's feet after a hard landing. */
  private dust(x: number, y: number): void {
    const emitter = this.add.particles(x, y, TEX.particle, {
      speedX: { min: -110, max: 110 },
      speedY: { min: -50, max: -10 },
      lifespan: 300,
      scale: { start: 0.7, end: 0 },
      alpha: { start: 0.7, end: 0 },
      tint: 0xb9c6e8,
      emitting: false,
    });
    emitter.setDepth(DEPTH.effects);
    emitter.explode(7);
    this.time.delayedCall(400, () => emitter.destroy());
  }

  burst(x: number, y: number, tint: number, quantity: number): void {
    const emitter = this.add.particles(x, y, TEX.particle, {
      speed: { min: 60, max: 190 },
      angle: { min: 200, max: 340 },
      lifespan: 420,
      gravityY: 520,
      scale: { start: 0.9, end: 0 },
      alpha: { start: 1, end: 0 },
      tint,
      emitting: false,
    });
    emitter.setDepth(DEPTH.effects);
    emitter.explode(quantity);
    this.time.delayedCall(700, () => emitter.destroy());
  }
}

/** Today as YYYYMMDD, the Daily Run key. */
function todayKey(): number {
  const d = new Date();
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}
