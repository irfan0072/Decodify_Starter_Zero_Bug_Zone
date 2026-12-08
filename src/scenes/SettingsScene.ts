import Phaser from 'phaser';
import { DEPTH, GAME, SCENES, UI } from '@/config/game';
import { sfx } from '@/core/sfx';
import { settings, type Settings } from '@/systems/settings';

interface Row {
  label: string;
  value: () => string;
  change: () => void;
  assist?: boolean;
  note: string;
}

/**
 * Settings and **Assist Mode**. An overlay that can open over the title,
 * level select or pause menu; it pauses the scene below and resumes it on
 * close. Every change is saved immediately.
 */
export class SettingsScene extends Phaser.Scene {
  private returnTo: string = SCENES.TITLE;
  private rows: Row[] = [];
  private texts: Phaser.GameObjects.Text[] = [];
  private note!: Phaser.GameObjects.Text;
  private selected = 0;

  constructor() {
    super(SCENES.SETTINGS);
  }

  create(data: { returnTo?: string }): void {
    // Overlays launched from the pause menu must draw above it: the game
    // brings Pause to the top of the scene list when it opens.
    this.scene.bringToTop();
    this.returnTo = data.returnTo ?? SCENES.TITLE;
    this.selected = 0;
    this.texts = [];
    const toggle = (key: keyof Omit<Settings, 'speed'>) => () =>
      settings.set(key, !settings.value[key]);
    const onOff = (key: keyof Omit<Settings, 'speed'>) => () =>
      settings.value[key] ? 'ON' : 'OFF';
    this.rows = [
      {
        label: 'Game speed',
        value: () => `${Math.round(settings.value.speed * 100)}%`,
        change: () => settings.cycleSpeed(),
        assist: true,
        note: 'Slows the whole game: hazards, enemies, the wave and the boss.',
      },
      {
        label: 'Infinite dash',
        value: onOff('infiniteDash'),
        change: toggle('infiniteDash'),
        assist: true,
        note: 'The Data Dash recharges as soon as it ends.',
      },
      {
        label: 'Invincible',
        value: onOff('invincible'),
        change: toggle('invincible'),
        assist: true,
        note: 'Hazards cannot hurt you. Falls and the wave respawn you for free.',
      },
      {
        label: 'Screen shake',
        value: onOff('screenShake'),
        change: toggle('screenShake'),
        note: 'Camera shake on hits and explosions.',
      },
      {
        label: 'Echo ghost',
        value: onOff('echo'),
        change: toggle('echo'),
        note: 'Race a ghost of your best run, with split times at every relay.',
      },
      {
        label: 'Music',
        value: onOff('music'),
        change: () => {
          settings.set('music', !settings.value.music);
          sfx.setMusicEnabled(settings.value.music);
        },
        note: 'Background music. M still mutes everything.',
      },
      { label: 'Back', value: () => '', change: () => this.close(), note: '' },
    ];

    this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0x04060f, 0.97)
      .setOrigin(0)
      .setDepth(DEPTH.overlay - 1);
    this.add
      .text(GAME.WIDTH / 2, 70, 'SETTINGS  ·  ASSIST MODE', {
        fontFamily: GAME.FONT,
        fontSize: '34px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setShadow(0, 0, UI.cyan, 12, false, true)
      .setDepth(DEPTH.overlay);
    this.add
      .text(
        GAME.WIDTH / 2,
        108,
        'Assist options (◆) unlock the whole game for everyone. Assisted runs still\nprogress, but do not set records, echoes, daily times or skill badges.',
        { fontFamily: GAME.FONT, fontSize: '14px', color: UI.dim, align: 'center' },
      )
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.overlay);

    this.rows.forEach((row, i) => {
      const text = this.add
        .text(GAME.WIDTH / 2, 178 + i * 38, '', {
          fontFamily: GAME.MONO,
          fontSize: '19px',
          color: UI.text,
        })
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay)
        .setInteractive({ useHandCursor: true });
      text.on('pointerover', () => this.select(i));
      text.on('pointerdown', () => {
        this.select(i);
        this.activate();
      });
      this.texts.push(text);
    });

    this.note = this.add
      .text(GAME.WIDTH / 2, 454, '', { fontFamily: GAME.FONT, fontSize: '14px', color: UI.amber })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);
    this.add
      .text(GAME.WIDTH / 2, GAME.HEIGHT - 30, '↑↓ select    ENTER / ←→ change    ESC back', {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: UI.dim,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.refresh();
    const kb = this.input.keyboard;
    kb?.on('keydown-UP', () => this.select(this.selected - 1));
    kb?.on('keydown-W', () => this.select(this.selected - 1));
    kb?.on('keydown-DOWN', () => this.select(this.selected + 1));
    kb?.on('keydown-S', () => this.select(this.selected + 1));
    kb?.on('keydown-ENTER', () => this.activate());
    kb?.on('keydown-SPACE', () => this.activate());
    kb?.on('keydown-LEFT', () => this.activate());
    kb?.on('keydown-RIGHT', () => this.activate());
    kb?.on('keydown-ESC', () => this.close());
    kb?.on('keydown-O', () => this.close());
  }

  private select(i: number): void {
    const n = this.rows.length;
    const next = ((i % n) + n) % n;
    if (next !== this.selected) sfx.play('select');
    this.selected = next;
    this.refresh();
  }

  private activate(): void {
    const row = this.rows[this.selected];
    row.change();
    if (row.label !== 'Back') sfx.play('confirm');
    this.refresh();
  }

  private refresh(): void {
    this.rows.forEach((row, i) => {
      const active = i === this.selected;
      const value = row.value();
      const label = `${row.assist ? '◆ ' : '  '}${row.label}`;
      const line = value ? `${label.padEnd(18)}${value.padStart(6)}` : row.label;
      this.texts[i]
        ?.setText(active ? `▶ ${line} ◀` : `  ${line}  `)
        .setColor(
          active ? UI.cyan : row.assist && value !== 'OFF' && value !== '100%' ? UI.amber : UI.text,
        );
    });
    this.note?.setText(this.rows[this.selected]?.note ?? '');
  }

  private close(): void {
    sfx.play('select');
    this.scene.resume(this.returnTo);
    this.scene.stop();
  }
}
