/**
 * Pure state for GLYPH's Data Dash. No Phaser here, so it is unit-tested.
 *
 * Rules:
 *  - one charge (configurable); a dash spends it;
 *  - standing on the ground refills it, but only once the dash has ended;
 *  - a Dash Glyph refills it mid-air (`refill()`);
 *  - a short cooldown after each dash stops ground-dash spamming.
 */
export interface DashConfig {
  /** Dash length, ms. */
  durationMs: number;
  /** Time after a dash before another may start, ms. */
  cooldownMs: number;
  /** Charges held at most. */
  maxCharges: number;
}

export class DashMeter {
  charges: number;
  /** Remaining dash time; > 0 while dashing. */
  activeMs = 0;
  /** Remaining cooldown. */
  cooldownMs = 0;
  /** -1 or 1 while dashing. */
  direction = 1;

  constructor(private config: DashConfig) {
    this.charges = config.maxCharges;
  }

  get dashing(): boolean {
    return this.activeMs > 0;
  }

  get full(): boolean {
    return this.charges >= this.config.maxCharges;
  }

  canDash(): boolean {
    return !this.dashing && this.cooldownMs <= 0 && this.charges > 0;
  }

  /** Try to start a dash in `direction`. Returns true when it started. */
  start(direction: number): boolean {
    if (!this.canDash()) return false;
    this.charges -= 1;
    this.direction = direction < 0 ? -1 : 1;
    this.activeMs = this.config.durationMs;
    this.cooldownMs = this.config.durationMs + this.config.cooldownMs;
    return true;
  }

  /** End the dash early (hit a wall, took a hit, died). */
  cancel(): void {
    this.activeMs = 0;
  }

  /**
   * Advance time. Returns true on the frame the dash ends, so the caller can
   * restore gravity and speed exactly once.
   */
  update(deltaMs: number, onGround: boolean): boolean {
    const step = Number.isFinite(deltaMs) && deltaMs > 0 ? deltaMs : 0;
    const wasDashing = this.dashing;
    this.activeMs = Math.max(0, this.activeMs - step);
    this.cooldownMs = Math.max(0, this.cooldownMs - step);
    if (onGround && !this.dashing) this.charges = this.config.maxCharges;
    return wasDashing && !this.dashing;
  }

  /** Refill from a Dash Glyph. Returns false when already full (glyph stays). */
  refill(): boolean {
    if (this.full) return false;
    this.charges = this.config.maxCharges;
    this.cooldownMs = Math.min(this.cooldownMs, 60);
    return true;
  }

  /** Change the charge cap (tuning panel); never leaves more than the cap. */
  setConfig(config: DashConfig): void {
    this.config = config;
    this.charges = Math.min(this.charges, config.maxCharges);
  }
}
