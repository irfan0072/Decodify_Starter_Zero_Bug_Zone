import { kindForChar } from '../data/legend';
import type { LevelDef, SpawnSpec, TileKind } from '../types';

/**
 * Static playability check for a level ("can this be beaten on paper?").
 *
 * `validateLevel` checks the *format*; this checks the *design* with a coarse
 * model of GLYPH's movement, in tiles:
 *
 *   - a jump rises 3 tiles; a spring launch rises 8;
 *   - jump + Data Dash covers 8 tiles horizontally (more when dropping);
 *   - a Dash Glyph refills the dash in mid-air (an extra "air node");
 *   - a moving platform is standable anywhere along its path;
 *   - cipher blocks are treated as standable (either phase can be chosen
 *     by hopping on solid ground first).
 *
 * The model ignores ceilings and timing (firewalls, drones), so it is
 * optimistic: passing it does not prove a level is fun, but failing it means
 * the goal, a checkpoint or a shard is out of reach. The same check guards
 * AI-generated levels before they load.
 */

export interface LintResult {
  errors: string[];
  warnings: string[];
}

export const REACH = {
  jumpUp: 3,
  springUp: 7,
  /** Jump plus dash, same height or higher. */
  horizontal: 8,
  /** From a Dash Glyph to the next landing. */
  glyphOut: 7,
  /** To reach a Dash Glyph from the ground. */
  glyphIn: 6,
} as const;

interface Node {
  x: number;
  y: number;
  spring: boolean;
  air: boolean;
}

const SUPPORT: TileKind[] = ['solid', 'oneway', 'cipherA', 'cipherB'];

export function lintLevel(level: LevelDef, source = level.id): LintResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const fail = (m: string) => errors.push(`${source}: ${m}`);
  const warn = (m: string) => warnings.push(`${source}: ${m}`);

  const height = level.map.length;
  const width = level.map[0]?.length ?? 0;
  const kind = (x: number, y: number): TileKind | null => {
    if (x < 0 || y < 0 || x >= width || y >= height) return null;
    return kindForChar(level, level.map[y]?.[x] ?? '.');
  };
  const supports = (x: number, y: number) => SUPPORT.includes(kind(x, y) as TileKind);
  const standable = (x: number, y: number) => {
    const k = kind(x, y);
    return x >= 0 && x < width && y >= 0 && y < height && k !== 'solid' && k !== 'spike';
  };

  // ---- graph nodes ---------------------------------------------------
  const nodes: Node[] = [];
  const index = new Map<string, number>();
  const add = (x: number, y: number, spring = false, air = false) => {
    const key = `${x},${y},${air ? 'a' : 'g'}`;
    const existing = index.get(key);
    if (existing !== undefined) {
      if (spring) nodes[existing].spring = true;
      return;
    }
    index.set(key, nodes.length);
    nodes.push({ x, y, spring, air });
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (standable(x, y) && supports(x, y + 1)) add(x, y, kind(x, y) === 'spring');
    }
  }

  const objects: SpawnSpec[] = level.objects ?? [];
  for (const o of objects) {
    const ox = Math.round(o.x);
    const oy = Math.round(o.y);
    if (o.type === 'platform.moving') {
      const dx = Math.round(Number(o.dx ?? 0));
      const dy = Math.round(Number(o.dy ?? 0));
      const steps = Math.max(Math.abs(dx), Math.abs(dy), 1);
      for (let i = 0; i <= steps; i++) {
        const px = ox + Math.round((dx * i) / steps);
        const py = oy + Math.round((dy * i) / steps);
        for (let k = -1; k <= 1; k++) if (standable(px + k, py - 1)) add(px + k, py - 1);
      }
    }
    if (o.type === 'dash.glyph') add(ox, oy, false, true);
  }

  // ---- edges -------------------------------------------------------------
  const canReach = (a: Node, b: Node): boolean => {
    const dx = Math.abs(a.x - b.x);
    const up = a.y - b.y;
    const maxUp = a.spring ? REACH.springUp : REACH.jumpUp;
    if (b.air) {
      // Into a glyph: it may sit one tile above the jump apex.
      return up <= maxUp + 1 && dx <= (a.air ? REACH.glyphIn : a.spring ? 8 : REACH.glyphIn);
    }
    if (a.air) {
      const drop = Math.max(0, b.y - a.y);
      return up <= 1 && dx <= REACH.glyphOut + Math.ceil(drop / 2);
    }
    if (up > maxUp) return false;
    if (up >= 0) return dx <= REACH.horizontal;
    return dx <= REACH.horizontal + Math.ceil(-up / 2);
  };

  // ---- start -------------------------------------------------------------
  const sx = Math.floor(level.playerStart.x);
  let sy = Math.floor(level.playerStart.y);
  while (sy < height && !(standable(sx, sy) && supports(sx, sy + 1))) sy++;
  if (sy >= height) {
    fail('`playerStart` has no ground below it — the hero falls out of the level');
    return { errors, warnings };
  }

  // ---- BFS ---------------------------------------------------------------
  const start = index.get(`${sx},${sy},g`);
  const seen = new Set<number>();
  if (start !== undefined) {
    const queue = [start];
    seen.add(start);
    while (queue.length > 0) {
      const current = nodes[queue.shift() as number];
      nodes.forEach((next, i) => {
        if (!seen.has(i) && canReach(current, next)) {
          seen.add(i);
          queue.push(i);
        }
      });
    }
  }
  const reached = [...seen].map((i) => nodes[i]).filter((n) => !n.air);
  const near = (x: number, y: number, rangeX: number) =>
    reached.some((n) => n.y === y && Math.abs(n.x - x) <= rangeX);

  // ---- object checks -----------------------------------------------------
  const grounded = (o: SpawnSpec) => supports(Math.round(o.x), Math.round(o.y) + 1);

  objects.forEach((o, i) => {
    const label = `objects[${i}] (${o.type}) at ${o.x},${o.y}`;
    const ox = Math.round(o.x);
    const oy = Math.round(o.y);
    switch (o.type) {
      case 'goal':
        if (!grounded(o)) fail(`${label} is not standing on ground`);
        else if (!near(ox, oy, 1)) fail(`${label} cannot be reached from the start`);
        break;
      case 'checkpoint':
        if (!grounded(o)) fail(`${label} is not standing on ground`);
        else if (!near(ox, oy, 1)) warn(`${label} looks unreachable`);
        break;
      case 'enemy.walker':
        if (!grounded(o)) fail(`${label} is not standing on ground`);
        break;
      case 'coin':
      case 'secret': {
        const ok = reached.some((n) => {
          const up = n.y - oy;
          const maxUp = (n.spring ? REACH.springUp : REACH.jumpUp) + 1;
          return up <= maxUp && Math.abs(n.x - ox) <= REACH.horizontal;
        });
        if (!ok) warn(`${label} looks unreachable`);
        break;
      }
    }
  });

  return { errors, warnings };
}
