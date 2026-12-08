import { describe, expect, it } from 'vitest';
import { SaveManager, type StorageLike } from '@/systems/SaveManager';

function memoryStorage(): StorageLike & { dump: () => Map<string, string> } {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
    dump: () => data,
  };
}

describe('SaveManager', () => {
  it('starts with only the first level unlocked', () => {
    const save = new SaveManager(memoryStorage());
    expect(save.isUnlocked('1-1')).toBe(true);
    expect(save.isUnlocked('1-2')).toBe(false);
  });

  it('persists unlocks across instances', () => {
    const storage = memoryStorage();
    const first = new SaveManager(storage);
    first.unlock('1-2');

    const second = new SaveManager(storage);
    expect(second.isUnlocked('1-2')).toBe(true);
  });

  it('keeps the best values, never the worst', () => {
    const save = new SaveManager(memoryStorage());
    save.recordBest('1-1', { coins: 10, score: 500 });
    save.recordBest('1-1', { coins: 4, score: 900 });

    expect(save.bestFor('1-1')).toEqual({ coins: 10, score: 900 });
  });

  it('resets to defaults', () => {
    const save = new SaveManager(memoryStorage());
    save.unlock('1-2');
    save.recordBest('1-1', { coins: 5, score: 50 });
    save.reset();

    expect(save.isUnlocked('1-2')).toBe(false);
    expect(save.bestFor('1-1')).toBeUndefined();
  });

  it('survives corrupt JSON', () => {
    const storage = memoryStorage();
    storage.setItem('decodify.save.v1', '{not json');
    const save = new SaveManager(storage);
    expect(save.isUnlocked('1-1')).toBe(true);
  });

  it('discards saves from an unknown version', () => {
    const storage = memoryStorage();
    storage.setItem('decodify.save.v1', JSON.stringify({ version: 99, unlocked: ['1-9'] }));
    const save = new SaveManager(storage);
    expect(save.isUnlocked('1-9')).toBe(false);
  });

  it('works with no storage at all (SSR / tests)', () => {
    const save = new SaveManager(null);
    expect(save.isUnlocked('1-1')).toBe(true);
    save.unlock('1-2');
    expect(save.isUnlocked('1-2')).toBe(true);
  });

  it('unlockAll unlocks every provided level id and persists', () => {
    const storage = memoryStorage();
    const first = new SaveManager(storage);
    first.unlockAll(['1-1', '1-2', '1-3']);

    const second = new SaveManager(storage);
    expect(second.isUnlocked('1-1')).toBe(true);
    expect(second.isUnlocked('1-2')).toBe(true);
    expect(second.isUnlocked('1-3')).toBe(true);
  });
});

describe('SaveManager best times', () => {
  function storage(): StorageLike {
    const data = new Map<string, string>();
    return {
      getItem: (key) => data.get(key) ?? null,
      setItem: (key, value) => void data.set(key, value),
      removeItem: (key) => void data.delete(key),
    };
  }

  it('keeps the fastest time', () => {
    const save = new SaveManager(storage());
    save.recordBest('1-1', { coins: 1, score: 10, timeMs: 50_000 });
    save.recordBest('1-1', { coins: 1, score: 10, timeMs: 70_000 });
    save.recordBest('1-1', { coins: 1, score: 10, timeMs: 42_000 });
    expect(save.bestFor('1-1')?.timeMs).toBe(42_000);
  });

  it('drops malformed best entries from an edited save', () => {
    const store = storage();
    store.setItem(
      'decodify.save.v1',
      JSON.stringify({
        version: 1,
        unlocked: ['1-1'],
        best: { '1-1': { coins: 'lots', score: 3 }, '1-2': { coins: 2, score: 9, timeMs: -1 } },
      }),
    );
    const save = new SaveManager(store);
    expect(save.bestFor('1-1')).toBeUndefined();
    expect(save.bestFor('1-2')).toEqual({ coins: 2, score: 9 });
  });
});

describe('SaveManager judge shortcut (U)', () => {
  const ALL = ['1-1', '1-2', '1-3', '1-4', '1-5', '1-6'];
  function store(): StorageLike {
    const data = new Map<string, string>();
    return {
      getItem: (key) => data.get(key) ?? null,
      setItem: (key, value) => void data.set(key, value),
      removeItem: (key) => void data.delete(key),
    };
  }

  it('unlocks everything, and a second press locks unplayed levels again', () => {
    const save = new SaveManager(store());
    save.unlock('1-2');
    expect(save.toggleJudgeUnlock(ALL)).toBe(true);
    expect(save.judgeUnlocked).toBe(true);
    expect(ALL.every((id) => save.isUnlocked(id))).toBe(true);

    expect(save.toggleJudgeUnlock(ALL)).toBe(false);
    expect(save.judgeUnlocked).toBe(false);
    expect(save.snapshot.unlocked.sort()).toEqual(['1-1', '1-2']);
  });

  it('keeps levels played or earned while the shortcut was on', () => {
    const save = new SaveManager(store());
    save.toggleJudgeUnlock(ALL);
    // Played 1-4 (has a best) and earned 1-5 by clearing it.
    save.recordBest('1-4', { coins: 1, score: 10, timeMs: 5000, rank: 'B' });
    save.unlock('1-5');
    save.toggleJudgeUnlock(ALL);
    expect(save.snapshot.unlocked.sort()).toEqual(['1-1', '1-4', '1-5']);
    expect(save.isUnlocked('1-6')).toBe(false);
  });

  it('survives a reload between the two presses', () => {
    const storage = store();
    new SaveManager(storage).toggleJudgeUnlock(ALL);
    const reloaded = new SaveManager(storage);
    expect(reloaded.judgeUnlocked).toBe(true);
    reloaded.toggleJudgeUnlock(ALL);
    expect(new SaveManager(storage).snapshot.unlocked).toEqual(['1-1']);
  });
});
