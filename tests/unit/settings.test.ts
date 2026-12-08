import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  SETTINGS_KEY,
  SettingsStore,
  isAssisted,
  sanitizeSettings,
} from '@/systems/settings';
import { memoryStorage } from './memoryStorage';

describe('settings', () => {
  it('defaults are unassisted', () => {
    expect(isAssisted(DEFAULT_SETTINGS)).toBe(false);
  });

  it('any easier option marks the run as assisted; comfort options do not', () => {
    expect(isAssisted({ ...DEFAULT_SETTINGS, speed: 0.8 })).toBe(true);
    expect(isAssisted({ ...DEFAULT_SETTINGS, infiniteDash: true })).toBe(true);
    expect(isAssisted({ ...DEFAULT_SETTINGS, invincible: true })).toBe(true);
    expect(isAssisted({ ...DEFAULT_SETTINGS, screenShake: false, echo: false, music: false })).toBe(
      false,
    );
  });

  it('sanitizes junk and unknown speeds', () => {
    expect(sanitizeSettings({ speed: 0.1, invincible: 'yes', echo: false })).toEqual({
      ...DEFAULT_SETTINGS,
      echo: false,
    });
    expect(sanitizeSettings(null)).toEqual(DEFAULT_SETTINGS);
  });

  it('persists, cycles speed and notifies listeners', () => {
    const storage = memoryStorage();
    const s = new SettingsStore(storage);
    const seen: number[] = [];
    s.onChange((v) => seen.push(v.speed));
    expect(s.cycleSpeed()).toBe(0.8);
    expect(s.cycleSpeed()).toBe(0.6);
    expect(s.cycleSpeed()).toBe(1);
    s.set('invincible', true);
    expect(new SettingsStore(storage).value.invincible).toBe(true);
    expect(seen).toEqual([0.8, 0.6, 1, 1]);
    expect(JSON.parse(storage.data.get(SETTINGS_KEY)!).invincible).toBe(true);
  });
});
