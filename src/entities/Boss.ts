import Phaser from 'phaser';
import { DEPTH, UI } from '@/config/game';
import { bus } from '@/core/EventBus';
import { sfx } from '@/core/sfx';
import { Bolt } from '@/entities/Bolt';
import { Walker } from '@/entities/enemies/Walker';
import {
  BOSS_MAX_HP,
  BossBrain,
  pillarColumns,
  volleyAngles,
  type BossAttack,
  type BossEvent,
} from '@/systems/bossLogic';
import { STARTING_LIVES, gameState } from '@/systems/GameState';
import { settings } from '@/systems/settings';
import type { GameScene } from '@/scenes/GameScene';

export interface BossOptions {
  /** Arena edges and floor, in pixels. */
  arenaLeft: number;
  arenaRight: number;
  floorY: number;
  /** The fight starts when the hero passes this x, in pixels. */
  triggerX: number;
}

export const BOSS_NAME = 'CORRUPTOR';
const CORE_R = 30;
const PILLAR_HALF = 18;
const SWEEP_TOP = 26;
const SWEEP_BOTTOM = 6;
const MAX_MINIONS = 2;

/**
 * CORRUPTOR: the core at the heart of the network (sector 1-6).
 *
 * All timing comes from `BossBrain` (src/systems/bossLogic.ts, unit-tested).
 * This class draws the telegraphs and strikes, and checks two things each
 * frame: is a live strike touching the hero, and is the hero touching the
 * exposed core.
 *
 * Attacks: **pillars** (three columns slam down, step into a dark lane),
 * **sweep** (a low beam across the floor, jump it or stand on a ledge),
 * **volley** (a fan of bolts), **summon** (two bugs crawl in).
 * After each cycle the core drops low and opens: jump or dash into it.
 */
export class Boss extends Phaser.GameObjects.Container {
  readonly brain: BossBrain;
  private core: Phaser.GameObjects.Graphics;
  private fx: Phaser.GameObjects.Graphics;
  private homeY: number;
  private lowY: number;
  private columns: number[] = [];
  private spin = 0;
  private flashUntil = 0;
  private defeated = false;

  constructor(
    private readonly gs: GameScene,
    x: number,
    y: number,
    private readonly opts: BossOptions,
  ) {
    super(gs, x, y);
    this.homeY = y;
    this.lowY = opts.floorY - 100;
    this.brain = new BossBrain(gameState.bossPhase);
    this.core = gs.add.graphics();
    this.fx = gs.add.graphics().setDepth(DEPTH.effects + 1);
    this.add(this.core);
    this.setDepth(DEPTH.enemies + 1);
    gs.add.existing(this);
    this.addToUpdateList();
    this.once('destroy', () => this.fx.destroy());
  }

  preUpdate(time: number, delta: number): void {
    const gs = this.gs;
    const player = gs.player;
    if (!player || this.defeated) {
      this.draw(time);
      return;
    }

    if (this.brain.state === 'dormant' && player.x > this.opts.triggerX)
      this.handle(this.brain.wake());
    this.handle(this.brain.update(delta * settings.value.speed));

    // Glide between the high perch and the low, open position.
    const targetY = this.brain.vulnerable ? this.lowY : this.homeY;
    this.y += (targetY - this.y) * Math.min(1, delta / 140);
    this.spin += delta * (this.brain.state === 'telegraph' ? 0.012 : 0.004);

    if (!player.dead) this.checkContact(time);
    this.draw(time);
  }

  /* ------------------------------------------------------------ events */

  private handle(events: BossEvent[]): void {
    for (const e of events) {
      switch (e.type) {
        case 'intro':
          this.sealArena();
          sfx.play('charge');
          if (settings.value.music) sfx.startMusic('boss');
          this.gs.shake(260, 0.006);
          bus.emit('toast', {
            text: `${BOSS_NAME} ONLINE  ·  wait for the core to open`,
            color: UI.magenta,
          });
          this.emitBar(true);
          break;
        case 'telegraph':
          this.telegraph(e.attack);
          break;
        case 'strike':
          this.strike(e.attack);
          break;
        case 'exposed':
          sfx.play('refill');
          break;
        case 'hit':
          sfx.play('bossHit');
          this.flashUntil = this.scene.time.now + 160;
          this.gs.hitstop(90);
          this.gs.shake(160, 0.008);
          this.gs.burst(this.x, this.y, 0x5cf2ff, 16);
          this.emitBar(true);
          break;
        case 'phase':
          gameState.bossPhase = e.phase;
          // A phase break restores one life: the fight stays winnable.
          if (gameState.lives < STARTING_LIVES) {
            gameState.lives += 1;
            bus.emit('lives:changed', { lives: gameState.lives });
          }
          bus.emit('toast', {
            text:
              (e.phase === 1
                ? 'CORE INTEGRITY 66%  ·  it adapts'
                : 'CORE INTEGRITY 33%  ·  last stand') + '   +1 ♥',
            color: UI.amber,
          });
          break;
        case 'dying':
          sfx.play('explode');
          this.gs.shake(1200, 0.01);
          this.dyingSparks();
          break;
        case 'dead':
          this.defeat();
          break;
        default:
          break;
      }
    }
  }

  private telegraph(attack: BossAttack): void {
    sfx.play('warn', attack === 'sweep' ? 0.8 : 1);
    if (attack === 'pillars') {
      this.columns = pillarColumns(
        this.gs.player.x,
        this.opts.arenaLeft,
        this.opts.arenaRight,
        150,
        PILLAR_HALF,
      );
    }
  }

  private strike(attack: BossAttack): void {
    const gs = this.gs;
    if (attack === 'pillars' || attack === 'sweep') {
      sfx.play('zap');
      gs.shake(120, 0.005);
    } else if (attack === 'volley') {
      sfx.play('shoot');
      const speed = 210 + this.brain.phase * 30;
      for (const angle of volleyAngles(this.x, this.y, gs.player.x, gs.player.y, 5, 0.24)) {
        const bolt = new Bolt(gs, this.x, this.y, angle, speed);
        bolt.cause = 'boss';
      }
    } else if (attack === 'summon') {
      sfx.play('spring');
      const alive = gs.groups.enemies.getChildren().filter((c) => (c as Walker).alive).length;
      const room = Math.max(0, MAX_MINIONS - alive);
      const sides = [this.opts.arenaLeft + 48, this.opts.arenaRight - 48];
      for (let i = 0; i < room; i++) {
        const x = sides[i % 2];
        new Walker(gs, x, this.opts.floorY - 20);
        gs.burst(x, this.opts.floorY - 20, 0xff3d8b, 8);
      }
    }
  }

  /* ----------------------------------------------------------- contact */

  private checkContact(time: number): void {
    const box = this.gs.playerBox();
    const brain = this.brain;

    if (brain.lethal && brain.attack && this.strikeHits(brain.attack, box)) {
      this.gs.hurtPlayer(this.x, 'boss');
    }

    // Circle vs box: is the hero touching the core?
    const cx = Math.max(box.left, Math.min(this.x, box.right));
    const cy = Math.max(box.top, Math.min(this.y, box.bottom));
    const touching = (cx - this.x) ** 2 + (cy - this.y) ** 2 <= (CORE_R + 4) ** 2;
    if (!touching) return;

    if (brain.vulnerable) {
      this.handle(brain.hit());
      const player = this.gs.player;
      player.bounce();
      player.body.setVelocityX(player.x < this.x ? -260 : 260);
    } else if (
      brain.awake &&
      brain.state !== 'stunned' &&
      brain.state !== 'dying' &&
      time > this.flashUntil
    ) {
      this.gs.hurtPlayer(this.x, 'boss');
    }
  }

  private strikeHits(
    attack: BossAttack,
    b: { left: number; right: number; top: number; bottom: number },
  ): boolean {
    const floor = this.opts.floorY;
    if (attack === 'pillars') {
      return this.columns.some(
        (x) => b.right > x - PILLAR_HALF + 4 && b.left < x + PILLAR_HALF - 4 && b.bottom > 0,
      );
    }
    if (attack === 'sweep') {
      return (
        b.bottom > floor - SWEEP_TOP + 4 &&
        b.top < floor - SWEEP_BOTTOM &&
        b.right > this.opts.arenaLeft &&
        b.left < this.opts.arenaRight
      );
    }
    return false;
  }

  /* -------------------------------------------------------------- draw */

  private draw(time: number): void {
    const g = this.core;
    const brain = this.brain;
    g.clear();
    if (this.defeated) return;

    const open = brain.vulnerable;
    const flash = time < this.flashUntil;
    const pulse = 0.5 + 0.5 * Math.sin(time / 120);
    const body = flash ? 0xffffff : open ? 0x5cf2ff : brain.awake ? 0xff3d8b : 0x6b2a4a;

    // Shield ring: closed hexagon while protected, broken while open.
    const ring = CORE_R + 12;
    g.lineStyle(4, open ? 0x5cf2ff : 0xff3d8b, open ? 0.35 + 0.3 * pulse : 0.9);
    for (let i = 0; i < 6; i++) {
      if (open && i % 2 === 0) continue;
      const a0 = this.spin + (i * Math.PI) / 3;
      const a1 = a0 + Math.PI / 3;
      g.lineBetween(
        Math.cos(a0) * ring,
        Math.sin(a0) * ring,
        Math.cos(a1) * ring,
        Math.sin(a1) * ring,
      );
    }
    g.fillStyle(0x1a0614, 0.95);
    g.fillCircle(0, 0, CORE_R);
    g.fillStyle(body, open ? 0.6 + 0.4 * pulse : 0.9);
    g.fillCircle(0, 0, CORE_R - 8);
    // The eye looks at the hero.
    const player = this.gs.player;
    const ang = player ? Math.atan2(player.y - this.y, player.x - this.x) : 0;
    g.fillStyle(0xffffff, 1);
    g.fillCircle(Math.cos(ang) * 8, Math.sin(ang) * 8, open ? 9 : 6);
    g.fillStyle(0x04060f, 1);
    g.fillCircle(Math.cos(ang) * 10, Math.sin(ang) * 10, open ? 4 : 3);
    // HP pips.
    for (let i = 0; i < BOSS_MAX_HP; i++) {
      g.fillStyle(i < brain.hp ? 0xff3d8b : 0x33202c, 1);
      g.fillRect(-21 + i * 7, CORE_R + 18, 5, 4);
    }

    this.drawAttack(time);
  }

  private drawAttack(time: number): void {
    const fx = this.fx;
    fx.clear();
    const brain = this.brain;
    const attack = brain.attack;
    if (!attack || (brain.state !== 'telegraph' && brain.state !== 'strike')) return;
    const warn = brain.state === 'telegraph';
    const k = brain.progress;
    const floor = this.opts.floorY;
    const blink = Math.sin(time / 50) > 0;

    if (attack === 'pillars') {
      for (const x of this.columns) {
        if (warn) {
          // Width grows as the strike nears: the timing is readable.
          fx.fillStyle(0xff3d6e, 0.12 + 0.18 * k);
          fx.fillRect(x - PILLAR_HALF * k, 0, PILLAR_HALF * 2 * k, floor);
          fx.lineStyle(2, 0xff3d6e, blink ? 0.9 : 0.4);
          fx.lineBetween(x, 0, x, floor);
        } else {
          fx.fillStyle(0xffffff, 0.9);
          fx.fillRect(x - 6, 0, 12, floor);
          fx.fillStyle(0xff3d8b, 0.65);
          fx.fillRect(x - PILLAR_HALF, 0, PILLAR_HALF * 2, floor);
        }
      }
    } else if (attack === 'sweep') {
      const l = this.opts.arenaLeft;
      const w = this.opts.arenaRight - l;
      if (warn) {
        fx.fillStyle(0xff3d6e, 0.12);
        fx.fillRect(l, floor - SWEEP_TOP, w, SWEEP_TOP - SWEEP_BOTTOM);
        // Fills left to right: jump when it is full.
        fx.fillStyle(0xff3d6e, 0.35);
        fx.fillRect(l, floor - SWEEP_TOP, w * k, SWEEP_TOP - SWEEP_BOTTOM);
        fx.lineStyle(2, 0xff3d6e, blink ? 0.9 : 0.5);
        fx.strokeRect(l, floor - SWEEP_TOP, w, SWEEP_TOP - SWEEP_BOTTOM);
      } else {
        fx.fillStyle(0xff3d8b, 0.75);
        fx.fillRect(l, floor - SWEEP_TOP, w, SWEEP_TOP - SWEEP_BOTTOM);
        fx.fillStyle(0xffffff, 0.9);
        fx.fillRect(l, floor - (SWEEP_TOP + SWEEP_BOTTOM) / 2 - 3, w, 6);
      }
    } else if (attack === 'volley' && warn) {
      const player = this.gs.player;
      fx.lineStyle(1, 0xff3d6e, 0.25 + 0.5 * k);
      for (const a of volleyAngles(this.x, this.y, player.x, player.y, 5, 0.24)) {
        fx.lineBetween(this.x, this.y, this.x + Math.cos(a) * 260, this.y + Math.sin(a) * 260);
      }
      fx.fillStyle(0xff3d6e, 0.3 * k);
      fx.fillCircle(this.x, this.y, CORE_R + 20 * k);
    } else if (attack === 'summon' && warn) {
      for (const x of [this.opts.arenaLeft + 48, this.opts.arenaRight - 48]) {
        fx.lineStyle(2, 0xff3d8b, blink ? 0.9 : 0.4);
        fx.strokeCircle(x, floor - 20, 6 + 14 * k);
      }
    }
  }

  /**
   * Close the arena behind the hero with a laser wall, and frame the camera
   * on the arena so every telegraph is on screen.
   */
  private sealArena(): void {
    const gs = this.gs;
    const floor = this.opts.floorY;
    const x = this.opts.arenaLeft - 8;
    const wall = gs.add.rectangle(x, floor / 2, 16, floor, 0xff3d8b, 0.35).setDepth(DEPTH.hazards);
    gs.physics.add.existing(wall, true);
    gs.physics.add.collider(gs.player, wall);
    gs.tweens.add({ targets: wall, alpha: 0.15, duration: 300, yoyo: true, repeat: -1 });
    this.once('destroy', () => wall.destroy());
    const cam = gs.cameras.main;
    const width = this.opts.arenaRight - this.opts.arenaLeft + 32;
    cam.setBounds(
      this.opts.arenaLeft - 16,
      0,
      Math.max(width, cam.width),
      Math.max(floor + 64, cam.height),
    );
  }

  /* ------------------------------------------------------------- death */

  private dyingSparks(): void {
    for (let i = 0; i < 6; i++) {
      this.scene.time.delayedCall(i * 260, () => {
        if (!this.active) return;
        this.gs.burst(
          this.x + Phaser.Math.Between(-30, 30),
          this.y + Phaser.Math.Between(-30, 30),
          i % 2 ? 0xff3d8b : 0x5cf2ff,
          12,
        );
        sfx.play('stomp');
      });
    }
  }

  private defeat(): void {
    this.defeated = true;
    this.fx.clear();
    this.gs.burst(this.x, this.y, 0xffffff, 30);
    this.gs.cameras.main.flash(300, 255, 255, 255);
    for (const child of this.gs.groups.enemies.getChildren()) (child as Walker).kill?.();
    for (const child of this.gs.groups.bolts.getChildren()) (child as Bolt).pop();
    this.emitBar(false);
    if (settings.value.music) sfx.startMusic('calm');
    bus.emit('toast', { text: 'CORRUPTOR PURGED  ·  the kernel exit is open', color: UI.lime });
    this.gs.unlockGoal();
    this.gs.bossDefeated = true;
  }

  private emitBar(visible: boolean): void {
    bus.emit('boss:changed', {
      name: BOSS_NAME,
      hp: this.brain.hp,
      max: BOSS_MAX_HP,
      phase: this.brain.phase,
      visible,
    });
  }
}
