import {
  detectStorage,
  isFiniteNumber,
  isRecord,
  readJson,
  writeJson,
  type StorageLike,
} from '@/systems/storage';

/**
 * ECHO: record a run, replay your best one as a ghost.
 *
 * A run is sampled every `SAMPLE_MS` of *level time* (pauses excluded), so the
 * ghost lines up with the HUD timer even across respawns. Each sample is
 * three int16 values: x, y and a packed frame/flip byte. A one-minute run is
 * about 7 KB of base64, small enough for localStorage.
 *
 * Everything here is pure TypeScript (no Phaser), so it is unit-tested.
 */

export const SAMPLE_MS = 50;
/** Ten minutes. Longer runs stop recording instead of filling storage. */
export const MAX_SAMPLES = 12_000;
export const GHOST_KEY = 'decodify.ghosts.v1';

export interface GhostSample {
  x: number;
  y: number;
  frame: number;
  flip: boolean;
}

export interface GhostRun {
  v: 1;
  levelId: string;
  /** Clear time, ms. */
  timeMs: number;
  /** Sample interval, ms. */
  step: number;
  /** base64 of an Int16Array: [x, y, frame | flip << 7] per sample. */
  data: string;
  /** Checkpoint uid -> level time when it was reached, ms. */
  splits: Record<string, number>;
}

function clampInt16(n: number): number {
  return Math.max(-32768, Math.min(32767, Math.round(n)));
}

export function encodeSamples(samples: readonly GhostSample[]): string {
  const ints = new Int16Array(samples.length * 3);
  samples.forEach((s, i) => {
    ints[i * 3] = clampInt16(s.x);
    ints[i * 3 + 1] = clampInt16(s.y);
    ints[i * 3 + 2] = (s.frame & 0x7f) | (s.flip ? 0x80 : 0);
  });
  const bytes = new Uint8Array(ints.buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

export function decodeSamples(data: string): GhostSample[] {
  const binary = atob(data);
  if (binary.length % 6 !== 0) throw new Error('ghost data has a partial sample');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const ints = new Int16Array(bytes.buffer);
  const out: GhostSample[] = [];
  for (let i = 0; i < ints.length; i += 3) {
    out.push({
      x: ints[i],
      y: ints[i + 1],
      frame: ints[i + 2] & 0x7f,
      flip: (ints[i + 2] & 0x80) !== 0,
    });
  }
  return out;
}

/** Records one attempt. Lives across scene restarts (respawns). */
export class GhostRecorder {
  private samples: GhostSample[] = [];
  private splits: Record<string, number> = {};
  private nextAt = 0;

  constructor(readonly levelId: string) {}

  get length(): number {
    return this.samples.length;
  }

  /** Call every frame with the level timer. Samples are taken on the grid. */
  record(timeMs: number, sample: GhostSample): void {
    while (timeMs >= this.nextAt && this.samples.length < MAX_SAMPLES) {
      this.samples.push({ ...sample });
      this.nextAt += SAMPLE_MS;
    }
  }

  /** First time a checkpoint is reached in this attempt. */
  split(checkpointId: number, timeMs: number): void {
    const key = String(checkpointId);
    if (this.splits[key] === undefined) this.splits[key] = Math.round(timeMs);
  }

  finish(timeMs: number): GhostRun | null {
    if (this.samples.length < 2 || this.samples.length >= MAX_SAMPLES) return null;
    return {
      v: 1,
      levelId: this.levelId,
      timeMs: Math.round(timeMs),
      step: SAMPLE_MS,
      data: encodeSamples(this.samples),
      splits: { ...this.splits },
    };
  }
}

/** Decoded run, ready to replay. */
export class GhostPlayback {
  readonly samples: GhostSample[];

  constructor(readonly run: GhostRun) {
    this.samples = decodeSamples(run.data);
  }

  /** Interpolated position at level time `timeMs`; holds the last pose at the end. */
  at(timeMs: number): GhostSample | null {
    const n = this.samples.length;
    if (n === 0) return null;
    const f = Math.max(0, timeMs) / this.run.step;
    const i = Math.floor(f);
    if (i >= n - 1) return this.samples[n - 1];
    const a = this.samples[i];
    const b = this.samples[i + 1];
    const k = f - i;
    // A big jump between samples is a respawn: snap, do not slide.
    if (Math.abs(b.x - a.x) > 96 || Math.abs(b.y - a.y) > 96) return k < 0.5 ? a : b;
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, frame: a.frame, flip: a.flip };
  }

  finished(timeMs: number): boolean {
    return timeMs >= this.run.timeMs;
  }

  /** Split delta vs this run: negative means you are ahead. Null without a split. */
  delta(checkpointId: number, timeMs: number): number | null {
    const best = this.run.splits[String(checkpointId)];
    return isFiniteNumber(best) ? Math.round(timeMs - best) : null;
  }
}

export function isGhostRun(value: unknown): value is GhostRun {
  if (!isRecord(value)) return false;
  if (value.v !== 1 || typeof value.levelId !== 'string' || typeof value.data !== 'string') {
    return false;
  }
  if (!isFiniteNumber(value.timeMs) || value.timeMs <= 0) return false;
  if (!isFiniteNumber(value.step) || value.step <= 0) return false;
  if (!isRecord(value.splits)) return false;
  if (!Object.values(value.splits).every(isFiniteNumber)) return false;
  try {
    decodeSamples(value.data);
  } catch {
    return false;
  }
  return true;
}

/** Signed delta as the HUD shows it: `-1.20s` (ahead) or `+0.84s` (behind). */
export function formatDelta(ms: number): string {
  const sign = ms < 0 ? '−' : '+';
  return `${sign}${(Math.abs(ms) / 1000).toFixed(2)}s`;
}

/** Best run per level, persisted under its own key so the main save stays small. */
export class GhostStore {
  private runs: Record<string, GhostRun> = {};

  constructor(private storage: StorageLike | null) {
    const raw = readJson(storage, GHOST_KEY);
    if (isRecord(raw)) {
      for (const [id, run] of Object.entries(raw)) if (isGhostRun(run)) this.runs[id] = run;
    }
  }

  get(levelId: string): GhostRun | null {
    return this.runs[levelId] ?? null;
  }

  /** Keep the run if it is the first or the fastest. Returns true when saved. */
  offer(run: GhostRun): boolean {
    const prev = this.runs[run.levelId];
    if (prev && prev.timeMs <= run.timeMs) return false;
    this.runs[run.levelId] = run;
    writeJson(this.storage, GHOST_KEY, this.runs);
    return true;
  }

  forget(levelId: string): void {
    delete this.runs[levelId];
    writeJson(this.storage, GHOST_KEY, this.runs);
  }

  clear(): void {
    this.runs = {};
    this.storage?.removeItem(GHOST_KEY);
  }
}

/** The game's ghost store (one per session). */
export const ghosts = new GhostStore(detectStorage());
