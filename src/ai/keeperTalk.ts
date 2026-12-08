import { aiEnabled, ask } from '@/ai/client';
import { formatDelta } from '@/systems/GhostRecorder';

/**
 * Reactive NPC dialogue (AI demo A) and the post-run debrief.
 *
 * Offline first: a rule picks lines that react to how *this* run is going
 * (deaths, shards, pace against your echo, secrets). That is what the player
 * always sees first. With a gateway configured, the model may rewrite the
 * lines in the NPC's voice; the reply is validated, cached, and swapped in
 * only if it arrives in time. One failed request disables the AI path for
 * that context for the rest of the session. The game never waits.
 */

export interface RunContext {
  levelId: string;
  npcName: string;
  deaths: number;
  shards: number;
  shardsTotal: number;
  secrets: number;
  /** Ms vs your echo at the last checkpoint: negative = ahead. Null without an echo. */
  echoDelta: number | null;
  /** Seconds into the level. */
  elapsedS: number;
}

/** A coarse bucket so cached lines are reused across similar moments. */
export function contextKey(c: RunContext): string {
  const deaths = c.deaths === 0 ? 'clean' : c.deaths < 3 ? 'some' : 'many';
  const pace = c.echoDelta === null ? 'none' : c.echoDelta < 0 ? 'ahead' : 'behind';
  const shards = c.shardsTotal > 0 && c.shards >= c.shardsTotal ? 'all' : 'partial';
  return `${c.levelId}:${c.npcName}:${deaths}:${pace}:${shards}`;
}

/** Deterministic lines for the context. Always 1 or 2 lines, each short. */
export function offlineLines(c: RunContext): string[] {
  const out: string[] = [];
  if (c.deaths >= 3) out.push(`${c.deaths} crashes and still compiling. I respect that.`);
  else if (c.deaths > 0) out.push('You rebooted. Everyone does. Keep the signal moving.');
  else out.push('Clean run so far. No crashes logged.');

  if (c.echoDelta !== null) {
    out.push(
      c.echoDelta < 0
        ? `Your echo is ${formatDelta(-c.echoDelta).slice(1)} behind you. Do not look back.`
        : `Your echo leads by ${formatDelta(c.echoDelta).slice(1)}. Catch it.`,
    );
  } else if (c.shardsTotal > 0 && c.shards >= c.shardsTotal) {
    out.push('Every shard in this sector is yours. Show-off.');
  } else if (c.secrets > 0) {
    out.push('You found a lost packet. The network remembers.');
  }
  return out.slice(0, 2);
}

/** Accept only 1–3 short plain lines. */
export function cleanLines(text: string | null, max = 3): string[] | null {
  if (!text) return null;
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.replace(/^[-*\d.)\s"']+|["'\s]+$/g, '').trim())
    .filter((l) => l.length > 0)
    .slice(0, max);
  if (lines.length === 0) return null;
  if (lines.some((l) => l.length < 4 || l.length > 90 || /[<>{}`]/.test(l))) return null;
  return lines;
}

export interface Debrief {
  text: string;
  source: 'offline' | 'ai';
}

export interface DebriefInput {
  levelName: string;
  complete: boolean;
  deaths: number;
  rank?: string;
  timeMs: number;
  /** Ms vs the previous best: negative = faster. Null when there was none. */
  vsBestMs: number | null;
  assisted: boolean;
}

/** One-line run summary in GL1TCH's voice. Deterministic. */
export function offlineDebrief(d: DebriefInput): string {
  if (!d.complete) {
    return d.deaths > 3
      ? `${d.levelName} won this round. Patterns repeat: read the telegraphs.`
      : `Signal lost in ${d.levelName}. You were close. Try again.`;
  }
  if (d.assisted) return `${d.levelName} restored with assists on. The network does not judge.`;
  if (d.vsBestMs !== null && d.vsBestMs < 0) {
    return `New record: ${formatDelta(d.vsBestMs)} on your best. Your echo is shaking.`;
  }
  if (d.rank === 'S') return `Rank S. That was not a run, that was a broadcast.`;
  if (d.deaths === 0) return `Zero crashes in ${d.levelName}. Now try it faster.`;
  return `${d.levelName} restored with ${d.deaths} reboot${d.deaths === 1 ? '' : 's'}. Your echo is waiting.`;
}

export type LineAsker = (
  prompt: string,
  opts: { timeoutMs: number; system: string },
) => Promise<string | null>;

const SYSTEM =
  'You are GL1TCH, a sarcastic but kind glitchy terminal inside the neon platformer Decodify. ' +
  'You talk to the hero GLYPH. Short lines, no emoji, no quotes, no markdown.';

export class KeeperTalk {
  private cache = new Map<string, string[]>();
  private debriefCache = new Map<string, string>();
  private failed = new Set<string>();
  private pending = new Set<string>();

  constructor(
    private readonly enabled: () => boolean = aiEnabled,
    private readonly asker: LineAsker = (p, o) => ask(p, o),
    private readonly timeoutMs = 3500,
  ) {}

  /**
   * Lines for an NPC right now. Returns the offline (or cached AI) lines at
   * once, followed by the NPC's own lore lines. `onUpgrade` may fire later.
   */
  linesFor(
    c: RunContext,
    lore: readonly string[],
    onUpgrade?: (lines: string[]) => void,
  ): string[] {
    const key = contextKey(c);
    const cached = this.cache.get(key);
    const head = cached ?? offlineLines(c);
    if (!cached) {
      void this.request(key, c).then((lines) => {
        if (lines) onUpgrade?.([...lines, ...lore]);
      });
    }
    return [...head, ...lore];
  }

  debrief(d: DebriefInput, onUpgrade?: (text: string) => void): Debrief {
    const base = offlineDebrief(d);
    const key = `debrief:${base}`;
    const cached = this.debriefCache.get(key);
    if (cached) return { text: cached, source: 'ai' };
    if (this.enabled() && !this.failed.has(key) && !this.pending.has(key)) {
      this.pending.add(key);
      void this.raced(
        `Rewrite this one-line debrief for the player, keep every fact and number exact, max 16 words: "${base}"`,
      )
        .then((text) => {
          const lines = cleanLines(text, 1);
          if (lines) {
            this.debriefCache.set(key, lines[0]);
            onUpgrade?.(lines[0]);
          } else this.failed.add(key);
        })
        .finally(() => this.pending.delete(key));
    }
    return { text: base, source: 'offline' };
  }

  private async request(key: string, c: RunContext): Promise<string[] | null> {
    if (!this.enabled() || this.failed.has(key) || this.pending.has(key)) return null;
    this.pending.add(key);
    try {
      const facts =
        `Sector ${c.levelId}. Deaths so far: ${c.deaths}. Shards ${c.shards}/${c.shardsTotal}. ` +
        `Secrets found: ${c.secrets}. ` +
        (c.echoDelta === null
          ? 'No previous best run.'
          : `vs best run at last checkpoint: ${formatDelta(c.echoDelta)}.`);
      const text = await this.raced(
        `${facts} Say 2 short lines (max 12 words each) reacting to how the run is going. One line per row.`,
      );
      const lines = cleanLines(text, 2);
      if (lines) this.cache.set(key, lines);
      else this.failed.add(key);
      return lines;
    } catch {
      this.failed.add(key);
      return null;
    } finally {
      this.pending.delete(key);
    }
  }

  private raced(prompt: string): Promise<string | null> {
    return Promise.race([
      this.asker(prompt, { timeoutMs: this.timeoutMs, system: SYSTEM }).catch(() => null),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), this.timeoutMs + 200)),
    ]);
  }
}

export const keeperTalk = new KeeperTalk();
