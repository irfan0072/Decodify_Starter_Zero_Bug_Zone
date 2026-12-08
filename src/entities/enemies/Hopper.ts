import Phaser from 'phaser';
import { DEPTH, UI } from '@/config/game';
import { sfx } from '@/core/sfx';
import { TEX } from '@/core/textures';
import { Enemy } from '@/entities/Enemy';
import type { GameScene } from '@/scenes/GameScene';

/**
 * Cyber Hopper (`enemy.hopper`): watches for the hero, crouches with an amber
 * telegraph charge, then springs in a controlled arc across platforms.
 */
export class Hopper extends Enemy {
  private cooldown = 900;
  private charging = 0;
  private dir = -1;

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, TEX.hopper, 0);
    this.points = 180;
    this.body.setSize(22, 22);
    this.body.setOffset(5, 8);
    scene.groups.enemies.add(this);
  }

  protected tick(_time: number, delta: number): void {
    const scene = this.scene as GameScene;
    const player = scene.player;
    const onGround = this.body.blocked.down;

    if (!onGround) {
      this.setFrame(1);
      if (this.body.blocked.left) {
        this.dir = 1;
        this.setVelocityX(95);
      } else if (this.body.blocked.right) {
        this.dir = -1;
        this.setVelocityX(-95);
      }
      return;
    }

    // Just landed -> damp horizontal momentum and look at player.
    this.setFrame(0);
    this.setVelocityX(0);
    if (player && !player.dead) {
      this.dir = player.x >= this.x ? 1 : -1;
      this.setFlipX(this.dir > 0);
    }

    if (this.charging > 0) {
      this.charging -= delta;
      this.setScale(1.16, 0.78);
      if (this.charging <= 0) {
        this.setScale(0.86, 1.18);
        scene.tweens.add({ targets: this, scaleX: 1, scaleY: 1, duration: 180 });
        this.clearTint();
        this.setVelocity(this.dir * 135, -370);
        this.cooldown = 1150;
        if (this.onScreen()) sfx.play('spring');
      }
      return;
    }

    this.setScale(1, 1);
    this.cooldown -= delta;
    if (this.cooldown <= 0 && player && !player.dead) {
      const dist = Phaser.Math.Distance.Between(this.x, this.y, player.x, player.y);
      if (dist <= 340) {
        this.charging = 380;
        this.setTint(0xffd166);
      } else {
        this.cooldown = 300;
      }
    }
  }

  private onScreen(): boolean {
    const view = this.scene.cameras.main.worldView;
    return Phaser.Geom.Rectangle.Overlaps(view, this.getBounds());
  }

  override kill(): void {
    const ring = this.scene.add
      .circle(this.x, this.y, 10, UI.amber ? 0xffb347 : 0xffffff, 0.25)
      .setStrokeStyle(2, 0xffb347, 0.9)
      .setDepth(DEPTH.effects);
    this.scene.tweens.add({
      targets: ring,
      scale: 2.2,
      alpha: 0,
      duration: 200,
      onComplete: () => ring.destroy(),
    });
    super.kill();
  }
}
