/**
 * Shared, framework-free types.
 *
 * Everything here is data only. Nothing in this file imports Phaser, which is
 * why the level validator and the unit tests can use it in plain Node.
 */

/** The kinds of tile the level loader understands. */
export type TileKind = 'solid' | 'oneway' | 'spike' | 'spring' | 'cipherA' | 'cipherB';

/** A point in **tile** units (fractional values are allowed). */
export interface TilePoint {
  x: number;
  y: number;
}

/**
 * One thing to place in a level. `type` is looked up in the entity registry,
 * so participants add new object types without touching the loader.
 */
export interface SpawnSpec {
  type: string;
  x: number;
  y: number;
  [key: string]: unknown;
}

/**
 * A level is plain JSON: a rectangular ASCII map plus a list of objects.
 * See docs/LEVEL_FORMAT.md for a guided tour.
 */
export interface LevelDef {
  id: string;
  world: number;
  name: string;
  /** Visual theme. Defaults to `grid`. */
  theme?: ThemeName;
  /** Optional override; defaults to GAME.TILE_SIZE (32). */
  tileSize?: number;
  /** Where the player appears, in tile units. */
  playerStart: TilePoint;
  /** Maps single characters in `map` to a tile kind. Unlisted chars are empty. */
  legend: Record<string, TileKind>;
  /** Equal-length rows of characters. */
  map: string[];
  /** Enemies, coins, NPCs, the goal, platforms… */
  objects?: SpawnSpec[];
  /** Short line shown when the level starts. */
  hint?: string;
  /** Par time in seconds, for the result rank. Defaults from the level width. */
  par?: number;
  /** One line of story, typed out under the sector name when the level starts. */
  story?: string;
  /** Top the hero back up to full lives on entry (boss arenas). */
  refillLives?: boolean;
  /** Music style; defaults from the theme. */
  music?: MusicStyle;
}

/** Synth music styles (see src/core/sfx.ts). */
export type MusicStyle = 'grid' | 'relay' | 'vault' | 'corrupt' | 'core' | 'boss' | 'calm';

/**
 * Visual themes. The first four are the Decodify sectors; `meadow`, `cave`
 * and `dusk` are kept as aliases so older level files still load.
 */
export type ThemeName =
  'grid' | 'relay' | 'vault' | 'corrupt' | 'core' | 'meadow' | 'cave' | 'dusk';

/** Theme colours. Tiles, background and particles are all drawn from these. */
export interface Theme {
  /** Sky colour at the horizon (bottom of the screen). */
  sky: number;
  /** Sky colour at the top of the screen. */
  skyTop: number;
  /** Far skyline layer. */
  hillFar: number;
  /** Near skyline layer, directly behind the play area. */
  hillNear: number;
  /** Stars and floating data motes. */
  cloud: number;
  /** Neon accent: tile edges, windows, UI highlights. */
  accent: number;
  /** Solid tile body and its circuit lines. */
  tileBody: number;
  tileLine: number;
}

/** Payloads for the global event bus. Add your own events here. */
export interface GameEvents {
  'coins:changed': { coins: number };
  'lives:changed': { lives: number };
  'score:changed': { score: number };
  'level:started': {
    levelId: string;
    name: string;
    hint?: string;
    lives: number;
    coins: number;
    score: number;
  };
  'level:complete': { levelId: string; coins: number; score: number; lives: number };
  'game:over': { levelId: string; coins: number; score: number };
  toast: { text: string; color?: string };
  'tuning:changed': { key: string; value: number };
  'checkpoint:reached': { id: number };
  'player:died': { cause: DeathCause; deaths: number };
  'dash:changed': { charges: number; max: number };
  'oracle:hint': { text: string; source: 'offline' | 'ai' };
  'phase:changed': { phase: 'A' | 'B'; present: boolean };
  /** Boss health bar. `visible: false` hides it. */
  'boss:changed': { name: string; hp: number; max: number; phase: number; visible: boolean };
  /** A Decode Badge was earned. */
  'badge:earned': { id: string; name: string };
}

/** What killed the player. Feeds the death log and the adaptive hints. */
export type DeathCause = 'spike' | 'fall' | 'enemy' | 'drone' | 'firewall' | 'wave' | 'boss';

/** Result handed to the ResultScene. */
export interface RunResult {
  outcome: 'complete' | 'gameover';
  levelId: string;
  /** Coins collected across the whole run. */
  coins: number;
  /** Coins collected in this level. */
  levelCoins: number;
  /** Shards placed in this level. */
  shardsTotal: number;
  secrets: number;
  secretsTotal: number;
  score: number;
  lives: number;
  /** Time spent in this level, ms. */
  timeMs: number;
  /** Deaths in this level. */
  deaths: number;
  /** S / A / B / C, only for a completed level. */
  rank?: 'S' | 'A' | 'B' | 'C';
  /** Assist Mode was on at some point: no records, echo or skill badges. */
  assisted?: boolean;
  /** Ms vs the previous best clear; negative = faster. Null when none. */
  vsBestMs?: number | null;
  /** A new echo (best run) was saved. */
  newEcho?: boolean;
  /** Badges earned by this run. */
  badges?: string[];
  /** Daily Run board place (1-5), when this was today's daily room. */
  dailyPlace?: number;
}
