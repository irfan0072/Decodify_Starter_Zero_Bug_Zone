import Phaser from 'phaser';
import { DEPTH, GAME, UI } from '@/config/game';
import { TEX } from '@/core/textures';
import type { GameScene } from '@/scenes/GameScene';

export interface NpcOptions {
  name: string;
  lines: string[];
  /** Optional texture key. Defaults to the built-in robot. */
  texture?: string;
}

/**
 * A friendly NPC with a pulsing talk prompt and cyber speech bubble.
 */
export class Npc extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.StaticBody;

  readonly npcName: string;
  private lines: string[];
  private lineIndex = 0;
  private nextTalkAt = 0;
  private bubble?: Phaser.GameObjects.Container;
  private label: Phaser.GameObjects.Text;
  private prompt: Phaser.GameObjects.Text;

  constructor(scene: GameScene, x: number, y: number, options: NpcOptions) {
    super(scene, x, y, options.texture ?? TEX.npc);
    this.npcName = options.name;
    this.lines = options.lines.length > 0 ? options.lines : ['...'];

    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    this.setDepth(DEPTH.npcs);
    this.body.setSize(26, 28);
    this.body.setOffset(3, 4);
    scene.groups.npcs.add(this);

    this.label = scene.add
      .text(x, y + 19, this.npcName, {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        fontStyle: 'bold',
        color: UI.cyan,
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.npcs);

    this.prompt = scene.add
      .text(x, y - 24, '💬', {
        fontFamily: GAME.FONT,
        fontSize: '12px',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setAlpha(0.75)
      .setDepth(DEPTH.npcs);

    scene.tweens.add({
      targets: this.prompt,
      y: y - 29,
      alpha: { from: 0.45, to: 0.95 },
      duration: 850,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    this.once('destroy', () => {
      this.label.destroy();
      this.prompt.destroy();
      this.bubble?.destroy();
    });
  }

  /** Replace dialogue and restart at the first line. */
  setLines(lines: string[]): void {
    if (lines.length === 0) return;
    this.lines = lines;
    this.lineIndex = 0;
  }

  /** Show the next line. Ignored if the player is still reading. */
  talk(time: number): void {
    if (time < this.nextTalkAt) return;
    this.nextTalkAt = time + 1200;

    const line = this.lines[this.lineIndex % this.lines.length];
    this.lineIndex += 1;
    this.prompt.setVisible(false);
    this.showBubble(line);
  }

  private showBubble(line: string): void {
    this.bubble?.destroy();

    const text = this.scene.add
      .text(0, 0, line, {
        fontFamily: GAME.FONT,
        fontSize: '12px',
        color: '#e9f1ff',
        align: 'center',
        wordWrap: { width: 208 },
      })
      .setOrigin(0.5);

    const padX = 12;
    const padY = 8;
    const w = Math.max(88, text.width + padX * 2);
    const h = text.height + padY * 2;

    const box = this.scene.add
      .rectangle(0, 0, w, h, 0x081026, 0.94)
      .setStrokeStyle(1.5, UI.cyanNum, 0.85)
      .setOrigin(0.5);

    const container = this.scene.add
      .container(this.x, this.y - 26 - h / 2, [box, text])
      .setDepth(DEPTH.npcs + 2)
      .setAlpha(0)
      .setScale(0.9);

    this.bubble = container;

    this.scene.tweens.add({
      targets: container,
      alpha: 1,
      scale: 1,
      y: container.y - 6,
      duration: 160,
      ease: 'Back.easeOut',
    });

    this.scene.time.delayedCall(3600, () => {
      if (this.bubble !== container) return;
      this.scene.tweens.add({
        targets: container,
        alpha: 0,
        duration: 200,
        onComplete: () => {
          if (this.bubble === container) this.bubble = undefined;
          container.destroy();
          if (this.active) this.prompt.setVisible(true);
        },
      });
    });
  }
}
