import { describe, expect, it, vi } from 'vitest';
import { analyzeDeaths, cleanAiHint, offlineHint, Oracle, shouldHint } from '@/ai/oracle';
import type { DeathPoint } from '@/ai/oracle';

const at = (cause: DeathPoint['cause'], x: number): DeathPoint => ({ cause, x, y: 400 });

describe('ORACLE rules (offline)', () => {
  it('no deaths, no pattern', () => {
    expect(analyzeDeaths([])).toBeNull();
    expect(shouldHint(analyzeDeaths([at('fall', 100)]))).toBe(false);
  });

  it('two deaths in one spot trigger a hint', () => {
    const p = analyzeDeaths([at('spike', 1000), at('spike', 1040)]);
    expect(p?.clusterCount).toBe(2);
    expect(shouldHint(p)).toBe(true);
  });

  it('the same cause three times anywhere triggers a hint', () => {
    const p = analyzeDeaths([at('fall', 100), at('fall', 2000), at('fall', 4000)]);
    expect(p?.clusterCount).toBe(1);
    expect(shouldHint(p)).toBe(true);
  });

  it('hints match the cause and rotate deterministically', () => {
    const p = analyzeDeaths([at('firewall', 500), at('firewall', 520)])!;
    expect(offlineHint(p)).toMatch(/flicker/i);
    const p3 = analyzeDeaths([at('firewall', 500), at('firewall', 520), at('firewall', 530)])!;
    expect(offlineHint(p3)).not.toBe(offlineHint(p));
    expect(offlineHint(p3)).toBe(offlineHint(p3));
  });

  it('cleanAiHint keeps one short plain line only', () => {
    expect(cleanAiHint('"Jump earlier, hero."\nextra')).toBe('Jump earlier, hero.');
    expect(cleanAiHint('x')).toBeNull();
    expect(cleanAiHint('<script>alert(1)</script> jump')).toBeNull();
    expect(cleanAiHint('a'.repeat(200))).toBeNull();
    expect(cleanAiHint(null)).toBeNull();
  });
});

describe('ORACLE AI rephrasing', () => {
  const log = [at('drone', 800), at('drone', 820)];

  it('offline: returns the rules hint at once and never calls the model', () => {
    const asker = vi.fn();
    const oracle = new Oracle(() => false, asker);
    const hint = oracle.hintFor('1-4', log);
    expect(hint?.source).toBe('offline');
    expect(asker).not.toHaveBeenCalled();
  });

  it('online: upgrades in the background and caches the phrasing', async () => {
    const asker = vi.fn(async () => 'GLYPH, step aside when the red line freezes.');
    const oracle = new Oracle(() => true, asker);
    const upgrade = vi.fn();
    const first = oracle.hintFor('1-4', log, upgrade);
    expect(first?.source).toBe('offline');
    await vi.waitFor(() => expect(upgrade).toHaveBeenCalled());
    const second = oracle.hintFor('1-4', log);
    expect(second).toMatchObject({ source: 'ai', text: expect.stringMatching(/red line/) });
    expect(asker).toHaveBeenCalledTimes(1);
  });

  it('a hanging model times out, and failures are not retried', async () => {
    vi.useFakeTimers();
    const asker = vi.fn(() => new Promise<string | null>(() => undefined));
    const oracle = new Oracle(() => true, asker, 100);
    const upgrade = vi.fn();
    expect(oracle.hintFor('1-4', log, upgrade)?.source).toBe('offline');
    await vi.advanceTimersByTimeAsync(500);
    expect(upgrade).not.toHaveBeenCalled();
    oracle.hintFor('1-4', log, upgrade);
    expect(asker).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('a throwing model is harmless', async () => {
    const oracle = new Oracle(
      () => true,
      async () => {
        throw new Error('network down');
      },
    );
    expect(oracle.hintFor('1-4', log)?.source).toBe('offline');
    await new Promise((r) => setTimeout(r, 10));
    expect(oracle.hintFor('1-4', log)?.source).toBe('offline');
  });
});
