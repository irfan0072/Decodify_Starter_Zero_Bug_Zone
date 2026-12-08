import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { GhostPlayback } from '@/systems/GhostRecorder';
import { gameState } from '@/systems/GameState';

/**
 * ECHO: your best run of this level, replayed as a translucent ghost.
 *
 * It reads the level timer every frame, so it pauses with the game and
 * lines up with the HUD clock across respawns. It never collides with
 * anything: it is a pace-setter, not an obstacle.
 */
export class Echo extends Phaser.GameObjects.Sprite {
  private label: Phaser.GameObjects.Text;

  constructor(
    scene: Phaser.Scene,
    private readonly playback: GhostPlayback,
    texture: string,
  ) {
    const first = playback.at(0);
    super(scene, first?.x ?? 0, first?.y ?? 0, texture, first?.frame ?? 0);
    scene.add.existing(this);
    this.setDepth(DEPTH.player - 2)
      .setAlpha(0.42)
      .setTint(0x8ff8ff)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.label = scene.add
      .text(this.x, this.y - 26, 'ECHO', {
        fontFamily: GAME.MONO,
        fontSize: '9px',
        color: '#8ff8ff',
      })
      .setOrigin(0.5)
      .setAlpha(0.6)
      .setDepth(DEPTH.player - 2);
    this.addToUpdateList();
    this.once('destroy', () => this.label.destroy());
  }

  override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    const t = gameState.levelTimeMs;
    const pose = this.playback.at(t);
    if (!pose) return;
    this.setPosition(pose.x, pose.y);
    this.setFrame(pose.frame);
    this.setFlipX(pose.flip);
    this.label.setPosition(pose.x, pose.y - 26);
    // Fade out once the echo has finished its run (it waits at the goal).
    const done = this.playback.finished(t);
    this.setAlpha(done ? 0.18 : 0.42);
    this.label.setText(done ? 'ECHO ✓' : 'ECHO');
  }
}
