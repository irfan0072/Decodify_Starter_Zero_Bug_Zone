import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { sfx } from '@/core/sfx';
import { TEX } from '@/core/textures';
import { Bolt } from '@/entities/Bolt';
import { Enemy } from '@/entities/Enemy';
import { SentryBrain } from '@/systems/hazardLogic';
import type { GameScene } from '@/scenes/GameScene';

export interface DroneOptions {
  /** Aim range in tiles. Default 9. */
  range?: number;
  /** Rest between shots, ms. Default 1500. */
  cooldown?: number;
  /** Bolt speed, px/s. Default 250. */
  boltSpeed?: number;
}

/**
 * Sentry Drone. Hovers in place, and when the hero comes close it paints a
 * red aiming line (tracking first, then locked), then fires one bolt along
 * it. Stomp it from above like any enemy.
 *
 * The telegraph is the whole design: every shot is announced for 0.65 s and
 * frozen for the last 0.25 s, so it can always be dodged by moving.
 */
export class Drone extends Enemy {
  private brain: SentryBrain;
  private aimLine: Phaser.GameObjects.Graphics;
  private target = new Phaser.Math.Vector2();
  private homeY: number;
  private age = Math.random() * 1000;
  private boltSpeed: number;

  constructor(scene: GameScene, x: number, y: number, options: DroneOptions = {}) {
    super(scene, x, y, TEX.drone, 0);
    this.points = 200;
    this.homeY = y;
    this.boltSpeed = options.boltSpeed ?? 250;
    this.brain = new SentryBrain({
      range: (options.range ?? 9) * 32,
      aimMs: 650,
      lockMs: 250,
      cooldownMs: options.cooldown ?? 1500,
    });

    // Group first, then body settings (a group resets defaults on add).
    scene.groups.enemies.add(this);
    this.body.setAllowGravity(false);
    this.body.setImmovable(true);
    this.body.setSize(24, 22);
    this.body.setOffset(4, 6);

    this.aimLine = scene.add.graphics().setDepth(DEPTH.effects - 2);
    this.once('destroy', () => this.aimLine.destroy());
  }

  protected tick(_time: number, delta: number): void {
    const scene = this.scene as GameScene;
    const player = scene.player;
    this.age += delta;

    // Hover: drive the body with a velocity so physics stays consistent.
    const wantY = this.homeY + Math.sin(this.age / 380) * 6;
    this.body.setVelocity(0, (wantY - this.y) * 8);

    if (!player || player.dead) {
      this.aimLine.clear();
      return;
    }

    const distance = Phaser.Math.Distance.Between(this.x, this.y, player.x, player.y);
    const event = this.brain.update(delta, distance);
    this.setFlipX(player.x > this.x);

    if (event === 'aim') sfx.play('charge');
    if (this.brain.state === 'aim' && !this.brain.locked) this.target.set(player.x, player.y);
    if (event === 'fire') this.fire();

    this.drawTelegraph();
  }

  override kill(): void {
    this.aimLine.clear();
    super.kill();
  }

  private fire(): void {
    const angle = Phaser.Math.Angle.Between(this.x, this.y, this.target.x, this.target.y);
    new Bolt(this.scene as GameScene, this.x, this.y + 4, angle, this.boltSpeed);
    sfx.play('shoot');
    this.setScale(1.2, 0.85);
    this.scene.tweens.add({ targets: this, scaleX: 1, scaleY: 1, duration: 120 });
  }

  private drawTelegraph(): void {
    const g = this.aimLine;
    g.clear();
    if (this.brain.state !== 'aim') {
      this.clearTint();
      return;
    }
    const progress = this.brain.aimProgress;
    const locked = this.brain.locked;
    // Extend the line past the target so it reads as a firing lane.
    const angle = Phaser.Math.Angle.Between(this.x, this.y, this.target.x, this.target.y);
    const endX = this.x + Math.cos(angle) * 900;
    const endY = this.y + Math.sin(angle) * 900;
    const flicker = locked && Math.floor(this.age / 50) % 2 === 0;
    g.lineStyle(locked ? 4 : 2, 0xff4d6d, 0.12 + progress * 0.2);
    g.lineBetween(this.x, this.y + 4, endX, endY);
    g.lineStyle(locked ? 2 : 1, flicker ? 0xffffff : 0xff4d6d, 0.35 + progress * 0.6);
    g.lineBetween(this.x, this.y + 4, endX, endY);
    if (locked) {
      g.lineStyle(1.5, flicker ? 0xffffff : 0xff4d6d, 0.85);
      g.strokeCircle(this.target.x, this.target.y, 12 - progress * 4);
      this.setTintFill(flicker ? 0xffffff : 0xff4d6d);
    } else {
      this.clearTint();
    }
  }
}
