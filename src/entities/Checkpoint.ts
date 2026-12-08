import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { TEX } from '@/core/textures';
import type { GameScene } from '@/scenes/GameScene';

const LAMP_OFF = 0x55627a;
const LAMP_ON = 0x5cf2ff;

/**
 * A relay beacon. Touch it and it becomes the respawn point for the rest of
 * the level. Like the goal, it is anchored at the bottom of its tile.
 *
 * The scene owns the rules (`GameScene.handleCheckpoint`); this class only
 * knows how to look lit or unlit.
 */
export class Checkpoint extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.StaticBody;

  /** Spawn index in the level JSON. */
  readonly uid: number;
  /** Respawn point in pixels: the centre of the tile the beacon stands in. */
  readonly spawnX: number;
  readonly spawnY: number;
  lit = false;

  private lamp: Phaser.GameObjects.Arc;
  private halo: Phaser.GameObjects.Arc;

  constructor(scene: GameScene, x: number, y: number, uid: number) {
    super(scene, x, y, TEX.checkpoint);
    this.uid = uid;
    this.spawnX = x;
    this.spawnY = y;

    this.setOrigin(0.5, 1);
    this.y = y + GAME.TILE_SIZE / 2;
    this.setDepth(DEPTH.items);
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    // The static body covers the full 32×64 frame: a tall trigger column, so
    // the player cannot hop over the beacon without touching it.

    const lampY = this.y - 64 + 12;
    this.halo = scene.add
      .circle(x, lampY, 14, LAMP_ON, 0)
      .setDepth(DEPTH.items - 1)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.lamp = scene.add.circle(x, lampY, 6, LAMP_OFF).setDepth(DEPTH.items + 1);

    scene.groups.checkpoints.add(this);

    this.once('destroy', () => {
      this.lamp.destroy();
      this.halo.destroy();
    });
  }

  /** Switch the lamp on. `animate` is false when restoring after a respawn. */
  light(animate: boolean): void {
    if (this.lit) return;
    this.lit = true;
    this.lamp.setFillStyle(LAMP_ON);
    this.halo.setFillStyle(LAMP_ON, 0.35);

    this.scene.tweens.add({
      targets: this.halo,
      scale: { from: 0.8, to: 1.3 },
      alpha: { from: 0.9, to: 0.4 },
      duration: 900,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    if (animate) {
      this.scene.tweens.add({
        targets: this,
        scaleX: { from: 1.35, to: 1 },
        scaleY: { from: 0.75, to: 1 },
        duration: 260,
        ease: 'Back.easeOut',
      });
    }
  }

  /** Switch the lamp off (another beacon took over). */
  dim(): void {
    if (!this.lit) return;
    this.lit = false;
    this.scene.tweens.killTweensOf(this.halo);
    this.halo.setFillStyle(LAMP_ON, 0).setScale(1).setAlpha(1);
    this.lamp.setFillStyle(LAMP_OFF);
  }
}
