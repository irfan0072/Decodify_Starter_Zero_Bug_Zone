import { describe, expect, it } from 'vitest';
import { DEFAULT_THEME, THEMES, hex, resolveTheme } from '@/config/theme';

describe('themes', () => {
  it('resolves known sectors and falls back for unknown names', () => {
    expect(resolveTheme('vault')).toBe(THEMES.vault);
    expect(resolveTheme('nope')).toBe(THEMES[DEFAULT_THEME]);
    expect(resolveTheme(undefined)).toBe(THEMES[DEFAULT_THEME]);
    // Prototype keys must not be treated as themes.
    expect(resolveTheme('toString')).toBe(THEMES[DEFAULT_THEME]);
  });

  it('keeps the legacy starter names loadable', () => {
    expect(resolveTheme('meadow')).toBe(THEMES.grid);
    expect(resolveTheme('cave')).toBe(THEMES.vault);
    expect(resolveTheme('dusk')).toBe(THEMES.corrupt);
  });

  it('formats colours as CSS hex', () => {
    expect(hex(0x5cf2ff)).toBe('#5cf2ff');
    expect(hex(0x00000a)).toBe('#00000a');
  });
});
