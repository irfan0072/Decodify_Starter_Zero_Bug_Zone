import { describe, expect, it } from 'vitest';
import { DashMeter } from '@/systems/DashMeter';

const config = { durationMs: 150, cooldownMs: 200, maxCharges: 1 };

describe('DashMeter', () => {
  it('spends its single charge on a dash', () => {
    const meter = new DashMeter(config);
    expect(meter.start(1)).toBe(true);
    expect(meter.dashing).toBe(true);
    expect(meter.charges).toBe(0);
    expect(meter.start(1)).toBe(false);
  });

  it('reports the end of a dash exactly once', () => {
    const meter = new DashMeter(config);
    meter.start(-1);
    expect(meter.direction).toBe(-1);
    expect(meter.update(100, false)).toBe(false);
    expect(meter.update(100, false)).toBe(true);
    expect(meter.update(100, false)).toBe(false);
    expect(meter.dashing).toBe(false);
  });

  it('does not refill on the ground until the dash is over', () => {
    const meter = new DashMeter(config);
    meter.start(1);
    meter.update(50, true);
    expect(meter.charges).toBe(0);
    meter.update(200, true);
    expect(meter.charges).toBe(1);
  });

  it('stays empty in the air until a glyph refills it', () => {
    const meter = new DashMeter(config);
    meter.start(1);
    meter.update(1000, false);
    expect(meter.charges).toBe(0);
    expect(meter.refill()).toBe(true);
    expect(meter.charges).toBe(1);
    expect(meter.canDash()).toBe(true);
    // A full meter does not use up the glyph.
    expect(meter.refill()).toBe(false);
  });

  it('enforces the cooldown between ground dashes', () => {
    const meter = new DashMeter(config);
    meter.start(1);
    meter.update(160, true);
    expect(meter.charges).toBe(1);
    expect(meter.canDash()).toBe(false);
    meter.update(200, true);
    expect(meter.canDash()).toBe(true);
  });

  it('cancel ends the dash early and ignores bad deltas', () => {
    const meter = new DashMeter(config);
    meter.start(1);
    meter.update(Number.NaN, false);
    expect(meter.dashing).toBe(true);
    meter.cancel();
    expect(meter.dashing).toBe(false);
  });
});
