import Phaser from 'phaser';
import { DEPTH, GAME, SCENES, UI } from '@/config/game';
import { sfx } from '@/core/sfx';
import { resolveTheme } from '@/config/theme';
import { createBackground } from '@/core/background';
import { WORLDS, glitchSource, setGlitchRoom } from '@/levels/worlds';
import { generateRoom, GLITCH_ID } from '@/ai/glitchRoom';
import { save } from '@/systems/SaveManager';
import { gameState } from '@/systems/GameState';
import { formatTime, gridPositions } from '@/utils/format';
import { levelStats } from '@/utils/levelStats';
import { Button } from '@/ui/Button';
import type { LevelDef } from '@/types';

const CARD_W = 166;
const CARD_H = 132;
const CARD_GAP = 14;
const CARDS_PER_ROW = 5;

const FEATURED_W = 400;
const FEATURED_H = 112;

const VIEW_TOP = 104;
const VIEW_BOTTOM = 496;

interface Card {
  level: LevelDef;
  container: Phaser.GameObjects.Container;
  frame: Phaser.GameObjects.Rectangle;
  glow: Phaser.GameObjects.Rectangle;
  accentColor: number;
  locked: boolean;
  x: number;
  y: number;
  height: number;
}

const RANK_COLORS = {
  S: '#ffb347',
  A: '#5cf2ff',
  B: '#b6ff5c',
  C: '#8ea3c8',
} as const;

/**
 * Animated Cyber Sector Terminal.
 * Fits Sector 01 (5 cards in a balanced row) + Sector ∅ (featured Glitch Room card)
 * cleanly on screen, with masked wheel scrolling if additional worlds are added.
 */
export class LevelSelectScene extends Phaser.Scene {
  private cards: Card[] = [];
  private selected = 0;
  private listContainer!: Phaser.GameObjects.Container;
  private scrollY = 0;
  private maxScroll = 0;

  constructor() {
    super(SCENES.LEVEL_SELECT);
  }

  create(): void {
    sfx.stopMusic();
    this.cards = [];
    this.selected = 0;
    this.scrollY = 0;
    this.maxScroll = 0;

    const theme = resolveTheme('grid');
    createBackground(this, theme, GAME.WIDTH, { cyberGrid: true });
    this.cameras.main.fadeIn(180, 7, 10, 28);

    this.add
      .text(GAME.WIDTH / 2, 42, 'SELECT SECTOR', {
        fontFamily: GAME.FONT,
        fontSize: '38px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setShadow(0, 0, UI.cyan, 16, false, true)
      .setDepth(DEPTH.overlay + 2);

    const unlockedCount = WORLDS.flatMap((w) => w.levels).filter((l) =>
      save.isUnlocked(l.id),
    ).length;
    const totalCount = WORLDS.flatMap((w) => w.levels).length;

    this.add
      .text(
        GAME.WIDTH / 2,
        78,
        `Restore a sector to unlock the next one   ·   ${unlockedCount}/${totalCount} ONLINE`,
        {
          fontFamily: GAME.FONT,
          fontSize: '14px',
          color: UI.dim,
        },
      )
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay + 2);

    new Button(this, 88, 44, '← BACK', {
      width: 112,
      height: 34,
      fontSize: '13px',
      onClick: () => this.scene.start(SCENES.TITLE),
    }).setDepth(DEPTH.overlay + 2);

    new Button(this, GAME.WIDTH - 188, 44, '⚡ UNLOCK ALL [U]', {
      width: 158,
      height: 34,
      accent: 0xffb347,
      fontSize: '12px',
      onClick: () => this.unlockAllSectors(),
    }).setDepth(DEPTH.overlay + 2);

    new Button(this, GAME.WIDTH - 54, 44, '🎲 [G]', {
      width: 80,
      height: 34,
      accent: UI.magentaNum,
      fontSize: '12px',
      onClick: () => this.rerollGlitch(),
    }).setDepth(DEPTH.overlay + 2);

    // Scrollable masked container for all world sections and cards.
    this.listContainer = this.add.container(0, 0).setDepth(DEPTH.overlay);
    const maskShape = this.make.graphics({ x: 0, y: 0 });
    maskShape.fillStyle(0xffffff);
    maskShape.fillRect(0, VIEW_TOP, GAME.WIDTH, VIEW_BOTTOM - VIEW_TOP);
    this.listContainer.setMask(maskShape.createGeometryMask());
    this.events.once('shutdown', () => maskShape.destroy());

    let top = VIEW_TOP + 18;
    for (const world of WORLDS) {
      const worldTitle = this.add
        .text(GAME.WIDTH / 2, top, world.name, {
          fontFamily: GAME.MONO,
          fontSize: '13px',
          color: world.id === 2 ? UI.magenta : UI.amber,
        })
        .setOrigin(0.5);
      this.listContainer.add(worldTitle);

      const isFeaturedSingle = world.id === 2 && world.levels.length === 1;
      if (isFeaturedSingle) {
        const level = world.levels[0];
        const cardY = top + 20 + FEATURED_H / 2;
        this.createCard(level, GAME.WIDTH / 2, cardY, this.cards.length, FEATURED_W, FEATURED_H);
        top += 20 + FEATURED_H + 22;
      } else {
        const cols = Math.min(CARDS_PER_ROW, Math.max(1, world.levels.length));
        const cells = gridPositions(
          world.levels.length,
          cols,
          CARD_W,
          CARD_H,
          CARD_GAP,
          GAME.WIDTH / 2,
          top + 18,
        );
        world.levels.forEach((level, index) => {
          const cell = cells[index];
          if (cell) this.createCard(level, cell.x, cell.y, this.cards.length, CARD_W, CARD_H);
        });
        const rows = Math.ceil(world.levels.length / cols);
        top += 18 + rows * (CARD_H + CARD_GAP) + 22;
      }
    }

    this.maxScroll = Math.max(0, top - VIEW_BOTTOM);

    this.add
      .text(
        GAME.WIDTH / 2,
        GAME.HEIGHT - 22,
        'ARROWS select   ·   ENTER play   ·   1-6 quick play   ·   U unlock all   ·   G new glitch room   ·   ESC back',
        { fontFamily: GAME.MONO, fontSize: '12px', color: UI.text },
      )
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay + 2);

    this.select(0);

    this.input.on(
      'wheel',
      (
        _pointer: Phaser.Input.Pointer,
        _over: Phaser.GameObjects.GameObject[],
        _dx: number,
        dy: number,
      ) => {
        if (this.maxScroll <= 0) return;
        this.setScroll(this.scrollY + dy * 0.45);
      },
    );

    this.input.keyboard?.on('keydown-LEFT', () => this.moveHorizontal(-1));
    this.input.keyboard?.on('keydown-RIGHT', () => this.moveHorizontal(1));
    this.input.keyboard?.on('keydown-UP', () => this.moveVertical(-1));
    this.input.keyboard?.on('keydown-DOWN', () => this.moveVertical(1));
    this.input.keyboard?.on('keydown-ENTER', () => this.startSelected());
    this.input.keyboard?.on('keydown-SPACE', () => this.startSelected());
    this.input.keyboard?.on('keydown-U', () => this.unlockAllSectors());
    this.input.keyboard?.on('keydown-ESC', () => this.scene.start(SCENES.TITLE));
    this.input.keyboard?.on('keydown-G', () => this.rerollGlitch());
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

  private setScroll(nextY: number): void {
    this.scrollY = Phaser.Math.Clamp(nextY, 0, this.maxScroll);
    this.listContainer.setY(-this.scrollY);
  }

  private ensureSelectedVisible(): void {
    if (this.maxScroll <= 0) return;
    const card = this.cards[this.selected];
    if (!card) return;
    const topEdge = card.y - card.height / 2 - 24;
    const botEdge = card.y + card.height / 2 + 14;
    if (topEdge - this.scrollY < VIEW_TOP) {
      this.setScroll(topEdge - VIEW_TOP);
    } else if (botEdge - this.scrollY > VIEW_BOTTOM) {
      this.setScroll(botEdge - VIEW_BOTTOM);
    }
  }

  private unlockAllSectors(): void {
    save.unlockAll(WORLDS.flatMap((w) => w.levels.map((l) => l.id)));
    sfx.play('checkpoint');
    this.scene.restart();
  }

  private rerollGlitch(): void {
    setGlitchRoom(generateRoom(Math.floor(Math.random() * 1e9)), 'seed');
    sfx.play('phase');
    this.scene.restart();
  }

  private createCard(
    level: LevelDef,
    x: number,
    y: number,
    cardIndex: number,
    width: number,
    height: number,
  ): void {
    const unlocked = save.isUnlocked(level.id);
    const theme = resolveTheme(level.theme);
    const accentColor = level.id === GLITCH_ID ? UI.magentaNum : theme.accent;

    const glow = this.add.rectangle(0, 0, width + 10, height + 10, accentColor, 0).setOrigin(0.5);

    const frame = this.add
      .rectangle(0, 0, width, height, unlocked ? UI.panel : 0x090d1b, 0.93)
      .setOrigin(0.5);
    frame.setStrokeStyle(2, unlocked ? 0x3b4b75 : 0x28324d, 0.85);

    const bar = this.add
      .rectangle(0, -height / 2 + 3, width - 4, 4, unlocked ? accentColor : 0x334155, 0.9)
      .setOrigin(0.5);

    const idLabel =
      level.id === GLITCH_ID
        ? `${level.id} · ${glitchSource === 'ai' ? 'AI' : 'SEED'}`
        : `SECTOR ${level.id}`;

    const number = this.add
      .text(-width / 2 + 10, -height / 2 + 13, idLabel, {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: unlocked ? UI.dim : '#505b78',
      })
      .setOrigin(0, 0);

    const best = save.bestFor(level.id);
    const rankPill = best?.rank
      ? this.add
          .text(width / 2 - 10, -height / 2 + 11, `${best.rank}`, {
            fontFamily: GAME.MONO,
            fontSize: '11px',
            fontStyle: 'bold',
            color: RANK_COLORS[best.rank],
            backgroundColor: '#070a1c',
            padding: { x: 5, y: 2 },
          })
          .setOrigin(1, 0)
      : null;

    const name = this.add
      .text(0, -10, level.name, {
        fontFamily: GAME.FONT,
        fontSize: width > 250 ? '20px' : '16px',
        fontStyle: 'bold',
        color: unlocked ? '#ffffff' : '#5d6b8c',
        align: 'center',
        wordWrap: { width: width - 18 },
      })
      .setOrigin(0.5);

    const totalShards = levelStats(level).shards;
    const bestText = best
      ? `${best.coins}/${totalShards} shards · ${best.score} pts` +
        (best.timeMs ? `\nbest ${formatTime(best.timeMs)}` : '')
      : unlocked
        ? level.id === GLITCH_ID
          ? `${totalShards} shards · daily seed · G reroll`
          : `${totalShards} shards · ready`
        : 'locked';

    const stats = this.add
      .text(0, 22, bestText, {
        fontFamily: GAME.MONO,
        fontSize: '10.5px',
        color: best ? UI.text : UI.dim,
        align: 'center',
      })
      .setOrigin(0.5);

    const badge = this.add
      .text(0, height / 2 - 14, unlocked ? '▶ PLAY' : '🔒 LOCKED', {
        fontFamily: GAME.MONO,
        fontSize: '11.5px',
        fontStyle: 'bold',
        color: unlocked ? `#${accentColor.toString(16).padStart(6, '0')}` : UI.danger,
      })
      .setOrigin(0.5);

    const children: Phaser.GameObjects.GameObject[] = [
      glow,
      frame,
      bar,
      number,
      name,
      stats,
      badge,
    ];
    if (rankPill) children.push(rankPill);

    const container = this.add.container(x, y + 14, children).setAlpha(0);
    container.setSize(width, height);
    container.setInteractive({ useHandCursor: true });
    this.listContainer.add(container);

    this.tweens.add({
      targets: container,
      y,
      alpha: 1,
      delay: cardIndex * 35,
      duration: 220,
      ease: 'Back.easeOut',
    });

    container.on('pointerover', () => this.select(cardIndex));
    container.on('pointerdown', () => {
      this.select(cardIndex);
      this.startSelected();
    });

    this.cards.push({
      level,
      container,
      frame,
      glow,
      accentColor,
      locked: !unlocked,
      x,
      y,
      height,
    });
  }

  private select(index: number): void {
    if (this.cards.length === 0) return;
    this.selected = (index + this.cards.length) % this.cards.length;
    this.cards.forEach((card, i) => {
      const active = i === this.selected;
      card.frame.setStrokeStyle(
        active ? 2.5 : 2,
        active ? card.accentColor : card.locked ? 0x28324d : 0x3b4b75,
        active ? 1 : 0.85,
      );
      card.frame.setFillStyle(active ? UI.panelLight : card.locked ? 0x090d1b : UI.panel, 0.95);

      this.tweens.killTweensOf(card.glow);
      this.tweens.add({
        targets: card.glow,
        alpha: active ? 0.22 : 0,
        duration: 140,
      });

      this.tweens.killTweensOf(card.container);
      this.tweens.add({
        targets: card.container,
        scale: active ? 1.05 : 1,
        alpha: 1,
        duration: 130,
        ease: 'Quad.easeOut',
      });
    });
    this.ensureSelectedVisible();
  }

  private moveHorizontal(delta: number): void {
    this.select(this.selected + delta);
    sfx.play('select');
  }

  private moveVertical(dir: -1 | 1): void {
    const cur = this.cards[this.selected];
    if (!cur) return;

    const candidates = this.cards
      .map((card, index) => ({ card, index }))
      .filter(({ card }) => (dir > 0 ? card.y > cur.y + 20 : card.y < cur.y - 20));
    if (candidates.length === 0) return;

    // Nearest row vertically, then closest horizontally.
    candidates.sort((a, b) => {
      const dyA = Math.abs(a.card.y - cur.y);
      const dyB = Math.abs(b.card.y - cur.y);
      if (Math.abs(dyA - dyB) > 20) return dyA - dyB;
      return Math.abs(a.card.x - cur.x) - Math.abs(b.card.x - cur.x);
    });

    this.select(candidates[0].index);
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
    gameState.startRun(card.level.id);
    this.scene.start(SCENES.GAME, { levelId: card.level.id });
  }
}
