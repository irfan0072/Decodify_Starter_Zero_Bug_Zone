import { describe, expect, it } from 'vitest';
import { betterRank, computeRank, defaultParMs, rankPoints } from '@/systems/rank';

const base = { timeMs: 30000, parMs: 40000, deaths: 0, shards: 20, shardsTotal: 20, secrets: 0 };

describe('rank', () => {
  it('a fast, deathless, full-shard run is S', () => {
    expect(rankPoints(base)).toBe(8);
    expect(computeRank(base)).toBe('S');
  });

  it('deaths, slow time and missed shards lower the rank', () => {
    expect(computeRank({ ...base, deaths: 1 })).toBe('A');
    expect(computeRank({ ...base, deaths: 3, timeMs: 70000 })).toBe('B');
    expect(computeRank({ ...base, deaths: 5, timeMs: 200000, shards: 2 })).toBe('C');
  });

  it('a secret can make up for a death', () => {
    expect(computeRank({ ...base, deaths: 1, secrets: 1 })).toBe('S');
  });

  it('handles levels without shards and bad par values', () => {
    expect(computeRank({ ...base, shards: 0, shardsTotal: 0 })).toBe('S');
    expect(() => computeRank({ ...base, parMs: 0 })).not.toThrow();
  });

  it('default par scales with level width but has a floor', () => {
    expect(defaultParMs(10)).toBe(20000);
    expect(defaultParMs(160)).toBeGreaterThan(defaultParMs(88));
  });

  it('betterRank keeps the best', () => {
    expect(betterRank(undefined, 'B')).toBe('B');
    expect(betterRank('A', 'B')).toBe('A');
    expect(betterRank('A', 'S')).toBe('S');
  });
});
