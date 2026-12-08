import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import type { GameScene } from '@/scenes/GameScene';

/**
 * A hidden "lost packet": an invisible trigger in an out-of-the-way spot.
 * Only a faint flicker gives it away. Finding one is worth 250 points and is
 * counted on the result screen.
 */
export class Secret extends Phaser.GameObjects.Rectangle {
  declare body: Phaser.Physics.Arcade.StaticBody;
  readonly uid: number;
  found = false;
  private hint: Phaser.GameObjects.Text;

  constructor(scene: GameScene, x: number, y: number, uid: number) {
    super(scene, x, y, GAME.TILE_SIZE, GAME.TILE_SIZE, 0, 0);
    this.uid = uid;
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    scene.groups.secrets.add(this);

    this.hint = scene.add
      .text(x, y, '?', { fontFamily: GAME.MONO, fontSize: '14px', color: '#ffffff' })
      .setOrigin(0.5)
      .setAlpha(0)
      .setDepth(DEPTH.items);
    scene.tweens.add({
      targets: this.hint,
      alpha: { from: 0, to: 0.22 },
      duration: 900,
      yoyo: true,
      repeat: -1,
      repeatDelay: 1400,
    });
    this.once('destroy', () => this.hint.destroy());
  }

  reveal(): void {
    this.found = true;
    this.body.enable = false;
    this.scene.tweens.killTweensOf(this.hint);
    this.hint.setText('PACKET').setAlpha(1).setColor('#b6ff5c');
    this.scene.tweens.add({
      targets: this.hint,
      y: this.y - 30,
      alpha: 0,
      duration: 900,
      onComplete: () => this.destroy(),
    });
  }
}
