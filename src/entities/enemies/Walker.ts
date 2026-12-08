import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TEX } from '@/core/textures';
import { Enemy } from '@/entities/Enemy';
import type { GameScene } from '@/scenes/GameScene';

/**
 * The simplest enemy: walks, turns at walls, turns at ledges.
 */
export class Walker extends Enemy {
  private dir = -1;
  private aura: Phaser.GameObjects.Arc;

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, TEX.walker, 0);
    this.body.setSize(24, 26);
    this.body.setOffset(4, 6);
    this.speed = 62;
    this.play('walker-walk');
    scene.groups.enemies.add(this);

    this.aura = scene.add
      .circle(x, y + 6, 14, 0xff3d8b, 0.12)
      .setDepth(DEPTH.enemies - 1)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.once('destroy', () => this.aura.destroy());
  }

  protected tick(_time: number, _delta: number): void {
    if (this.body.blocked.left) this.dir = 1;
    if (this.body.blocked.right) this.dir = -1;

    // Look one body-width ahead, at foot level. No floor there? Turn around.
    const level = (this.scene as GameScene).level;
    if (level) {
      const aheadX = this.x + this.dir * (this.body.halfWidth + 4);
      const footY = this.body.bottom + 4;
      if (!level.isSolidAt(aheadX, footY)) this.dir *= -1;
    }

    this.setVelocityX(this.dir * this.speed);
    this.setFlipX(this.dir > 0);
    this.aura.setPosition(this.x, this.y + 6);
  }

  override kill(): void {
    this.aura.setVisible(false);
    super.kill();
  }
}
