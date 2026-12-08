import { SAVE_KEY } from '@/config/game';
import { betterRank, type Rank } from '@/systems/rank';

/** Minimal storage interface so the save system is testable in Node. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface BestEntry {
  coins: number;
  score: number;
  /** Fastest clear, ms. Absent for saves made before timing existed. */
  timeMs?: number;
  /** Best rank earned (S, A, B or C). */
  rank?: Rank;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/** Drop malformed best entries so a hand-edited save cannot crash level select. */
function sanitizeBest(raw: unknown): Record<string, BestEntry> {
  const out: Record<string, BestEntry> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!value || typeof value !== 'object') continue;
    const entry = value as Partial<BestEntry>;
    if (!isFiniteNumber(entry.coins) || !isFiniteNumber(entry.score)) continue;
    out[id] = { coins: entry.coins, score: entry.score };
    if (isFiniteNumber(entry.timeMs) && entry.timeMs > 0) out[id].timeMs = entry.timeMs;
    if (entry.rank === 'S' || entry.rank === 'A' || entry.rank === 'B' || entry.rank === 'C') {
      out[id].rank = entry.rank;
    }
  }
  return out;
}

export interface SaveData {
  version: 1;
  /** Level ids the player may enter. */
  unlocked: string[];
  /** Personal bests per level id. */
  best: Record<string, BestEntry>;
  /**
   * Set while the judge shortcut (U) has unlocked everything: the levels the
   * player had really earned, so a second U can lock the rest again.
   */
  judgeRestore?: string[];
}

const DEFAULT_UNLOCKED = ['1-1'];

function defaultSave(): SaveData {
  return { version: 1, unlocked: [...DEFAULT_UNLOCKED], best: {} };
}

function detectStorage(): StorageLike | null {
  try {
    if (typeof window === 'undefined') return null;
    if (typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch {
    return null;
  }
}

/**
 * Progress persistence. Deliberately boring: one JSON blob, one version field.
 *
 * If you add fields later, bump `version` and extend `migrate()` so old saves
 * keep working instead of silently resetting a participant's progress.
 */
export class SaveManager {
  private data: SaveData;

  constructor(private storage: StorageLike | null = detectStorage()) {
    this.data = this.load();
  }

  private load(): SaveData {
    if (!this.storage) return defaultSave();
    try {
      const raw = this.storage.getItem(SAVE_KEY);
      if (!raw) return defaultSave();
      return this.migrate(JSON.parse(raw) as Partial<SaveData>);
    } catch {
      return defaultSave();
    }
  }

  private migrate(raw: Partial<SaveData>): SaveData {
    if (raw.version !== 1) return defaultSave();
    return {
      version: 1,
      unlocked:
        Array.isArray(raw.unlocked) && raw.unlocked.length > 0
          ? [...new Set([...DEFAULT_UNLOCKED, ...raw.unlocked])]
          : [...DEFAULT_UNLOCKED],
      best: sanitizeBest(raw.best),
      ...(Array.isArray(raw.judgeRestore)
        ? {
            judgeRestore: [
              ...new Set([
                ...DEFAULT_UNLOCKED,
                ...raw.judgeRestore.filter((id): id is string => typeof id === 'string'),
              ]),
            ],
          }
        : {}),
    };
  }

  private persist(): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(SAVE_KEY, JSON.stringify(this.data));
    } catch {
      // Private mode / quota — progress simply will not persist.
    }
  }

  get snapshot(): SaveData {
    return {
      version: this.data.version,
      unlocked: [...this.data.unlocked],
      best: { ...this.data.best },
      ...(this.data.judgeRestore ? { judgeRestore: [...this.data.judgeRestore] } : {}),
    };
  }

  isUnlocked(levelId: string): boolean {
    return this.data.unlocked.includes(levelId);
  }

  unlock(levelId: string): void {
    // An unlock earned while the judge shortcut is on must survive relocking.
    const restore = this.data.judgeRestore;
    const earnNew = restore !== undefined && !restore.includes(levelId);
    if (earnNew) restore.push(levelId);
    if (this.isUnlocked(levelId)) {
      if (earnNew) this.persist();
      return;
    }
    this.data.unlocked.push(levelId);
    this.persist();
  }

  /** Is the judge shortcut currently holding levels open? */
  get judgeUnlocked(): boolean {
    return this.data.judgeRestore !== undefined;
  }

  /**
   * The Level Select judge shortcut (U). The first press unlocks every level
   * and remembers what the player had earned; the next press locks again every
   * level that was neither earned nor cleared since. Returns true when the
   * levels are now all unlocked.
   */
  toggleJudgeUnlock(levelIds: string[]): boolean {
    if (this.data.judgeRestore) {
      const keep = new Set(this.data.judgeRestore);
      this.data.unlocked = this.data.unlocked.filter(
        (id) => keep.has(id) || this.data.best[id] !== undefined,
      );
      delete this.data.judgeRestore;
      this.persist();
      return false;
    }
    this.data.judgeRestore = [...this.data.unlocked];
    this.unlockAll(levelIds);
    this.persist();
    return true;
  }

  /** Unlock every provided level id (used by the Level Select judge shortcut). */
  unlockAll(levelIds: string[]): void {
    let changed = false;
    for (const id of levelIds) {
      if (!this.isUnlocked(id)) {
        this.data.unlocked.push(id);
        changed = true;
      }
    }
    if (changed) this.persist();
  }

  bestFor(levelId: string): BestEntry | undefined {
    return this.data.best[levelId];
  }

  recordBest(levelId: string, entry: BestEntry): void {
    const previous = this.data.best[levelId];
    const next: BestEntry = {
      coins: Math.max(previous?.coins ?? 0, entry.coins),
      score: Math.max(previous?.score ?? 0, entry.score),
    };
    const times = [previous?.timeMs, entry.timeMs].filter(
      (t): t is number => isFiniteNumber(t) && t > 0,
    );
    if (times.length > 0) next.timeMs = Math.min(...times);
    if (entry.rank) next.rank = betterRank(previous?.rank, entry.rank);
    else if (previous?.rank) next.rank = previous.rank;
    this.data.best[levelId] = next;
    this.persist();
  }

  reset(): void {
    this.data = defaultSave();
    this.persist();
  }
}

export const save = new SaveManager();
