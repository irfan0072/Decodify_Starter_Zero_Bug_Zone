import Phaser from 'phaser';
import { DEPTH, GAME, UI } from '@/config/game';
import { sfx } from '@/core/sfx';

export interface ButtonOptions {
  width?: number;
  height?: number;
  primary?: boolean;
  accent?: number;
  fontSize?: string;
  onClick: () => void;
}

/**
 * Animated cyber-glass button used across menus.
 * Features neon corner brackets, hover scale + glow sweep, and press squish.
 */
export class Button extends Phaser.GameObjects.Container {
  private bg: Phaser.GameObjects.Rectangle;
  private glow: Phaser.GameObjects.Rectangle;
  private shine: Phaser.GameObjects.Rectangle;
  private brackets: Phaser.GameObjects.Graphics;
  private labelText: Phaser.GameObjects.Text;
  private normal: number;
  private hover: number;
  private stroke: number;
  private accentColor: number;
  private btnWidth: number;
  private btnHeight: number;
  private isSelected = false;

  constructor(scene: Phaser.Scene, x: number, y: number, label: string, options: ButtonOptions) {
    super(scene, x, y);

    this.btnWidth = options.width ?? 252;
    this.btnHeight = options.height ?? 46;
    this.accentColor = options.accent ?? UI.cyanNum;
    this.normal = options.primary ? 0x0d3448 : UI.panel;
    this.hover = options.primary ? 0x165672 : UI.panelLight;
    this.stroke = options.primary ? this.accentColor : 0x44527c;

    this.glow = scene.add
      .rectangle(0, 0, this.btnWidth + 8, this.btnHeight + 8, this.accentColor, 0)
      .setOrigin(0.5);

    this.bg = scene.add
      .rectangle(0, 0, this.btnWidth, this.btnHeight, this.normal, 0.94)
      .setOrigin(0.5);
    this.bg.setStrokeStyle(1.5, this.stroke, 0.9);

    this.shine = scene.add
      .rectangle(-this.btnWidth * 0.48, 0, 22, this.btnHeight - 6, 0xffffff, 0)
      .setOrigin(0.5);

    this.brackets = scene.add.graphics();
    this.drawBrackets(options.primary ? 0.95 : 0.45);

    this.labelText = scene.add
      .text(0, 0, label, {
        fontFamily: GAME.FONT,
        fontSize: options.fontSize ?? '17px',
        fontStyle: options.primary ? 'bold' : 'normal',
        color: UI.text,
      })
      .setOrigin(0.5);

    this.add([this.glow, this.bg, this.shine, this.brackets, this.labelText]);
    this.setSize(this.btnWidth, this.btnHeight);
    this.setDepth(DEPTH.overlay);
    this.setInteractive({ useHandCursor: true });

    this.on('pointerover', () => {
      this.animateHover(true);
      sfx.play('select');
    });
    this.on('pointerout', () => {
      if (!this.isSelected) this.animateHover(false);
    });
    this.on('pointerdown', () => {
      this.scene.tweens.killTweensOf(this);
      this.setScale(0.96);
      this.scene.tweens.add({
        targets: this,
        scale: 1.03,
        duration: 120,
        ease: 'Back.easeOut',
      });
      sfx.play('confirm');
      options.onClick();
    });

    scene.add.existing(this);
  }

  setLabel(label: string): void {
    this.labelText.setText(label);
  }

  setSelected(selected: boolean): void {
    this.isSelected = selected;
    this.animateHover(selected);
  }

  private animateHover(active: boolean): void {
    this.bg.setFillStyle(active ? this.hover : this.normal, 0.96);
    this.bg.setStrokeStyle(active ? 2 : 1.5, active ? this.accentColor : this.stroke, 0.95);
    this.drawBrackets(active ? 1 : 0.45);
    this.labelText.setColor(active ? '#ffffff' : UI.text);

    this.scene.tweens.killTweensOf(this);
    this.scene.tweens.add({
      targets: this,
      scale: active ? 1.04 : 1,
      duration: 130,
      ease: 'Quad.easeOut',
    });

    this.scene.tweens.killTweensOf(this.glow);
    this.scene.tweens.add({
      targets: this.glow,
      alpha: active ? 0.16 : 0,
      duration: 140,
    });

    if (active) {
      this.scene.tweens.killTweensOf(this.shine);
      this.shine.setX(-this.btnWidth * 0.44).setAlpha(0.18);
      this.scene.tweens.add({
        targets: this.shine,
        x: this.btnWidth * 0.44,
        alpha: 0,
        duration: 280,
        ease: 'Cubic.easeOut',
      });
    }
  }

  private drawBrackets(alpha: number): void {
    const g = this.brackets;
    const hw = this.btnWidth / 2;
    const hh = this.btnHeight / 2;
    const len = 8;
    g.clear();
    g.lineStyle(2, this.accentColor, alpha);
    // Top-left
    g.lineBetween(-hw, -hh + len, -hw, -hh);
    g.lineBetween(-hw, -hh, -hw + len, -hh);
    // Top-right
    g.lineBetween(hw - len, -hh, hw, -hh);
    g.lineBetween(hw, -hh, hw, -hh + len);
    // Bottom-left
    g.lineBetween(-hw, hh - len, -hw, hh);
    g.lineBetween(-hw, hh, -hw + len, hh);
    // Bottom-right
    g.lineBetween(hw - len, hh, hw, hh);
    g.lineBetween(hw, hh - len, hw, hh);
  }
}
