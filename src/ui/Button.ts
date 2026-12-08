import Phaser from 'phaser';
import { GAME, UI } from '@/config/game';
import { sfx } from '@/core/sfx';

export interface ButtonOptions {
  width?: number;
  height?: number;
  primary?: boolean;
  /** Draw order inside the scene. Overlays pass DEPTH.overlay so the button sits above their backdrop. */
  depth?: number;
  onClick: () => void;
}

/**
 * A small labelled button used by the menus. Box + text in a container, with
 * hover/press feedback. Nothing fancy — easy to restyle.
 */
export class Button extends Phaser.GameObjects.Container {
  private bg: Phaser.GameObjects.Rectangle;
  private labelText: Phaser.GameObjects.Text;
  private normal: number;
  private hover: number;
  private stroke: number;

  constructor(scene: Phaser.Scene, x: number, y: number, label: string, options: ButtonOptions) {
    super(scene, x, y);

    const width = options.width ?? 240;
    const height = options.height ?? 46;
    this.normal = options.primary ? 0x0f3a4a : UI.panel;
    this.hover = options.primary ? 0x17586e : UI.panelLight;
    this.stroke = options.primary ? UI.cyanNum : 0x44527c;

    this.bg = scene.add.rectangle(0, 0, width, height, this.normal, 0.95).setOrigin(0.5);
    this.bg.setStrokeStyle(2, this.stroke, 0.9);

    this.labelText = scene.add
      .text(0, 0, label, {
        fontFamily: GAME.FONT,
        fontSize: '18px',
        color: UI.text,
      })
      .setOrigin(0.5);

    this.add([this.bg, this.labelText]);
    this.setSize(width, height);
    this.setInteractive({ useHandCursor: true });

    this.on('pointerover', () => {
      this.bg.setFillStyle(this.hover);
      sfx.play('select');
    });
    this.on('pointerout', () => this.bg.setFillStyle(this.normal));
    this.on('pointerdown', () => {
      this.bg.setFillStyle(this.normal);
      sfx.play('confirm');
      options.onClick();
    });

    if (options.depth !== undefined) this.setDepth(options.depth);
    scene.add.existing(this);
  }

  setSelected(selected: boolean): void {
    this.bg.setFillStyle(selected ? this.hover : this.normal);
    this.bg.setStrokeStyle(selected ? 3 : 2, selected ? UI.cyanNum : this.stroke, 0.9);
  }
}
