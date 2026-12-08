import Phaser from 'phaser';
import { DEPTH, GAME, SCENES, UI } from '@/config/game';
import { Button } from '@/ui/Button';
import { input } from '@/systems/InputManager';

/** Pause overlay. Runs above the frozen game scene. */
export class PauseScene extends Phaser.Scene {
  private levelId = '1-1';

  constructor() {
    super(SCENES.PAUSE);
  }

  create(data: { levelId?: string }): void {
    this.levelId = data.levelId ?? '1-1';
    input.clearTransient();

    this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0x04060f, 0.78)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.overlay - 1);

    this.add
      .text(GAME.WIDTH / 2, 132, 'SIGNAL PAUSED', {
        fontFamily: GAME.FONT,
        fontSize: '48px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setShadow(0, 0, UI.cyan, 14, false, true)
      .setDepth(DEPTH.overlay);

    new Button(this, GAME.WIDTH / 2, 232, 'Resume', {
      primary: true,
      depth: DEPTH.overlay,
      onClick: () => this.resume(),
    });
    new Button(this, GAME.WIDTH / 2, 292, 'Restart level', {
      depth: DEPTH.overlay,
      onClick: () => this.restart(),
    });
    new Button(this, GAME.WIDTH / 2, 352, 'Settings · Assist', {
      depth: DEPTH.overlay,
      onClick: () => this.openSettings(),
    });
    new Button(this, GAME.WIDTH / 2, 412, 'Quit to level select', {
      depth: DEPTH.overlay,
      onClick: () => this.quit(),
    });

    this.add
      .text(
        GAME.WIDTH / 2,
        448,
        [
          'MOVE  A D / ←→     JUMP  SPACE Z W ↑ (hold = higher)',
          'DASH  SHIFT / X / K     MUTE  M',
          'ESC / P  resume      R  restart      O  settings      Q  quit',
        ].join('\n'),
        {
          fontFamily: GAME.MONO,
          fontSize: '13px',
          color: UI.dim,
          align: 'center',
          lineSpacing: 4,
        },
      )
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.overlay);

    this.input.keyboard?.on('keydown-ESC', () => this.resume());
    this.input.keyboard?.on('keydown-P', () => this.resume());
    this.input.keyboard?.on('keydown-R', () => this.restart());
    this.input.keyboard?.on('keydown-Q', () => this.quit());
    this.input.keyboard?.on('keydown-O', () => this.openSettings());
  }

  private openSettings(): void {
    this.scene.launch(SCENES.SETTINGS, { returnTo: SCENES.PAUSE });
    this.scene.pause();
  }

  private resume(): void {
    this.scene.resume(SCENES.GAME);
    this.scene.stop();
  }

  private restart(): void {
    const manager = this.scene.manager;
    manager.stop(SCENES.PAUSE);
    manager.stop(SCENES.HUD);
    manager.stop(SCENES.GAME);
    manager.start(SCENES.GAME, { levelId: this.levelId });
  }

  private quit(): void {
    const manager = this.scene.manager;
    manager.stop(SCENES.PAUSE);
    manager.stop(SCENES.HUD);
    manager.stop(SCENES.GAME);
    manager.start(SCENES.LEVEL_SELECT);
  }
}
