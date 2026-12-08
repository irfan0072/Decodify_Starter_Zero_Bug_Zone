import Phaser from 'phaser';
import { DEPTH, GAME, UI } from '@/config/game';
import { TEX } from '@/core/textures';
import type { GameScene } from '@/scenes/GameScene';

/**
 * The exit uplink pylon. Anchored at the bottom of its tile, with rising
 * holographic beacon particles and a pulsing portal ring.
 */
export class Goal extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.StaticBody;
  private aura: Phaser.GameObjects.Arc;
  private emitter: Phaser.GameObjects.Particles.ParticleEmitter;

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, TEX.goal);
    this.setOrigin(0.5, 1);
    this.y = y + GAME.TILE_SIZE / 2;
    this.setDepth(DEPTH.items);
    scene.add.existing(this);
    scene.physics.add.existing(this, true);

    this.aura = scene.add
      .circle(x, this.y - 28, 18, UI.cyanNum, 0.14)
      .setStrokeStyle(1.5, UI.cyanNum, 0.65)
      .setDepth(DEPTH.items - 1)
      .setBlendMode(Phaser.BlendModes.ADD);

    this.emitter = scene.add
      .particles(x, this.y - 16, TEX.particle, {
        x: { min: -10, max: 10 },
        speedY: { min: -65, max: -24 },
        speedX: { min: -8, max: 8 },
        lifespan: 900,
        scale: { start: 0.75, end: 0 },
        alpha: { start: 0.85, end: 0 },
        tint: [UI.cyanNum, 0xffffff],
        frequency: 130,
        quantity: 1,
      })
      .setDepth(DEPTH.items - 1);

    scene.tweens.add({
      targets: this,
      scaleX: 1.05,
      duration: 1200,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    scene.tweens.add({
      targets: this.aura,
      scale: { from: 0.85, to: 1.35 },
      alpha: { from: 0.65, to: 0.15 },
      duration: 1000,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    this.once('destroy', () => {
      this.aura.destroy();
      this.emitter.destroy();
    });
  }
}
