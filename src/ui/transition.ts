import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';

/**
 * Glitch wipe between scenes: horizontal bars of static slide across the
 * screen, then `done` runs (usually a `scene.start`). Cheap, no shaders.
 */
export function glitchOut(scene: Phaser.Scene, done: () => void, ms = 260): void {
  const bars: Phaser.GameObjects.Rectangle[] = [];
  const rows = 12;
  const h = GAME.HEIGHT / rows;
  const colors = [0x5cf2ff, 0xff3d8b, 0x070a1c, 0x070a1c, 0x070a1c];
  for (let i = 0; i < rows; i++) {
    const fromLeft = i % 2 === 0;
    const bar = scene.add
      .rectangle(
        fromLeft ? -GAME.WIDTH : GAME.WIDTH * 2,
        i * h + h / 2,
        GAME.WIDTH,
        h + 1,
        colors[i % colors.length],
      )
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.overlay + 50);
    bars.push(bar);
    scene.tweens.add({
      targets: bar,
      x: GAME.WIDTH / 2,
      delay: Math.random() * ms * 0.4,
      duration: ms * 0.6,
      ease: 'Quad.easeIn',
      onComplete: () => bar.setFillStyle(0x070a1c),
    });
  }
  scene.time.delayedCall(ms + 20, done);
}

/** Matching glitch-in: bars slide away to reveal the new scene. */
export function glitchIn(scene: Phaser.Scene, ms = 300): void {
  const rows = 12;
  const h = GAME.HEIGHT / rows;
  for (let i = 0; i < rows; i++) {
    const bar = scene.add
      .rectangle(GAME.WIDTH / 2, i * h + h / 2, GAME.WIDTH, h + 1, 0x070a1c)
      .setScrollFactor(0)
      .setDepth(DEPTH.overlay + 50);
    scene.tweens.add({
      targets: bar,
      x: i % 2 === 0 ? GAME.WIDTH * 1.6 : -GAME.WIDTH * 0.6,
      delay: Math.random() * ms * 0.4,
      duration: ms * 0.6,
      ease: 'Quad.easeOut',
      onComplete: () => bar.destroy(),
    });
  }
}
