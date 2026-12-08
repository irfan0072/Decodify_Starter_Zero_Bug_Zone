import Phaser from 'phaser';
import { DEPTH, GAME, HUD_BAR_HEIGHT, SCENES, UI } from '@/config/game';
import { bus } from '@/core/EventBus';
import { TEX } from '@/core/textures';
import { sfx } from '@/core/sfx';
import { getLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { settings } from '@/systems/settings';
import { TouchControls } from '@/ui/TouchControls';
import { formatTime } from '@/utils/format';
import { levelStats } from '@/utils/levelStats';
import type { GameScene } from '@/scenes/GameScene';

/** Solid backing for the DASH / PHASE chips, so world effects never show through. */
const CHIP = { backgroundColor: '#070a1c', padding: { x: 6, y: 3 } } as const;

/**
 * Heads-up display, running as a parallel scene above the game.
 *
 * It listens to the event bus rather than reaching into GameScene. That keeps
 * the HUD replaceable: delete this file and the game still runs.
 */
export class HudScene extends Phaser.Scene {
  private coinsText!: Phaser.GameObjects.Text;
  private scoreText!: Phaser.GameObjects.Text;
  private livesText!: Phaser.GameObjects.Text;
  private toast!: Phaser.GameObjects.Text;
  private timerText!: Phaser.GameObjects.Text;
  private deathsText!: Phaser.GameObjects.Text;
  private toastTimer?: Phaser.Time.TimerEvent;
  private dashText!: Phaser.GameObjects.Text;
  private phaseText!: Phaser.GameObjects.Text;
  private touch?: TouchControls;
  private bossBar?: Phaser.GameObjects.Container;
  private bossFill?: Phaser.GameObjects.Rectangle;
  private bossLabel?: Phaser.GameObjects.Text;
  private badgeQueue: string[] = [];
  private badgeShowing = false;
  private unsubscribers: Array<() => void> = [];
  private levelId = '';
  private shardTotal = 0;

  constructor() {
    super(SCENES.HUD);
  }

  create(data: { levelId?: string; intro?: boolean }): void {
    this.levelId = data.levelId ?? gameState.currentLevelId;
    const level = getLevel(this.levelId);
    this.shardTotal = levelStats(level).shards;
    this.bossBar = undefined;
    this.badgeQueue = [];
    this.badgeShowing = false;
    if (data.intro && level) {
      this.time.delayedCall(0, () => this.introBanner(level.id, level.name, level.story));
    }

    this.add
      .rectangle(0, 0, GAME.WIDTH, HUD_BAR_HEIGHT, 0x070a1c, 0.72)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud - 1);

    this.add.image(30, 27, TEX.coin).setScrollFactor(0).setDepth(DEPTH.hud);

    this.coinsText = this.add
      .text(48, 27, '', { fontFamily: GAME.FONT, fontSize: '18px', color: UI.cyan })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    this.scoreText = this.add
      .text(136, 27, '', { fontFamily: GAME.MONO, fontSize: '14px', color: UI.text })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    this.add
      .text(GAME.WIDTH / 2, 6, level?.name ?? '', {
        fontFamily: GAME.FONT,
        fontSize: '17px',
        color: '#ffffff',
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.hud)
      .setShadow(0, 2, '#00000088', 3);

    this.timerText = this.add
      .text(GAME.WIDTH / 2, 31, '', { fontFamily: GAME.MONO, fontSize: '14px', color: UI.amber })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.hud);

    this.deathsText = this.add
      .text(GAME.WIDTH - 150, 27, '', { fontFamily: GAME.MONO, fontSize: '13px', color: UI.dim })
      .setOrigin(1, 0.5)
      .setDepth(DEPTH.hud);

    this.livesText = this.add
      .text(GAME.WIDTH - 62, 27, '', { fontFamily: GAME.FONT, fontSize: '20px', color: UI.magenta })
      .setOrigin(1, 0.5)
      .setDepth(DEPTH.hud);

    this.add
      .text(GAME.WIDTH - 24, 27, '❚❚', {
        fontFamily: GAME.MONO,
        fontSize: '16px',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.pauseGame());

    this.toast = this.add
      .text(GAME.WIDTH / 2, 104, '', {
        fontFamily: GAME.FONT,
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#ffffff',
        backgroundColor: '#070a1cf2',
        padding: { x: 14, y: 8 },
        align: 'center',
        wordWrap: { width: 620 },
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud)
      .setAlpha(0);

    this.dashText = this.add
      .text(20, 64, '', { fontFamily: GAME.MONO, fontSize: '13px', color: UI.cyan, ...CHIP })
      .setDepth(DEPTH.hud)
      .setShadow(0, 1, '#000000', 2);
    this.phaseText = this.add
      .text(124, 64, '', { fontFamily: GAME.MONO, fontSize: '13px', color: UI.cyan, ...CHIP })
      .setDepth(DEPTH.hud)
      .setVisible(false)
      .setShadow(0, 1, '#000000', 2);
    this.showDash(1);
    const game = this.scene.get(SCENES.GAME) as GameScene | null;
    const cipher = game?.level?.cipher;
    if (cipher?.present) this.showPhase(cipher.phase);

    this.refreshStats();

    this.unsubscribers.push(
      bus.on('coins:changed', () => this.refreshStats()),
      bus.on('score:changed', () => this.refreshStats()),
      bus.on('lives:changed', () => this.refreshStats()),
      bus.on('player:died', () => this.refreshStats()),
      bus.on('toast', ({ text, color }) => this.showToast(text, color)),
      bus.on('oracle:hint', ({ text, source }) =>
        this.showToast(`◈ ORACLE${source === 'ai' ? '·AI' : ''}  ${text}`, UI.magenta),
      ),
      bus.on('dash:changed', ({ charges }) => this.showDash(charges)),
      bus.on('phase:changed', ({ phase }) => this.showPhase(phase)),
      bus.on('boss:changed', (b) => this.showBoss(b)),
      bus.on('badge:earned', ({ name }) => this.queueBadge(name)),
    );

    // Assist Mode is always visible, so nobody mistakes an assisted run.
    if (settings.assisted) {
      const parts = [
        settings.value.speed !== 1 ? `${Math.round(settings.value.speed * 100)}% speed` : '',
        settings.value.infiniteDash ? '∞ dash' : '',
        settings.value.invincible ? 'invincible' : '',
      ].filter(Boolean);
      this.add
        .text(GAME.WIDTH - 20, 64, `ASSIST  ${parts.join(' · ')}`, {
          fontFamily: GAME.MONO,
          fontSize: '12px',
          color: UI.amber,
          backgroundColor: '#070a1c',
          padding: { x: 6, y: 3 },
        })
        .setOrigin(1, 0)
        .setDepth(DEPTH.hud);
    }

    // The level hint only on a fresh start; after a respawn the toast belongs to ORACLE.
    if (data.intro && level?.hint) {
      this.time.delayedCall(400, () => this.showToast(level.hint ?? ''));
    }

    // Hide the toast while the pause menu is open, so it never overlaps
    // "SIGNAL PAUSED"; bring it back on resume if it was still showing.
    const gameScene = this.scene.get(SCENES.GAME);
    const hideToast = (): void => {
      this.toast.setVisible(false);
      this.tweens.pauseAll();
      this.time.paused = true;
    };
    const showToast = (): void => {
      this.toast.setVisible(true);
      this.tweens.resumeAll();
      this.time.paused = false;
    };
    gameScene.events.on('pause', hideToast);
    gameScene.events.on('resume', showToast);
    this.unsubscribers.push(() => {
      gameScene.events.off('pause', hideToast);
      gameScene.events.off('resume', showToast);
    });

    if (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches) {
      this.touch = new TouchControls(this);
    }

    this.events.once('shutdown', () => {
      this.unsubscribers.forEach((off) => off());
      this.unsubscribers = [];
      this.touch?.destroy();
      this.touch = undefined;
      this.toastTimer = undefined;
    });
  }

  override update(): void {
    this.timerText.setText(formatTime(gameState.levelTimeMs));
  }

  private refreshStats(): void {
    this.coinsText.setText(`${gameState.levelCoins}/${this.shardTotal}`);
    this.scoreText.setText(`SCORE ${gameState.score}`);
    const filled = '♥'.repeat(gameState.lives);
    const empty = '♡'.repeat(Math.max(0, 3 - gameState.lives));
    this.livesText.setText(filled + empty);
    this.deathsText.setText(gameState.deaths > 0 ? `✖ ${gameState.deaths}` : '');
  }

  private showDash(charges: number): void {
    const ready = charges > 0;
    this.dashText.setText(ready ? 'DASH ▰▰▰' : 'DASH ▱▱▱').setColor(ready ? UI.cyan : UI.dim);
  }

  private showPhase(phase: 'A' | 'B'): void {
    this.phaseText
      .setVisible(true)
      .setText(phase === 'A' ? 'PHASE A ▲' : 'PHASE B ●')
      .setColor(phase === 'A' ? UI.cyan : UI.magenta);
    this.tweens.killTweensOf(this.phaseText);
    this.phaseText.setScale(1.25);
    this.tweens.add({ targets: this.phaseText, scale: 1, duration: 160 });
  }

  private showToast(text: string, color: string = '#ffffff'): void {
    // Cancel the previous toast's pending fade-out, or it would hide this one early.
    this.toastTimer?.remove(false);
    this.toastTimer = undefined;
    this.tweens.killTweensOf(this.toast);
    this.toast.setText(text).setColor(color).setShadow(0, 0, '#000000', 4, false, true).setAlpha(0);
    if (!text) return;

    this.tweens.add({
      targets: this.toast,
      alpha: 1,
      duration: 180,
      onComplete: () => {
        this.toastTimer = this.time.delayedCall(4200, () => {
          this.toastTimer = undefined;
          this.tweens.add({ targets: this.toast, alpha: 0, duration: 400 });
        });
      },
    });
  }

  private pauseGame(): void {
    if (!this.scene.isActive(SCENES.GAME)) return;
    // The game scene decides: it refuses while dying or finishing the level.
    (this.scene.get(SCENES.GAME) as GameScene).requestPause();
  }

  /** Boss health bar along the bottom of the screen. */
  private showBoss(b: {
    name: string;
    hp: number;
    max: number;
    phase: number;
    visible: boolean;
  }): void {
    if (!b.visible) {
      if (this.bossBar) {
        const bar = this.bossBar;
        this.bossBar = undefined;
        this.tweens.add({ targets: bar, alpha: 0, duration: 400, onComplete: () => bar.destroy() });
      }
      return;
    }
    const width = 420;
    if (!this.bossBar) {
      const y = GAME.HEIGHT - 34;
      const back = this.add
        .rectangle(0, 0, width + 8, 18, 0x070a1c, 0.92)
        .setStrokeStyle(2, UI.magentaNum, 0.9);
      this.bossFill = this.add.rectangle(-width / 2, 0, width, 10, UI.magentaNum).setOrigin(0, 0.5);
      this.bossLabel = this.add
        .text(0, -20, '', { fontFamily: GAME.MONO, fontSize: '13px', color: UI.magenta })
        .setOrigin(0.5)
        .setShadow(0, 1, '#000000', 3);
      this.bossBar = this.add
        .container(GAME.WIDTH / 2, y, [back, this.bossFill, this.bossLabel])
        .setDepth(DEPTH.hud)
        .setAlpha(0);
      this.tweens.add({ targets: this.bossBar, alpha: 1, duration: 300 });
    }
    const k = Math.max(0, b.hp / b.max);
    this.bossLabel?.setText(`${b.name}   ·   PHASE ${b.phase + 1}/3`);
    if (this.bossFill) {
      this.tweens.add({
        targets: this.bossFill,
        width: width * k,
        duration: 260,
        ease: 'Quad.easeOut',
      });
      this.bossFill.setFillStyle(0xffffff);
      this.time.delayedCall(90, () => this.bossFill?.setFillStyle(UI.magentaNum));
    }
  }

  /** Badges slide in from the right, one at a time. */
  private queueBadge(name: string): void {
    this.badgeQueue.push(name);
    if (!this.badgeShowing) this.nextBadge();
  }

  private nextBadge(): void {
    const name = this.badgeQueue.shift();
    if (!name) {
      this.badgeShowing = false;
      return;
    }
    this.badgeShowing = true;
    const card = this.add
      .text(GAME.WIDTH + 10, 96, `◆ BADGE UNLOCKED\n${name}`, {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: UI.amber,
        backgroundColor: '#070a1cf2',
        padding: { x: 12, y: 8 },
        align: 'left',
      })
      .setOrigin(1, 0)
      .setDepth(DEPTH.overlay);
    sfx.play('badge');
    this.tweens.add({
      targets: card,
      x: GAME.WIDTH - 16,
      duration: 260,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.time.delayedCall(2200, () => {
          this.tweens.add({
            targets: card,
            x: GAME.WIDTH + 260,
            duration: 240,
            onComplete: () => {
              card.destroy();
              this.nextBadge();
            },
          });
        });
      },
    });
  }

  /** "SECTOR 1-3 / CIPHER VAULT" banner that sweeps in when a level starts. */
  private introBanner(id: string, name: string, story?: string): void {
    const y = GAME.HEIGHT / 2 - 40;
    const bar = this.add
      .rectangle(GAME.WIDTH / 2, y, GAME.WIDTH, 92, 0x04060f, 0.72)
      .setScale(1, 0)
      .setDepth(DEPTH.overlay);
    const small = this.add
      .text(GAME.WIDTH / 2, y - 22, `SECTOR ${id}`, {
        fontFamily: GAME.MONO,
        fontSize: '15px',
        color: UI.cyan,
      })
      .setOrigin(0.5)
      .setAlpha(0)
      .setDepth(DEPTH.overlay);
    const big = this.add
      .text(GAME.WIDTH / 2 + 60, y + 12, name.toUpperCase(), {
        fontFamily: GAME.FONT,
        fontSize: '38px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setShadow(0, 0, UI.cyan, 12, false, true)
      .setAlpha(0)
      .setDepth(DEPTH.overlay);
    this.tweens.add({ targets: bar, scaleY: 1, duration: 180, ease: 'Quad.easeOut' });
    this.tweens.add({ targets: small, alpha: 1, delay: 120, duration: 200 });
    this.tweens.add({
      targets: big,
      x: GAME.WIDTH / 2,
      alpha: 1,
      delay: 140,
      duration: 260,
      ease: 'Cubic.easeOut',
    });
    const lineText = this.add
      .text(GAME.WIDTH / 2, y + 62, '', {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: UI.text,
        backgroundColor: '#04060fcc',
        padding: { x: 8, y: 4 },
        align: 'center',
        wordWrap: { width: 720 },
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.overlay)
      .setAlpha(story ? 1 : 0);
    // Typewriter story line under the title. A Phaser timer fires at most once
    // per frame, so on a slow machine the typing can outlast the fade below:
    // the text is driven by elapsed time, and the timer is removed with it.
    let typer: Phaser.Time.TimerEvent | null = null;
    if (story) {
      const startedAt = this.time.now;
      typer = this.time.addEvent({
        delay: 22,
        repeat: story.length - 1,
        callback: () => {
          if (!lineText.active) return;
          // Never behind the clock: n fires are at least (n - 1) * 22 ms apart.
          const shown = Math.min(story.length, Math.floor((this.time.now - startedAt) / 22) + 1);
          lineText.setText(story.slice(0, shown));
          if (shown >= story.length && typer) this.time.removeEvent(typer);
        },
      });
    }
    const hold = story ? 1500 + story.length * 22 + 700 : 1500;
    this.tweens.add({
      targets: [bar, small, big, lineText],
      alpha: 0,
      delay: hold,
      duration: 380,
      onComplete: () => {
        if (typer) this.time.removeEvent(typer);
        [bar, small, big, lineText].forEach((o) => o.destroy());
      },
    });
  }
}
