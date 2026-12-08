/**
 * CORRUPTOR, the boss of 1-6: its rules as a pure state machine.
 *
 * The Phaser entity (src/entities/Boss.ts) only draws what this says and
 * checks hits. Keeping the rules here means the fairness promises are unit
 * tested:
 *
 *   - every strike is announced by a telegraph of at least `telegraphMs`;
 *   - the core can only be hit while it is exposed, once per exposure;
 *   - it loses exactly one HP per hit, and changes phase every 2 HP;
 *   - a respawn restarts the fight at the start of the phase you reached.
 */

export type BossAttack = 'pillars' | 'volley' | 'sweep' | 'summon';
export type BossState =
  'dormant' | 'intro' | 'telegraph' | 'strike' | 'rest' | 'exposed' | 'stunned' | 'dying' | 'dead';

export interface BossPhase {
  /** Attacks in the order they cycle. */
  attacks: BossAttack[];
  telegraphMs: number;
  strikeMs: number;
  restMs: number;
  exposedMs: number;
  /** Attacks between two exposures. */
  attacksPerCycle: number;
}

export const BOSS_MAX_HP = 6;
export const HP_PER_PHASE = 2;
export const INTRO_MS = 1800;
export const STUN_MS = 700;
export const DYING_MS = 1800;
/**
 * The sweep is dodged by jumping, so its live window is kept short: with the
 * default jump (650 px/s, gravity 1900) the hero's feet stay above the beam
 * for ~0.6 s, which leaves a ~0.3 s window to time the jump.
 */
export const SWEEP_STRIKE_MS = 300;

export const BOSS_PHASES: readonly BossPhase[] = [
  {
    attacks: ['pillars', 'volley'],
    telegraphMs: 950,
    strikeMs: 450,
    restMs: 650,
    exposedMs: 2800,
    attacksPerCycle: 2,
  },
  {
    attacks: ['sweep', 'pillars', 'volley'],
    telegraphMs: 800,
    strikeMs: 450,
    restMs: 550,
    exposedMs: 2400,
    attacksPerCycle: 2,
  },
  {
    attacks: ['summon', 'sweep', 'volley', 'pillars'],
    telegraphMs: 700,
    strikeMs: 450,
    restMs: 450,
    exposedMs: 2100,
    attacksPerCycle: 3,
  },
];

export type BossEvent =
  | { type: 'intro' }
  | { type: 'telegraph'; attack: BossAttack }
  | { type: 'strike'; attack: BossAttack }
  | { type: 'rest' }
  | { type: 'exposed' }
  | { type: 'covered' }
  | { type: 'hit'; hp: number }
  | { type: 'phase'; phase: number }
  | { type: 'dying' }
  | { type: 'dead' };

export class BossBrain {
  hp: number;
  state: BossState = 'dormant';
  attack: BossAttack | null = null;
  /** Time spent in the current state, ms. */
  elapsed = 0;
  private attackIndex = 0;
  private attacksThisCycle = 0;

  constructor(startPhase = 0) {
    const phase = Math.max(0, Math.min(BOSS_PHASES.length - 1, Math.floor(startPhase)));
    this.hp = BOSS_MAX_HP - phase * HP_PER_PHASE;
  }

  /** 0, 1 or 2. */
  get phase(): number {
    return Math.min(BOSS_PHASES.length - 1, Math.floor((BOSS_MAX_HP - this.hp) / HP_PER_PHASE));
  }

  get config(): BossPhase {
    return BOSS_PHASES[this.phase];
  }

  get awake(): boolean {
    return this.state !== 'dormant' && this.state !== 'dead';
  }

  /** Can the hero damage the core right now? */
  get vulnerable(): boolean {
    return this.state === 'exposed';
  }

  /** Is the current attack's damage live right now? */
  get lethal(): boolean {
    return this.state === 'strike';
  }

  /** 0..1 through the current state (for drawing). */
  get progress(): number {
    const d = this.duration();
    return d > 0 ? Math.min(1, this.elapsed / d) : 0;
  }

  wake(): BossEvent[] {
    if (this.state !== 'dormant') return [];
    return this.enter('intro');
  }

  /** Damage the core. Only counts while exposed; ends the exposure. */
  hit(): BossEvent[] {
    if (this.state !== 'exposed') return [];
    const before = this.phase;
    this.hp = Math.max(0, this.hp - 1);
    const events: BossEvent[] = [{ type: 'hit', hp: this.hp }];
    if (this.hp === 0) return [...events, ...this.enter('dying')];
    if (this.phase !== before) {
      events.push({ type: 'phase', phase: this.phase });
      this.attackIndex = 0;
    }
    return [...events, ...this.enter('stunned')];
  }

  update(deltaMs: number): BossEvent[] {
    if (this.state === 'dormant' || this.state === 'dead') return [];
    this.elapsed += Math.max(0, Math.min(deltaMs, 100));
    const events: BossEvent[] = [];
    // Bounded loop: one state change per frame is the normal case.
    for (let guard = 0; guard < 4 && this.elapsed >= this.duration(); guard++) {
      events.push(...this.advance());
    }
    return events;
  }

  private duration(): number {
    const c = this.config;
    switch (this.state) {
      case 'intro':
        return INTRO_MS;
      case 'telegraph':
        return c.telegraphMs;
      case 'strike':
        return this.attack === 'sweep' ? Math.min(c.strikeMs, SWEEP_STRIKE_MS) : c.strikeMs;
      case 'rest':
        return c.restMs;
      case 'exposed':
        return c.exposedMs;
      case 'stunned':
        return STUN_MS;
      case 'dying':
        return DYING_MS;
      default:
        return Infinity;
    }
  }

  private advance(): BossEvent[] {
    switch (this.state) {
      case 'intro':
      case 'stunned':
        this.attacksThisCycle = 0;
        return this.nextAttack();
      case 'telegraph':
        return this.enter('strike');
      case 'strike':
        return this.enter('rest');
      case 'rest':
        if (this.attacksThisCycle >= this.config.attacksPerCycle) return this.enter('exposed');
        return this.nextAttack();
      case 'exposed':
        this.attacksThisCycle = 0;
        return [{ type: 'covered' }, ...this.nextAttack()];
      case 'dying':
        return this.enter('dead');
      default:
        return [];
    }
  }

  private nextAttack(): BossEvent[] {
    const list = this.config.attacks;
    this.attack = list[this.attackIndex % list.length];
    this.attackIndex += 1;
    this.attacksThisCycle += 1;
    return this.enter('telegraph');
  }

  private enter(state: BossState): BossEvent[] {
    this.state = state;
    this.elapsed = 0;
    switch (state) {
      case 'intro':
        return [{ type: 'intro' }];
      case 'telegraph':
        return [{ type: 'telegraph', attack: this.attack ?? 'pillars' }];
      case 'strike':
        return [{ type: 'strike', attack: this.attack ?? 'pillars' }];
      case 'rest':
        return [{ type: 'rest' }];
      case 'exposed':
        this.attack = null;
        return [{ type: 'exposed' }];
      case 'dying':
        this.attack = null;
        return [{ type: 'dying' }];
      case 'dead':
        return [{ type: 'dead' }];
      default:
        return [];
    }
  }
}

/**
 * Pillar columns for a strike: one on the hero, one each side, kept inside the
 * arena and at least `minGap` apart so there is always a safe lane.
 */
export function pillarColumns(
  heroX: number,
  arenaLeft: number,
  arenaRight: number,
  spacing = 160,
  halfWidth = 18,
): number[] {
  const clamp = (x: number) => Math.max(arenaLeft + halfWidth, Math.min(arenaRight - halfWidth, x));
  const cols = [clamp(heroX - spacing), clamp(heroX), clamp(heroX + spacing)];
  return cols.filter((x, i) => cols.findIndex((y) => Math.abs(y - x) < halfWidth * 2) === i);
}

/** Fan of volley angles (radians) aimed at the hero, `count` bolts `spread` apart. */
export function volleyAngles(
  fromX: number,
  fromY: number,
  heroX: number,
  heroY: number,
  count = 5,
  spread = 0.22,
): number[] {
  const base = Math.atan2(heroY - fromY, heroX - fromX);
  const mid = (count - 1) / 2;
  return Array.from({ length: count }, (_, i) => base + (i - mid) * spread);
}
