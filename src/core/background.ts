import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { TEX } from '@/core/textures';
import { seededRandom } from '@/utils/math';
import type { Theme } from '@/types';

export interface BackgroundOptions {
  /** Floating data motes drifting upward. Default true. */
  motes?: boolean;
  /** CRT scanlines over the whole view. Default true. */
  scanlines?: boolean;
}

/**
 * The Decodify skyline: a gradient sky, stars, two parallax layers of server
 * towers with lit windows, drifting data motes and faint scanlines.
 *
 * Everything is drawn from the theme's colours with a fixed seed, so a level
 * always looks the same and no image files are needed.
 */
export function createBackground(
  scene: Phaser.Scene,
  theme: Theme,
  widthPx: number,
  options: BackgroundOptions = {},
): void {
  scene.cameras.main.setBackgroundColor(theme.sky);
  const rand = seededRandom(1337);

  // Sky gradient, pinned to the camera.
  const sky = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH.background);
  sky.fillGradientStyle(theme.skyTop, theme.skyTop, theme.sky, theme.sky, 1);
  sky.fillRect(0, 0, GAME.WIDTH, GAME.HEIGHT);

  // Stars.
  const starWidth = widthPx * 0.05 + GAME.WIDTH;
  const stars = scene.add
    .graphics()
    .setScrollFactor(0.05)
    .setDepth(DEPTH.background + 1);
  for (let i = 0; i < Math.floor(starWidth / 9); i++) {
    stars.fillStyle(theme.cloud, 0.15 + rand() * 0.55);
    const size = rand() < 0.12 ? 2 : 1;
    stars.fillRect(
      Math.floor(rand() * starWidth),
      Math.floor(rand() * GAME.HEIGHT * 0.7),
      size,
      size,
    );
  }

  // A big dim "signal moon" with an orbit ring.
  const moon = scene.add
    .graphics()
    .setScrollFactor(0.02)
    .setDepth(DEPTH.hills - 2);
  moon.fillStyle(theme.accent, 0.08);
  moon.fillCircle(GAME.WIDTH - 170, 120, 86);
  moon.fillStyle(theme.accent, 0.14);
  moon.fillCircle(GAME.WIDTH - 170, 120, 58);
  moon.lineStyle(1, theme.accent, 0.3);
  moon.strokeEllipse(GAME.WIDTH - 170, 120, 250, 40);

  skyline(scene, theme.hillFar, theme.accent, 0.2, widthPx, 160, 300, DEPTH.hills, rand, 0.18);
  skyline(scene, theme.hillNear, theme.accent, 0.45, widthPx, 90, 220, DEPTH.hills + 1, rand, 0.3);

  if (options.motes !== false) {
    scene.add
      .particles(0, 0, TEX.pixel, {
        x: { min: 0, max: GAME.WIDTH },
        y: { min: GAME.HEIGHT * 0.2, max: GAME.HEIGHT + 10 },
        lifespan: 5200,
        speedY: { min: -26, max: -8 },
        speedX: { min: -6, max: 6 },
        scale: { min: 0.35, max: 0.9 },
        alpha: { start: 0.55, end: 0 },
        tint: theme.cloud,
        frequency: 220,
        quantity: 1,
      })
      .setScrollFactor(0)
      .setDepth(DEPTH.clouds);
  }

  if (options.scanlines !== false) {
    const lines = scene.add
      .graphics()
      .setScrollFactor(0)
      .setDepth(DEPTH.hud - 5);
    lines.fillStyle(0x000000, 0.07);
    for (let y = 0; y < GAME.HEIGHT; y += 3) lines.fillRect(0, y, GAME.WIDTH, 1);
  }
}

/** One parallax layer of towers with antennas and lit windows. */
function skyline(
  scene: Phaser.Scene,
  color: number,
  accent: number,
  scroll: number,
  widthPx: number,
  minH: number,
  maxH: number,
  depth: number,
  rand: () => number,
  windowAlpha: number,
): void {
  const layerWidth = widthPx * scroll + GAME.WIDTH + 120;
  const g = scene.add.graphics().setScrollFactor(scroll).setDepth(depth);
  let x = -40;
  while (x < layerWidth) {
    const w = 40 + Math.floor(rand() * 70);
    const h = minH + Math.floor(rand() * (maxH - minH));
    const top = GAME.HEIGHT - h;

    g.fillStyle(color, 1);
    g.fillRect(x, top, w, h);

    if (rand() < 0.45) {
      const ax = x + Math.floor(w / 2);
      g.fillRect(ax - 1, top - 26, 2, 26);
      g.fillStyle(accent, 0.8);
      g.fillRect(ax - 2, top - 28, 4, 3);
    }

    g.fillStyle(accent, windowAlpha);
    for (let wy = top + 10; wy < GAME.HEIGHT - 8; wy += 12) {
      for (let wx = x + 6; wx < x + w - 8; wx += 10) {
        if (rand() < 0.28) g.fillRect(wx, wy, 4, 3);
      }
    }

    x += w + 4 + Math.floor(rand() * 26);
  }
}
