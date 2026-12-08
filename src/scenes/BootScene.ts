import Phaser from 'phaser';
import { DEPTH, GAME, SCENES, UI } from '@/config/game';
import { loadTuningOverrides } from '@/config/physics';
import { resolveTheme } from '@/config/theme';
import { registerAnimations } from '@/core/animations';
import { createBackground } from '@/core/background';
import { sfx } from '@/core/sfx';
import { createGameTextures, TEX } from '@/core/textures';
import { PLAYER_SPEC } from '@/content/player';
import { save } from '@/systems/SaveManager';
import { Button } from '@/ui/Button';

/**
 * Boot: build the generated art and restore tuning, then move on.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super(SCENES.BOOT);
  }

  create(): void {
    loadTuningOverrides();
    createGameTextures(this);
    this.scene.start(SCENES.PRELOAD);
  }
}

/**
 * Preload: the place to load external files.
 */
export class PreloadScene extends Phaser.Scene {
  constructor() {
    super(SCENES.PRELOAD);
  }

  preload(): void {
    // External assets can be loaded here (see docs/CHARACTERS.md).
  }

  create(): void {
    registerAnimations(this, PLAYER_SPEC);
    this.scene.start(SCENES.TITLE);
  }
}

export class TitleScene extends Phaser.Scene {
  private resetArmed = false;
  private leaving = false;
  private footer!: Phaser.GameObjects.Text;
  private soundBtn!: Button;

  constructor() {
    super(SCENES.TITLE);
  }

  create(): void {
    sfx.stopMusic();
    const theme = resolveTheme('grid');
    createBackground(this, theme, GAME.WIDTH, { cyberGrid: true });

    const centerX = GAME.WIDTH / 2;
    this.resetArmed = false;
    this.leaving = false;

    this.cameras.main.fadeIn(220, 7, 10, 28);

    // Top telemetry status strip.
    const statusPill = this.add
      .rectangle(centerX, 34, 376, 26, UI.panel, 0.85)
      .setStrokeStyle(1, UI.cyanNum, 0.45)
      .setDepth(DEPTH.overlay);
    const statusDot = this.add.circle(centerX - 170, 34, 4, 0xb6ff5c, 1).setDepth(DEPTH.overlay);
    this.tweens.add({
      targets: statusDot,
      alpha: { from: 1, to: 0.25 },
      duration: 700,
      yoyo: true,
      repeat: -1,
    });
    const statusLabel = this.add
      .text(centerX + 8, 34, 'NET.NODE // 5 SECTORS + DAILY GLITCH ROOM', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: UI.cyan,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    // Glitch logo: white title with magenta/cyan additive ghosts + shadow glow.
    const logoY = 122;
    const logoStyle = {
      fontFamily: GAME.FONT,
      fontSize: '86px',
      fontStyle: 'bold',
      color: '#ffffff',
    };
    const ghostA = this.add
      .text(centerX, logoY, 'DECODIFY', { ...logoStyle, color: UI.magenta })
      .setOrigin(0.5)
      .setAlpha(0.72)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(DEPTH.overlay);
    const ghostB = this.add
      .text(centerX, logoY, 'DECODIFY', { ...logoStyle, color: UI.cyan })
      .setOrigin(0.5)
      .setAlpha(0.72)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(DEPTH.overlay);
    const logo = this.add
      .text(centerX, logoY, 'DECODIFY', logoStyle)
      .setOrigin(0.5)
      .setShadow(0, 0, UI.cyan, 20, false, true)
      .setDepth(DEPTH.overlay)
      .setScale(0.88)
      .setAlpha(0);

    this.tweens.add({
      targets: [logo, ghostA, ghostB],
      scale: 1,
      alpha: 1,
      duration: 360,
      ease: 'Back.easeOut',
    });

    this.time.addEvent({
      delay: 75,
      loop: true,
      callback: () => {
        const glitch = Math.random() < 0.11;
        const spread = glitch ? 7 : 2;
        ghostA.setPosition(centerX - spread + Math.random() * 2, logoY + (glitch ? 2 : 0));
        ghostB.setPosition(centerX + spread - Math.random() * 2, logoY - (glitch ? 2 : 0));
        logo.setX(glitch ? centerX + (Math.random() < 0.5 ? -3 : 3) : centerX);
      },
    });

    const subtitle = this.add
      .text(centerX, 184, 'S I G N A L   L O S T', {
        fontFamily: GAME.MONO,
        fontSize: '18px',
        color: UI.cyan,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    const tagline = this.add
      .text(centerX, 212, 'The network is corrupted. Decode it, one sector at a time.', {
        fontFamily: GAME.FONT,
        fontSize: '15px',
        color: UI.dim,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    // Holographic portal rings behind GLYPH.
    const heroY = 290;
    const outerRing = this.add
      .circle(centerX, heroY, 44, UI.cyanNum, 0)
      .setStrokeStyle(1.5, UI.cyanNum, 0.38)
      .setDepth(DEPTH.overlay - 2);
    const innerRing = this.add
      .circle(centerX, heroY, 32, UI.magentaNum, 0)
      .setStrokeStyle(1.5, UI.magentaNum, 0.38)
      .setDepth(DEPTH.overlay - 2);
    this.tweens.add({
      targets: outerRing,
      scale: { from: 0.92, to: 1.12 },
      alpha: { from: 0.5, to: 0.9 },
      duration: 1400,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
    this.tweens.add({
      targets: innerRing,
      scale: { from: 1.08, to: 0.88 },
      duration: 1100,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    // Subtle sparkle emitter around GLYPH.
    this.add
      .particles(centerX, heroY + 8, TEX.particle, {
        speedX: { min: -55, max: -18 },
        speedY: { min: -16, max: 16 },
        lifespan: 480,
        scale: { start: 0.7, end: 0 },
        alpha: { start: 0.7, end: 0 },
        tint: [UI.cyanNum, UI.magentaNum],
        frequency: 75,
        quantity: 1,
      })
      .setDepth(DEPTH.overlay - 1);

    const hero = this.add
      .sprite(centerX, heroY, PLAYER_SPEC.texture, 0)
      .setScale(3)
      .setDepth(DEPTH.overlay);
    hero.play('player-run');
    this.tweens.add({
      targets: hero,
      y: heroY - 10,
      duration: 420,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    this.add
      .text(centerX, 344, 'GLYPH  ·  DATA DASH DECODER UNIT', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: UI.dim,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    // Interactive animated action buttons.
    const playBtn = new Button(this, centerX - 96, 396, '▶  ENTER SECTORS', {
      width: 236,
      height: 46,
      primary: true,
      onClick: () => this.play(),
    });
    this.soundBtn = new Button(
      this,
      centerX + 128,
      396,
      sfx.muted ? '🔇 SOUND: OFF' : '🔊 SOUND: ON',
      {
        width: 176,
        height: 46,
        accent: sfx.muted ? 0x64748b : 0xb6ff5c,
        fontSize: '15px',
        onClick: () => {
          const muted = sfx.toggleMute();
          this.soundBtn.setLabel(muted ? '🔇 SOUND: OFF' : '🔊 SOUND: ON');
        },
      },
    );

    // Stagger menu reveal.
    [statusPill, statusLabel, subtitle, tagline, playBtn, this.soundBtn].forEach((item, i) => {
      item.setAlpha(0);
      this.tweens.add({
        targets: item,
        alpha: 1,
        delay: 60 + i * 35,
        duration: 240,
      });
    });

    this.add
      .text(
        centerX,
        452,
        'A/D ← → move   ·   SPACE jump   ·   SHIFT/X dash   ·   ESC pause   ·   M mute',
        {
          fontFamily: GAME.MONO,
          fontSize: '13px',
          color: UI.text,
        },
      )
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.footer = this.add
      .text(centerX, GAME.HEIGHT - 24, FOOTER, {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: UI.dim,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    // Clicking empty background also starts, while clicking buttons runs only that button.
    const bgTap = this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0x000000, 0)
      .setOrigin(0)
      .setDepth(DEPTH.background)
      .setInteractive();
    bgTap.on('pointerdown', () => this.play());

    this.input.keyboard?.on('keydown-ENTER', () => this.play());
    this.input.keyboard?.on('keydown-SPACE', () => this.play());
    this.input.keyboard?.on('keydown-R', () => this.resetProgress());
    this.input.keyboard?.on('keydown-M', () => {
      this.time.delayedCall(10, () => {
        this.soundBtn.setLabel(sfx.muted ? '🔇 SOUND: OFF' : '🔊 SOUND: ON');
      });
    });
  }

  private play(): void {
    if (this.leaving) return;
    this.leaving = true;
    sfx.play('confirm');
    this.cameras.main.fadeOut(160, 7, 10, 28);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.start(SCENES.LEVEL_SELECT);
    });
  }

  private resetProgress(): void {
    if (!this.resetArmed) {
      this.resetArmed = true;
      this.footer.setText('Press R again to erase saved progress').setColor(UI.danger);
      this.time.delayedCall(2500, () => {
        if (!this.scene.isActive()) return;
        this.resetArmed = false;
        this.footer.setText(FOOTER).setColor(UI.dim);
      });
      return;
    }

    save.reset();
    this.resetArmed = false;
    this.footer.setText('Progress erased.').setColor(UI.lime);
  }
}

const FOOTER = 'Decode December build   ·   ENTER to boot   ·   R resets saved progress';
