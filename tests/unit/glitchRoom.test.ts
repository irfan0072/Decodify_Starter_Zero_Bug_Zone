import { describe, expect, it, vi } from 'vitest';
import {
  aiRoom,
  buildRoom,
  CHUNKS,
  dailySeed,
  fallbackRoom,
  generateRoom,
  isRoomPlan,
  mulberry32,
  roomIsPlayable,
  seededPlan,
} from '@/ai/glitchRoom';

describe('glitch room generator (offline)', () => {
  it('the PRNG is deterministic', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });

  it('the same seed builds the same room', () => {
    expect(generateRoom(1234)).toEqual(generateRoom(1234));
  });

  it('every single chunk is playable on its own', () => {
    for (const chunk of CHUNKS) {
      const level = buildRoom({ name: 'Test', chunks: [chunk, chunk, 'flat', chunk] }, 7);
      expect(roomIsPlayable(level), chunk).toBe(true);
    }
  });

  it('200 seeds all give valid, beatable rooms', () => {
    for (let seed = 0; seed < 200; seed++) {
      const level = generateRoom(seed * 7919);
      expect(roomIsPlayable(level)).toBe(true);
      expect(level.map.every((row) => row.length === level.map[0].length)).toBe(true);
    }
  });

  it('plans never repeat a chunk twice in a row', () => {
    const plan = seededPlan(99);
    expect(plan.chunks).toHaveLength(6);
    plan.chunks.forEach((c, i) => expect(c).not.toBe(plan.chunks[i - 1]));
  });

  it('daily seed and fallback room are sane', () => {
    expect(dailySeed(new Date(2026, 11, 8))).toBe(20261208);
    expect(roomIsPlayable(fallbackRoom())).toBe(true);
  });
});

describe('glitch room AI path', () => {
  const good = { name: 'Neon Drift', chunks: ['flat', 'gap', 'drone', 'glyphGap', 'spring'] };

  it('guard rejects unknown chunks, long names and bad lines', () => {
    expect(isRoomPlan(good)).toBe(true);
    expect(isRoomPlan({ ...good, chunks: ['flat', 'lava', 'gap', 'gap'] })).toBe(false);
    expect(isRoomPlan({ ...good, name: 'x'.repeat(40) })).toBe(false);
    expect(isRoomPlan({ ...good, lines: ['ok', 42] })).toBe(false);
    expect(isRoomPlan({ ...good, theme: 'lava' })).toBe(false);
    expect(isRoomPlan('{"name":"x"}')).toBe(false);
    expect(isRoomPlan(null)).toBe(false);
  });

  it('no gateway: never calls the model', async () => {
    const asker = vi.fn();
    expect(await aiRoom(1, () => false, asker)).toBeNull();
    expect(asker).not.toHaveBeenCalled();
  });

  it('a valid plan becomes a playable level with the AI name', async () => {
    const level = await aiRoom(
      5,
      () => true,
      async () => ({ ...good, lines: ['hi'] }),
    );
    expect(level?.name).toBe('Neon Drift');
    expect(level && roomIsPlayable(level)).toBe(true);
  });

  it('errors, junk and timeouts fall back to null', async () => {
    expect(
      await aiRoom(
        5,
        () => true,
        async () => ({ chunks: 'nope' }),
      ),
    ).toBeNull();
    expect(
      await aiRoom(
        5,
        () => true,
        async () => {
          throw new Error('offline');
        },
      ),
    ).toBeNull();
    vi.useFakeTimers();
    const pending = aiRoom(
      5,
      () => true,
      () => new Promise(() => undefined),
    );
    await vi.advanceTimersByTimeAsync(7000);
    expect(await pending).toBeNull();
    vi.useRealTimers();
  });
});
