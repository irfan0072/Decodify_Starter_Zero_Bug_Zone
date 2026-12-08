import type { Theme, ThemeName } from '@/types';

/**
 * Visual themes. A level picks one with `"theme": "vault"`.
 *
 * Every sector of the Decodify network has its own neon accent. Tiles are
 * generated per theme from these colours (see `themeTiles` in
 * src/core/textures.ts), so a new theme needs no new art.
 */
const GRID: Theme = {
  sky: 0x1b1440,
  skyTop: 0x070a1c,
  hillFar: 0x151b3d,
  hillNear: 0x1d2350,
  cloud: 0x9fe8ff,
  accent: 0x5cf2ff,
  tileBody: 0x111832,
  tileLine: 0x22325e,
};

const RELAY: Theme = {
  sky: 0x24153f,
  skyTop: 0x090616,
  hillFar: 0x1d1538,
  hillNear: 0x2a1d4d,
  cloud: 0xd2c2ff,
  accent: 0xa98bff,
  tileBody: 0x130f28,
  tileLine: 0x2c2352,
};

const VAULT: Theme = {
  sky: 0x2a1a08,
  skyTop: 0x0d0904,
  hillFar: 0x2a1d0b,
  hillNear: 0x3a2a10,
  cloud: 0xffd98a,
  accent: 0xffb347,
  tileBody: 0x19130b,
  tileLine: 0x3d2c12,
};

const CORRUPT: Theme = {
  sky: 0x330b30,
  skyTop: 0x0c0310,
  hillFar: 0x2a0f33,
  hillNear: 0x3b1242,
  cloud: 0xff7ab8,
  accent: 0xff3d8b,
  tileBody: 0x1b0c21,
  tileLine: 0x3d1844,
};

const CORE: Theme = {
  sky: 0x06302a,
  skyTop: 0x010807,
  hillFar: 0x07302a,
  hillNear: 0x0c463c,
  cloud: 0x8dffd0,
  accent: 0x3dffa8,
  tileBody: 0x0a1918,
  tileLine: 0x154038,
};

export const THEMES: Record<ThemeName, Theme> = {
  grid: GRID,
  relay: RELAY,
  vault: VAULT,
  corrupt: CORRUPT,
  core: CORE,
  // Legacy names from the starter kit.
  meadow: GRID,
  cave: VAULT,
  dusk: CORRUPT,
};

export const DEFAULT_THEME: ThemeName = 'grid';

export function resolveTheme(name?: string): Theme {
  if (name && Object.prototype.hasOwnProperty.call(THEMES, name)) return THEMES[name as ThemeName];
  return THEMES[DEFAULT_THEME];
}

/** `0x5cf2ff` -> `'#5cf2ff'`, for canvas drawing and text colours. */
export function hex(color: number): string {
  return `#${(color & 0xffffff).toString(16).padStart(6, '0')}`;
}
