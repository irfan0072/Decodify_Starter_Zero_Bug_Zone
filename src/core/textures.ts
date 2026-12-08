import Phaser from 'phaser';
import { hex } from '@/config/theme';
import { seededRandom } from '@/utils/math';
import type { Theme } from '@/types';

/**
 * All art in Decodify is **generated at runtime** with the canvas API.
 *
 * That is a deliberate choice:
 *  - no external asset downloads, no licensing questions
 *  - every pixel is replaceable — see docs/ASSETS.md
 *  - one neon palette keeps the whole game visually cohesive
 *
 * Tiles are generated per theme (`themeTiles`), everything else once at boot.
 */

export const TEX = {
  hero: 'hero',
  walker: 'walker',
  npc: 'npc',
  coin: 'coin',
  goal: 'goal',
  spring: 'spring',
  spike: 'spike',
  platform: 'platform',
  particle: 'particle',
  pixel: 'pixel',
  checkpoint: 'checkpoint',
  dashGlyph: 'dash-glyph',
  cipherA: 'cipher-a',
  cipherB: 'cipher-b',
  drone: 'drone',
  bolt: 'bolt',
  hopper: 'hopper',
} as const;

/** The hero sheet is 8 frames of 32×32, laid out left to right. */
export const HERO_FRAME_SIZE = 32;
export const HERO_FRAME_COUNT = 8;

/** Shared palette for sprites that look the same in every sector. */
export const PALETTE = {
  ink: '#070a16',
  shell: '#e9f1ff',
  shellShade: '#9fb1d4',
  visor: '#0a1024',
  cyan: '#5cf2ff',
  magenta: '#ff3d8b',
  amber: '#ffb347',
  lime: '#b6ff5c',
  danger: '#ff4d6d',
  steel: '#2a3352',
  steelLight: '#44527c',
} as const;

type Ctx = CanvasRenderingContext2D;

function makeCanvas(
  scene: Phaser.Scene,
  key: string,
  width: number,
  height: number,
  draw: (ctx: Ctx) => void,
): void {
  if (scene.textures.exists(key)) return;
  const texture = scene.textures.createCanvas(key, width, height);
  if (!texture) return;
  const ctx = texture.getContext();
  ctx.imageSmoothingEnabled = false;
  draw(ctx);
  texture.refresh();
}

function rounded(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function circle(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.closePath();
}

function rgba(color: number, alpha: number): string {
  const r = (color >> 16) & 0xff;
  const g = (color >> 8) & 0xff;
  const b = color & 0xff;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/* ------------------------------------------------------------ theme tiles */

/** Circuit-board block: dark body, crisp micro-traces, rivets & glowing nodes. */
function drawCircuit(ctx: Ctx, theme: Theme, seed: number): void {
  ctx.fillStyle = hex(theme.tileBody);
  ctx.fillRect(0, 0, 32, 32);

  const rand = seededRandom(seed);
  ctx.strokeStyle = rgba(theme.tileLine, 1);
  ctx.lineWidth = 1;
  for (let i = 0; i < 4; i++) {
    const y = 5 + Math.floor(rand() * 22) + 0.5;
    const x0 = Math.floor(rand() * 10);
    const x1 = 14 + Math.floor(rand() * 16);
    ctx.beginPath();
    ctx.moveTo(x0, y);
    ctx.lineTo(x1, y);
    ctx.lineTo(x1, Math.min(31, y + 6));
    ctx.stroke();
    ctx.fillStyle = rgba(theme.accent, 0.32);
    ctx.fillRect(x1 - 1, Math.min(30, y + 5), 3, 3);
  }

  // Corner panel rivets
  ctx.fillStyle = rgba(theme.tileLine, 0.9);
  ctx.fillRect(2, 2, 2, 2);
  ctx.fillRect(28, 28, 2, 2);

  // bevel
  ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.fillRect(0, 0, 32, 1);
  ctx.fillRect(0, 0, 1, 32);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
  ctx.fillRect(0, 31, 32, 1);
  ctx.fillRect(31, 0, 1, 32);
}

/** Top tile: circuit block with a layered neon trim & energy vents. */
function drawCircuitTop(ctx: Ctx, theme: Theme): void {
  drawCircuit(ctx, theme, 11);
  ctx.fillStyle = rgba(theme.accent, 0.24);
  ctx.fillRect(0, 3, 32, 6);
  ctx.fillStyle = hex(theme.accent);
  ctx.fillRect(0, 0, 32, 3);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.fillRect(0, 0, 32, 1);
  // Tile seam + energy vent pips
  ctx.fillStyle = hex(theme.tileBody);
  ctx.fillRect(15, 1, 2, 2);
  ctx.fillStyle = rgba(theme.accent, 0.55);
  ctx.fillRect(6, 5, 4, 1);
  ctx.fillRect(22, 5, 4, 1);
}

/** One-way ledge: sleek neon bridge rail with glowing under-lights. */
function drawRail(ctx: Ctx, theme: Theme): void {
  ctx.clearRect(0, 0, 32, 32);
  ctx.fillStyle = rgba(theme.accent, 0.14);
  ctx.fillRect(0, 12, 32, 3);
  ctx.fillStyle = hex(theme.tileBody);
  ctx.fillRect(0, 3, 32, 9);
  ctx.fillStyle = hex(theme.accent);
  ctx.fillRect(0, 3, 32, 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.fillRect(0, 3, 32, 1);
  ctx.fillStyle = rgba(theme.accent, 0.48);
  for (let x = 2; x < 32; x += 6) ctx.fillRect(x, 7, 3, 2);
  ctx.fillStyle = rgba(theme.tileLine, 1);
  ctx.fillRect(5, 12, 2, 6);
  ctx.fillRect(25, 12, 2, 6);
}

export interface ThemeTileKeys {
  top: string;
  fill: string;
  oneway: string;
}

/**
 * Tile textures for one theme, created on first use and cached by colour.
 * Two themes with the same palette (the legacy aliases) share textures.
 */
export function themeTiles(scene: Phaser.Scene, theme: Theme): ThemeTileKeys {
  const id = `${theme.accent.toString(16)}-${theme.tileBody.toString(16)}`;
  const keys: ThemeTileKeys = {
    top: `tile-top-${id}`,
    fill: `tile-fill-${id}`,
    oneway: `tile-rail-${id}`,
  };
  makeCanvas(scene, keys.top, 32, 32, (ctx) => drawCircuitTop(ctx, theme));
  makeCanvas(scene, keys.fill, 32, 32, (ctx) => drawCircuit(ctx, theme, 29));
  makeCanvas(scene, keys.oneway, 32, 32, (ctx) => drawRail(ctx, theme));
  return keys;
}

/* ---------------------------------------------------------------- hazards */

/** Corrupted data spikes: red energy shards on a dark emitter strip. */
function drawSpike(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  ctx.fillStyle = '#1a0d18';
  ctx.fillRect(1, 26, 30, 6);
  ctx.fillStyle = PALETTE.danger;
  ctx.fillRect(1, 26, 30, 1);

  for (let i = 0; i < 4; i++) {
    const x = 2 + i * 7;
    const tip = i % 2 === 0 ? 11 : 14;
    ctx.fillStyle = 'rgba(255, 77, 109, 0.25)';
    ctx.beginPath();
    ctx.moveTo(x - 1, 26);
    ctx.lineTo(x + 3.5, tip - 3);
    ctx.lineTo(x + 8, 26);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = PALETTE.danger;
    ctx.beginPath();
    ctx.moveTo(x, 26);
    ctx.lineTo(x + 3.5, tip);
    ctx.lineTo(x + 7, 26);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffd0da';
    ctx.fillRect(x + 3, tip + 3, 1, 26 - tip - 6);
  }
}

/** Boost pad: chevrons on a dark base, the plate squashes when used. */
function drawSpring(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  ctx.fillStyle = PALETTE.steel;
  rounded(ctx, 2, 26, 28, 6, 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.steelLight;
  ctx.fillRect(4, 26, 24, 1);

  ctx.fillStyle = 'rgba(182, 255, 92, 0.22)';
  ctx.fillRect(6, 14, 20, 12);

  ctx.strokeStyle = PALETTE.lime;
  ctx.lineWidth = 2;
  for (const y of [24, 19]) {
    ctx.beginPath();
    ctx.moveTo(9, y);
    ctx.lineTo(16, y - 4);
    ctx.lineTo(23, y);
    ctx.stroke();
  }

  ctx.fillStyle = PALETTE.lime;
  rounded(ctx, 4, 10, 24, 4, 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(6, 10, 20, 1);
}

/** Hover pad: dark slab, cyan running lights, thruster glow underneath. */
function drawPlatform(ctx: Ctx): void {
  ctx.clearRect(0, 0, 96, 24);
  ctx.fillStyle = 'rgba(92, 242, 255, 0.18)';
  rounded(ctx, 6, 18, 84, 6, 3);
  ctx.fill();

  ctx.fillStyle = PALETTE.steel;
  rounded(ctx, 0, 3, 96, 16, 4);
  ctx.fill();
  ctx.fillStyle = PALETTE.steelLight;
  ctx.fillRect(3, 3, 90, 3);
  ctx.fillStyle = PALETTE.cyan;
  ctx.fillRect(2, 3, 92, 1);

  ctx.fillStyle = PALETTE.ink;
  ctx.fillRect(6, 10, 84, 4);
  ctx.fillStyle = PALETTE.cyan;
  for (let x = 10; x < 88; x += 12) ctx.fillRect(x, 11, 5, 2);

  ctx.fillStyle = PALETTE.cyan;
  [14, 48, 82].forEach((x) => ctx.fillRect(x - 3, 19, 6, 2));
}

/* ------------------------------------------------------------------ items */

/** Data shard: a faceted crystal. White highlights so it can be tinted. */
function drawCoin(ctx: Ctx): void {
  ctx.clearRect(0, 0, 24, 24);
  ctx.fillStyle = 'rgba(92, 242, 255, 0.25)';
  ctx.beginPath();
  ctx.moveTo(12, 0);
  ctx.lineTo(23, 11);
  ctx.lineTo(12, 24);
  ctx.lineTo(1, 11);
  ctx.closePath();
  ctx.fill();

  const facet = (points: Array<[number, number]>, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.closePath();
    ctx.fill();
  };
  facet(
    [
      [12, 2],
      [12, 22],
      [3, 11],
    ],
    '#2fc6e0',
  );
  facet(
    [
      [12, 2],
      [21, 11],
      [12, 22],
    ],
    '#8ff8ff',
  );
  facet(
    [
      [12, 2],
      [16, 11],
      [12, 14],
      [8, 11],
    ],
    '#e6ffff',
  );
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(10, 5, 2, 3);
}

/** Uplink: an antenna pylon firing a beam of light upward. 32×96. */
function drawGoal(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 96);

  // beam
  const beam = ctx.createLinearGradient(0, 0, 0, 80);
  beam.addColorStop(0, 'rgba(92, 242, 255, 0)');
  beam.addColorStop(1, 'rgba(92, 242, 255, 0.55)');
  ctx.fillStyle = beam;
  ctx.fillRect(9, 0, 14, 80);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.fillRect(15, 8, 2, 72);

  // pylon
  ctx.fillStyle = PALETTE.steel;
  ctx.beginPath();
  ctx.moveTo(4, 96);
  ctx.lineTo(10, 70);
  ctx.lineTo(22, 70);
  ctx.lineTo(28, 96);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.steelLight;
  ctx.fillRect(10, 70, 12, 3);

  // emitter ring
  ctx.strokeStyle = PALETTE.cyan;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(16, 70, 10, 3, 0, 0, Math.PI * 2);
  ctx.stroke();

  // status lights
  ctx.fillStyle = PALETTE.cyan;
  for (let y = 78; y < 94; y += 5) ctx.fillRect(15, y, 2, 2);
}

/** Terminal bot NPC: squat robot with a green text screen for a face. */
function drawNpc(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  ctx.strokeStyle = PALETTE.steelLight;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(22, 7);
  ctx.lineTo(24, 2);
  ctx.stroke();
  circle(ctx, 24, 2, 2);
  ctx.fillStyle = PALETTE.amber;
  ctx.fill();

  ctx.fillStyle = PALETTE.steel;
  rounded(ctx, 5, 6, 22, 22, 5);
  ctx.fill();
  ctx.fillStyle = PALETTE.steelLight;
  rounded(ctx, 5, 6, 22, 4, 2);
  ctx.fill();

  ctx.fillStyle = '#04140c';
  rounded(ctx, 8, 11, 16, 11, 2);
  ctx.fill();
  ctx.fillStyle = '#6dff9e';
  ctx.fillRect(10, 13, 7, 1);
  ctx.fillRect(10, 16, 11, 1);
  ctx.fillRect(10, 19, 4, 1);
  ctx.fillRect(15, 19, 2, 1);

  ctx.fillStyle = PALETTE.ink;
  ctx.fillRect(8, 28, 5, 3);
  ctx.fillRect(19, 28, 5, 3);
}

/** Glitch bug: armoured cyber-crawler with glowing circuits & scanner eye. Two frames. */
function drawWalker(ctx: Ctx): void {
  ctx.clearRect(0, 0, 64, 32);
  const frame = (ox: number, squash: number, legShift: number) => {
    const h = 17 + squash;
    const top = 28 - h;

    // Ground glow shadow
    ctx.fillStyle = 'rgba(255, 61, 139, 0.22)';
    ctx.fillRect(ox + 6, 29, 20, 3);

    // Mechanical legs
    ctx.strokeStyle = '#ff3d8b';
    ctx.lineWidth = 2;
    for (const [x, dir] of [
      [9, -1],
      [16, 0],
      [23, 1],
    ] as const) {
      ctx.beginPath();
      ctx.moveTo(ox + x, 25);
      ctx.lineTo(ox + x + dir * 3 + legShift, 31);
      ctx.stroke();
    }

    // Armored carapace
    ctx.fillStyle = '#240b24';
    rounded(ctx, ox + 4, top - 1, 24, h + 1, 8);
    ctx.fill();
    ctx.fillStyle = '#c41f66';
    rounded(ctx, ox + 5, top, 22, h, 8);
    ctx.fill();
    ctx.fillStyle = PALETTE.magenta;
    rounded(ctx, ox + 7, top + 1, 18, 6, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.fillRect(ox + 10, top + 1, 12, 1);

    // Antenna spikes
    ctx.fillStyle = PALETTE.cyan;
    ctx.fillRect(ox + 9, top - 3, 2, 3);
    ctx.fillRect(ox + 21, top - 3, 2, 3);

    // Glitch stripes
    ctx.fillStyle = 'rgba(92, 242, 255, 0.85)';
    ctx.fillRect(ox + 4 + legShift, top + h - 6, 6, 1);
    ctx.fillRect(ox + 20 - legShift, top + 5, 7, 1);

    // Scanner eye
    ctx.fillStyle = '#ffffff';
    circle(ctx, ox + 16, top + 9, 5.2);
    ctx.fill();
    ctx.fillStyle = PALETTE.ink;
    circle(ctx, ox + 14.5 + legShift * 0.4, top + 9.5, 2.5);
    ctx.fill();
    ctx.fillStyle = PALETTE.danger;
    circle(ctx, ox + 14.5 + legShift * 0.4, top + 9.5, 1.2);
    ctx.fill();
  };
  frame(0, 0, 1);
  frame(32, 2, -1);
}

/** Cyber Hopper: amber/cyan mech-leaper with coiled shock legs. Two frames (idle / leap). */
function drawHopper(ctx: Ctx): void {
  ctx.clearRect(0, 0, 64, 32);
  const frame = (ox: number, leap: boolean) => {
    const bodyY = leap ? 8 : 13;
    // Shadow
    ctx.fillStyle = 'rgba(255, 179, 71, 0.24)';
    ctx.fillRect(ox + 7, 29, 18, 2);

    // Coiled spring legs
    ctx.strokeStyle = PALETTE.amber;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ox + 9, bodyY + 10);
    ctx.lineTo(ox + 5, leap ? 28 : 23);
    ctx.lineTo(ox + 10, 30);
    ctx.moveTo(ox + 23, bodyY + 10);
    ctx.lineTo(ox + 27, leap ? 28 : 23);
    ctx.lineTo(ox + 22, 30);
    ctx.stroke();

    // Armored chassis
    ctx.fillStyle = '#33200a';
    rounded(ctx, ox + 6, bodyY, 20, 13, 5);
    ctx.fill();
    ctx.fillStyle = PALETTE.amber;
    rounded(ctx, ox + 7, bodyY + 1, 18, 5, 3);
    ctx.fill();
    ctx.fillStyle = '#fff3d1';
    ctx.fillRect(ox + 10, bodyY + 1, 12, 1);

    // Visor & cyan optic
    ctx.fillStyle = PALETTE.ink;
    ctx.fillRect(ox + 9, bodyY + 6, 14, 5);
    ctx.fillStyle = leap ? PALETTE.danger : PALETTE.cyan;
    ctx.fillRect(ox + 11, bodyY + 7, 4, 3);
    ctx.fillRect(ox + 17, bodyY + 7, 4, 3);
  };
  frame(0, false);
  frame(32, true);
}

/* ------------------------------------------------------------------- hero */

/**
 * GLYPH, the decoder bot. Upgraded pro cyber-armor, glowing visor bloom,
 * animated arm swing, and thruster jets on jump/fall.
 * Frame contract unchanged: 0 idle | 1 2 3 4 run | 5 jump | 6 fall | 7 hurt
 */
function drawHero(ctx: Ctx): void {
  const drawFrame = (index: number) => {
    const ox = index * HERO_FRAME_SIZE;
    ctx.save();
    ctx.clearRect(ox, 0, 32, 32);

    const isRun = index >= 1 && index <= 4;
    const phase = isRun ? index - 1 : 0;
    const bob = isRun && phase % 2 === 1 ? 1 : 0;
    const hurt = index === 7;
    const jump = index === 5;
    const fall = index === 6;

    let footA = 26;
    let footB = 26;
    let offA = -6;
    let offB = 2;

    if (isRun) {
      const swing = [0, 2, 0, -2][phase] ?? 0;
      const lift = [0, 1, 0, 1][phase] ?? 0;
      offA = -6 + swing;
      offB = 2 - swing;
      footA = 26 - lift;
      footB = 26 - (1 - lift);
    } else if (jump) {
      footA = 24;
      footB = 24;
      offA = -5;
      offB = 1;
    } else if (fall || hurt) {
      offA = -8;
      offB = 4;
    }

    // Thruster flare under boots during jump/fall
    if (jump || fall) {
      ctx.fillStyle = jump ? 'rgba(92, 242, 255, 0.85)' : 'rgba(92, 242, 255, 0.45)';
      ctx.fillRect(ox + 16 + offA + 1, footA + 4, 4, jump ? 4 : 2);
      ctx.fillRect(ox + 16 + offB + 1, footB + 4, 4, jump ? 4 : 2);
      if (jump) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(ox + 16 + offA + 2, footA + 4, 2, 2);
        ctx.fillRect(ox + 16 + offB + 2, footB + 4, 2, 2);
      }
    }

    // feet
    ctx.fillStyle = PALETTE.steel;
    rounded(ctx, ox + 16 + offA, footA, 6, 4, 2);
    ctx.fill();
    rounded(ctx, ox + 16 + offB, footB, 6, 4, 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.cyan;
    ctx.fillRect(ox + 17 + offA, footA + 3, 4, 1);
    ctx.fillRect(ox + 17 + offB, footB + 3, 4, 1);

    // antenna with glowing halo
    const tilt = jump ? -1 : fall ? 1 : 0;
    ctx.strokeStyle = PALETTE.shellShade;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(ox + 16, 7 + bob);
    ctx.lineTo(ox + 16 + tilt * 2, 3 + bob);
    ctx.stroke();
    circle(ctx, ox + 16 + tilt * 2, 2.5 + bob, 3.2);
    ctx.fillStyle = hurt ? 'rgba(255, 77, 109, 0.35)' : 'rgba(255, 61, 139, 0.35)';
    ctx.fill();
    circle(ctx, ox + 16 + tilt * 2, 2.5 + bob, 1.9);
    ctx.fillStyle = hurt ? PALETTE.danger : PALETTE.magenta;
    ctx.fill();

    // shell + shoulder trim
    ctx.fillStyle = PALETTE.shell;
    rounded(ctx, ox + 8, 7 + bob, 16, 20, 6);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(ox + 11, 7 + bob, 10, 1);
    ctx.fillStyle = PALETTE.shellShade;
    rounded(ctx, ox + 8, 21 + bob, 16, 6, 4);
    ctx.fill();

    // visor with bloom
    ctx.fillStyle = PALETTE.visor;
    rounded(ctx, ox + 10, 10 + bob, 14, 7, 3);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(ox + 11, 10 + bob, 6, 1);

    if (hurt) {
      ctx.strokeStyle = PALETTE.danger;
      ctx.lineWidth = 1.3;
      [14, 20].forEach((x) => {
        ctx.beginPath();
        ctx.moveTo(ox + x - 1.5, 12 + bob);
        ctx.lineTo(ox + x + 1.5, 15 + bob);
        ctx.moveTo(ox + x + 1.5, 12 + bob);
        ctx.lineTo(ox + x - 1.5, 15 + bob);
        ctx.stroke();
      });
    } else {
      ctx.fillStyle = 'rgba(92, 242, 255, 0.3)';
      ctx.fillRect(ox + 12, 11 + bob, 5, 5);
      ctx.fillRect(ox + 18, 11 + bob, 5, 5);
      ctx.fillStyle = PALETTE.cyan;
      const eyeH = jump ? 2 : 3;
      ctx.fillRect(ox + 13, 12 + bob, 3, eyeH);
      ctx.fillRect(ox + 19, 12 + bob, 3, eyeH);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(ox + 13, 12 + bob, 1, 1);
      ctx.fillRect(ox + 19, 12 + bob, 1, 1);
    }

    // chest core
    ctx.fillStyle = PALETTE.steel;
    ctx.fillRect(ox + 13, 18 + bob, 6, 4);
    ctx.fillStyle = hurt ? PALETTE.danger : PALETTE.cyan;
    ctx.fillRect(ox + 14, 19 + bob, 4, 2);

    // swinging arms
    const armShift = isRun ? ([0, -1, 0, 1][phase] ?? 0) : 0;
    ctx.fillStyle = PALETTE.shellShade;
    if (jump) {
      rounded(ctx, ox + 5, 9 + bob, 4, 8, 2);
      ctx.fill();
      rounded(ctx, ox + 23, 9 + bob, 4, 8, 2);
      ctx.fill();
    } else {
      rounded(ctx, ox + 5, 15 + bob + armShift, 4, 7, 2);
      ctx.fill();
      rounded(ctx, ox + 23, 15 + bob - armShift, 4, 7, 2);
      ctx.fill();
    }

    // outline
    ctx.strokeStyle = 'rgba(7, 10, 22, 0.78)';
    ctx.lineWidth = 1;
    rounded(ctx, ox + 8, 7 + bob, 16, 20, 6);
    ctx.stroke();

    ctx.restore();
  };

  for (let i = 0; i < HERO_FRAME_COUNT; i++) drawFrame(i);
}

/** Relay beacon: a thin mast with a lamp housing. 32×64, bottom-anchored. */
function drawCheckpoint(ctx: Ctx): void {
  ctx.fillStyle = PALETTE.steel;
  rounded(ctx, 6, 56, 20, 8, 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.steelLight;
  ctx.fillRect(8, 56, 16, 2);
  ctx.fillStyle = '#5b6c8a';
  ctx.fillRect(14, 18, 4, 38);
  ctx.fillStyle = '#8fa3c4';
  ctx.fillRect(14, 18, 1, 38);
  ctx.fillStyle = '#44536e';
  for (let y = 24; y < 54; y += 8) ctx.fillRect(11, y, 10, 2);
  // lamp housing (the lit lamp is a separate glow object on top)
  circle(ctx, 16, 12, 8);
  ctx.fillStyle = '#2a3446';
  ctx.fill();
}

/** Dash Glyph: a spinning ring with a forward chevron. White, tinted in game. */
function drawDashGlyph(ctx: Ctx): void {
  ctx.clearRect(0, 0, 28, 28);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 5;
  circle(ctx, 14, 14, 10);
  ctx.stroke();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  circle(ctx, 14, 14, 10);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(10, 8);
  ctx.lineTo(19, 14);
  ctx.lineTo(10, 20);
  ctx.lineTo(12, 14);
  ctx.closePath();
  ctx.fill();
}

/**
 * Cipher block. Family A is cyan with a triangle mark, family B magenta with
 * a ring mark, so the two read apart without relying on colour alone.
 */
function drawCipher(ctx: Ctx, color: string, mark: 'tri' | 'ring'): void {
  ctx.clearRect(0, 0, 32, 32);
  ctx.fillStyle = '#0a0f22';
  ctx.fillRect(1, 1, 30, 30);
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = color;
  for (let i = -32; i < 32; i += 6) {
    ctx.beginPath();
    ctx.moveTo(i, 32);
    ctx.lineTo(i + 3, 32);
    ctx.lineTo(i + 35, 0);
    ctx.lineTo(i + 32, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.strokeRect(2, 2, 28, 28);
  ctx.fillStyle = color;
  if (mark === 'tri') {
    ctx.beginPath();
    ctx.moveTo(16, 9);
    ctx.lineTo(23, 22);
    ctx.lineTo(9, 22);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.lineWidth = 3;
    circle(ctx, 16, 16, 6);
    ctx.stroke();
  }
}

/** Sentry drone: armoured hexagon, side rotors, a red eye. 32×32. */
function drawDrone(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  // rotors
  ctx.fillStyle = PALETTE.steelLight;
  ctx.fillRect(0, 7, 9, 2);
  ctx.fillRect(23, 7, 9, 2);
  ctx.fillStyle = PALETTE.steel;
  ctx.fillRect(4, 8, 3, 6);
  ctx.fillRect(25, 8, 3, 6);
  // hull
  ctx.fillStyle = PALETTE.steel;
  ctx.beginPath();
  ctx.moveTo(10, 8);
  ctx.lineTo(22, 8);
  ctx.lineTo(28, 17);
  ctx.lineTo(22, 27);
  ctx.lineTo(10, 27);
  ctx.lineTo(4, 17);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.steelLight;
  ctx.fillRect(10, 8, 12, 3);
  // eye socket + eye
  circle(ctx, 16, 18, 6);
  ctx.fillStyle = PALETTE.ink;
  ctx.fill();
  circle(ctx, 16, 18, 3.5);
  ctx.fillStyle = PALETTE.danger;
  ctx.fill();
  circle(ctx, 15, 17, 1.2);
  ctx.fillStyle = '#ffd0da';
  ctx.fill();
  // antenna
  ctx.fillStyle = PALETTE.danger;
  ctx.fillRect(15, 3, 2, 5);
}

/** Drone bolt: a hot red core with a soft glow. 14×14. */
function drawBolt(ctx: Ctx): void {
  ctx.clearRect(0, 0, 14, 14);
  circle(ctx, 7, 7, 7);
  ctx.fillStyle = 'rgba(255, 77, 109, 0.3)';
  ctx.fill();
  circle(ctx, 7, 7, 4.5);
  ctx.fillStyle = PALETTE.danger;
  ctx.fill();
  circle(ctx, 7, 7, 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
}

/* ------------------------------------------------------------------- entry */

export function createGameTextures(scene: Phaser.Scene): void {
  makeCanvas(scene, TEX.spike, 32, 32, drawSpike);
  makeCanvas(scene, TEX.spring, 32, 32, drawSpring);
  makeCanvas(scene, TEX.platform, 96, 24, drawPlatform);
  makeCanvas(scene, TEX.coin, 24, 24, drawCoin);
  makeCanvas(scene, TEX.goal, 32, 96, drawGoal);
  makeCanvas(scene, TEX.npc, 32, 32, drawNpc);
  makeCanvas(scene, TEX.walker, 64, 32, drawWalker);
  makeCanvas(scene, TEX.checkpoint, 32, 64, drawCheckpoint);
  makeCanvas(scene, TEX.dashGlyph, 28, 28, drawDashGlyph);
  makeCanvas(scene, TEX.drone, 32, 32, drawDrone);
  makeCanvas(scene, TEX.bolt, 14, 14, drawBolt);
  makeCanvas(scene, TEX.hopper, 64, 32, drawHopper);
  makeCanvas(scene, TEX.cipherA, 32, 32, (ctx) => drawCipher(ctx, PALETTE.cyan, 'tri'));
  makeCanvas(scene, TEX.cipherB, 32, 32, (ctx) => drawCipher(ctx, PALETTE.magenta, 'ring'));
  makeCanvas(scene, TEX.particle, 8, 8, (ctx) => {
    circle(ctx, 4, 4, 4);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  });
  makeCanvas(scene, TEX.pixel, 4, 4, (ctx) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 4, 4);
  });

  // Hero, walker, and hopper are strips, so we slice them into frames manually.
  makeCanvas(scene, TEX.hero, HERO_FRAME_SIZE * HERO_FRAME_COUNT, HERO_FRAME_SIZE, drawHero);
  addStripFrames(scene, TEX.hero, HERO_FRAME_COUNT, HERO_FRAME_SIZE);
  addStripFrames(scene, TEX.walker, 2, 32);
  addStripFrames(scene, TEX.hopper, 2, 32);
}

function addStripFrames(scene: Phaser.Scene, key: string, count: number, size: number): void {
  const texture = scene.textures.get(key);
  if (texture.frameTotal > 1) return;
  for (let i = 0; i < count; i++) {
    texture.add(i, 0, i * size, 0, size, size);
  }
}
