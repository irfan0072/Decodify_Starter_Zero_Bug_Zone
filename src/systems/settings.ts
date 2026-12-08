import { isRecord, readJson, writeJson, type StorageLike, detectStorage } from '@/systems/storage';

/**
 * Player settings and the **Assist Mode** toggles.
 *
 * Assist exists so everyone can see the whole game. Any assist that makes the
 * game easier marks the run as assisted: it still unlocks the next sector,
 * but it does not set records, echoes, daily times or skill badges.
 */
export const SETTINGS_KEY = 'decodify.settings.v1';

export const GAME_SPEEDS = [1, 0.8, 0.6] as const;
export type GameSpeed = (typeof GAME_SPEEDS)[number];

export interface Settings {
  /** Game speed multiplier (assist). */
  speed: GameSpeed;
  /** Dash recharges instantly (assist). */
  infiniteDash: boolean;
  /** Hazards and enemies cannot hurt; falls respawn without losing a life (assist). */
  invincible: boolean;
  /** Camera shake on hits and explosions. */
  screenShake: boolean;
  /** Show your best run as an echo ghost. */
  echo: boolean;
  /** Background music (sound effects stay; M mutes everything). */
  music: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  speed: 1,
  infiniteDash: false,
  invincible: false,
  screenShake: true,
  echo: true,
  music: true,
};

export function sanitizeSettings(raw: unknown): Settings {
  const out: Settings = { ...DEFAULT_SETTINGS };
  if (!isRecord(raw)) return out;
  if ((GAME_SPEEDS as readonly number[]).includes(raw.speed as number))
    out.speed = raw.speed as GameSpeed;
  for (const key of ['infiniteDash', 'invincible', 'screenShake', 'echo', 'music'] as const) {
    if (typeof raw[key] === 'boolean') out[key] = raw[key] as boolean;
  }
  return out;
}

/** Does this configuration make the game easier? */
export function isAssisted(s: Settings): boolean {
  return s.speed !== 1 || s.infiniteDash || s.invincible;
}

export class SettingsStore {
  private data: Settings;
  private listeners = new Set<(s: Settings) => void>();

  constructor(private storage: StorageLike | null = detectStorage()) {
    this.data = sanitizeSettings(readJson(storage, SETTINGS_KEY));
  }

  get value(): Readonly<Settings> {
    return this.data;
  }

  get assisted(): boolean {
    return isAssisted(this.data);
  }

  set<K extends keyof Settings>(key: K, value: Settings[K]): void {
    this.data = sanitizeSettings({ ...this.data, [key]: value });
    writeJson(this.storage, SETTINGS_KEY, this.data);
    this.listeners.forEach((fn) => fn(this.data));
  }

  /** Next value in the speed cycle 100% -> 80% -> 60% -> 100%. */
  cycleSpeed(): GameSpeed {
    const i = GAME_SPEEDS.indexOf(this.data.speed);
    const next = GAME_SPEEDS[(i + 1) % GAME_SPEEDS.length];
    this.set('speed', next);
    return next;
  }

  onChange(fn: (s: Settings) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  reset(): void {
    this.data = { ...DEFAULT_SETTINGS };
    writeJson(this.storage, SETTINGS_KEY, this.data);
    this.listeners.forEach((fn) => fn(this.data));
  }
}

export const settings = new SettingsStore();
