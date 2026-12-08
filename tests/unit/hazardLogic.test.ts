import { describe, expect, it } from 'vitest';
import { SentryBrain, firewallState, waveEdgeX, waveStartX } from '@/systems/hazardLogic';

describe('firewallState', () => {
  const timing = { onMs: 1000, offMs: 1500, warnMs: 500, offsetMs: 0 };

  it('cycles off -> warn -> on', () => {
    expect(firewallState(0, timing)).toBe('off');
    expect(firewallState(999, timing)).toBe('off');
    expect(firewallState(1000, timing)).toBe('warn');
    expect(firewallState(1499, timing)).toBe('warn');
    expect(firewallState(1500, timing)).toBe('on');
    expect(firewallState(2499, timing)).toBe('on');
    expect(firewallState(2500, timing)).toBe('off');
  });

  it('applies the offset and never returns on without a warning first', () => {
    expect(firewallState(0, { ...timing, offsetMs: 1500 })).toBe('on');
    let last = firewallState(0, timing);
    for (let t = 1; t < 10_000; t += 7) {
      const state = firewallState(t, timing);
      if (state === 'on' && last !== 'on') expect(last).toBe('warn');
      last = state;
    }
  });

  it('handles degenerate timings', () => {
    expect(firewallState(500, { onMs: 0, offMs: 0, warnMs: 0, offsetMs: 0 })).toBe('off');
    expect(firewallState(500, { onMs: 100, offMs: 0, warnMs: 0, offsetMs: 0 })).toBe('on');
    expect(firewallState(-300, timing)).toBe('on');
  });
});

describe('SentryBrain', () => {
  const config = { range: 300, aimMs: 600, lockMs: 200, cooldownMs: 1000 };

  it('stays idle while the hero is out of range', () => {
    const brain = new SentryBrain(config);
    expect(brain.update(16, 500)).toBeNull();
    expect(brain.state).toBe('idle');
  });

  it('telegraphs, locks, fires, then rests', () => {
    const brain = new SentryBrain(config);
    expect(brain.update(16, 100)).toBe('aim');
    expect(brain.update(300, 100)).toBeNull();
    expect(brain.aimProgress).toBeCloseTo(0.5, 1);
    expect(brain.update(150, 100)).toBe('lock');
    expect(brain.update(200, 100)).toBe('fire');
    expect(brain.state).toBe('cooldown');
    expect(brain.update(500, 100)).toBeNull();
    expect(brain.update(600, 100)).toBeNull();
    expect(brain.state).toBe('idle');
  });

  it('always gives at least the full telegraph before a shot', () => {
    const brain = new SentryBrain(config);
    brain.update(16, 0);
    let waited = 0;
    let event = null;
    while (event !== 'fire') {
      event = brain.update(16, 0);
      waited += 16;
    }
    expect(waited).toBeGreaterThanOrEqual(config.aimMs);
  });
});

describe('corruption wave', () => {
  const wave = { startX: 0, speed: 100, accel: 10, delayMs: 1000, maxSpeed: 120 };

  it('waits for the grace period', () => {
    expect(waveEdgeX(0, wave)).toBe(0);
    expect(waveEdgeX(1000, wave)).toBe(0);
  });

  it('accelerates, then cruises at max speed', () => {
    // 1s after the delay: 100 + 0.5*10 = 105.
    expect(waveEdgeX(2000, wave)).toBeCloseTo(105);
    // Max speed reached after 2s (distance 220), then 120 px/s.
    expect(waveEdgeX(5000, wave)).toBeCloseTo(220 + 120 * 2);
  });

  it('restarts a fixed gap behind the checkpoint, never before its origin', () => {
    expect(waveStartX(100, null, 320)).toBe(100);
    expect(waveStartX(100, 2000, 320)).toBe(1680);
    expect(waveStartX(100, 300, 320)).toBe(100);
  });
});
