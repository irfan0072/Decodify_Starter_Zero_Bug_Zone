import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { TUNING } from '@/config/physics';
import { resolveTheme } from '@/config/theme';
import { createBackground } from '@/core/background';
import { bus } from '@/core/EventBus';
import { sfx } from '@/core/sfx';
import { TEX } from '@/core/textures';
import { createPlayer } from '@/content/player';
import type { Checkpoint } from '@/entities/Checkpoint';
import type { Bolt } from '@/entities/Bolt';
import type { Coin } from '@/entities/Coin';
import type { Secret } from '@/entities/Secret';
import { levelStats } from '@/utils/levelStats';
import { oracle } from '@/ai/oracle';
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
import { getLevel, nextLevel } from '@/levels/worlds';
import { ComboChain } from '@/systems/ComboChain';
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

  private finished = false;
  private dying = false;
  private tuning?: TuningPanel;
  private combo = new ComboChain();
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
    this.combo.reset();
    bus.emit('combo:changed', { count: 0, multiplier: 1 });
    // A hitstop may have been running when the scene restarted.
    this.physics.resume();
    // A respawn already rolled the run back to the checkpoint (killPlayer).
    // Anything else is a fresh attempt from the level start.
    if (!data.respawn) gameState.restartLevel(def.id);
    input.clearTransient();

    this.physics.world.gravity.y = TUNING.gravity;
    sfx.startMusic();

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
    // Walls at the left and right edge of the level; top and bottom stay open
    // (springs may launch above the map, and falling off the bottom kills).
    this.physics.world.setBoundsCollision(true, true, false, false);
    this.player.body.setCollideWorldBounds(true);
    this.player.on('jump', () => {
      this.flipCipher();
      this.dust(this.player.x, this.player.body.bottom);
    });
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
    });
  }

  override update(time: number, delta: number): void {
    if (!this.level || !this.player) return;

    // Live-tunable gravity.
    this.physics.world.gravity.y = TUNING.gravity;

    if (this.finished || this.dying) return;

    gameState.tick(delta);
    if (this.combo.tick(delta)) {
      bus.emit('combo:changed', { count: 0, multiplier: 1 });
    }
    this.player.update(time, delta);
    this.carryRiders();
    if (this.level.cipher.present) this.level.cipher.update(this.playerBox(), time);

    // Subtle look-ahead in facing direction so upcoming hazards are easier to read.
    const cam = this.cameras.main;
    const wantOffset = -this.player.direction * 46;
    cam.followOffset.x = Phaser.Math.Linear(cam.followOffset.x, wantOffset, 0.05);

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
      this.damagePlayer(fromX, 'drone');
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
      this.floatPopup(secret.x, secret.y - 16, '+250 SECRET!', '#b6ff5c');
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
    const mult = this.combo.hit();
    gameState.addCoin();
    if (mult > 1) gameState.addScore((mult - 1) * 5);
    bus.emit('combo:changed', { count: this.combo.count, multiplier: mult });
    sfx.play('coin', 1 + Math.min(gameState.levelCoins % 8, 7) * 0.04);
    this.burst(coin.x, coin.y, 0xffd166, 6);
    const pts = 10 + (mult - 1) * 5;
    this.floatPopup(coin.x, coin.y - 10, mult > 1 ? `+${pts} x${mult}` : `+${pts}`, '#5cf2ff');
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
      const mult = this.combo.hit();
      const gained = enemy.points * mult;
      gameState.addScore(gained);
      bus.emit('combo:changed', { count: this.combo.count, multiplier: mult });
      this.burst(enemy.x, enemy.y, 0x9a6cff, 10);
      this.floatPopup(
        enemy.x,
        enemy.y - 14,
        mult > 1 ? `+${gained} x${mult}!` : `+${gained}`,
        '#ffb347',
      );
      this.cameras.main.shake(70, 0.0035);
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

    if (gameState.lives <= 1) {
      this.killPlayer(cause);
      return;
    }

    if (!player.hurt(fromX, this.time.now)) return;
    sfx.play('hurt');
    this.hitstop(80);
    this.burst(player.x, player.y, 0xff6b6b, 5);
    this.cameras.main.shake(90, 0.004);
    gameState.loseLife();
  }

  private handleGlyph(glyph: DashCrystal): void {
    if (!glyph.ready || this.dying || this.finished) return;
    if (!this.player.refillDash()) return;
    glyph.consume();
    sfx.play('refill');
    this.burst(glyph.x, glyph.y, 0x5cf2ff, 8);
    this.floatPopup(glyph.x, glyph.y - 14, 'DASH READY', '#5cf2ff');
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
    this.floatPopup(beacon.x, beacon.y - 68, 'RELAY ONLINE', '#5cf2ff');
    bus.emit('checkpoint:reached', { id: beacon.uid });
    bus.emit('toast', { text: 'Relay online — checkpoint saved' });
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
    this.dying = true;

    gameState.recordDeath(cause, this.player.x, this.player.y);
    bus.emit('player:died', { cause, deaths: gameState.deaths });

    this.player.kill();
    sfx.play('death');
    this.burst(this.player.x, this.player.y, 0xff3d6e, 14);
    const alive = gameState.loseLife();
    this.cameras.main.shake(140, 0.009);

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
    if (this.finished || this.dying) return;
    this.finished = true;

    this.player.body.setVelocity(0, 0);
    this.player.body.enable = false;

    save.recordBest(this.levelDef.id, {
      coins: gameState.levelCoins,
      score: gameState.score,
      timeMs: Math.round(gameState.levelTimeMs),
      rank: this.currentRank(),
    });

    const next = nextLevel(this.levelDef.id);
    if (next) save.unlock(next.id);

    bus.emit('level:complete', {
      levelId: this.levelDef.id,
      coins: gameState.levelCoins,
      score: gameState.score,
      lives: gameState.lives,
    });

    sfx.play('goal');
    this.burst(this.player.x, this.player.y - 24, 0x5cf2ff, 18);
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
      rank: outcome === 'complete' ? this.currentRank() : undefined,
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
    const show = (hint: { text: string; source: 'offline' | 'ai' }) => {
      if (gameState.currentLevelId !== levelId || this.finished) return;
      bus.emit('oracle:hint', { text: hint.text, source: hint.source });
    };
    const hint = oracle.hintFor(levelId, gameState.deathLog, show);
    // The HUD is launched this frame; give it a moment to subscribe.
    if (hint) this.time.delayedCall(350, () => show(hint));
  }

  /** Pause unless the level is ending or the player is mid-death. Used by the HUD button too. */
  requestPause(): void {
    if (this.finished || this.dying || !this.scene.isActive()) return;
    this.scene.pause();
    this.scene.launch(SCENES.PAUSE, { levelId: this.levelDef.id });
    // Above the HUD, so a hint toast never draws over the pause menu.
    this.scene.bringToTop(SCENES.PAUSE);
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
  private hitstop(ms: number): void {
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

  private burst(x: number, y: number, tint: number, quantity: number): void {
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

  private floatPopup(x: number, y: number, label: string, color: string): void {
    const text = this.add
      .text(x, y, label, {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        fontStyle: 'bold',
        color,
      })
      .setOrigin(0.5)
      .setShadow(0, 1, '#040714', 4)
      .setDepth(DEPTH.effects + 5);

    this.tweens.add({
      targets: text,
      y: y - 24,
      alpha: 0,
      duration: 620,
      ease: 'Cubic.easeOut',
      onComplete: () => text.destroy(),
    });
  }
}
