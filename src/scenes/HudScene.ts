import Phaser from 'phaser';
import { DEPTH, GAME, SCENES, UI } from '@/config/game';
import { resolveTheme } from '@/config/theme';
import { bus } from '@/core/EventBus';
import { sfx } from '@/core/sfx';
import { TEX } from '@/core/textures';
import { getLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { TouchControls } from '@/ui/TouchControls';
import { formatTime } from '@/utils/format';
import { levelStats } from '@/utils/levelStats';
import type { GameScene } from '@/scenes/GameScene';

/**
 * Sleek animated sci-fi HUD running above GameScene.
 * Preserves `coinsText` (`"X/Y"`) and `toast` (`"◈ ORACLE  ..."`) contracts.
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
  private dashBar!: Phaser.GameObjects.Rectangle;
  private phasePill!: Phaser.GameObjects.Rectangle;
  private phaseText!: Phaser.GameObjects.Text;
  private comboText!: Phaser.GameObjects.Text;
  private progressFill!: Phaser.GameObjects.Rectangle;
  private progressHero!: Phaser.GameObjects.Arc;
  private progressWave!: Phaser.GameObjects.Arc;
  private muteBtnText!: Phaser.GameObjects.Text;
  private touch?: TouchControls;
  private unsubscribers: Array<() => void> = [];
  private levelId = '';
  private shardTotal = 0;
  private lastCoins = -1;
  private lastScore = -1;
  private lastLives = -1;

  constructor() {
    super(SCENES.HUD);
  }

  create(data: { levelId?: string; intro?: boolean }): void {
    this.levelId = data.levelId ?? gameState.currentLevelId;
    const level = getLevel(this.levelId);
    const theme = resolveTheme(level?.theme);
    this.shardTotal = levelStats(level).shards;
    this.lastCoins = -1;
    this.lastScore = -1;
    this.lastLives = -1;

    if (data.intro && level) this.time.delayedCall(0, () => this.introBanner(level.id, level.name));

    // Glassmorphic HUD top bar + neon underline.
    this.add
      .rectangle(0, 0, GAME.WIDTH, 54, 0x050816, 0.78)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud - 2);
    this.add
      .rectangle(0, 54, GAME.WIDTH, 1.5, theme.accent, 0.5)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud - 1);

    // Topmost level progress strip.
    this.add
      .rectangle(0, 0, GAME.WIDTH, 3, 0x162044, 0.85)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud + 1);
    this.progressFill = this.add
      .rectangle(0, 0, 0, 3, theme.accent, 0.95)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud + 2);
    this.progressHero = this.add
      .circle(0, 2, 3.5, 0xffffff, 1)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud + 3);
    this.progressWave = this.add
      .circle(0, 2, 3.5, UI.magentaNum, 1)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud + 3)
      .setVisible(false);

    const shardIcon = this.add.image(28, 28, TEX.coin).setScrollFactor(0).setDepth(DEPTH.hud);
    this.tweens.add({
      targets: shardIcon,
      scale: { from: 0.94, to: 1.08 },
      duration: 1100,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    this.coinsText = this.add
      .text(46, 28, '', {
        fontFamily: GAME.FONT,
        fontSize: '18px',
        fontStyle: 'bold',
        color: UI.cyan,
      })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    this.scoreText = this.add
      .text(124, 28, '', { fontFamily: GAME.MONO, fontSize: '14px', color: UI.text })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    this.comboText = this.add
      .text(240, 28, '', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        fontStyle: 'bold',
        color: UI.amber,
        backgroundColor: '#1f1608',
        padding: { x: 6, y: 2 },
      })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud)
      .setAlpha(0);

    this.add
      .text(GAME.WIDTH / 2, 9, `${level?.id ?? ''} · ${(level?.name ?? '').toUpperCase()}`, {
        fontFamily: GAME.FONT,
        fontSize: '15px',
        fontStyle: 'bold',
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
      .text(GAME.WIDTH - 196, 28, '', { fontFamily: GAME.MONO, fontSize: '13px', color: UI.dim })
      .setOrigin(1, 0.5)
      .setDepth(DEPTH.hud);

    this.livesText = this.add
      .text(GAME.WIDTH - 102, 28, '', {
        fontFamily: GAME.FONT,
        fontSize: '20px',
        color: UI.magenta,
      })
      .setOrigin(1, 0.5)
      .setDepth(DEPTH.hud);

    // Mute button pill.
    const muteBg = this.add
      .rectangle(GAME.WIDTH - 68, 28, 28, 28, 0x0e1733, 0.9)
      .setStrokeStyle(1, 0x3b4b75, 0.8)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud)
      .setInteractive({ useHandCursor: true });
    this.muteBtnText = this.add
      .text(GAME.WIDTH - 68, 28, sfx.muted ? '🔇' : '🔊', {
        fontFamily: GAME.FONT,
        fontSize: '14px',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud + 1);
    muteBg.on('pointerdown', () => {
      const muted = sfx.toggleMute();
      this.muteBtnText.setText(muted ? '🔇' : '🔊');
      this.showToast(muted ? 'Sound off  ·  M to unmute' : 'Sound on');
    });

    // Pause button pill.
    const pauseBg = this.add
      .rectangle(GAME.WIDTH - 30, 28, 30, 28, 0x0e1733, 0.9)
      .setStrokeStyle(1, UI.cyanNum, 0.55)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud)
      .setInteractive({ useHandCursor: true });
    this.add
      .text(GAME.WIDTH - 30, 28, '❚❚', {
        fontFamily: GAME.MONO,
        fontSize: '14px',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud + 1);
    pauseBg.on('pointerover', () => pauseBg.setFillStyle(0x182954, 1));
    pauseBg.on('pointerout', () => pauseBg.setFillStyle(0x0e1733, 0.9));
    pauseBg.on('pointerdown', () => this.pauseGame());

    // Toast / ORACLE notification pill (`this.toast` preserved for tests).
    this.toast = this.add
      .text(GAME.WIDTH / 2, 102, '', {
        fontFamily: GAME.FONT,
        fontSize: '15px',
        color: '#ffffff',
        backgroundColor: '#070b1ef0',
        padding: { x: 16, y: 8 },
        align: 'center',
        wordWrap: { width: 640 },
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud)
      .setAlpha(0)
      .setShadow(0, 0, UI.cyan, 10, false, true);

    // Dash gauge pill (top-left under bar).
    this.add
      .rectangle(70, 72, 114, 22, 0x070b1e, 0.82)
      .setStrokeStyle(1, UI.cyanNum, 0.4)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud - 1);
    this.dashBar = this.add
      .rectangle(18, 79, 104, 3, UI.cyanNum, 0.9)
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);
    this.dashText = this.add
      .text(20, 69, '', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        fontStyle: 'bold',
        color: UI.cyan,
      })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    // Cipher phase pill (next to Dash gauge).
    this.phasePill = this.add
      .rectangle(188, 72, 104, 22, 0x070b1e, 0.82)
      .setStrokeStyle(1, UI.cyanNum, 0.45)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud - 1)
      .setVisible(false);
    this.phaseText = this.add
      .text(188, 72, '', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        fontStyle: 'bold',
        color: UI.cyan,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud);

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
      bus.on('toast', ({ text }) => {
        this.muteBtnText.setText(sfx.muted ? '🔇' : '🔊');
        this.showToast(text);
      }),
      bus.on('oracle:hint', ({ text, source }) =>
        this.showToast(`◈ ORACLE${source === 'ai' ? '·AI' : ''}  ${text}`, UI.magenta),
      ),
      bus.on('dash:changed', ({ charges }) => this.showDash(charges)),
      bus.on('phase:changed', ({ phase }) => this.showPhase(phase)),
      bus.on('combo:changed', ({ count, multiplier }) => this.showCombo(count, multiplier)),
    );

    if (level?.hint) {
      this.time.delayedCall(400, () => this.showToast(level.hint ?? ''));
    }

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

    const game = this.scene.get(SCENES.GAME) as GameScene | null;
    const goalX = game?.level?.goal?.x ?? game?.level?.widthPx ?? 0;
    if (game?.player && goalX > 0) {
      const pct = Phaser.Math.Clamp(game.player.x / goalX, 0, 1);
      const px = pct * GAME.WIDTH;
      this.progressFill.width = px;
      this.progressHero.setX(Math.max(4, Math.min(GAME.WIDTH - 4, px)));

      if (game.wave) {
        this.progressWave.setVisible(true);
        const wavePct = Phaser.Math.Clamp(game.wave.edgeX / goalX, 0, 1);
        this.progressWave.setX(Math.max(4, wavePct * GAME.WIDTH));
      }
    }
  }

  private refreshStats(): void {
    this.coinsText.setText(`${gameState.levelCoins}/${this.shardTotal}`);
    if (this.lastCoins >= 0 && gameState.levelCoins !== this.lastCoins) {
      this.popTarget(this.coinsText, 1.24);
    }
    this.lastCoins = gameState.levelCoins;

    this.scoreText.setText(`SCORE ${gameState.score}`);
    if (this.lastScore >= 0 && gameState.score !== this.lastScore) {
      this.popTarget(this.scoreText, 1.15);
    }
    this.lastScore = gameState.score;

    const filled = '♥'.repeat(gameState.lives);
    const empty = '♡'.repeat(Math.max(0, 3 - gameState.lives));
    this.livesText.setText(filled + empty);
    if (this.lastLives >= 0 && gameState.lives !== this.lastLives) {
      this.popTarget(this.livesText, 1.28);
    }
    this.lastLives = gameState.lives;

    this.deathsText.setText(gameState.deaths > 0 ? `✖ ${gameState.deaths}` : '');
  }

  private popTarget(target: Phaser.GameObjects.Text, scale: number): void {
    this.tweens.killTweensOf(target);
    target.setScale(scale);
    this.tweens.add({ targets: target, scale: 1, duration: 150, ease: 'Back.easeOut' });
  }

  private showCombo(count: number, multiplier: number): void {
    this.tweens.killTweensOf(this.comboText);
    if (count < 2) {
      this.tweens.add({ targets: this.comboText, alpha: 0, duration: 220 });
      return;
    }
    this.comboText.setText(`CHAIN x${multiplier} (${count})`).setAlpha(1).setScale(1.25);
    this.tweens.add({ targets: this.comboText, scale: 1, duration: 150, ease: 'Back.easeOut' });
  }

  private showDash(charges: number): void {
    const ready = charges > 0;
    this.dashText.setText(ready ? 'DASH ▰▰▰' : 'DASH ▱▱▱').setColor(ready ? UI.cyan : UI.dim);
    this.tweens.killTweensOf(this.dashBar);
    this.tweens.add({
      targets: this.dashBar,
      scaleX: ready ? 1 : 0.08,
      alpha: ready ? 0.95 : 0.25,
      duration: 140,
      ease: 'Quad.easeOut',
    });
  }

  private showPhase(phase: 'A' | 'B'): void {
    const color = phase === 'A' ? UI.cyan : UI.magenta;
    const colorNum = phase === 'A' ? UI.cyanNum : UI.magentaNum;
    this.phasePill.setVisible(true).setStrokeStyle(1.5, colorNum, 0.75);
    this.phaseText.setText(phase === 'A' ? 'PHASE A ▲' : 'PHASE B ●').setColor(color);
    this.tweens.killTweensOf(this.phaseText);
    this.phaseText.setScale(1.24);
    this.tweens.add({ targets: this.phaseText, scale: 1, duration: 160, ease: 'Back.easeOut' });
  }

  private showToast(text: string, color = '#ffffff'): void {
    this.toastTimer?.remove(false);
    this.toastTimer = undefined;
    this.tweens.killTweensOf(this.toast);
    this.toast.setText(text).setColor(color).setAlpha(0).setY(94);
    if (!text) return;

    this.tweens.add({
      targets: this.toast,
      alpha: 1,
      y: 104,
      duration: 180,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        this.toastTimer = this.time.delayedCall(4200, () => {
          this.toastTimer = undefined;
          this.tweens.add({ targets: this.toast, alpha: 0, y: 98, duration: 360 });
        });
      },
    });
  }

  private pauseGame(): void {
    if (!this.scene.isActive(SCENES.GAME)) return;
    (this.scene.get(SCENES.GAME) as GameScene).requestPause();
  }

  /** Cinematic sector intro banner that sweeps in when a level starts. */
  private introBanner(id: string, name: string): void {
    const y = GAME.HEIGHT / 2 - 40;
    const bar = this.add
      .rectangle(GAME.WIDTH / 2, y, GAME.WIDTH, 98, 0x040714, 0.82)
      .setScale(1, 0)
      .setDepth(DEPTH.overlay);
    const topLine = this.add
      .rectangle(GAME.WIDTH / 2, y - 49, GAME.WIDTH, 2, UI.cyanNum, 0.8)
      .setScale(0, 1)
      .setDepth(DEPTH.overlay);
    const botLine = this.add
      .rectangle(GAME.WIDTH / 2, y + 49, GAME.WIDTH, 2, UI.magentaNum, 0.8)
      .setScale(0, 1)
      .setDepth(DEPTH.overlay);

    const small = this.add
      .text(GAME.WIDTH / 2, y - 24, `// SECTOR ${id} INITIALIZING`, {
        fontFamily: GAME.MONO,
        fontSize: '14px',
        color: UI.cyan,
      })
      .setOrigin(0.5)
      .setAlpha(0)
      .setDepth(DEPTH.overlay);
    const big = this.add
      .text(GAME.WIDTH / 2 + 70, y + 12, name.toUpperCase(), {
        fontFamily: GAME.FONT,
        fontSize: '40px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setShadow(0, 0, UI.cyan, 14, false, true)
      .setAlpha(0)
      .setDepth(DEPTH.overlay);

    this.tweens.add({ targets: bar, scaleY: 1, duration: 180, ease: 'Quad.easeOut' });
    this.tweens.add({
      targets: [topLine, botLine],
      scaleX: 1,
      duration: 260,
      ease: 'Cubic.easeOut',
    });
    this.tweens.add({ targets: small, alpha: 1, delay: 110, duration: 200 });
    this.tweens.add({
      targets: big,
      x: GAME.WIDTH / 2,
      alpha: 1,
      delay: 130,
      duration: 260,
      ease: 'Cubic.easeOut',
    });
    this.tweens.add({
      targets: [bar, topLine, botLine, small, big],
      alpha: 0,
      delay: 1500,
      duration: 360,
      onComplete: () => [bar, topLine, botLine, small, big].forEach((o) => o.destroy()),
    });
  }
}
