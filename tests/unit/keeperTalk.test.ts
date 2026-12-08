import { describe, expect, it, vi } from 'vitest';
import {
  KeeperTalk,
  cleanLines,
  contextKey,
  offlineDebrief,
  offlineLines,
  type RunContext,
} from '@/ai/keeperTalk';

const ctx = (over: Partial<RunContext> = {}): RunContext => ({
  levelId: '1-3',
  npcName: 'GL1TCH',
  deaths: 0,
  shards: 2,
  shardsTotal: 10,
  secrets: 0,
  echoDelta: null,
  elapsedS: 20,
  ...over,
});

describe('offline keeper lines', () => {
  it('react to deaths and to the echo', () => {
    expect(offlineLines(ctx({ deaths: 4 }))[0]).toContain('4 crashes');
    expect(offlineLines(ctx({ echoDelta: -1200 }))[1]).toContain('1.20s behind you');
    expect(offlineLines(ctx({ echoDelta: 500 }))[1]).toContain('leads by 0.50s');
    offlineLines(ctx()).forEach((l) => expect(l.length).toBeLessThanOrEqual(90));
  });

  it('buckets similar moments into one cache key', () => {
    expect(contextKey(ctx({ deaths: 1 }))).toBe(contextKey(ctx({ deaths: 2 })));
    expect(contextKey(ctx({ deaths: 1 }))).not.toBe(contextKey(ctx({ deaths: 5 })));
  });
});

describe('cleanLines', () => {
  it('accepts short plain lines and strips bullets', () => {
    expect(cleanLines('- Keep going.\n2. You got this.')).toEqual(['Keep going.', 'You got this.']);
  });
  it('rejects markup, braces and long lines', () => {
    expect(cleanLines('{"a":1}')).toBeNull();
    expect(cleanLines('<b>hi</b> there')).toBeNull();
    expect(cleanLines('x'.repeat(200))).toBeNull();
    expect(cleanLines(null)).toBeNull();
  });
});

describe('KeeperTalk', () => {
  it('offline: returns rule lines plus lore and never calls the model', () => {
    const asker = vi.fn();
    const talk = new KeeperTalk(() => false, asker);
    const lines = talk.linesFor(ctx({ deaths: 4 }), ['lore line']);
    expect(lines[lines.length - 1]).toBe('lore line');
    expect(asker).not.toHaveBeenCalled();
  });

  it('AI: upgrades once, caches, and reuses for the same context', async () => {
    const asker = vi.fn().mockResolvedValue('Nice moves.\nKeep it up.');
    const talk = new KeeperTalk(() => true, asker, 50);
    const upgraded = await new Promise<string[]>((resolve) =>
      talk.linesFor(ctx(), ['lore'], resolve),
    );
    expect(upgraded).toEqual(['Nice moves.', 'Keep it up.', 'lore']);
    expect(talk.linesFor(ctx(), ['lore'])).toEqual(['Nice moves.', 'Keep it up.', 'lore']);
    expect(asker).toHaveBeenCalledTimes(1);
  });

  it('AI: a bad reply or a hang keeps the offline lines and is not retried', async () => {
    vi.useFakeTimers();
    const asker = vi.fn().mockReturnValue(new Promise(() => undefined));
    const talk = new KeeperTalk(() => true, asker, 100);
    const onUpgrade = vi.fn();
    const first = talk.linesFor(ctx(), [], onUpgrade);
    await vi.advanceTimersByTimeAsync(500);
    expect(onUpgrade).not.toHaveBeenCalled();
    expect(talk.linesFor(ctx(), [])).toEqual(first);
    await vi.advanceTimersByTimeAsync(500);
    expect(asker).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('debrief: offline text is factual; assisted runs are noted', () => {
    expect(
      offlineDebrief({
        levelName: 'X',
        complete: true,
        deaths: 0,
        timeMs: 1,
        vsBestMs: -1500,
        assisted: false,
      }),
    ).toContain('−1.50s');
    expect(
      offlineDebrief({
        levelName: 'X',
        complete: true,
        deaths: 0,
        timeMs: 1,
        vsBestMs: null,
        assisted: true,
      }),
    ).toContain('assists');
    expect(
      offlineDebrief({
        levelName: 'X',
        complete: false,
        deaths: 5,
        timeMs: 1,
        vsBestMs: null,
        assisted: false,
      }),
    ).toContain('telegraphs');
    const talk = new KeeperTalk(() => false, vi.fn());
    expect(
      talk.debrief({
        levelName: 'X',
        complete: true,
        deaths: 1,
        timeMs: 1,
        vsBestMs: null,
        assisted: false,
      }).source,
    ).toBe('offline');
  });
});
