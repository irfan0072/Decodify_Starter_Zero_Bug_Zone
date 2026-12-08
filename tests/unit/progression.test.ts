import { describe, expect, it } from 'vitest';
import {
  BADGES,
  ProfileStore,
  PROFILE_KEY,
  SKINS,
  currentStreak,
  dayIndex,
  earnedBadges,
  recordDaily,
  skinUnlocked,
  EMPTY_DAILY,
  type RunSummary,
  type WorldSnapshot,
} from '@/systems/progression';
import { memoryStorage } from './memoryStorage';

const run = (over: Partial<RunSummary> = {}): RunSummary => ({
  levelId: '1-2',
  deaths: 2,
  shards: 3,
  shardsTotal: 10,
  beatEcho: false,
  assisted: false,
  boss: false,
  glitch: false,
  ...over,
});
const world = (over: Partial<WorldSnapshot> = {}): WorldSnapshot => ({
  sectors: ['1-1', '1-2'],
  ranks: {},
  cleared: [],
  secretsFound: 0,
  secretsTotal: 2,
  dailyStreak: 0,
  ...over,
});

describe('badges', () => {
  it('awards skill badges for a clean run', () => {
    const got = earnedBadges(
      run({ deaths: 0, shards: 10, rank: 'S', beatEcho: true }),
      world(),
      new Set(),
    );
    expect(got).toEqual(
      expect.arrayContaining(['flawless', 'collector', 's-rank', 'echo-breaker']),
    );
  });

  it('never re-awards an owned badge', () => {
    expect(earnedBadges(run({ deaths: 0 }), world(), new Set(['flawless']))).not.toContain(
      'flawless',
    );
  });

  it('assist mode earns progress badges but not skill badges', () => {
    const got = earnedBadges(
      run({ levelId: '1-1', deaths: 0, boss: true, assisted: true }),
      world(),
      new Set(),
    );
    expect(got).toContain('first-light');
    expect(got).toContain('kernel-panic');
    expect(got).not.toContain('flawless');
    expect(got).not.toContain('untouchable');
  });

  it('world badges look at the whole save', () => {
    const got = earnedBadges(
      run(),
      world({
        ranks: { '1-1': 'S', '1-2': 'S' },
        cleared: ['1-1', '1-2'],
        secretsFound: 2,
        dailyStreak: 3,
      }),
      new Set(),
    );
    expect(got).toEqual(expect.arrayContaining(['all-s', 'restored', 'archivist', 'daily-3']));
  });

  it('every badge id is unique', () => {
    expect(new Set(BADGES.map((b) => b.id)).size).toBe(BADGES.length);
  });
});

describe('skins', () => {
  it('the default skin is always unlocked; others need badges', () => {
    expect(skinUnlocked(SKINS[0], new Set())).toBe(true);
    const ember = SKINS.find((s) => s.id === 'ember')!;
    expect(skinUnlocked(ember, new Set(['a']))).toBe(false);
    expect(skinUnlocked(ember, new Set(['a', 'b']))).toBe(true);
    const nullbyte = SKINS.find((s) => s.id === 'nullbyte')!;
    expect(skinUnlocked(nullbyte, new Set(['a', 'b', 'c']))).toBe(false);
    expect(skinUnlocked(nullbyte, new Set(['kernel-panic']))).toBe(true);
  });
});

describe('daily run', () => {
  it('counts calendar days across month and year ends', () => {
    expect(dayIndex(20270101) - dayIndex(20261231)).toBe(1);
    expect(dayIndex(20260301) - dayIndex(20260228)).toBe(1);
  });

  it('builds and breaks streaks', () => {
    let s = recordDaily(EMPTY_DAILY, 20261208, 50_000).state;
    expect(s.streak).toBe(1);
    s = recordDaily(s, 20261208, 40_000).state;
    expect(s.streak).toBe(1);
    s = recordDaily(s, 20261209, 45_000).state;
    expect(s.streak).toBe(2);
    expect(currentStreak(s, 20261210)).toBe(2);
    expect(currentStreak(s, 20261212)).toBe(0);
    expect(recordDaily(s, 20261212, 1).state.streak).toBe(1);
  });

  it('keeps a top-5 board for today only, and reports the place', () => {
    let s = EMPTY_DAILY;
    for (const t of [50, 40, 60, 30, 70, 80]) s = recordDaily(s, 20261208, t * 1000).state;
    expect(s.board).toEqual([30_000, 40_000, 50_000, 60_000, 70_000]);
    expect(recordDaily(s, 20261208, 35_000).place).toBe(2);
    expect(recordDaily(s, 20261209, 99_000).state.board).toEqual([99_000]);
  });
});

describe('ProfileStore', () => {
  it('persists badges, skin and daily state; ignores junk', () => {
    const storage = memoryStorage();
    const a = new ProfileStore(storage);
    a.award(['first-light', 'flawless']);
    expect(a.selectSkin('ember')).toBe(true);
    expect(a.selectSkin('aurum')).toBe(false);
    a.recordDaily(20261208, 42_000);
    a.recordSecrets('1-1', 1);
    a.recordSecrets('1-1', 0);
    const b = new ProfileStore(storage);
    expect([...b.badges]).toEqual(['first-light', 'flawless']);
    expect(b.skin.id).toBe('ember');
    expect(b.daily.board).toEqual([42_000]);
    expect(b.secretsFor('1-1')).toBe(1);

    storage.setItem(
      PROFILE_KEY,
      JSON.stringify({ badges: ['nope', 'flawless'], skin: 'zzz', daily: 7 }),
    );
    const c = new ProfileStore(storage);
    expect([...c.badges]).toEqual(['flawless']);
    expect(c.skin.id).toBe('glyph');
  });
});
