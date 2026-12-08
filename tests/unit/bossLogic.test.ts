import { describe, expect, it } from 'vitest';
import {
  BOSS_MAX_HP,
  BOSS_PHASES,
  BossBrain,
  INTRO_MS,
  pillarColumns,
  volleyAngles,
  type BossEvent,
} from '@/systems/bossLogic';

/** Step the brain in 16 ms frames, collecting events with timestamps. */
function run(
  brain: BossBrain,
  ms: number,
  onEvent?: (e: BossEvent, t: number) => void,
  t0 = 0,
): number {
  let t = t0;
  for (; t < t0 + ms; t += 16) brain.update(16).forEach((e) => onEvent?.(e, t));
  return t;
}

describe('BossBrain', () => {
  it('sleeps until woken, then plays an intro before the first attack', () => {
    const brain = new BossBrain();
    expect(brain.update(5000)).toEqual([]);
    expect(brain.wake()).toEqual([{ type: 'intro' }]);
    const events: BossEvent[] = [];
    run(brain, INTRO_MS + 32, (e) => events.push(e));
    expect(events[0]).toEqual({ type: 'telegraph', attack: 'pillars' });
  });

  it('announces every strike with a full telegraph first', () => {
    const brain = new BossBrain();
    brain.wake();
    let telegraphAt = -1;
    let checked = 0;
    run(brain, 60_000, (e, t) => {
      if (e.type === 'telegraph') telegraphAt = t;
      if (e.type === 'strike') {
        expect(telegraphAt).toBeGreaterThanOrEqual(0);
        expect(t - telegraphAt).toBeGreaterThanOrEqual(BOSS_PHASES[brain.phase].telegraphMs - 16);
        telegraphAt = -1;
        checked += 1;
      }
    });
    expect(checked).toBeGreaterThan(5);
  });

  it('can only be hit while exposed, once per exposure', () => {
    const brain = new BossBrain();
    brain.wake();
    expect(brain.hit()).toEqual([]);
    let exposed = false;
    for (let i = 0; i < 2000 && !exposed; i++)
      exposed = brain.update(16).some((e) => e.type === 'exposed');
    expect(brain.vulnerable).toBe(true);
    expect(brain.hit()[0]).toEqual({ type: 'hit', hp: BOSS_MAX_HP - 1 });
    expect(brain.vulnerable).toBe(false);
    expect(brain.hit()).toEqual([]);
    expect(brain.hp).toBe(BOSS_MAX_HP - 1);
  });

  it('changes phase every 2 HP and dies at 0', () => {
    const brain = new BossBrain();
    brain.wake();
    const phases: number[] = [];
    let dead = false;
    for (let i = 0; i < 20_000 && !dead; i++) {
      for (const e of brain.update(16)) {
        if (e.type === 'exposed')
          brain.hit().forEach((h) => h.type === 'phase' && phases.push(h.phase));
        if (e.type === 'dead') dead = true;
      }
    }
    expect(phases).toEqual([1, 2]);
    expect(dead).toBe(true);
    expect(brain.hp).toBe(0);
    expect(brain.awake).toBe(false);
  });

  it('the sweep can be jumped: its live window is shorter than the time in the air', () => {
    // Default jump: v = 650 px/s, g = 1900 px/s². Feet above the 22 px beam line for:
    const v = 650;
    const g = 1900;
    const h = 22;
    const airAbove = (2 * Math.sqrt(v * v - 2 * g * h)) / g;
    const brain = new BossBrain(1); // phase 2 has sweeps
    brain.wake();
    let sweepStrike = -1;
    let t = 0;
    for (; t < 30_000 && sweepStrike < 0; t += 16) {
      for (const e of brain.update(16))
        if (e.type === 'strike' && e.attack === 'sweep') sweepStrike = t;
    }
    let end = sweepStrike;
    while (brain.state === 'strike') {
      brain.update(16);
      end += 16;
    }
    const live = (end - sweepStrike) / 1000;
    expect(live).toBeLessThan(airAbove - 0.2);
  });

  it('restarts at the phase reached (respawn checkpointing)', () => {
    expect(new BossBrain(0).hp).toBe(6);
    expect(new BossBrain(1).hp).toBe(4);
    expect(new BossBrain(2).phase).toBe(2);
    expect(new BossBrain(99).hp).toBe(2);
  });

  it('a huge frame never skips past a strike window unreported', () => {
    const brain = new BossBrain();
    brain.wake();
    const events = brain.update(10_000);
    expect(events.length).toBeLessThanOrEqual(4);
  });
});

describe('attack geometry', () => {
  it('pillars stay in the arena and always leave a gap', () => {
    const cols = pillarColumns(40, 0, 1000);
    cols.forEach((x) => expect(x).toBeGreaterThanOrEqual(18));
    for (let i = 1; i < cols.length; i++) expect(cols[i] - cols[i - 1]).toBeGreaterThanOrEqual(36);
  });

  it('the volley fan is centred on the hero', () => {
    const angles = volleyAngles(0, 0, 100, 0, 5, 0.2);
    expect(angles).toHaveLength(5);
    expect(angles[2]).toBeCloseTo(0);
  });
});
