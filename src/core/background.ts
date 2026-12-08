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
  /** Animated horizon grid lines (great for menus). Default false. */
  cyberGrid?: boolean;
}

/**
 * The Decodify skyline: a gradient sky, twinkling stars, a pulsing signal moon,
 * two parallax layers of server towers with glowing antennas, drifting data
 * motes and subtle scanlines.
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

  // Stars (two depth layers so subtle twinkle feels alive).
  const starWidth = widthPx * 0.05 + GAME.WIDTH;
  const stars = scene.add
    .graphics()
    .setScrollFactor(0.05)
    .setDepth(DEPTH.background + 1);
  const starsBright = scene.add
    .graphics()
    .setScrollFactor(0.08)
    .setDepth(DEPTH.background + 2);

  for (let i = 0; i < Math.floor(starWidth / 9); i++) {
    const sx = Math.floor(rand() * starWidth);
    const sy = Math.floor(rand() * GAME.HEIGHT * 0.72);
    const size = rand() < 0.14 ? 2 : 1;
    const layer = rand() < 0.28 ? starsBright : stars;
    layer.fillStyle(theme.cloud, 0.2 + rand() * 0.6);
    layer.fillRect(sx, sy, size, size);
  }
  scene.tweens.add({
    targets: starsBright,
    alpha: { from: 0.45, to: 1 },
    duration: 1800,
    yoyo: true,
    repeat: -1,
    ease: 'Sine.easeInOut',
  });

  // Pulsing "signal moon" with an orbit ring.
  const moonX = GAME.WIDTH - 170;
  const moonY = 120;
  const moonPulse = scene.add
    .circle(moonX, moonY, 94, theme.accent, 0.08)
    .setScrollFactor(0.02)
    .setDepth(DEPTH.hills - 3)
    .setBlendMode(Phaser.BlendModes.ADD);
  scene.tweens.add({
    targets: moonPulse,
    scale: { from: 0.94, to: 1.1 },
    alpha: { from: 0.05, to: 0.14 },
    duration: 2800,
    yoyo: true,
    repeat: -1,
    ease: 'Sine.easeInOut',
  });

  const moon = scene.add
    .graphics()
    .setScrollFactor(0.02)
    .setDepth(DEPTH.hills - 2);
  moon.fillStyle(theme.accent, 0.08);
  moon.fillCircle(moonX, moonY, 86);
  moon.fillStyle(theme.accent, 0.14);
  moon.fillCircle(moonX, moonY, 58);
  moon.lineStyle(1, theme.accent, 0.35);
  moon.strokeEllipse(moonX, moonY, 250, 40);

  skyline(scene, theme.hillFar, theme.accent, 0.2, widthPx, 160, 300, DEPTH.hills, rand, 0.18);
  skyline(scene, theme.hillNear, theme.accent, 0.45, widthPx, 90, 220, DEPTH.hills + 1, rand, 0.3);

  if (options.cyberGrid) {
    drawCyberGrid(scene, theme.accent);
  }

  if (options.motes !== false) {
    scene.add
      .particles(0, 0, TEX.pixel, {
        x: { min: 0, max: GAME.WIDTH },
        y: { min: GAME.HEIGHT * 0.15, max: GAME.HEIGHT + 10 },
        lifespan: 5200,
        speedY: { min: -28, max: -9 },
        speedX: { min: -7, max: 7 },
        scale: { min: 0.4, max: 1.0 },
        alpha: { start: 0.6, end: 0 },
        tint: theme.cloud,
        frequency: 190,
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

/** Animated perspective cyber grid along the lower horizon for menu scenes. */
function drawCyberGrid(scene: Phaser.Scene, accent: number): void {
  const horizonY = GAME.HEIGHT - 124;
  const g = scene.add
    .graphics()
    .setScrollFactor(0)
    .setDepth(DEPTH.hills + 2);

  g.fillGradientStyle(accent, accent, 0x050814, 0x050814, 0.08, 0.08, 0.35, 0.35);
  g.fillRect(0, horizonY, GAME.WIDTH, GAME.HEIGHT - horizonY);

  g.lineStyle(1, accent, 0.28);
  g.lineBetween(0, horizonY, GAME.WIDTH, horizonY);

  const cx = GAME.WIDTH / 2;
  for (let i = -8; i <= 8; i++) {
    g.lineStyle(1, accent, 0.16);
    g.lineBetween(cx + i * 38, horizonY, cx + i * 110, GAME.HEIGHT);
  }

  // Scrolling horizontal scan bars across the perspective plane.
  for (let k = 0; k < 5; k++) {
    const bar = scene.add
      .rectangle(GAME.WIDTH / 2, horizonY + 8 + k * 24, GAME.WIDTH, 1.5, accent, 0.26)
      .setScrollFactor(0)
      .setDepth(DEPTH.hills + 2);
    scene.tweens.add({
      targets: bar,
      y: GAME.HEIGHT + 4,
      alpha: { from: 0.12, to: 0.36 },
      duration: 2400 - k * 140,
      repeat: -1,
      delay: k * 420,
      ease: 'Quad.easeIn',
      onRepeat: () => {
        bar.setY(horizonY + 2);
      },
    });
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
      g.fillStyle(accent, 0.85);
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
