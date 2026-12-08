/**
 * Result-screen rank. Pure so it can be unit tested.
 *
 * Points: up to 3 for time (against the level's par), up to 3 for shards,
 * 2 for a deathless run (1 for a single death), 1 per secret.
 *   S >= 8   A >= 6   B >= 4   otherwise C
 */
export type Rank = 'S' | 'A' | 'B' | 'C';

export interface RankInput {
  timeMs: number;
  parMs: number;
  deaths: number;
  shards: number;
  shardsTotal: number;
  secrets: number;
}

/** Default par: roughly a careful run across the level at ~4.5 tiles/s. */
export function defaultParMs(widthTiles: number): number {
  return Math.max(20000, Math.round((widthTiles / 4.5) * 1000));
}

export function rankPoints(r: RankInput): number {
  const par = r.parMs > 0 ? r.parMs : 60000;
  const timePts = r.timeMs <= par ? 3 : r.timeMs <= par * 1.5 ? 2 : r.timeMs <= par * 2 ? 1 : 0;
  const ratio = r.shardsTotal > 0 ? r.shards / r.shardsTotal : 1;
  const shardPts = ratio >= 1 ? 3 : ratio >= 0.75 ? 2 : ratio >= 0.4 ? 1 : 0;
  const deathPts = r.deaths === 0 ? 2 : r.deaths === 1 ? 1 : 0;
  return timePts + shardPts + deathPts + Math.max(0, r.secrets);
}

export function computeRank(r: RankInput): Rank {
  const pts = rankPoints(r);
  if (pts >= 8) return 'S';
  if (pts >= 6) return 'A';
  if (pts >= 4) return 'B';
  return 'C';
}

const ORDER: Rank[] = ['C', 'B', 'A', 'S'];

/** The better of two ranks (undefined counts as no rank yet). */
export function betterRank(a: Rank | undefined, b: Rank): Rank {
  if (!a) return b;
  return ORDER.indexOf(b) > ORDER.indexOf(a) ? b : a;
}
