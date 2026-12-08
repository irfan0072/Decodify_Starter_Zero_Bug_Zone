import {
  detectStorage,
  isFiniteNumber,
  isRecord,
  readJson,
  writeJson,
  type StorageLike,
} from '@/systems/storage';
import type { Rank } from '@/systems/rank';

/**
 * Long-term progression: **Decode Badges**, unlockable **skins** and the
 * **Daily Run** streak and board. Pure rules plus one small store.
 */

export const PROFILE_KEY = 'decodify.profile.v1';

/* ---------------------------------------------------------------- badges */

export type BadgeId =
  | 'first-light'
  | 'flawless'
  | 'collector'
  | 'archivist'
  | 's-rank'
  | 'all-s'
  | 'echo-breaker'
  | 'kernel-panic'
  | 'untouchable'
  | 'glitch-walker'
  | 'daily-3'
  | 'restored';

export interface Badge {
  id: BadgeId;
  name: string;
  desc: string;
  /** Skill badges cannot be earned with Assist Mode on. */
  skill: boolean;
}

export const BADGES: readonly Badge[] = [
  { id: 'first-light', name: 'First Light', desc: 'Restore sector 1-1.', skill: false },
  { id: 'flawless', name: 'Flawless', desc: 'Clear any sector without dying.', skill: true },
  { id: 'collector', name: 'Collector', desc: 'Grab every shard in a sector.', skill: true },
  {
    id: 'archivist',
    name: 'Archivist',
    desc: 'Find every lost packet in the network.',
    skill: false,
  },
  { id: 's-rank', name: 'Clean Signal', desc: 'Earn an S rank.', skill: true },
  { id: 'all-s', name: 'Perfect Network', desc: 'S rank on every sector.', skill: true },
  { id: 'echo-breaker', name: 'Echo Breaker', desc: 'Beat your own echo.', skill: true },
  { id: 'kernel-panic', name: 'Kernel Panic', desc: 'Defeat the CORRUPTOR.', skill: false },
  {
    id: 'untouchable',
    name: 'Untouchable',
    desc: 'Defeat the CORRUPTOR without dying.',
    skill: true,
  },
  { id: 'glitch-walker', name: 'Glitch Walker', desc: 'Clear a Glitch Room.', skill: false },
  {
    id: 'daily-3',
    name: 'Signal Streak',
    desc: 'Clear the Daily Run 3 days in a row.',
    skill: false,
  },
  { id: 'restored', name: 'Network Restored', desc: 'Restore all six sectors.', skill: false },
];

export interface RunSummary {
  levelId: string;
  deaths: number;
  shards: number;
  shardsTotal: number;
  rank?: Rank;
  /** A previous echo existed and this run was faster. */
  beatEcho: boolean;
  assisted: boolean;
  boss: boolean;
  glitch: boolean;
}

export interface WorldSnapshot {
  /** Main sector ids, in order. */
  sectors: string[];
  /** Best rank per level id. */
  ranks: Record<string, Rank | undefined>;
  /** Levels cleared at least once. */
  cleared: string[];
  /** Secrets found (best) and placed, summed over the main sectors. */
  secretsFound: number;
  secretsTotal: number;
  dailyStreak: number;
}

/** Badges this run earns, given what is already owned. Pure. */
export function earnedBadges(
  run: RunSummary,
  world: WorldSnapshot,
  owned: ReadonlySet<string>,
): BadgeId[] {
  const out: BadgeId[] = [];
  const give = (id: BadgeId) => {
    const badge = BADGES.find((b) => b.id === id);
    if (!badge || owned.has(id) || out.includes(id)) return;
    if (badge.skill && run.assisted) return;
    out.push(id);
  };
  if (run.levelId === world.sectors[0]) give('first-light');
  if (run.deaths === 0) give('flawless');
  if (run.shardsTotal > 0 && run.shards >= run.shardsTotal) give('collector');
  if (run.rank === 'S') give('s-rank');
  if (run.beatEcho) give('echo-breaker');
  if (run.boss) give('kernel-panic');
  if (run.boss && run.deaths === 0) give('untouchable');
  if (run.glitch) give('glitch-walker');
  if (world.secretsTotal > 0 && world.secretsFound >= world.secretsTotal) give('archivist');
  if (world.sectors.length > 0 && world.sectors.every((id) => world.ranks[id] === 'S'))
    give('all-s');
  if (world.sectors.length > 0 && world.sectors.every((id) => world.cleared.includes(id)))
    give('restored');
  if (world.dailyStreak >= 3) give('daily-3');
  return out;
}

/* ----------------------------------------------------------------- skins */

export interface Skin {
  id: string;
  name: string;
  /** Hero tint; null keeps the original colours. */
  tint: number | null;
  /** Dash afterimage colour. */
  trail: number;
  /** Badges needed (count), or a specific badge. */
  requires: { badges?: number; badge?: BadgeId };
}

export const SKINS: readonly Skin[] = [
  { id: 'glyph', name: 'GLYPH', tint: null, trail: 0x5cf2ff, requires: {} },
  { id: 'ember', name: 'EMBER', tint: 0xffc27a, trail: 0xffb347, requires: { badges: 2 } },
  { id: 'viridian', name: 'VIRIDIAN', tint: 0xc4ff8a, trail: 0xb6ff5c, requires: { badges: 4 } },
  {
    id: 'nullbyte',
    name: 'NULLBYTE',
    tint: 0xff8fbf,
    trail: 0xff3d8b,
    requires: { badge: 'kernel-panic' },
  },
  { id: 'phantom', name: 'PHANTOM', tint: 0xd6dcff, trail: 0xffffff, requires: { badges: 7 } },
  { id: 'aurum', name: 'AURUM', tint: 0xffe08a, trail: 0xffd166, requires: { badge: 'all-s' } },
];

export function skinUnlocked(skin: Skin, owned: ReadonlySet<string>): boolean {
  if (skin.requires.badge && !owned.has(skin.requires.badge)) return false;
  if (skin.requires.badges && owned.size < skin.requires.badges) return false;
  return true;
}

export function skinRequirement(skin: Skin): string {
  if (skin.requires.badge) {
    const b = BADGES.find((x) => x.id === skin.requires.badge);
    return `badge: ${b?.name ?? skin.requires.badge}`;
  }
  if (skin.requires.badges) return `${skin.requires.badges} badges`;
  return 'default';
}

/* ----------------------------------------------------------------- daily */

/** Days since 1970 for a YYYYMMDD seed (calendar days, timezone free). */
export function dayIndex(yyyymmdd: number): number {
  const y = Math.floor(yyyymmdd / 10000);
  const m = Math.floor((yyyymmdd % 10000) / 100);
  const d = yyyymmdd % 100;
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

export interface DailyState {
  /** YYYYMMDD of the last cleared daily, 0 for never. */
  lastDay: number;
  streak: number;
  /** YYYYMMDD of the board below. */
  boardDay: number;
  /** Today's best times, fastest first, at most 5. */
  board: number[];
}

export const EMPTY_DAILY: DailyState = { lastDay: 0, streak: 0, boardDay: 0, board: [] };

/** Streak as it stands today: broken if yesterday was missed. */
export function currentStreak(state: DailyState, today: number): number {
  if (!state.lastDay) return 0;
  const gap = dayIndex(today) - dayIndex(state.lastDay);
  return gap <= 1 ? state.streak : 0;
}

/** Record a daily clear. Pure: returns the new state and the board position (1-based). */
export function recordDaily(
  state: DailyState,
  today: number,
  timeMs: number,
): { state: DailyState; place: number } {
  const gap = state.lastDay ? dayIndex(today) - dayIndex(state.lastDay) : Infinity;
  const streak = gap === 0 ? state.streak : gap === 1 ? state.streak + 1 : 1;
  const board = state.boardDay === today ? [...state.board] : [];
  const t = Math.round(timeMs);
  board.push(t);
  board.sort((a, b) => a - b);
  const top = board.slice(0, 5);
  const place = top.indexOf(t) + 1;
  return { state: { lastDay: today, streak, boardDay: today, board: top }, place };
}

/* ----------------------------------------------------------------- store */

export interface ProfileData {
  badges: BadgeId[];
  skin: string;
  daily: DailyState;
  /** Best secrets found per level id. */
  secrets: Record<string, number>;
}

function sanitizeProfile(raw: unknown): ProfileData {
  const out: ProfileData = { badges: [], skin: 'glyph', daily: { ...EMPTY_DAILY }, secrets: {} };
  if (!isRecord(raw)) return out;
  if (Array.isArray(raw.badges)) {
    out.badges = raw.badges.filter((b): b is BadgeId => BADGES.some((x) => x.id === b));
  }
  if (typeof raw.skin === 'string' && SKINS.some((s) => s.id === raw.skin)) out.skin = raw.skin;
  if (isRecord(raw.daily)) {
    const d = raw.daily;
    if (isFiniteNumber(d.lastDay)) out.daily.lastDay = d.lastDay;
    if (isFiniteNumber(d.streak) && d.streak >= 0) out.daily.streak = Math.floor(d.streak);
    if (isFiniteNumber(d.boardDay)) out.daily.boardDay = d.boardDay;
    if (Array.isArray(d.board)) out.daily.board = d.board.filter(isFiniteNumber).slice(0, 5);
  }
  if (isRecord(raw.secrets)) {
    for (const [id, n] of Object.entries(raw.secrets))
      if (isFiniteNumber(n) && n >= 0) out.secrets[id] = n;
  }
  return out;
}

export class ProfileStore {
  private data: ProfileData;

  constructor(private storage: StorageLike | null = detectStorage()) {
    this.data = sanitizeProfile(readJson(storage, PROFILE_KEY));
  }

  get badges(): ReadonlySet<string> {
    return new Set(this.data.badges);
  }

  get daily(): DailyState {
    return { ...this.data.daily, board: [...this.data.daily.board] };
  }

  get skinId(): string {
    return this.data.skin;
  }

  get skin(): Skin {
    const s = SKINS.find((x) => x.id === this.data.skin);
    return s && skinUnlocked(s, this.badges) ? s : SKINS[0];
  }

  secretsFor(levelId: string): number {
    return this.data.secrets[levelId] ?? 0;
  }

  recordSecrets(levelId: string, found: number): void {
    if (found <= this.secretsFor(levelId)) return;
    this.data.secrets[levelId] = found;
    this.persist();
  }

  award(ids: BadgeId[]): void {
    if (ids.length === 0) return;
    this.data.badges = [...new Set([...this.data.badges, ...ids])];
    this.persist();
  }

  selectSkin(id: string): boolean {
    const s = SKINS.find((x) => x.id === id);
    if (!s || !skinUnlocked(s, this.badges)) return false;
    this.data.skin = id;
    this.persist();
    return true;
  }

  recordDaily(today: number, timeMs: number): number {
    const { state, place } = recordDaily(this.data.daily, today, timeMs);
    this.data.daily = state;
    this.persist();
    return place;
  }

  reset(): void {
    this.data = sanitizeProfile(null);
    this.storage?.removeItem(PROFILE_KEY);
  }

  private persist(): void {
    writeJson(this.storage, PROFILE_KEY, this.data);
  }
}

export const profile = new ProfileStore();
