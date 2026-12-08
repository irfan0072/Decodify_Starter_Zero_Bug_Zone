/**
 * Pure rules for the timed and chasing hazards. No Phaser here: everything
 * that decides *when* something is dangerous is unit-tested.
 */

/* ------------------------------------------------------------ firewalls */

export type FirewallState = 'off' | 'warn' | 'on';

export interface FirewallTiming {
  /** How long the beam burns, ms. */
  onMs: number;
  /** How long it is safe, ms (includes the warning). */
  offMs: number;
  /** The last part of `offMs` during which the beam flickers as a warning. */
  warnMs: number;
  /** Phase shift, so a row of gates can ripple. */
  offsetMs: number;
}

/** State of a firewall gate `elapsedMs` after the level (re)started. */
export function firewallState(elapsedMs: number, timing: FirewallTiming): FirewallState {
  const onMs = Math.max(0, timing.onMs);
  const offMs = Math.max(0, timing.offMs);
  const period = onMs + offMs;
  if (period <= 0) return 'off';
  if (offMs === 0) return 'on';
  const t = (((elapsedMs + timing.offsetMs) % period) + period) % period;
  if (t < offMs) {
    const warn = Math.min(Math.max(0, timing.warnMs), offMs);
    return t >= offMs - warn ? 'warn' : 'off';
  }
  return 'on';
}

/* -------------------------------------------------------- sentry drone */

export type SentryState = 'idle' | 'aim' | 'cooldown';
export type SentryEvent = 'aim' | 'lock' | 'fire' | null;

export interface SentryConfig {
  /** Distance at which the drone starts aiming, px. */
  range: number;
  /** Total telegraph time before firing, ms. */
  aimMs: number;
  /** The final part of the telegraph where the aim is frozen, ms. */
  lockMs: number;
  /** Rest after a shot, ms. */
  cooldownMs: number;
}

/**
 * The drone's brain: idle until the hero is in range, then a visible aiming
 * phase (tracking, then locked), then a shot, then a rest. The lock is what
 * makes it fair: in the last moments the line stops following you, so a
 * sidestep always dodges.
 */
export class SentryBrain {
  state: SentryState = 'idle';
  timer = 0;
  locked = false;

  constructor(private config: SentryConfig) {}

  update(deltaMs: number, distance: number): SentryEvent {
    const step = Number.isFinite(deltaMs) && deltaMs > 0 ? deltaMs : 0;
    switch (this.state) {
      case 'idle':
        if (distance <= this.config.range) {
          this.state = 'aim';
          this.timer = this.config.aimMs;
          this.locked = false;
          return 'aim';
        }
        return null;
      case 'aim':
        this.timer -= step;
        if (this.timer <= 0) {
          this.state = 'cooldown';
          this.timer = this.config.cooldownMs;
          this.locked = false;
          return 'fire';
        }
        if (!this.locked && this.timer <= this.config.lockMs) {
          this.locked = true;
          return 'lock';
        }
        return null;
      case 'cooldown':
        this.timer -= step;
        if (this.timer <= 0) this.state = 'idle';
        return null;
    }
  }

  /** 0 at the start of the telegraph, 1 at the moment of firing. */
  get aimProgress(): number {
    if (this.state !== 'aim' || this.config.aimMs <= 0) return 0;
    return 1 - Math.max(0, this.timer) / this.config.aimMs;
  }
}

/* ----------------------------------------------------- corruption wave */

export interface WaveConfig {
  /** Where the wave starts at the level start, px. */
  startX: number;
  /** Initial speed, px/s. */
  speed: number;
  /** Speed gained per second, px/s². */
  accel: number;
  /** Grace period before it starts moving, ms. */
  delayMs: number;
  /** Max speed, px/s. */
  maxSpeed: number;
}

/** Where the wave starts after a respawn: a fixed gap behind the checkpoint. */
export function waveStartX(objectX: number, checkpointX: number | null, gapPx: number): number {
  if (checkpointX === null) return objectX;
  return Math.max(objectX, checkpointX - gapPx);
}

/** Position of the wave's leading edge `elapsedMs` after it was created. */
export function waveEdgeX(elapsedMs: number, config: WaveConfig): number {
  const t = Math.max(0, elapsedMs - config.delayMs) / 1000;
  if (t === 0) return config.startX;
  const maxSpeed = Math.max(config.speed, config.maxSpeed);
  const accel = Math.max(0, config.accel);
  // Accelerate until max speed, then cruise.
  const tMax = accel > 0 ? (maxSpeed - config.speed) / accel : Infinity;
  if (t <= tMax) return config.startX + config.speed * t + 0.5 * accel * t * t;
  const accelDistance = config.speed * tMax + 0.5 * accel * tMax * tMax;
  return config.startX + accelDistance + maxSpeed * (t - tMax);
}
