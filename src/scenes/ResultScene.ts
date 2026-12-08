import Phaser from 'phaser';
import { DEPTH, GAME, SCENES, UI } from '@/config/game';
import { resolveTheme } from '@/config/theme';
import { createBackground } from '@/core/background';
import { bus } from '@/core/EventBus';
import { sfx } from '@/core/sfx';
import { TEX } from '@/core/textures';
import { getLevel, nextLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { save } from '@/systems/SaveManager';
import { Button } from '@/ui/Button';
import { formatTime } from '@/utils/format';
import type { RunResult } from '@/types';

/** End-of-level / game-over debrief screen with animated stats, rank seal, and confetti. */
export class ResultScene extends Phaser.Scene {
  private result!: RunResult;

  constructor() {
    super(SCENES.RESULT);
  }

  create(data: RunResult): void {
    sfx.stopMusic();
    this.result = data;
    const complete = data.outcome === 'complete';
    const level = getLevel(data.levelId);
    const next = nextLevel(data.levelId);
    const best = save.bestFor(data.levelId);
    const cx = GAME.WIDTH / 2;

    const theme = resolveTheme(complete ? level?.theme : 'corrupt');
    createBackground(this, theme, GAME.WIDTH, { cyberGrid: true });
    this.cameras.main.fadeIn(200, 5, 8, 20);

    // Celebratory neon particles on victory.
    if (complete) {
      this.add
        .particles(cx, 80, TEX.particle, {
          x: { min: 140, max: GAME.WIDTH - 140 },
          y: { min: 40, max: 140 },
          speedY: { min: 40, max: 130 },
          speedX: { min: -50, max: 50 },
          lifespan: 2400,
          scale: { start: 1, end: 0 },
          alpha: { start: 0.9, end: 0 },
          tint: [UI.cyanNum, UI.magentaNum, 0xffb347, 0xb6ff5c],
          frequency: 90,
          quantity: 2,
        })
        .setDepth(DEPTH.overlay - 2);
    }

    const accent = complete ? UI.cyanNum : UI.magentaNum;
    const accentHex = complete ? UI.cyan : UI.magenta;

    // Glassmorphic debrief panel.
    const panel = this.add
      .rectangle(cx, 252, 640, 224, 0x070d20, 0.88)
      .setStrokeStyle(2, accent, 0.72)
      .setDepth(DEPTH.overlay - 1)
      .setScale(0.95)
      .setAlpha(0);
    this.tweens.add({
      targets: panel,
      scale: 1,
      alpha: 1,
      duration: 240,
      ease: 'Back.easeOut',
    });

    const header = this.add
      .text(cx, 74, complete ? 'SECTOR RESTORED' : 'SIGNAL LOST', {
        fontFamily: GAME.FONT,
        fontSize: '50px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setShadow(0, 0, accentHex, 18, false, true)
      .setDepth(DEPTH.overlay)
      .setScale(0.85)
      .setAlpha(0);
    this.tweens.add({ targets: header, scale: 1, alpha: 1, duration: 260, ease: 'Back.easeOut' });

    this.add
      .text(cx, 120, `SECTOR ${data.levelId}  ·  ${(level?.name ?? data.levelId).toUpperCase()}`, {
        fontFamily: GAME.MONO,
        fontSize: '15px',
        color: accentHex,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    const row = (label: string, value: string) => `${label.padEnd(18)}${value.padStart(9)}`;
    const lines = complete
      ? [
          row('Time', `${formatTime(data.timeMs)}`),
          row('Shards', `${data.levelCoins} / ${data.shardsTotal}`),
          row('Secrets', `${data.secrets} / ${data.secretsTotal}`),
          row('Deaths', `${data.deaths}`),
          row('Lives remaining', `${data.lives}`),
        ]
      : [
          row('Time', `${formatTime(data.timeMs)}`),
          row('Shards', `${data.levelCoins} / ${data.shardsTotal}`),
          row('Deaths', `${data.deaths}`),
        ];

    const statsX = complete ? cx - 265 : cx;
    const statsOriginX = complete ? 0 : 0.5;

    const statsBlock = this.add
      .text(statsX, 166, lines.join('\n'), {
        fontFamily: GAME.MONO,
        fontSize: '16px',
        color: UI.text,
        align: 'left',
        lineSpacing: 7,
      })
      .setOrigin(statsOriginX, 0)
      .setDepth(DEPTH.overlay)
      .setAlpha(0);
    this.tweens.add({ targets: statsBlock, alpha: 1, delay: 110, duration: 220 });

    // Animated score count-up ticker.
    const scoreText = this.add
      .text(statsX, complete ? 314 : 264, `${row('Score', '0')}`, {
        fontFamily: GAME.MONO,
        fontSize: '18px',
        fontStyle: 'bold',
        color: UI.amber,
      })
      .setOrigin(statsOriginX, 0)
      .setDepth(DEPTH.overlay);

    const counter = { val: 0 };
    this.tweens.add({
      targets: counter,
      val: data.score,
      duration: 520,
      delay: 140,
      ease: 'Cubic.easeOut',
      onUpdate: () => {
        scoreText.setText(row('Score', `${Math.round(counter.val)}`));
      },
    });

    if (complete && data.rank) this.showRank(data.rank);

    if (complete && best) {
      this.add
        .text(
          cx,
          380,
          `PERSONAL BEST   ${best.coins} shards  ·  ${best.score} pts` +
            (best.timeMs ? `  ·  ${formatTime(best.timeMs)}` : ''),
          {
            fontFamily: GAME.MONO,
            fontSize: '12px',
            color: UI.dim,
          },
        )
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay);
    }

    if (complete && next) {
      new Button(this, cx - 140, 434, `▶ Next: ${next.name}`, {
        width: 260,
        primary: true,
        onClick: () => this.startNext(next.id),
      });
      new Button(this, cx + 140, 434, '↻ Retry Sector', {
        width: 240,
        onClick: () => this.retry(),
      });
    } else {
      new Button(this, cx - 140, 434, complete ? '▤ Sector Select' : '↻ Try Again', {
        width: 250,
        primary: !complete,
        onClick: () => (complete ? this.toSelect() : this.retry()),
      });
      new Button(this, cx + 140, 434, '▤ Sector Select', {
        width: 240,
        onClick: () => this.toSelect(),
      });
    }

    this.add
      .text(
        cx,
        GAME.HEIGHT - 24,
        complete && next
          ? 'ENTER next sector   ·   R retry   ·   ESC sector select'
          : 'ENTER / ESC sector select   ·   R retry',
        { fontFamily: GAME.MONO, fontSize: '12px', color: UI.dim },
      )
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.input.keyboard?.on('keydown-ENTER', () => {
      if (complete && next) this.startNext(next.id);
      else this.toSelect();
    });
    this.input.keyboard?.on('keydown-ESC', () => this.toSelect());
    this.input.keyboard?.on('keydown-R', () => this.retry());
  }

  private startNext(levelId: string): void {
    gameState.enterLevel(levelId);
    this.scene.start(SCENES.GAME, { levelId });
  }

  private retry(): void {
    gameState.startRun(this.result.levelId);
    this.scene.start(SCENES.GAME, { levelId: this.result.levelId });
  }

  private toSelect(): void {
    bus.emit('toast', { text: '' });
    gameState.reset();
    this.scene.start(SCENES.LEVEL_SELECT);
  }

  /** Dramatic rank stamp beside the stats with shockwave ring. */
  private showRank(rank: NonNullable<RunResult['rank']>): void {
    const colors = { S: UI.amber, A: UI.cyan, B: UI.lime, C: UI.dim };
    const colorNums = { S: 0xffb347, A: UI.cyanNum, B: 0xb6ff5c, C: 0x8ea3c8 };
    const x = GAME.WIDTH / 2 + 195;
    const y = 258;

    const ring = this.add
      .circle(x, y, 56, colorNums[rank], 0.08)
      .setStrokeStyle(2, colorNums[rank], 0.7)
      .setDepth(DEPTH.overlay)
      .setScale(0.3)
      .setAlpha(0);

    this.add
      .text(x, y - 68, 'SECTOR RANK', { fontFamily: GAME.MONO, fontSize: '12px', color: UI.dim })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    const letter = this.add
      .text(x, y, rank, {
        fontFamily: GAME.FONT,
        fontSize: '96px',
        fontStyle: 'bold',
        color: colors[rank],
      })
      .setOrigin(0.5)
      .setShadow(0, 0, colors[rank], 22, false, true)
      .setDepth(DEPTH.overlay)
      .setScale(2.4)
      .setAlpha(0);

    this.tweens.add({
      targets: letter,
      scale: 1,
      alpha: 1,
      delay: 320,
      duration: 260,
      ease: 'Back.easeOut',
      onStart: () => sfx.play(rank === 'S' ? 'goal' : 'stomp'),
      onComplete: () => {
        this.cameras.main.shake(90, 0.004);
        this.tweens.add({
          targets: ring,
          scale: { from: 0.7, to: 1.35 },
          alpha: { from: 0.9, to: 0 },
          duration: 460,
          ease: 'Quad.easeOut',
        });
      },
    });
  }
}
