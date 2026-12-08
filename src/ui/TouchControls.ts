import Phaser from 'phaser';
import { DEPTH, GAME, UI } from '@/config/game';
import { input } from '@/systems/InputManager';

/**
 * On-screen controls for touch devices with neon glow and tactile press feedback.
 */
export class TouchControls {
  private objects: Phaser.GameObjects.GameObject[] = [];

  constructor(private scene: Phaser.Scene) {
    scene.input.addPointer(3);

    this.makeButton(76, GAME.HEIGHT - 76, 38, '◀', 'left', UI.cyanNum);
    this.makeButton(168, GAME.HEIGHT - 76, 38, '▶', 'right', UI.cyanNum);
    this.makeButton(GAME.WIDTH - 84, GAME.HEIGHT - 92, 46, '⤒', 'jump', UI.cyanNum);
    this.makeButton(GAME.WIDTH - 190, GAME.HEIGHT - 66, 34, '»', 'dash', UI.magentaNum);
  }

  private makeButton(
    x: number,
    y: number,
    radius: number,
    glyph: string,
    action: 'left' | 'right' | 'jump' | 'dash',
    accent: number,
  ): void {
    const circle = this.scene.add
      .circle(x, y, radius, 0x070a1c, 0.48)
      .setStrokeStyle(2, accent, 0.55)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud)
      .setInteractive({ useHandCursor: false });

    const label = this.scene.add
      .text(x, y, glyph, {
        fontFamily: GAME.FONT,
        fontSize: `${Math.round(radius * 0.78)}px`,
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    const press = (down: boolean) => {
      input.setTouch(action, down);
      circle.setFillStyle(down ? accent : 0x070a1c, down ? 0.34 : 0.48);
      circle.setScale(down ? 0.92 : 1);
      label.setScale(down ? 0.92 : 1);
    };

    circle.on('pointerdown', () => press(true));
    circle.on('pointerup', () => press(false));
    circle.on('pointerout', () => press(false));
    circle.on('pointerupoutside', () => press(false));

    this.objects.push(circle, label);
  }

  destroy(): void {
    input.setTouch('left', false);
    input.setTouch('right', false);
    input.setTouch('jump', false);
    input.setTouch('dash', false);
    this.objects.forEach((object) => object.destroy());
    this.objects = [];
  }
}
