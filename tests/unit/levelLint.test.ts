import { describe, expect, it } from 'vitest';
import { lintLevel } from '@/utils/levelLint';
import { levelStats } from '@/utils/levelStats';
import type { LevelDef } from '@/types';

function level(map: string[], objects: LevelDef['objects'] = []): LevelDef {
  return {
    id: 't',
    world: 1,
    name: 'Test',
    playerStart: { x: 1, y: 2 },
    legend: { '#': 'solid', '=': 'oneway', S: 'spring', '^': 'spike' },
    map,
    objects,
  } as LevelDef;
}

describe('lintLevel', () => {
  it('accepts a flat run to the goal', () => {
    const l = level(
      ['..........', '..........', '..........', '##########'],
      [{ type: 'goal', x: 8, y: 2 }],
    );
    expect(lintLevel(l).errors).toEqual([]);
  });

  it('rejects a goal behind a gap wider than jump + dash', () => {
    const row = '###' + '.'.repeat(12) + '###';
    const l = level(
      ['.'.repeat(18), '.'.repeat(18), '.'.repeat(18), row],
      [{ type: 'goal', x: 16, y: 2 }],
    );
    expect(lintLevel(l).errors.join()).toMatch(/cannot be reached/);
  });

  it('a dash glyph in the gap makes it reachable', () => {
    const row = '###' + '.'.repeat(12) + '###';
    const l = level(
      ['.'.repeat(18), '.'.repeat(18), '.'.repeat(18), row],
      [
        { type: 'dash.glyph', x: 8, y: 1 },
        { type: 'goal', x: 16, y: 2 },
      ],
    );
    expect(lintLevel(l).errors).toEqual([]);
  });

  it('a ledge 6 tiles up needs a spring', () => {
    const map = [
      '..........',
      '......####',
      '..........',
      '..........',
      '..........',
      '..........',
      '..........',
      '##########',
    ];
    const plain = { ...level(map, [{ type: 'goal', x: 8, y: 0 }]), playerStart: { x: 1, y: 6 } };
    expect(lintLevel(plain).errors.join()).toMatch(/cannot be reached/);
    const sprung = { ...plain, map: map.map((r, y) => (y === 6 ? '...S......' : r)) };
    expect(lintLevel(sprung).errors).toEqual([]);
  });

  it('flags a floating goal and a start over the void', () => {
    const l = level(
      ['..........', '..........', '..........', '##########'],
      [{ type: 'goal', x: 5, y: 0 }],
    );
    expect(lintLevel(l).errors.join()).toMatch(/not standing on ground/);
    const voidStart = level(['....', '....', '....', '....']);
    expect(lintLevel(voidStart).errors.join()).toMatch(/no ground/);
  });
});

describe('levelStats', () => {
  it('counts shards and secrets', () => {
    const l = level(
      ['#'],
      [
        { type: 'coin', x: 0, y: 0 },
        { type: 'coin', x: 1, y: 0 },
        { type: 'secret', x: 2, y: 0 },
      ],
    );
    expect(levelStats(l)).toEqual({ shards: 2, secrets: 1 });
    expect(levelStats(undefined)).toEqual({ shards: 0, secrets: 0 });
  });
});
