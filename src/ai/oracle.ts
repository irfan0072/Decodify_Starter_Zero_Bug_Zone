import { aiEnabled, ask } from '@/ai/client';
import type { DeathCause } from '@/types';

/**
 * ORACLE: adaptive hints from the player's own deaths.
 *
 * The rules engine below is pure and deterministic. It looks at the recent
 * death log, finds a pattern (the same cause again and again, or deaths
 * piling up in one spot) and picks a hint written for that pattern. That is
 * the offline behaviour, and it is always what the player sees first.
 *
 * When an AI gateway is configured, ORACLE also asks the model to rephrase
 * the hint in character, with a short timeout. The reply is validated and
 * cached; it is shown the next time the same pattern triggers (and, if it
 * arrives within a moment, swapped into the current toast). The game never
 * waits for it.
 */

export interface DeathPoint {
  cause: DeathCause;
  x: number;
  y: number;
}

export interface DeathPattern {
  cause: DeathCause;
  /** Deaths with this cause among the recent ones. */
  causeCount: number;
  /** Recent deaths within one screen-width tile cluster of the last one. */
  clusterCount: number;
  /** Tile column of the last death. */
  tileX: number;
}

/** Recent deaths considered, and how close counts as "the same spot". */
const WINDOW = 6;
const CLUSTER_TILES = 4;

export function analyzeDeaths(log: readonly DeathPoint[], tileSize = 32): DeathPattern | null {
  if (log.length === 0) return null;
  const recent = log.slice(-WINDOW);
  const last = recent[recent.length - 1];
  const causeCount = recent.filter((d) => d.cause === last.cause).length;
  const clusterCount = recent.filter(
    (d) => Math.abs(d.x - last.x) <= CLUSTER_TILES * tileSize,
  ).length;
  return { cause: last.cause, causeCount, clusterCount, tileX: Math.floor(last.x / tileSize) };
}

/** Should ORACLE speak? Two deaths in one place, or the same cause three times. */
export function shouldHint(pattern: DeathPattern | null): pattern is DeathPattern {
  return pattern !== null && (pattern.clusterCount >= 2 || pattern.causeCount >= 3);
}

const HINTS: Record<DeathCause, string[]> = {
  spike: [
    'Spikes only hurt from above. Jump early, land past the red teeth.',
    'Hold SPACE longer for a higher arc over spike rows.',
    'Look for a ledge above the spikes: the safe path is often up.',
  ],
  fall: [
    'Too wide to jump? Jump first, then press SHIFT to Data Dash.',
    'Coyote time: you can still jump a split second after leaving a ledge.',
    'Dash Glyphs refill your dash in mid-air. Chain them across the void.',
  ],
  enemy: [
    'Glitch bugs die when you land on them. Come down from above.',
    'A stomp bounces you up. Hold SPACE to bounce higher.',
    'Wait for the bug to turn around, then jump over it.',
  ],
  drone: [
    'Sentries paint a red line. When it freezes white, step aside.',
    'Keep moving under a sentry: it aims where you were, not where you go.',
    'Drones can be stomped. Get above one and drop on it.',
  ],
  firewall: [
    'Firewalls flicker before they burn. Wait for the flicker to stop.',
    'Count the rhythm: the gate stays dark longer than it burns.',
    'Dash through a gate the moment it goes dark.',
  ],
  boss: [
    'Red lines are warnings. Move when they flash, not before.',
    'The core only opens after its attacks. Wait, then dash into the light.',
    'Low red band? Jump it. Columns? Step into the dark lane between them.',
  ],
  wave: [
    'Do not stop for shards when the wave is close. Speed first.',
    'Dash on flat ground to gain distance from the wave.',
    'Checkpoints restart the wave behind you. Reach the next relay.',
  ],
};

/** A stable key for a pattern, used to rotate hints and cache AI phrasing. */
export function patternKey(levelId: string, p: DeathPattern): string {
  return `${levelId}:${p.cause}:${Math.floor(p.tileX / CLUSTER_TILES)}`;
}

/** The offline hint: deterministic, chosen by cause and rotated by count. */
export function offlineHint(p: DeathPattern): string {
  const list = HINTS[p.cause] ?? HINTS.fall;
  const index = Math.max(0, Math.max(p.causeCount, p.clusterCount) - 2) % list.length;
  return list[index];
}

/** Accept an AI reply only if it is one short, plain line. */
export function cleanAiHint(text: string | null): string | null {
  if (!text) return null;
  const line = text
    .split(/\r?\n/)
    .map((l) => l.replace(/^["'\s>*-]+|["'\s]+$/g, '').trim())
    .find((l) => l.length > 0);
  if (!line || line.length < 8 || line.length > 120) return null;
  if (/[<>{}`]/.test(line)) return null;
  return line;
}

export type Asker = (
  prompt: string,
  opts: { timeoutMs: number; system: string },
) => Promise<string | null>;

export interface OracleHint {
  text: string;
  source: 'offline' | 'ai';
  key: string;
}

/**
 * Stateful wrapper: remembers which hints were shown and caches AI phrasing.
 * One instance lives for the whole session.
 */
export class Oracle {
  private cache = new Map<string, string>();
  private pending = new Set<string>();
  /** Patterns the model already failed on: not retried this session. */
  private failed = new Set<string>();

  constructor(
    private readonly enabled: () => boolean = aiEnabled,
    private readonly asker: Asker = (prompt, opts) => ask(prompt, opts),
    private readonly timeoutMs = 4000,
  ) {}

  /**
   * Hint for the current death log, or null when there is no pattern yet.
   * Returns immediately; `onUpgrade` fires later if the AI phrasing arrives.
   */
  hintFor(
    levelId: string,
    log: readonly DeathPoint[],
    onUpgrade?: (hint: OracleHint) => void,
  ): OracleHint | null {
    const pattern = analyzeDeaths(log);
    if (!shouldHint(pattern)) return null;
    const key = patternKey(levelId, pattern);
    const base = offlineHint(pattern);
    const cached = this.cache.get(`${key}|${base}`);
    if (cached) return { text: cached, source: 'ai', key };

    void this.rephrase(key, base, pattern).then((text) => {
      if (text) onUpgrade?.({ text, source: 'ai', key });
    });
    return { text: base, source: 'offline', key };
  }

  /** Ask the model once per (pattern, hint). Resolves null on any failure. */
  async rephrase(key: string, base: string, p: DeathPattern): Promise<string | null> {
    const id = `${key}|${base}`;
    if (!this.enabled() || this.pending.has(id) || this.failed.has(id)) return null;
    this.pending.add(id);
    try {
      const reply = await Promise.race([
        this.asker(
          `The player died ${p.causeCount} times by "${p.cause}" in this area. ` +
            `Rephrase this tip in one short sentence (max 15 words), keep the advice exact: "${base}"`,
          {
            timeoutMs: this.timeoutMs,
            system:
              'You are ORACLE, a calm AI inside a neon cyber platformer called Decodify. ' +
              'Speak to the hero GLYPH. No emoji, no quotes, one line.',
          },
        ),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), this.timeoutMs + 200)),
      ]);
      const text = cleanAiHint(reply);
      if (text) this.cache.set(id, text);
      else this.failed.add(id);
      return text;
    } catch {
      this.failed.add(id);
      return null;
    } finally {
      this.pending.delete(id);
    }
  }
}

export const oracle = new Oracle();
