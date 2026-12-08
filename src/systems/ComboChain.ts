/**
 * Pure combo chain tracker for rapid shard pickups and enemy stomps.
 * Framework-free so it can be unit-tested in Node.
 */
export class ComboChain {
  count = 0;
  private remainingMs = 0;

  constructor(private readonly windowMs = 2400) {}

  get multiplier(): number {
    if (this.count >= 8) return 4;
    if (this.count >= 5) return 3;
    if (this.count >= 2) return 2;
    return 1;
  }

  hit(): number {
    this.count += 1;
    this.remainingMs = this.windowMs;
    return this.multiplier;
  }

  /** Advance timer. Returns true when an active combo just expired. */
  tick(deltaMs: number): boolean {
    if (this.count === 0) return false;
    if (deltaMs <= 0 || !Number.isFinite(deltaMs)) return false;
    this.remainingMs -= deltaMs;
    if (this.remainingMs <= 0) {
      this.reset();
      return true;
    }
    return false;
  }

  reset(): void {
    this.count = 0;
    this.remainingMs = 0;
  }
}
