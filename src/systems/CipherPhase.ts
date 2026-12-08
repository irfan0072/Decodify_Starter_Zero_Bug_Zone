/**
 * Pure state for Cipher Blocks. No Phaser here, so it is unit-tested.
 *
 * Two families of blocks, A and B. Exactly one family is solid at a time; the
 * other is a ghost you can pass through. Every jump flips the phase, so a
 * jump is also a puzzle move.
 *
 * Safety rule: a block that becomes solid while the hero is inside it stays
 * a ghost ("pending") until the hero has left it. The hero can never be
 * crushed or trapped by a phase flip.
 */
export type Phase = 'A' | 'B';

export class CipherPhase {
  phase: Phase = 'A';
  flips = 0;

  constructor(initial: Phase = 'A') {
    this.phase = initial;
  }

  flip(): Phase {
    this.phase = this.phase === 'A' ? 'B' : 'A';
    this.flips += 1;
    return this.phase;
  }

  isSolid(family: Phase): boolean {
    return family === this.phase;
  }
}

/** Axis-aligned rectangle, in pixels. */
export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Strict overlap: touching edges do not count, so standing on a block is fine. */
export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}
