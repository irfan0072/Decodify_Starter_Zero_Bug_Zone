import Phaser from 'phaser';
import { DEPTH, GAME, SCENES, UI } from '@/config/game';
import { sfx } from '@/core/sfx';
import { getLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { input } from '@/systems/InputManager';
import { Button } from '@/ui/Button';
import { formatTime } from '@/utils/format';
import { levelStats } from '@/utils/levelStats';

/** Animated cyber-glass Pause overlay running above the frozen GameScene. */
export class PauseScene extends Phaser.Scene {
  private levelId = '1-1';
  private soundBtn!: Button;

  constructor() {
    super(SCENES.PAUSE);
  }

  create(data: { levelId?: string }): void {
    this.levelId = data.levelId ?? '1-1';
    input.clearTransient();

    const cx = GAME.WIDTH / 2;
    const cy = GAME.HEIGHT / 2;
    const level = getLevel(this.levelId);
    const totalShards = levelStats(level).shards;

    const backdrop = this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0x040714, 0.8)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.overlay - 2)
      .setAlpha(0);
    this.tweens.add({ targets: backdrop, alpha: 1, duration: 150 });

    const card = this.add
      .rectangle(cx, cy, 480, 420, 0x080f24, 0.94)
      .setStrokeStyle(2, UI.cyanNum, 0.7)
      .setDepth(DEPTH.overlay - 1)
      .setScale(0.92)
      .setAlpha(0);
    this.tweens.add({
      targets: card,
      scale: 1,
      alpha: 1,
      duration: 190,
      ease: 'Back.easeOut',
    });

    this.add
      .text(cx, 100, 'SIGNAL PAUSED', {
        fontFamily: GAME.FONT,
        fontSize: '42px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setShadow(0, 0, UI.cyan, 14, false, true)
      .setDepth(DEPTH.overlay);

    this.add
      .text(
        cx,
        140,
        `${level?.id ?? this.levelId} · ${level?.name ?? ''}   |   TIME ${formatTime(gameState.levelTimeMs)}   |   SHARDS ${gameState.levelCoins}/${totalShards}`,
        {
          fontFamily: GAME.MONO,
          fontSize: '12px',
          color: UI.amber,
        },
      )
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    new Button(this, cx, 196, '▶  Resume', {
      width: 264,
      primary: true,
      onClick: () => this.resume(),
    });
    new Button(this, cx, 252, '↻  Restart Sector', {
      width: 264,
      onClick: () => this.restart(),
    });
    this.soundBtn = new Button(this, cx, 308, sfx.muted ? '🔇  Sound: OFF' : '🔊  Sound: ON', {
      width: 264,
      accent: sfx.muted ? 0x64748b : 0xb6ff5c,
      onClick: () => {
        const muted = sfx.toggleMute();
        this.soundBtn.setLabel(muted ? '🔇  Sound: OFF' : '🔊  Sound: ON');
      },
    });
    new Button(this, cx, 364, '▤  Quit to Sectors', {
      width: 264,
      accent: UI.magentaNum,
      onClick: () => this.quit(),
    });

    this.add
      .text(
        cx,
        410,
        [
          'MOVE  A D / ← →    JUMP  SPACE Z W ↑    DASH  SHIFT / X / K',
          'ESC / P resume   ·   R restart   ·   M mute   ·   Q quit',
        ].join('\n'),
        {
          fontFamily: GAME.MONO,
          fontSize: '12px',
          color: UI.dim,
          align: 'center',
          lineSpacing: 5,
        },
      )
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.overlay);

    this.input.keyboard?.on('keydown-ESC', () => this.resume());
    this.input.keyboard?.on('keydown-P', () => this.resume());
    this.input.keyboard?.on('keydown-R', () => this.restart());
    this.input.keyboard?.on('keydown-Q', () => this.quit());
  }

  private resume(): void {
    this.scene.resume(SCENES.GAME);
    this.scene.stop();
  }

  private restart(): void {
    const manager = this.scene.manager;
    manager.stop(SCENES.PAUSE);
    manager.stop(SCENES.HUD);
    manager.stop(SCENES.GAME);
    manager.start(SCENES.GAME, { levelId: this.levelId });
  }

  private quit(): void {
    const manager = this.scene.manager;
    manager.stop(SCENES.PAUSE);
    manager.stop(SCENES.HUD);
    manager.stop(SCENES.GAME);
    manager.start(SCENES.LEVEL_SELECT);
  }
}
