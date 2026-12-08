import Phaser from 'phaser';
import { GAME, SCENES, UI } from '@/config/game';
import { profile } from '@/systems/progression';
import { ghosts } from '@/systems/GhostRecorder';
import { loadTuningOverrides } from '@/config/physics';
import { resolveTheme } from '@/config/theme';
import { registerAnimations } from '@/core/animations';
import { createBackground } from '@/core/background';
import { sfx } from '@/core/sfx';
import { createGameTextures } from '@/core/textures';
import { PLAYER_SPEC } from '@/content/player';
import { save } from '@/systems/SaveManager';

/**
 * Boot: build the generated art and restore tuning, then move on.
 * Nothing is drawn here — this scene exists so the rest of the game can assume
 * textures already exist. Animations are registered at the end of preload, so
 * custom spritesheets have loaded by then.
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
 *
 * The starter has none, so this scene is instant. It is still here because
 * every workshop participant eventually adds a sprite, and this is where it
 * goes. See docs/CHARACTERS.md for the full draw → export → load walkthrough.
 */
export class PreloadScene extends Phaser.Scene {
  constructor() {
    super(SCENES.PRELOAD);
  }

  preload(): void {
    // Ready-made examples live in public/assets/demo-*.png. Uncomment to try
    // them before drawing your own (see docs/CHARACTERS.md).
    // this.load.spritesheet('demo-hero', 'assets/demo-hero.png', {
    //   frameWidth: 32,
    //   frameHeight: 32,
    // });
    // this.load.image('demo-npc', 'assets/demo-npc.png');
    // this.load.spritesheet('demo-enemy', 'assets/demo-enemy.png', {
    //   frameWidth: 32,
    //   frameHeight: 32,
    // });
    //
    // Your hero: an 8-frame strip, 32×32 per frame (256×32 total).
    // this.load.spritesheet('my-hero', 'assets/hero.png', {
    //   frameWidth: 32,
    //   frameHeight: 32,
    // });
    //
    // NPC or single sprite: a 32×32 PNG with a transparent background.
    // this.load.image('npc-smith', 'assets/npc-smith.png');
    //
    // Then point `PLAYER_SPEC.texture` (src/content/player.ts) or the level
    // object's `"texture"` at the new key.
  }

  create(): void {
    // Animations are registered *after* preload, so a custom hero sheet is
    // guaranteed to exist when the animation frames are resolved.
    registerAnimations(this, PLAYER_SPEC);
    this.scene.start(SCENES.TITLE);
  }
}

export class TitleScene extends Phaser.Scene {
  private resetArmed = false;
  private leaving = false;
  private footer!: Phaser.GameObjects.Text;

  constructor() {
    super(SCENES.TITLE);
  }

  create(): void {
    sfx.startMusic('calm');
    const theme = resolveTheme('grid');
    createBackground(this, theme, GAME.WIDTH);

    const centerX = GAME.WIDTH / 2;
    this.resetArmed = false;
    this.leaving = false;

    // Glitch logo: a white title with red and cyan ghosts that jitter.
    const logoStyle = {
      fontFamily: GAME.FONT,
      fontSize: '84px',
      fontStyle: 'bold',
      color: '#ffffff',
    };
    const ghostA = this.add
      .text(centerX, 140, 'DECODIFY', { ...logoStyle, color: UI.magenta })
      .setOrigin(0.5)
      .setAlpha(0.75)
      .setBlendMode(Phaser.BlendModes.ADD);
    const ghostB = this.add
      .text(centerX, 140, 'DECODIFY', { ...logoStyle, color: UI.cyan })
      .setOrigin(0.5)
      .setAlpha(0.75)
      .setBlendMode(Phaser.BlendModes.ADD);
    const logo = this.add
      .text(centerX, 140, 'DECODIFY', logoStyle)
      .setOrigin(0.5)
      .setShadow(0, 0, UI.cyan, 18, false, true);

    this.time.addEvent({
      delay: 70,
      loop: true,
      callback: () => {
        const glitch = Math.random() < 0.12;
        const spread = glitch ? 7 : 2;
        ghostA.setPosition(centerX - spread + Math.random() * 2, 140 + (glitch ? 2 : 0));
        ghostB.setPosition(centerX + spread - Math.random() * 2, 140 - (glitch ? 2 : 0));
        logo.setX(glitch ? centerX + (Math.random() < 0.5 ? -3 : 3) : centerX);
      },
    });

    this.add
      .text(centerX, 206, 'S I G N A L   L O S T', {
        fontFamily: GAME.MONO,
        fontSize: '18px',
        color: UI.cyan,
      })
      .setOrigin(0.5);

    this.add
      .text(centerX, 234, 'The network is corrupted. Decode it, one sector at a time.', {
        fontFamily: GAME.FONT,
        fontSize: '15px',
        color: UI.dim,
      })
      .setOrigin(0.5);

    const hero = this.add.sprite(centerX, 312, PLAYER_SPEC.texture, 0).setScale(3);
    hero.play('player-run');
    this.tweens.add({
      targets: hero,
      y: 298,
      duration: 420,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
    this.add
      .text(centerX, 362, 'GLYPH  ·  decoder unit', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: UI.dim,
      })
      .setOrigin(0.5);

    const prompt = this.add
      .text(centerX, 408, '▶  PRESS ENTER OR TAP TO BOOT', {
        fontFamily: GAME.MONO,
        fontSize: '20px',
        color: UI.amber,
      })
      .setOrigin(0.5);
    this.tweens.add({ targets: prompt, alpha: 0.35, duration: 620, yoyo: true, repeat: -1 });

    this.add
      .text(
        centerX,
        452,
        'A/D ← →  move     SPACE  jump     SHIFT/X  dash     ESC  pause     M  mute',
        {
          fontFamily: GAME.MONO,
          fontSize: '13px',
          color: UI.text,
        },
      )
      .setOrigin(0.5);

    this.footer = this.add
      .text(centerX, GAME.HEIGHT - 26, FOOTER, {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: UI.dim,
      })
      .setOrigin(0.5);

    this.input.keyboard?.on('keydown-ENTER', () => this.play());
    this.input.keyboard?.on('keydown-SPACE', () => this.play());
    this.input.once('pointerdown', () => this.play());
    this.input.keyboard?.on('keydown-R', () => this.resetProgress());
    this.input.keyboard?.on('keydown-O', () => this.overlay(SCENES.SETTINGS));
    this.input.keyboard?.on('keydown-B', () => this.overlay(SCENES.ARCHIVE));
  }

  /** Settings / archive open on top of the title and resume it on close. */
  private overlay(key: string): void {
    if (this.leaving) return;
    sfx.play('confirm');
    this.scene.launch(key, { returnTo: SCENES.TITLE });
    this.scene.pause();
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
        this.resetArmed = false;
        this.footer.setText(FOOTER).setColor(UI.dim);
      });
      return;
    }

    save.reset();
    profile.reset();
    ghosts.clear();
    this.resetArmed = false;
    this.footer.setText('Progress erased.').setColor(UI.lime);
  }
}

const FOOTER = 'O settings · assist   ·   B archive   ·   R resets saved progress';
