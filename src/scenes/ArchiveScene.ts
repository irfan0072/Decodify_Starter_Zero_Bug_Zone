import Phaser from 'phaser';
import { DEPTH, GAME, SCENES, UI } from '@/config/game';
import { sfx } from '@/core/sfx';
import { PLAYER_SPEC } from '@/content/player';
import {
  BADGES,
  SKINS,
  currentStreak,
  profile,
  skinRequirement,
  skinUnlocked,
} from '@/systems/progression';
import { formatTime } from '@/utils/format';

/**
 * The ARCHIVE: Decode Badges, unlockable skins and the Daily Run board.
 * Opens over the title or level select and resumes it on close.
 */
export class ArchiveScene extends Phaser.Scene {
  private returnTo: string = SCENES.LEVEL_SELECT;
  private skinIndex = 0;
  private hero!: Phaser.GameObjects.Sprite;
  private skinName!: Phaser.GameObjects.Text;
  private skinNote!: Phaser.GameObjects.Text;

  constructor() {
    super(SCENES.ARCHIVE);
  }

  create(data: { returnTo?: string }): void {
    // Overlays launched from the pause menu must draw above it: the game
    // brings Pause to the top of the scene list when it opens.
    this.scene.bringToTop();
    this.returnTo = data.returnTo ?? SCENES.LEVEL_SELECT;
    const owned = profile.badges;
    this.skinIndex = Math.max(
      0,
      SKINS.findIndex((s) => s.id === profile.skin.id),
    );

    this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0x04060f, 0.985)
      .setOrigin(0)
      .setDepth(DEPTH.overlay - 1);
    this.add
      .text(GAME.WIDTH / 2, 42, 'ARCHIVE', {
        fontFamily: GAME.FONT,
        fontSize: '36px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setShadow(0, 0, UI.amber, 12, false, true)
      .setDepth(DEPTH.overlay);
    this.add
      .text(GAME.WIDTH / 2, 74, `DECODE BADGES  ${owned.size} / ${BADGES.length}`, {
        fontFamily: GAME.MONO,
        fontSize: '14px',
        color: UI.amber,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    // Badge grid: 3 columns x 4 rows.
    const colW = 296;
    BADGES.forEach((badge, i) => {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const x = GAME.WIDTH / 2 + (col - 1) * colW;
      const y = 116 + row * 58;
      const have = owned.has(badge.id);
      this.add
        .rectangle(x, y, colW - 12, 50, have ? 0x1b2a1a : UI.panel, 0.95)
        .setStrokeStyle(2, have ? 0xffb347 : 0x2a3456, have ? 0.9 : 0.6)
        .setDepth(DEPTH.overlay);
      this.add
        .text(
          x - colW / 2 + 16,
          y - 12,
          `${have ? '◆' : '◇'} ${badge.name}${badge.skill ? '' : ''}`,
          {
            fontFamily: GAME.FONT,
            fontSize: '15px',
            fontStyle: 'bold',
            color: have ? UI.amber : '#6b7a9c',
          },
        )
        .setDepth(DEPTH.overlay);
      this.add
        .text(x - colW / 2 + 16, y + 6, badge.desc, {
          fontFamily: GAME.FONT,
          fontSize: '12px',
          color: have ? UI.text : '#5d6b8c',
        })
        .setDepth(DEPTH.overlay);
    });

    // Skins.
    const sy = 372;
    this.add
      .text(250, sy - 18, 'SKIN', { fontFamily: GAME.MONO, fontSize: '13px', color: UI.dim })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);
    this.hero = this.add
      .sprite(250, sy + 34, PLAYER_SPEC.texture, 0)
      .setScale(2.6)
      .setDepth(DEPTH.overlay);
    this.hero.play('player-run');
    this.skinName = this.add
      .text(250, sy + 88, '', {
        fontFamily: GAME.FONT,
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);
    this.skinNote = this.add
      .text(250, sy + 112, '', { fontFamily: GAME.MONO, fontSize: '12px', color: UI.dim })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);
    for (const [dx, label, d] of [
      [-90, '◀', -1],
      [90, '▶', 1],
    ] as const) {
      this.add
        .text(250 + dx, sy + 34, label, { fontFamily: GAME.MONO, fontSize: '26px', color: UI.cyan })
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => this.cycle(d));
    }

    // Daily Run.
    const today = todayKey();
    const daily = profile.daily;
    const board = daily.boardDay === today ? daily.board : [];
    const lines = [
      `DAILY RUN  ·  ${String(today).replace(/(\d{4})(\d{2})(\d{2})/, '$1-$2-$3')}`,
      `streak  ${currentStreak(daily, today)} day${currentStreak(daily, today) === 1 ? '' : 's'}`,
      '',
      ...(board.length > 0
        ? board.map((t, i) => `#${i + 1}   ${formatTime(t)}`)
        : ['no clears yet today', 'play G-1 from level select']),
    ];
    this.add
      .text(650, sy - 18, lines.join('\n'), {
        fontFamily: GAME.MONO,
        fontSize: '14px',
        color: UI.text,
        lineSpacing: 4,
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.overlay);

    this.add
      .text(GAME.WIDTH / 2, GAME.HEIGHT - 18, '←→ skin    ENTER equip    ESC / B back', {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: UI.dim,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.showSkin();
    const kb = this.input.keyboard;
    kb?.on('keydown-LEFT', () => this.cycle(-1));
    kb?.on('keydown-A', () => this.cycle(-1));
    kb?.on('keydown-RIGHT', () => this.cycle(1));
    kb?.on('keydown-D', () => this.cycle(1));
    kb?.on('keydown-ENTER', () => this.equip());
    kb?.on('keydown-SPACE', () => this.equip());
    kb?.on('keydown-ESC', () => this.close());
    kb?.on('keydown-B', () => this.close());
  }

  private cycle(d: number): void {
    this.skinIndex = (this.skinIndex + d + SKINS.length) % SKINS.length;
    sfx.play('select');
    this.showSkin();
  }

  private equip(): void {
    const skin = SKINS[this.skinIndex];
    if (profile.selectSkin(skin.id)) sfx.play('confirm');
    else {
      sfx.play('deny');
      this.cameras.main.shake(100, 0.003);
    }
    this.showSkin();
  }

  private showSkin(): void {
    const skin = SKINS[this.skinIndex];
    const unlocked = skinUnlocked(skin, profile.badges);
    const equipped = profile.skin.id === skin.id;
    this.hero.clearTint();
    if (skin.tint !== null) this.hero.setTint(skin.tint);
    this.hero.setAlpha(unlocked ? 1 : 0.35);
    this.skinName.setText(skin.name).setColor(unlocked ? '#ffffff' : '#6b7a9c');
    this.skinNote
      .setText(
        equipped ? 'EQUIPPED' : unlocked ? 'ENTER to equip' : `locked · ${skinRequirement(skin)}`,
      )
      .setColor(equipped ? UI.lime : unlocked ? UI.cyan : UI.dim);
  }

  private close(): void {
    sfx.play('select');
    this.scene.resume(this.returnTo);
    this.scene.stop();
  }
}

function todayKey(): number {
  const d = new Date();
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}
