import { describe, expect, it } from 'vitest';
import {
  GhostPlayback,
  GhostRecorder,
  GhostStore,
  GHOST_KEY,
  SAMPLE_MS,
  decodeSamples,
  encodeSamples,
  formatDelta,
  isGhostRun,
} from '@/systems/GhostRecorder';
import { memoryStorage } from './memoryStorage';

function runOf(levelId: string, timeMs: number, xPerMs = 0.2) {
  const rec = new GhostRecorder(levelId);
  for (let t = 0; t <= timeMs; t += 16)
    rec.record(t, { x: t * xPerMs, y: 400, frame: 1, flip: false });
  rec.split(3, timeMs / 2);
  return rec.finish(timeMs)!;
}

describe('ghost encoding', () => {
  it('round-trips positions, frames, flips and negative y', () => {
    const samples = [
      { x: 0, y: -120, frame: 5, flip: true },
      { x: 12345, y: 480, frame: 0, flip: false },
    ];
    expect(decodeSamples(encodeSamples(samples))).toEqual(samples);
  });

  it('rejects data with a partial sample', () => {
    expect(() => decodeSamples(btoa('abc'))).toThrow();
  });
});

describe('GhostRecorder', () => {
  it('samples on a fixed grid of level time, independent of frame rate', () => {
    const rec = new GhostRecorder('1-1');
    for (let t = 0; t < 1000; t += 33) rec.record(t, { x: t, y: 0, frame: 0, flip: false });
    expect(rec.length).toBe(Math.ceil(1000 / SAMPLE_MS));
  });

  it('keeps the first time a checkpoint is reached', () => {
    const rec = new GhostRecorder('1-1');
    rec.record(0, { x: 0, y: 0, frame: 0, flip: false });
    rec.record(100, { x: 1, y: 0, frame: 0, flip: false });
    rec.split(2, 900);
    rec.split(2, 1500);
    expect(rec.finish(2000)?.splits).toEqual({ '2': 900 });
  });

  it('produces a run that passes its own guard', () => {
    expect(isGhostRun(runOf('1-2', 3000))).toBe(true);
  });
});

describe('GhostPlayback', () => {
  it('interpolates between samples and holds the last pose', () => {
    const play = new GhostPlayback(runOf('1-1', 2000));
    const mid = play.at(25)!.x;
    expect(mid).toBeGreaterThan(play.samples[0].x);
    expect(mid).toBeLessThan(play.samples[1].x);
    const end = play.at(99_999)!;
    expect(end.x).toBe(play.samples[play.samples.length - 1].x);
    expect(play.finished(2000)).toBe(true);
  });

  it('snaps instead of sliding across a respawn teleport', () => {
    const rec = new GhostRecorder('1-1');
    rec.record(0, { x: 900, y: 400, frame: 0, flip: false });
    rec.record(50, { x: 100, y: 400, frame: 0, flip: false });
    const play = new GhostPlayback(rec.finish(100)!);
    expect([900, 100]).toContain(play.at(25)!.x);
  });

  it('reports split deltas: negative means ahead', () => {
    const play = new GhostPlayback(runOf('1-1', 2000));
    expect(play.delta(3, 800)).toBe(-200);
    expect(play.delta(3, 1300)).toBe(300);
    expect(play.delta(9, 1000)).toBeNull();
    expect(formatDelta(-1200)).toBe('−1.20s');
    expect(formatDelta(840)).toBe('+0.84s');
  });
});

describe('GhostStore', () => {
  it('keeps only the fastest run per level, across instances', () => {
    const storage = memoryStorage();
    const store = new GhostStore(storage);
    expect(store.offer(runOf('1-1', 5000))).toBe(true);
    expect(store.offer(runOf('1-1', 6000))).toBe(false);
    expect(store.offer(runOf('1-1', 4000))).toBe(true);
    expect(new GhostStore(storage).get('1-1')?.timeMs).toBe(4000);
  });

  it('drops corrupt entries instead of crashing', () => {
    const storage = memoryStorage();
    storage.setItem(
      GHOST_KEY,
      JSON.stringify({ '1-1': { v: 1, data: '!!', timeMs: 5 }, '1-2': runOf('1-2', 900) }),
    );
    const store = new GhostStore(storage);
    expect(store.get('1-1')).toBeNull();
    expect(store.get('1-2')?.timeMs).toBe(900);
    storage.setItem(GHOST_KEY, 'not json');
    expect(new GhostStore(storage).get('1-2')).toBeNull();
  });
});
