import { describe, expect, it } from 'vitest';
import { MUTE_KEY, Synth } from '@/core/sfx';

function memory() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    data,
  };
}

describe('Synth', () => {
  it('is a silent no-op without an audio context (Node, locked browser)', () => {
    const synth = new Synth(memory());
    expect(synth.ready).toBe(false);
    expect(() => synth.play('jump')).not.toThrow();
    expect(() => synth.unlock()).not.toThrow();
  });

  it('persists the mute toggle', () => {
    const store = memory();
    const synth = new Synth(store);
    expect(synth.muted).toBe(false);
    expect(synth.toggleMute()).toBe(true);
    expect(store.data.get(MUTE_KEY)).toBe('1');
    expect(new Synth(store).muted).toBe(true);
  });

  it('survives storage that throws', () => {
    const broken = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    };
    const synth = new Synth(broken);
    expect(synth.muted).toBe(false);
    expect(() => synth.setMuted(true)).not.toThrow();
  });
});
