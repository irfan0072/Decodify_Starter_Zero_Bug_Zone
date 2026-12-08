import type { LevelDef } from '../types';

/** Totals shown in the HUD, result screen and level select. */
export interface LevelStats {
  shards: number;
  secrets: number;
}

export function levelStats(level: LevelDef | undefined): LevelStats {
  const objects = level?.objects ?? [];
  return {
    shards: objects.filter((o) => o.type === 'coin').length,
    secrets: objects.filter((o) => o.type === 'secret').length,
  };
}
