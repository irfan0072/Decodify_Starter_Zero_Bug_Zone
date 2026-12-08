/** Global game configuration. Change these and the whole game follows. */

export const GAME = {
  /** Internal render resolution. The canvas is scaled to fit the window. */
  WIDTH: 960,
  HEIGHT: 540,
  /** Size of one tile, in pixels. */
  TILE_SIZE: 32,
  /** Physics steps per second. */
  FPS: 60,
  FONT: '"Trebuchet MS", system-ui, sans-serif',
  MONO: 'ui-monospace, "Cascadia Mono", Menlo, monospace',
} as const;

/** Height of the top HUD strip, in screen pixels. World effects stay below it. */
export const HUD_BAR_HEIGHT = 54;

/** Draw order. Higher numbers render on top. */
export const DEPTH = {
  background: -100,
  hills: -50,
  clouds: -40,
  tiles: 0,
  oneway: 1,
  hazards: 5,
  items: 10,
  platforms: 15,
  enemies: 20,
  npcs: 25,
  player: 30,
  effects: 40,
  hud: 100,
  overlay: 200,
} as const;

export const SCENES = {
  BOOT: 'Boot',
  PRELOAD: 'Preload',
  TITLE: 'Title',
  LEVEL_SELECT: 'LevelSelect',
  GAME: 'Game',
  HUD: 'Hud',
  PAUSE: 'Pause',
  RESULT: 'Result',
  SETTINGS: 'Settings',
  ARCHIVE: 'Archive',
  ENDING: 'Ending',
} as const;

/** Shared UI colours, so every screen uses the same neon palette. */
export const UI = {
  cyan: '#5cf2ff',
  magenta: '#ff3d8b',
  amber: '#ffb347',
  lime: '#b6ff5c',
  text: '#e9f1ff',
  dim: '#8ea3c8',
  danger: '#ff4d6d',
  panel: 0x0b1226,
  panelLight: 0x14204a,
  cyanNum: 0x5cf2ff,
  magentaNum: 0xff3d8b,
} as const;

export const SAVE_KEY = 'decodify.save.v1';
export const TUNING_KEY = 'decodify.tuning.v1';
