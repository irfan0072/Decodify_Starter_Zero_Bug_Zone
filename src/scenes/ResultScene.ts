import Phaser from 'phaser';
import { DEPTH, GAME, SCENES, UI } from '@/config/game';
import { bus } from '@/core/EventBus';
import { getLevel, nextLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { save } from '@/systems/SaveManager';
import { Button } from '@/ui/Button';
import { formatTime } from '@/utils/format';
import { sfx } from '@/core/sfx';
import type { RunResult } from '@/types';
import { keeperTalk } from '@/ai/keeperTalk';
import { formatDelta } from '@/systems/GhostRecorder';
import { BADGES } from '@/systems/progression';
import { glitchIn, glitchOut } from '@/ui/transition';

/** The finale: clearing it plays the epilogue. */
const FINAL_SECTOR = '1-6';

/** End-of-level / game-over screen. */
export class ResultScene extends Phaser.Scene {
  private result!: RunResult;
  private leaving = false;

  constructor() {
    super(SCENES.RESULT);
  }

  create(data: RunResult): void {
    sfx.stopMusic();
    this.result = data;
    this.leaving = false;
    glitchIn(this);
    const complete = data.outcome === 'complete';
    const level = getLevel(data.levelId);
    const next = nextLevel(data.levelId);
    const best = save.bestFor(data.levelId);

    this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, complete ? 0x061a22 : 0x1e0714, 0.96)
      .setOrigin(0)
      .setDepth(DEPTH.background);

    this.add
      .text(GAME.WIDTH / 2, 84, complete ? 'SECTOR RESTORED' : 'SIGNAL LOST', {
        fontFamily: GAME.FONT,
        fontSize: '52px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setShadow(0, 0, complete ? UI.cyan : UI.magenta, 16, false, true)
      .setDepth(DEPTH.overlay);

    this.add
      .text(GAME.WIDTH / 2, 132, level?.name ?? data.levelId, {
        fontFamily: GAME.FONT,
        fontSize: '20px',
        color: complete ? UI.cyan : UI.magenta,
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
          row('Score', `${data.score}`),
          row('Lives remaining', `${data.lives}`),
        ]
      : [
          row('Time', `${formatTime(data.timeMs)}`),
          row('Shards', `${data.levelCoins} / ${data.shardsTotal}`),
          row('Score', `${data.score}`),
        ];

    this.add
      .text(GAME.WIDTH / 2, 190, lines.join('\n'), {
        fontFamily: GAME.MONO,
        fontSize: '17px',
        color: UI.text,
        align: 'left',
        lineSpacing: 6,
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.overlay);

    if (complete && data.rank) this.showRank(data.rank);
    this.showDebrief(data, level?.name ?? data.levelId);
    if (complete) this.showExtras(data);

    if (complete && best) {
      this.add
        .text(
          GAME.WIDTH / 2,
          362,
          `best on this level   ${best.coins} shards  ·  ${best.score} pts` +
            (best.timeMs ? `  ·  ${formatTime(best.timeMs)}` : ''),
          {
            fontFamily: GAME.MONO,
            fontSize: '13px',
            color: UI.dim,
          },
        )
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay);
    }

    const finale = complete && data.levelId === FINAL_SECTOR;
    if (finale) {
      new Button(this, GAME.WIDTH / 2, 404, 'Epilogue', {
        primary: true,
        onClick: () => this.go(() => this.scene.start(SCENES.ENDING)),
      });
      new Button(this, GAME.WIDTH / 2, 462, 'Retry this level', { onClick: () => this.retry() });
    } else if (complete && next) {
      new Button(this, GAME.WIDTH / 2, 404, `Next: ${next.name}`, {
        primary: true,
        onClick: () => this.startNext(next.id),
      });
      new Button(this, GAME.WIDTH / 2, 462, 'Retry this level', { onClick: () => this.retry() });
    } else {
      new Button(this, GAME.WIDTH / 2, 404, complete ? 'Back to level select' : 'Try again', {
        primary: !complete,
        onClick: () => (complete ? this.toSelect() : this.retry()),
      });
      new Button(this, GAME.WIDTH / 2, 462, 'Level select', { onClick: () => this.toSelect() });
    }

    this.add
      .text(
        GAME.WIDTH / 2,
        GAME.HEIGHT - 26,
        finale
          ? 'ENTER  epilogue      R  retry      ESC  level select'
          : complete && next
            ? 'ENTER  next      R  retry      ESC  level select'
            : 'ENTER / ESC  level select      R  retry',
        { fontFamily: GAME.MONO, fontSize: '12px', color: UI.dim },
      )
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.input.keyboard?.on('keydown-ENTER', () => {
      if (finale) this.go(() => this.scene.start(SCENES.ENDING));
      else if (complete && next) this.startNext(next.id);
      else this.toSelect();
    });
    this.input.keyboard?.on('keydown-ESC', () => this.toSelect());
    this.input.keyboard?.on('keydown-R', () => this.retry());
  }

  private go(action: () => void): void {
    if (this.leaving) return;
    this.leaving = true;
    glitchOut(this, action);
  }

  private startNext(levelId: string): void {
    this.go(() => {
      gameState.enterLevel(levelId);
      this.scene.start(SCENES.GAME, { levelId });
    });
  }

  private retry(): void {
    this.go(() => {
      gameState.startRun(this.result.levelId);
      this.scene.start(SCENES.GAME, { levelId: this.result.levelId });
    });
  }

  private toSelect(): void {
    this.go(() => {
      bus.emit('toast', { text: '' });
      gameState.reset();
      this.scene.start(SCENES.LEVEL_SELECT);
    });
  }

  /** GL1TCH's one-line debrief (offline template; AI rewrite if configured). */
  private showDebrief(data: RunResult, levelName: string): void {
    const line = this.add
      .text(GAME.WIDTH / 2, 160, '', {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: UI.magenta,
        align: 'center',
        wordWrap: { width: 760 },
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);
    const debrief = keeperTalk.debrief(
      {
        levelName,
        complete: data.outcome === 'complete',
        deaths: data.deaths,
        rank: data.rank,
        timeMs: data.timeMs,
        vsBestMs: data.vsBestMs ?? null,
        assisted: Boolean(data.assisted),
      },
      (text) => {
        if (line.active) line.setText(`GL1TCH·AI  ›  ${text}`);
      },
    );
    line.setText(`GL1TCH${debrief.source === 'ai' ? '·AI' : ''}  ›  ${debrief.text}`);
  }

  /** Records, echo, daily place and badges, in a column on the left. */
  private showExtras(data: RunResult): void {
    const items: Array<[string, string]> = [];
    if (data.assisted) items.push(['ASSIST RUN', UI.amber]);
    if (data.vsBestMs !== null && data.vsBestMs !== undefined) {
      items.push([
        data.vsBestMs < 0
          ? `NEW RECORD ${formatDelta(data.vsBestMs)}`
          : `best ${formatDelta(data.vsBestMs)}`,
        data.vsBestMs < 0 ? UI.lime : UI.dim,
      ]);
    }
    if (data.newEcho) items.push(['◈ ECHO SAVED', UI.cyan]);
    if (data.dailyPlace) items.push([`DAILY  #${data.dailyPlace} today`, UI.amber]);
    for (const id of data.badges ?? []) {
      const badge = BADGES.find((b) => b.id === id);
      if (badge) items.push([`◆ ${badge.name}`, UI.amber]);
    }
    items.slice(0, 7).forEach(([text, color], i) => {
      const t = this.add
        .text(150, 206 + i * 24, text, {
          fontFamily: GAME.MONO,
          fontSize: '14px',
          color,
          fontStyle: 'bold',
        })
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay)
        .setAlpha(0);
      this.tweens.add({
        targets: t,
        alpha: 1,
        x: { from: 120, to: 150 },
        delay: 500 + i * 140,
        duration: 220,
      });
      if (text.startsWith('◆')) this.time.delayedCall(500 + i * 140, () => sfx.play('badge'));
    });
  }

  /** Big stamped rank letter beside the stats. */
  private showRank(rank: NonNullable<RunResult['rank']>): void {
    const colors = { S: UI.amber, A: UI.cyan, B: UI.lime, C: UI.dim };
    const x = GAME.WIDTH / 2 + 250;
    const y = 258;
    this.add
      .text(x, y - 62, 'RANK', { fontFamily: GAME.MONO, fontSize: '13px', color: UI.dim })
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
      .setShadow(0, 0, colors[rank], 18, false, true)
      .setDepth(DEPTH.overlay)
      .setScale(2.4)
      .setAlpha(0);
    this.tweens.add({
      targets: letter,
      scale: 1,
      alpha: 1,
      delay: 380,
      duration: 260,
      ease: 'Back.easeOut',
      onStart: () => sfx.play(rank === 'S' ? 'goal' : 'stomp'),
      onComplete: () => this.cameras.main.shake(90, 0.004),
    });
  }
}
