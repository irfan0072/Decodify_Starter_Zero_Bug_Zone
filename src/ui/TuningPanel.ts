import Phaser from 'phaser';
import { DEPTH, GAME, UI } from '@/config/game';
import {
  TUNING,
  TUNING_KEYS,
  TUNING_META,
  resetTuning,
  saveTuningOverrides,
} from '@/config/physics';
import { bus } from '@/core/EventBus';

/**
 * Live physics tuning panel. Toggle with `~`.
 * Styled as a cyber-glass telemetry drawer with smooth slide-in animation.
 */
export class TuningPanel {
  private container: Phaser.GameObjects.Container;
  private text: Phaser.GameObjects.Text;
  private highlight: Phaser.GameObjects.Rectangle;
  private targetX: number;
  private index = 0;
  private open = false;

  constructor(private scene: Phaser.Scene) {
    const width = 468;
    const height = 424;
    this.targetX = GAME.WIDTH - width / 2 - 16;
    const y = height / 2 + 58;

    const bg = scene.add
      .rectangle(0, 0, width, height, 0x070d1e, 0.94)
      .setStrokeStyle(1.5, UI.cyanNum, 0.75);

    const header = scene.add
      .rectangle(0, -height / 2 + 18, width - 4, 32, 0x0f2544, 0.95)
      .setOrigin(0.5);

    const title = scene.add
      .text(-width / 2 + 14, -height / 2 + 18, 'LIVE PHYSICS TUNER  ·  ~ CLOSE', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        fontStyle: 'bold',
        color: UI.cyan,
      })
      .setOrigin(0, 0.5);

    this.highlight = scene.add
      .rectangle(0, 0, width - 20, 19, UI.cyanNum, 0.14)
      .setStrokeStyle(1, UI.cyanNum, 0.35);

    this.text = scene.add.text(-width / 2 + 16, -height / 2 + 44, '', {
      fontFamily: GAME.MONO,
      fontSize: '12px',
      color: UI.text,
      lineSpacing: 5,
    });

    this.container = scene.add
      .container(this.targetX + 30, y, [bg, header, title, this.highlight, this.text])
      .setScrollFactor(0)
      .setDepth(DEPTH.overlay)
      .setAlpha(0)
      .setVisible(false);

    scene.input.keyboard?.on('keydown', this.onKey);
    this.refresh();
  }

  toggle(): boolean {
    this.open = !this.open;
    this.scene.tweens.killTweensOf(this.container);
    if (this.open) {
      this.refresh();
      this.container
        .setVisible(true)
        .setAlpha(0)
        .setX(this.targetX + 26);
      this.scene.tweens.add({
        targets: this.container,
        x: this.targetX,
        alpha: 1,
        duration: 180,
        ease: 'Cubic.easeOut',
      });
    } else {
      this.scene.tweens.add({
        targets: this.container,
        x: this.targetX + 26,
        alpha: 0,
        duration: 140,
        ease: 'Quad.easeIn',
        onComplete: () => {
          if (!this.open) this.container.setVisible(false);
        },
      });
    }
    return this.open;
  }

  get isOpen(): boolean {
    return this.open;
  }

  destroy(): void {
    this.scene.input.keyboard?.off('keydown', this.onKey);
    this.container.destroy();
  }

  private onKey = (event: KeyboardEvent): void => {
    if (!this.open) return;

    if (event.code === 'BracketLeft') {
      this.index = (this.index + TUNING_KEYS.length - 1) % TUNING_KEYS.length;
      this.refresh();
    } else if (event.code === 'BracketRight') {
      this.index = (this.index + 1) % TUNING_KEYS.length;
      this.refresh();
    } else if (event.code === 'Minus' || event.code === 'Equal') {
      const key = TUNING_KEYS[this.index];
      const meta = TUNING_META[key];
      const direction = event.code === 'Equal' ? 1 : -1;
      const next = Phaser.Math.Clamp(TUNING[key] + meta.step * direction, meta.min, meta.max);
      TUNING[key] = meta.step < 1 ? Math.round(next * 100) / 100 : Math.round(next);
      saveTuningOverrides();
      bus.emit('tuning:changed', { key, value: TUNING[key] });
      this.refresh();
    } else if (event.code === 'Digit0') {
      resetTuning();
      this.refresh();
      bus.emit('tuning:changed', { key: 'all', value: 0 });
    }
  };

  private refresh(): void {
    const lines: string[] = [];

    TUNING_KEYS.forEach((key, i) => {
      const meta = TUNING_META[key];
      const marker = i === this.index ? '▶' : ' ';
      const name = meta.label.padEnd(20, ' ');
      const value = meta.step < 1 ? TUNING[key].toFixed(2) : Math.round(TUNING[key]).toString();
      const range = `[${meta.min}..${meta.max}]`;
      lines.push(`${marker} ${name} ${value.padStart(6, ' ')}   ${range}`);
    });

    lines.push('', '[ / ] select    - / = adjust    0 reset defaults');
    this.text.setText(lines.join('\n'));
    // Position highlight bar over the selected row.
    const rowTop = -424 / 2 + 44 + 9;
    this.highlight.setY(rowTop + this.index * 19.2);
  }
}
