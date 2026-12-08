import Phaser from 'phaser';
import { GAME, SCENES, UI } from '@/config/game';
import { sfx } from '@/core/sfx';
import { resolveTheme } from '@/config/theme';
import { createBackground } from '@/core/background';
import { WORLDS, glitchDaily, glitchSource, setGlitchRoom } from '@/levels/worlds';
import { dailySeed, generateRoom, GLITCH_ID } from '@/ai/glitchRoom';
import { currentStreak, profile } from '@/systems/progression';
import { glitchIn, glitchOut } from '@/ui/transition';
import { save } from '@/systems/SaveManager';
import { gameState } from '@/systems/GameState';
import { formatTime, gridPositions } from '@/utils/format';
import { levelStats } from '@/utils/levelStats';
import type { LevelDef } from '@/types';

const CARD_W = 142;
const CARD_H = 124;
const CARD_GAP = 12;
const CARDS_PER_ROW = 6;

interface Card {
  level: LevelDef;
  container: Phaser.GameObjects.Container;
  frame: Phaser.GameObjects.Rectangle;
  locked: boolean;
}

/**
 * Level select. Shows every level in the world, greys out locked ones, and
 * starts the chosen level. Progression is read from the save file.
 */
export class LevelSelectScene extends Phaser.Scene {
  private cards: Card[] = [];
  private selected = 0;
  private leaving = false;

  constructor() {
    super(SCENES.LEVEL_SELECT);
  }

  create(data?: { selected?: number }): void {
    sfx.startMusic('calm');
    // Scene instances are reused: `scene.restart()` (the U / G shortcuts) must
    // not keep the destroyed cards from the previous run.
    this.cards = [];
    this.selected = 0;
    this.leaving = false;
    glitchIn(this);

    const theme = resolveTheme('grid');
    createBackground(this, theme, GAME.WIDTH);

    this.add
      .text(GAME.WIDTH / 2, 62, 'SELECT SECTOR', {
        fontFamily: GAME.FONT,
        fontSize: '42px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setShadow(0, 0, UI.cyan, 14, false, true);

    this.add
      .text(
        GAME.WIDTH / 2,
        104,
        save.judgeUnlocked
          ? 'Judge mode: every sector unlocked  ·  press U again to relock'
          : 'Restore a sector to unlock the next one',
        {
          fontFamily: GAME.FONT,
          fontSize: '16px',
          color: save.judgeUnlocked ? UI.amber : UI.dim,
        },
      )
      .setOrigin(0.5);

    // Worlds stack vertically; each world wraps its cards into rows, so any
    // number of levels fits on screen.
    let top = 146;
    for (const world of WORLDS) {
      this.add
        .text(GAME.WIDTH / 2, top, world.name, {
          fontFamily: GAME.MONO,
          fontSize: '14px',
          color: UI.amber,
        })
        .setOrigin(0.5);

      const cells = gridPositions(
        world.levels.length,
        CARDS_PER_ROW,
        CARD_W,
        CARD_H,
        CARD_GAP,
        GAME.WIDTH / 2,
        top + 18,
      );
      world.levels.forEach((level, index) => {
        const cell = cells[index];
        if (cell) this.createCard(level, cell.x, cell.y);
      });
      const rows = Math.ceil(world.levels.length / CARDS_PER_ROW);
      top += 18 + rows * (CARD_H + CARD_GAP) + 16;
    }

    this.add
      .text(
        GAME.WIDTH / 2,
        GAME.HEIGHT - 34,
        'ARROWS select    ENTER play    1-9 quick play    U unlock/relock    ESC back\n' +
          'G practice glitch room    D daily room    B archive (badges · skins)    O settings',
        {
          fontFamily: GAME.MONO,
          fontSize: '13px',
          color: UI.text,
          align: 'center',
          lineSpacing: 6,
        },
      )
      .setOrigin(0.5);

    const badges = profile.badges.size;
    const streak = currentStreak(profile.daily, dailySeed());
    this.add
      .text(
        GAME.WIDTH - 24,
        24,
        `◆ ${badges} badges${streak > 0 ? `   ·   daily streak ${streak}` : ''}`,
        {
          fontFamily: GAME.MONO,
          fontSize: '13px',
          color: UI.amber,
        },
      )
      .setOrigin(1, 0.5);

    // U and G rebuild the screen; keep the card the player had highlighted.
    this.select(data?.selected ?? 0);

    this.input.keyboard?.on('keydown-LEFT', () => this.move(-1));
    this.input.keyboard?.on('keydown-RIGHT', () => this.move(1));
    this.input.keyboard?.on('keydown-UP', () => this.moveRow(-1));
    this.input.keyboard?.on('keydown-DOWN', () => this.moveRow(1));
    this.input.keyboard?.on('keydown-ENTER', () => this.startSelected());
    this.input.keyboard?.on('keydown-SPACE', () => this.startSelected());
    this.input.keyboard?.on('keydown-U', () => {
      // Judge shortcut: unlock everything, or lock unplayed levels again.
      save.toggleJudgeUnlock(WORLDS.flatMap((w) => w.levels.map((l) => l.id)));
      this.scene.restart({ selected: this.selected });
    });
    this.input.keyboard?.on('keydown-ESC', () => this.go(() => this.scene.start(SCENES.TITLE)));
    this.input.keyboard?.on('keydown-G', () => {
      // Reroll the Glitch Room from a fresh random seed (offline generator).
      setGlitchRoom(generateRoom(Math.floor(Math.random() * 1e9)), 'seed', false);
      sfx.play('phase');
      this.scene.restart({ selected: this.selected });
    });
    this.input.keyboard?.on('keydown-D', () => {
      // Back to today's Daily Run (the room that counts for the streak).
      if (glitchDaily()) return;
      setGlitchRoom(generateRoom(dailySeed()), 'seed', true);
      sfx.play('phase');
      this.scene.restart({ selected: this.selected });
    });
    this.input.keyboard?.on('keydown-B', () => this.overlay(SCENES.ARCHIVE));
    this.input.keyboard?.on('keydown-O', () => this.overlay(SCENES.SETTINGS));
    this.input.keyboard?.on('keydown', (event: KeyboardEvent) => {
      const match = /^Digit([1-9])$/.exec(event.code);
      if (!match) return;
      const index = Number(match[1]) - 1;
      if (index < this.cards.length) {
        this.select(index);
        this.startSelected();
      }
    });
  }

  private createCard(level: LevelDef, x: number, y: number): void {
    const unlocked = save.isUnlocked(level.id);
    const width = CARD_W;
    const height = CARD_H;

    const frame = this.add.rectangle(0, 0, width, height, UI.panel, 0.92).setOrigin(0.5);
    frame.setStrokeStyle(2, 0x44527c, 0.8);

    const number = this.add
      .text(
        0,
        -height / 2 + 8,
        level.id === GLITCH_ID
          ? `${level.id} · ${glitchDaily() ? (glitchSource === 'ai' ? 'AI DAILY' : 'DAILY') : 'practice'}`
          : level.id,
        {
          fontFamily: GAME.MONO,
          fontSize: '13px',
          color: UI.dim,
        },
      )
      .setOrigin(0.5, 0);

    const name = this.add
      .text(0, -14, level.name, {
        fontFamily: GAME.FONT,
        fontSize: '19px',
        color: unlocked ? '#ffffff' : '#5d6b8c',
        align: 'center',
        wordWrap: { width: width - 30 },
      })
      .setOrigin(0.5);

    const best = save.bestFor(level.id);
    let bestText = best
      ? `${best.coins}/${levelStats(level).shards} ◆ ${best.score}` +
        (best.timeMs ? `\n${formatTime(best.timeMs)}` : '') +
        (best.rank ? `  ${best.rank}` : '')
      : 'not played yet';
    if (level.id === GLITCH_ID && glitchDaily()) {
      const daily = profile.daily;
      const today = dailySeed();
      const top = daily.boardDay === today ? daily.board[0] : undefined;
      bestText = `streak ${currentStreak(daily, today)}\n${top ? `today ${formatTime(top)}` : 'not cleared today'}`;
    }
    const stats = this.add
      .text(0, 22, bestText, {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: UI.dim,
        align: 'center',
      })
      .setOrigin(0.5);

    const badge = this.add
      .text(0, height / 2 - 16, unlocked ? 'PLAY' : 'LOCKED', {
        fontFamily: GAME.FONT,
        fontSize: '14px',
        fontStyle: 'bold',
        color: unlocked ? UI.cyan : UI.danger,
      })
      .setOrigin(0.5);

    const container = this.add.container(x, y, [frame, number, name, stats, badge]);
    container.setSize(width, height);
    container.setInteractive({ useHandCursor: true });

    const cardIndex = this.cards.length;
    container.on('pointerover', () => this.select(cardIndex));
    container.on('pointerdown', () => {
      this.select(cardIndex);
      this.startSelected();
    });

    this.cards.push({ level, container, frame, locked: !unlocked });
  }

  private select(index: number): void {
    if (this.cards.length === 0) return;
    this.selected = (index + this.cards.length) % this.cards.length;
    this.cards.forEach((card, i) => {
      const active = i === this.selected;
      card.frame.setStrokeStyle(active ? 3 : 2, active ? UI.cyanNum : 0x44527c, active ? 1 : 0.8);
      card.frame.setFillStyle(active ? UI.panelLight : UI.panel, 0.94);
      card.container.setScale(active ? 1.04 : 1);
    });
  }

  /** Left/right: step through every card, wrapping around. */
  private move(delta: number): void {
    this.select(this.selected + delta);
    sfx.play('select');
  }

  /**
   * Up/down: jump to the nearest card on the row above/below, by on-screen
   * position. Rows belong to different worlds and can hold different numbers
   * of cards (World 1 has five, the Glitch Room one), so index arithmetic
   * would miss. Stops at the first/last row.
   */
  private moveRow(direction: 1 | -1): void {
    const current = this.cards[this.selected];
    if (!current) return;
    const { x, y } = current.container;
    let best = -1;
    let bestRowGap = Infinity;
    let bestDx = Infinity;
    this.cards.forEach((card, i) => {
      const rowGap = (card.container.y - y) * direction;
      if (rowGap <= 1) return;
      const dx = Math.abs(card.container.x - x);
      if (rowGap < bestRowGap - 1 || (Math.abs(rowGap - bestRowGap) <= 1 && dx < bestDx)) {
        best = i;
        bestRowGap = rowGap;
        bestDx = dx;
      }
    });
    if (best < 0) return;
    this.select(best);
    sfx.play('select');
  }

  private startSelected(): void {
    const card = this.cards[this.selected];
    if (!card) return;

    if (card.locked) {
      this.cameras.main.shake(120, 0.004);
      sfx.play('deny');
      return;
    }

    sfx.play('confirm');
    this.go(() => {
      gameState.startRun(card.level.id);
      this.scene.start(SCENES.GAME, { levelId: card.level.id });
    });
  }

  private go(action: () => void): void {
    if (this.leaving) return;
    this.leaving = true;
    glitchOut(this, action);
  }

  /** Open an overlay scene (archive, settings) on top of this one. */
  private overlay(key: string): void {
    if (this.leaving) return;
    sfx.play('confirm');
    this.scene.launch(key, { returnTo: SCENES.LEVEL_SELECT });
    this.scene.pause();
  }
}
