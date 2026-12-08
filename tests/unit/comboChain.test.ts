import { describe, expect, it } from 'vitest';
import { ComboChain } from '@/systems/ComboChain';

describe('ComboChain', () => {
  it('scales multiplier at thresholds 2, 5, and 8', () => {
    const combo = new ComboChain(2000);
    expect(combo.multiplier).toBe(1);
    expect(combo.hit()).toBe(1);
    expect(combo.hit()).toBe(2);
    combo.hit();
    combo.hit();
    expect(combo.hit()).toBe(3);
    combo.hit();
    combo.hit();
    expect(combo.hit()).toBe(4);
  });

  it('resets when time window expires', () => {
    const combo = new ComboChain(1500);
    combo.hit();
    combo.hit();
    expect(combo.count).toBe(2);
    expect(combo.tick(1000)).toBe(false);
    expect(combo.tick(600)).toBe(true);
    expect(combo.count).toBe(0);
    expect(combo.multiplier).toBe(1);
  });
});
