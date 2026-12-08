import { describe, expect, it } from 'vitest';
import { CipherPhase, rectsOverlap } from '@/systems/CipherPhase';

describe('CipherPhase', () => {
  it('starts in phase A with only family A solid', () => {
    const cipher = new CipherPhase();
    expect(cipher.phase).toBe('A');
    expect(cipher.isSolid('A')).toBe(true);
    expect(cipher.isSolid('B')).toBe(false);
  });

  it('alternates on every flip and counts flips', () => {
    const cipher = new CipherPhase();
    expect(cipher.flip()).toBe('B');
    expect(cipher.isSolid('B')).toBe(true);
    expect(cipher.flip()).toBe('A');
    expect(cipher.flips).toBe(2);
  });
});

describe('rectsOverlap', () => {
  const block = { left: 0, top: 0, right: 32, bottom: 32 };

  it('detects a hero inside a block', () => {
    expect(rectsOverlap({ left: 8, top: 4, right: 24, bottom: 28 }, block)).toBe(true);
  });

  it('does not count standing on top or touching a side', () => {
    expect(rectsOverlap({ left: 8, top: -24, right: 24, bottom: 0 }, block)).toBe(false);
    expect(rectsOverlap({ left: 32, top: 4, right: 48, bottom: 28 }, block)).toBe(false);
  });
});
