import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TEX } from '@/core/textures';
import type { GameScene } from '@/scenes/GameScene';
import type { DeathCause } from '@/types';

const LIFETIME_MS = 3200;

/**
 * A drone shot. Flies in a straight line, dies on walls or after a few
 * seconds. The scene resolves hits against the hero (`GameScene.handleBolt`).
 */
export class Bolt extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.Body;
  /** What a hit counts as, for the death log and ORACLE. */
  cause: DeathCause = 'drone';

  constructor(scene: GameScene, x: number, y: number, angle: number, speed: number) {
    super(scene, x, y, TEX.bolt);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    // Join the group first: a physics group resets body defaults on add.
    scene.groups.bolts.add(this);

    this.setDepth(DEPTH.effects - 1).setBlendMode(Phaser.BlendModes.ADD);
    this.body.setAllowGravity(false);
    this.body.setCircle(5, 2, 2);
    this.body.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);

    scene.time.delayedCall(LIFETIME_MS, () => {
      if (this.active) this.destroy();
    });
  }

  /** Impact puff, then gone. */
  pop(): void {
    if (!this.active) return;
    const scene = this.scene;
    const flash = scene.add
      .circle(this.x, this.y, 8, 0xff4d6d, 0.8)
      .setDepth(DEPTH.effects)
      .setBlendMode(Phaser.BlendModes.ADD);
    scene.tweens.add({
      targets: flash,
      scale: 2.2,
      alpha: 0,
      duration: 160,
      onComplete: () => flash.destroy(),
    });
    this.destroy();
  }
}
