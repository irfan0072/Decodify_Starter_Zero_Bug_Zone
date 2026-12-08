import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TEX } from '@/core/textures';
import type { GameScene } from '@/scenes/GameScene';

const RESPAWN_MS = 2400;
const COLOR = 0x5cf2ff;

/**
 * Dash Glyph: touching it in mid-air refills the Data Dash. It then goes dim
 * and recharges after a short delay, so chains of glyphs become dash routes
 * across gaps that are too wide to jump.
 *
 * If the hero already has a charge, the glyph is not used up.
 */
export class DashCrystal extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.Body;
  ready = true;
  private ring: Phaser.GameObjects.Arc;

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, TEX.dashGlyph);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    scene.groups.glyphs.add(this);

    this.setDepth(DEPTH.items).setTint(COLOR);
    this.body.setAllowGravity(false);
    this.body.setImmovable(true);
    this.body.setCircle(12, 2, 2);

    this.ring = scene.add
      .circle(x, y, 16, COLOR, 0)
      .setStrokeStyle(1, COLOR, 0.5)
      .setDepth(DEPTH.items - 1);

    scene.tweens.add({ targets: this, angle: 360, duration: 2600, repeat: -1 });
    scene.tweens.add({
      targets: this.ring,
      scale: { from: 0.9, to: 1.25 },
      alpha: { from: 1, to: 0.2 },
      duration: 900,
      yoyo: true,
      repeat: -1,
    });

    this.once('destroy', () => this.ring.destroy());
  }

  consume(): void {
    if (!this.ready) return;
    this.ready = false;
    this.body.enable = false;
    this.setAlpha(0.18);
    this.ring.setVisible(false);

    this.scene.time.delayedCall(RESPAWN_MS, () => {
      if (!this.active) return;
      this.ready = true;
      this.body.enable = true;
      this.setAlpha(1);
      this.ring.setVisible(true);
      this.setScale(1.6);
      this.scene.tweens.add({ targets: this, scale: 1, duration: 200, ease: 'Back.easeOut' });
    });
  }
}
