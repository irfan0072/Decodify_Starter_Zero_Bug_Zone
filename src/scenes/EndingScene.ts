import Phaser from 'phaser';
import { GAME, SCENES, UI } from '@/config/game';
import { sfx } from '@/core/sfx';
import { resolveTheme } from '@/config/theme';
import { createBackground } from '@/core/background';
import { BADGES, profile } from '@/systems/progression';
import { settings } from '@/systems/settings';
import { glitchIn, glitchOut } from '@/ui/transition';

const STORY = [
  'The CORRUPTOR is gone.',
  '',
  'One by one, the relays wake up.',
  'Packets that were lost for years find their way home.',
  'Somewhere, a maintenance program called GLYPH',
  'sits down on a warm server rack and rests.',
  '',
  'The network is restored.',
  'But every night, at 00:00,',
  'a new Glitch Room still grows in the static…',
];

/** Epilogue and credits after the CORRUPTOR falls. */
export class EndingScene extends Phaser.Scene {
  private leaving = false;

  constructor() {
    super(SCENES.ENDING);
  }

  create(): void {
    this.leaving = false;
    if (settings.value.music) sfx.startMusic('calm');
    createBackground(this, resolveTheme('core'), GAME.WIDTH);
    glitchIn(this);

    const credits = [
      ...STORY,
      '',
      '',
      'D E C O D I F Y',
      '',
      `badges  ${profile.badges.size} / ${BADGES.length}`,
      '',
      'Built for the Decode December Online Preliminary Hackathon',
      'Phaser 3  ·  TypeScript  ·  Vite',
      'All art drawn in code  ·  All sound synthesised',
      '',
      'Thank you for playing.',
      '',
      'Tomorrow brings a new Daily Run.',
    ];
    const text = this.add
      .text(GAME.WIDTH / 2, GAME.HEIGHT + 20, credits.join('\n'), {
        fontFamily: GAME.FONT,
        fontSize: '20px',
        color: UI.text,
        align: 'center',
        lineSpacing: 10,
      })
      .setOrigin(0.5, 0)
      .setShadow(0, 2, '#000000', 4);
    const travel = text.height + GAME.HEIGHT / 2;
    this.tweens.add({
      targets: text,
      y: GAME.HEIGHT + 20 - travel,
      duration: travel * 28,
      ease: 'Linear',
      onComplete: () => this.leave(),
    });

    this.add
      .text(GAME.WIDTH / 2, GAME.HEIGHT - 20, 'ENTER skip', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: UI.dim,
      })
      .setOrigin(0.5);
    this.input.keyboard?.on('keydown-ENTER', () => this.leave());
    this.input.keyboard?.on('keydown-ESC', () => this.leave());
    this.input.keyboard?.on('keydown-SPACE', () => this.leave());
  }

  private leave(): void {
    if (this.leaving) return;
    this.leaving = true;
    glitchOut(this, () => {
      sfx.stopMusic();
      this.scene.start(SCENES.LEVEL_SELECT);
    });
  }
}
