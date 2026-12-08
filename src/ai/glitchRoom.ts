import { aiEnabled, askJson } from '@/ai/client';
import { lintLevel } from '@/utils/levelLint';
import { validateLevel } from '@/utils/validateLevel';
import type { LevelDef, SpawnSpec, ThemeName } from '@/types';

/**
 * Glitch Room: a bonus level built at runtime.
 *
 * The level is assembled from hand-made, tested *chunks* (a gap, a spike
 * run, a firewall gate, ...). A seeded random generator picks the chunk
 * order, so every seed gives a different but always-fair room. This is the
 * offline path and it never fails: if a room somehow did not pass the
 * validator and the reachability lint, the next seed is tried, and a fixed
 * room is the last resort.
 *
 * With an AI gateway configured, the model is asked to act as the level
 * designer: it picks the room's name, its chunk sequence and the terminal's
 * lines. Its answer is only a *plan*: it goes through a strict type guard,
 * is built by the same chunk code, and must pass the same validation before
 * it replaces the offline room. The model never writes raw map data.
 */

export const GLITCH_ID = 'G-1';
export const CHUNKS = [
  'flat',
  'gap',
  'spikes',
  'cipher',
  'spring',
  'firewall',
  'drone',
  'glyphGap',
  'platform',
] as const;
export type ChunkName = (typeof CHUNKS)[number];

export interface RoomPlan {
  name: string;
  chunks: ChunkName[];
  lines?: string[];
  theme?: ThemeName;
}

const HEIGHT = 17;
const FLOOR = 15; // top row of the ground
const THEMES: ThemeName[] = ['grid', 'relay', 'vault', 'corrupt', 'core'];

/** Small fast seeded PRNG (mulberry32). Same seed, same sequence. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Today's seed, so the room changes daily (YYYYMMDD). */
export function dailySeed(date = new Date()): number {
  return date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
}

class Canvas {
  readonly rows: string[][] = [];
  readonly objects: SpawnSpec[] = [];
  width = 0;

  constructor() {
    for (let y = 0; y < HEIGHT; y++) this.rows.push([]);
  }

  /** Append `w` empty columns and return the x where they start. */
  extend(w: number): number {
    const x0 = this.width;
    for (const row of this.rows) for (let i = 0; i < w; i++) row.push('.');
    this.width += w;
    return x0;
  }

  set(x: number, y: number, c: string): void {
    if (y >= 0 && y < HEIGHT && x >= 0 && x < this.width) this.rows[y][x] = c;
  }

  fill(x0: number, x1: number, y0: number, y1: number, c: string): void {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.set(x, y, c);
  }

  floor(x0: number, x1: number): void {
    this.fill(x0, x1, FLOOR, HEIGHT - 1, '#');
  }

  add(type: string, x: number, y: number, extra: Record<string, unknown> = {}): void {
    this.objects.push({ type, x, y, ...extra } as SpawnSpec);
  }

  coins(xs: number[], y: number): void {
    xs.forEach((x) => this.add('coin', x, y));
  }
}

/** Each chunk starts and ends on the floor, so any order connects. */
function drawChunk(c: Canvas, name: ChunkName, rand: () => number): void {
  const top = FLOOR - 1; // row the hero stands in
  switch (name) {
    case 'flat': {
      const x = c.extend(8);
      c.floor(x, x + 7);
      c.coins([x + 2, x + 3, x + 4], top - 1);
      if (rand() < 0.65) {
        c.add(rand() < 0.38 ? 'enemy.hopper' : 'enemy.walker', x + 5, top);
      }
      break;
    }
    case 'gap': {
      const x = c.extend(10);
      c.floor(x, x + 2);
      c.floor(x + 7, x + 9);
      c.coins([x + 4, x + 5], top - 3);
      break;
    }
    case 'spikes': {
      const x = c.extend(12);
      c.floor(x, x + 11);
      c.fill(x + 3, x + 8, top, top, '^');
      c.fill(x + 3, x + 8, top - 2, top - 2, '=');
      c.coins([x + 4, x + 6, x + 8], top - 3);
      break;
    }
    case 'cipher': {
      const x = c.extend(12);
      c.floor(x, x + 11);
      c.fill(x + 2, x + 4, top - 2, top - 2, 'A');
      c.fill(x + 6, x + 8, top - 5, top - 5, 'B');
      c.coins([x + 6, x + 7, x + 8], top - 6);
      break;
    }
    case 'spring': {
      const x = c.extend(11);
      c.floor(x, x + 10);
      c.set(x + 2, top, 'S');
      c.fill(x + 4, x + 9, top - 6, top - 6, '=');
      c.coins([x + 5, x + 7, x + 9], top - 7);
      break;
    }
    case 'firewall': {
      const x = c.extend(9);
      c.floor(x, x + 8);
      const on = 900 + Math.floor(rand() * 4) * 100;
      c.add('hazard.firewall', x + 4, top - 3, { length: 4, on, off: on + 600 });
      c.coins([x + 2, x + 6], top - 1);
      break;
    }
    case 'drone': {
      const x = c.extend(10);
      c.floor(x, x + 9);
      c.add('enemy.drone', x + 5, top - 5, { range: 8, cooldown: 1700 });
      c.coins([x + 2, x + 3, x + 7, x + 8], top - 1);
      break;
    }
    case 'glyphGap': {
      const x = c.extend(14);
      c.floor(x, x + 1);
      c.floor(x + 12, x + 13);
      c.add('dash.glyph', x + 6, top - 2);
      c.coins([x + 4, x + 8], top - 3);
      break;
    }
    case 'platform': {
      const x = c.extend(14);
      c.floor(x, x + 1);
      c.floor(x + 12, x + 13);
      c.add('platform.moving', x + 3, top - 1, { dx: 7, dy: 0, speed: 100 });
      c.coins([x + 5, x + 7, x + 9], top - 3);
      break;
    }
  }
}

const DEFAULT_LINES = [
  'You found a glitch in the network.',
  'This room rebuilds itself every day.',
  'Reach the uplink before it shifts again.',
];

/** Build a level from a plan. Pure: same plan, same level. */
export function buildRoom(plan: RoomPlan, seed: number): LevelDef {
  const rand = mulberry32(seed ^ 0x9e3779b9);
  const c = new Canvas();

  const start = c.extend(7);
  c.floor(start, start + 6);
  c.add('npc.keeper', start + 3, FLOOR - 1, {
    name: 'GL1TCH',
    lines: plan.lines && plan.lines.length > 0 ? plan.lines : DEFAULT_LINES,
  });

  plan.chunks.forEach((chunk, i) => {
    drawChunk(c, chunk, rand);
    if (i === Math.floor(plan.chunks.length / 2) - 1) {
      const x = c.extend(4);
      c.floor(x, x + 3);
      c.add('checkpoint', x + 2, FLOOR - 1);
    }
  });

  const end = c.extend(8);
  c.floor(end, end + 7);
  c.fill(end + 7, end + 7, 0, FLOOR - 1, '#');
  c.add('goal', end + 4, FLOOR - 1);

  return {
    id: GLITCH_ID,
    world: 2,
    name: plan.name,
    theme: plan.theme ?? THEMES[Math.floor(rand() * THEMES.length)],
    playerStart: { x: 1, y: FLOOR - 1 },
    hint: 'A Glitch Room: rebuilt from today’s seed. Every chunk is beatable.',
    legend: {
      '#': 'solid',
      '=': 'oneway',
      '^': 'spike',
      S: 'spring',
      A: 'cipherA',
      B: 'cipherB',
    },
    map: c.rows.map((r) => r.join('')),
    objects: c.objects,
  } as LevelDef;
}

const NAMES_A = ['Null', 'Echo', 'Stack', 'Packet', 'Kernel', 'Static', 'Phantom', 'Buffer'];
const NAMES_B = ['Garden', 'Spiral', 'Overflow', 'Maze', 'Drift', 'Relay', 'Fault', 'Loop'];

/** The offline plan for a seed: 6 chunks, never the same chunk twice in a row. */
export function seededPlan(seed: number): RoomPlan {
  const rand = mulberry32(seed);
  const chunks: ChunkName[] = [];
  while (chunks.length < 6) {
    const pick = CHUNKS[Math.floor(rand() * CHUNKS.length)];
    if (pick !== chunks[chunks.length - 1]) chunks.push(pick);
  }
  const name = `${NAMES_A[Math.floor(rand() * NAMES_A.length)]} ${
    NAMES_B[Math.floor(rand() * NAMES_B.length)]
  }`;
  return { name, chunks };
}

/** Format check plus reachability lint. */
export function roomIsPlayable(level: LevelDef): boolean {
  return validateLevel(level, level.id).errors.length === 0 && lintLevel(level).errors.length === 0;
}

/** A plain fixed room: the very last fallback. */
export function fallbackRoom(): LevelDef {
  return buildRoom({ name: 'Safe Mode', chunks: ['flat', 'gap', 'spikes', 'flat'] }, 1);
}

/** Offline generation. Always returns a playable room. */
export function generateRoom(seed: number): LevelDef {
  for (let i = 0; i < 20; i++) {
    const level = buildRoom(seededPlan(seed + i), seed + i);
    if (roomIsPlayable(level)) return level;
  }
  return fallbackRoom();
}

/** Strict guard for a model's plan. Unknown chunks or long text are rejected. */
export function isRoomPlan(value: unknown): value is RoomPlan {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  if (typeof v.name !== 'string' || v.name.trim().length < 3 || v.name.length > 28) return false;
  if (!Array.isArray(v.chunks) || v.chunks.length < 4 || v.chunks.length > 8) return false;
  if (!v.chunks.every((c) => typeof c === 'string' && (CHUNKS as readonly string[]).includes(c))) {
    return false;
  }
  if (v.lines !== undefined) {
    if (!Array.isArray(v.lines) || v.lines.length > 3) return false;
    if (!v.lines.every((l) => typeof l === 'string' && l.length > 0 && l.length <= 80))
      return false;
  }
  if (v.theme !== undefined && !(THEMES as string[]).includes(v.theme as string)) return false;
  return true;
}

export type PlanAsker = (prompt: string) => Promise<unknown>;

/**
 * Try to get an AI-designed room. Resolves to a validated level, or null on
 * any failure (no gateway, timeout, bad JSON, bad plan, unplayable room).
 */
export async function aiRoom(
  seed: number,
  enabled: () => boolean = aiEnabled,
  asker: PlanAsker = (prompt) => askJson(prompt, isRoomPlan, { timeoutMs: 6000, temperature: 0.9 }),
): Promise<LevelDef | null> {
  if (!enabled()) return null;
  try {
    const prompt =
      `Design a bonus room for a neon cyber platformer. Seed ${seed}. ` +
      `Return JSON {"name": string (2-3 words, max 28 chars), "chunks": array of 5-7 names from ` +
      `${JSON.stringify(CHUNKS)}, easy to hard, no name twice in a row, "lines": 3 short lines ` +
      `(max 70 chars) a glitchy terminal called GL1TCH says, "theme": one of ${JSON.stringify(THEMES)}}.`;
    const plan = await Promise.race([
      asker(prompt),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 6500)),
    ]);
    if (!isRoomPlan(plan)) return null;
    const level = buildRoom({ ...plan, name: plan.name.trim() }, seed);
    return roomIsPlayable(level) ? level : null;
  } catch {
    return null;
  }
}
