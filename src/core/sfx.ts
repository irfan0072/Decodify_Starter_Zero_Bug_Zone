/**
 * Procedural synth sound effects. No audio files, no licences: every sound is
 * a few oscillators and a noise burst built with the Web Audio API.
 *
 * Safety rules:
 *  - the AudioContext is created on the first key press or tap, never before,
 *    so browsers do not complain about autoplay;
 *  - every call is wrapped so a missing or broken audio stack can never throw
 *    into game code (and in Node/tests it is simply a no-op);
 *  - `M` toggles mute; the choice is saved in localStorage.
 */

export type SfxName =
  | 'jump'
  | 'coin'
  | 'stomp'
  | 'hurt'
  | 'death'
  | 'checkpoint'
  | 'goal'
  | 'spring'
  | 'select'
  | 'confirm'
  | 'deny'
  | 'dash'
  | 'phase'
  | 'shoot'
  | 'land'
  | 'refill'
  | 'charge'
  | 'zap'
  | 'warn'
  | 'bossHit'
  | 'explode'
  | 'badge';

import type { MusicStyle } from '@/types';

interface MusicSpec {
  bpm: number;
  /** One root frequency per bar (4 bars, 16 steps each). */
  roots: number[];
  /** Arpeggio ratios, played on even steps. */
  arp: number[];
  /** Steps (0-15) with a bass note. */
  bass: number[];
  /** Steps (0-15) with a hi-hat. */
  hats: number[];
  lead: OscillatorType;
  bassWave: OscillatorType;
  /** Bass level; arp level is a fraction of it. */
  level: number;
}

/**
 * One loop per sector so every world sounds different, plus a driving boss
 * track. All synthesised: no audio files.
 */
export const MUSIC: Record<MusicStyle, MusicSpec> = {
  grid: {
    bpm: 112,
    roots: [110, 87.31, 130.81, 98],
    arp: [1, 1.5, 2, 2.4, 2, 1.5],
    bass: [0, 3, 6, 8, 11, 14],
    hats: [4, 12],
    lead: 'triangle',
    bassWave: 'square',
    level: 0.05,
  },
  relay: {
    bpm: 120,
    roots: [98, 110, 87.31, 82.41],
    arp: [1, 1.25, 1.5, 2, 1.5, 1.25],
    bass: [0, 4, 8, 10, 12],
    hats: [2, 6, 10, 14],
    lead: 'triangle',
    bassWave: 'square',
    level: 0.05,
  },
  vault: {
    bpm: 100,
    roots: [73.42, 82.41, 65.41, 73.42],
    arp: [1, 1.2, 1.5, 1.8, 2, 1.5],
    bass: [0, 6, 8, 14],
    hats: [4, 12],
    lead: 'sine',
    bassWave: 'triangle',
    level: 0.06,
  },
  corrupt: {
    bpm: 128,
    roots: [103.83, 92.5, 77.78, 92.5],
    arp: [1, 1.19, 1.5, 2, 1.5, 1.19],
    bass: [0, 2, 4, 8, 10, 12, 14],
    hats: [2, 6, 10, 14],
    lead: 'square',
    bassWave: 'sawtooth',
    level: 0.04,
  },
  core: {
    bpm: 136,
    roots: [110, 130.81, 98, 116.54],
    arp: [1, 1.5, 2, 3, 2, 1.5],
    bass: [0, 3, 6, 8, 11, 14],
    hats: [2, 4, 6, 10, 12, 14],
    lead: 'square',
    bassWave: 'square',
    level: 0.045,
  },
  boss: {
    bpm: 150,
    roots: [82.41, 87.31, 82.41, 77.78],
    arp: [1, 1.19, 1.5, 1.78, 2, 1.5],
    bass: [0, 2, 3, 6, 8, 10, 11, 14],
    hats: [0, 2, 4, 6, 8, 10, 12, 14],
    lead: 'sawtooth',
    bassWave: 'sawtooth',
    level: 0.045,
  },
  calm: {
    bpm: 84,
    roots: [130.81, 110, 87.31, 98],
    arp: [1, 1.5, 2, 2.5, 2, 1.5],
    bass: [0, 8],
    hats: [],
    lead: 'sine',
    bassWave: 'triangle',
    level: 0.05,
  },
};

/** Default music for a level theme. */
export function musicForTheme(theme: string | undefined): MusicStyle {
  return theme === 'relay' || theme === 'vault' || theme === 'corrupt' || theme === 'core'
    ? theme
    : 'grid';
}

export const MUTE_KEY = 'decodify.muted.v1';

type Wave = OscillatorType;

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function detectStorage(): StorageLike | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export class Synth {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private lastPlayed = new Map<SfxName, number>();
  private _muted: boolean;
  private musicWanted = false;
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private musicGain: GainNode | null = null;
  private musicStep = 0;
  private musicNext = 0;
  private musicStyle: MusicStyle = 'grid';
  private musicEnabled = true;

  constructor(private storage: StorageLike | null = detectStorage()) {
    this._muted = this.readMuted();
  }

  get muted(): boolean {
    return this._muted;
  }

  get ready(): boolean {
    return this.ctx !== null;
  }

  /** Create or resume the audio context. Call from a user gesture. */
  unlock(): void {
    try {
      if (typeof window === 'undefined') return;
      if (!this.ctx) {
        const Ctor =
          window.AudioContext ??
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return;
        this.ctx = new Ctor();
        this.master = this.ctx.createGain();
        this.master.gain.value = this._muted ? 0 : 0.32;
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined);
      if (this.musicWanted && this.musicEnabled) this.startScheduler();
    } catch {
      this.ctx = null;
      this.master = null;
    }
  }

  toggleMute(): boolean {
    this.setMuted(!this._muted);
    return this._muted;
  }

  setMuted(muted: boolean): void {
    this._muted = muted;
    try {
      this.storage?.setItem(MUTE_KEY, muted ? '1' : '0');
    } catch {
      // Private mode: the setting just will not persist.
    }
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.32, this.ctx.currentTime, 0.02);
    }
  }

  /** Play a named effect. Never throws; does nothing when muted or locked. */
  play(name: SfxName, pitch = 1): void {
    if (this._muted || !this.ctx || !this.master) return;
    // Rate-limit identical sounds so a burst of pickups does not clip.
    const now = this.ctx.currentTime;
    const last = this.lastPlayed.get(name) ?? -1;
    if (now - last < 0.03) return;
    this.lastPlayed.set(name, now);

    try {
      this.render(name, pitch);
    } catch {
      // Audio is decoration; never let it break the game.
    }
  }

  get musicPlaying(): boolean {
    return this.musicTimer !== null;
  }

  /**
   * Start the background loop. Safe to call repeatedly; before the first
   * gesture it only remembers the wish and starts on unlock.
   */
  startMusic(style: MusicStyle = this.musicStyle): void {
    if (style !== this.musicStyle) {
      this.musicStyle = style;
      this.musicStep = 0;
    }
    this.musicWanted = true;
    if (this.musicEnabled) this.startScheduler();
  }

  get currentMusic(): MusicStyle {
    return this.musicStyle;
  }

  /** Music on/off from the settings screen (sound effects are unaffected). */
  setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
    if (!enabled) {
      const wanted = this.musicWanted;
      this.stopMusic();
      this.musicWanted = wanted;
    } else if (this.musicWanted) {
      this.startScheduler();
    }
  }

  stopMusic(): void {
    this.musicWanted = false;
    if (this.musicTimer !== null) clearInterval(this.musicTimer);
    this.musicTimer = null;
    try {
      if (this.musicGain && this.ctx) {
        this.musicGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
        const old = this.musicGain;
        setTimeout(() => old.disconnect(), 600);
      }
    } catch {
      // ignore
    }
    this.musicGain = null;
  }

  private startScheduler(): void {
    if (this.musicTimer !== null || !this.ctx || !this.master) return;
    try {
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.55;
      this.musicGain.connect(this.master);
      this.musicStep = 0;
      this.musicNext = this.ctx.currentTime + 0.1;
      this.musicTimer = setInterval(() => this.scheduleMusic(), 90);
    } catch {
      this.musicTimer = null;
    }
  }

  /** Look-ahead scheduler: queue the notes of the next ~0.3 s. */
  private scheduleMusic(): void {
    const ctx = this.ctx;
    const out = this.musicGain;
    if (!ctx || !out) return;
    const stepLen = 60 / MUSIC[this.musicStyle].bpm / 4; // sixteenth notes
    // A throttled background tab must not dump a burst of late notes.
    if (this.musicNext < ctx.currentTime) this.musicNext = ctx.currentTime + 0.05;
    try {
      while (this.musicNext < ctx.currentTime + 0.3) {
        this.musicNote(this.musicStep, this.musicNext, stepLen, out);
        this.musicNext += stepLen;
        this.musicStep = (this.musicStep + 1) % 64;
      }
    } catch {
      // Audio is decoration; never let it break the game.
    }
  }

  private musicNote(step: number, time: number, len: number, out: GainNode): void {
    const spec = MUSIC[this.musicStyle];
    const root = spec.roots[Math.floor(step / 16) % spec.roots.length];
    const s = step % 16;
    if (spec.bass.includes(s)) {
      this.voice(root / 2, time, len * 1.6, spec.bassWave, spec.level, out, 600);
    }
    if (s % 2 === 0) {
      const ratio = spec.arp[(s / 2) % spec.arp.length];
      this.voice(root * 2 * ratio, time, len * 0.9, spec.lead, spec.level * 0.7, out, 2600);
    }
    if (spec.hats.includes(s)) this.hat(time, out);
  }

  private voice(
    freq: number,
    time: number,
    dur: number,
    type: Wave,
    vol: number,
    out: GainNode,
    cutoff: number,
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, time);
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(vol, time + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    osc.connect(filter).connect(gain).connect(out);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  private hat(time: number, out: GainNode): void {
    const ctx = this.ctx;
    if (!ctx) return;
    if (!this.noiseBuffer) this.noise(0.001, 0.0001, 100);
    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 7000;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.03, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.05);
    src.connect(filter).connect(gain).connect(out);
    src.start(time);
    src.stop(time + 0.07);
  }

  private render(name: SfxName, p: number): void {
    switch (name) {
      case 'jump':
        this.tone(330 * p, 620 * p, 0.12, 'square', 0.16);
        break;
      case 'land':
        this.noise(0.05, 0.12, 900);
        break;
      case 'coin':
        this.tone(988 * p, 988 * p, 0.06, 'square', 0.13);
        this.tone(1480 * p, 1480 * p, 0.14, 'square', 0.13, 0.055);
        break;
      case 'stomp':
        this.tone(420, 90, 0.14, 'square', 0.22);
        this.noise(0.08, 0.18, 1800);
        break;
      case 'hurt':
        this.tone(300, 120, 0.22, 'sawtooth', 0.2);
        break;
      case 'death':
        this.tone(520, 60, 0.55, 'sawtooth', 0.22);
        this.noise(0.35, 0.16, 1200);
        break;
      case 'checkpoint':
        [523, 659, 784, 1047].forEach((f, i) => this.tone(f, f, 0.12, 'triangle', 0.2, i * 0.07));
        break;
      case 'goal':
        [523, 659, 784, 1047, 1319].forEach((f, i) =>
          this.tone(f, f, 0.2, 'square', 0.13, i * 0.09),
        );
        this.tone(1047, 1047, 0.5, 'triangle', 0.18, 0.45);
        break;
      case 'spring':
        this.tone(180, 900, 0.22, 'triangle', 0.24);
        break;
      case 'select':
        this.tone(660, 660, 0.04, 'square', 0.1);
        break;
      case 'confirm':
        this.tone(660, 660, 0.06, 'square', 0.12);
        this.tone(990, 990, 0.1, 'square', 0.12, 0.06);
        break;
      case 'deny':
        this.tone(160, 120, 0.16, 'square', 0.16);
        break;
      case 'dash':
        this.noise(0.16, 0.2, 3200);
        this.tone(900, 300, 0.14, 'sawtooth', 0.1);
        break;
      case 'phase':
        this.tone(240 * p, 480 * p, 0.08, 'square', 0.12);
        this.tone(480 * p, 240 * p, 0.08, 'square', 0.08, 0.06);
        break;
      case 'refill':
        this.tone(1320, 1320, 0.05, 'triangle', 0.16);
        this.tone(1760, 1760, 0.09, 'triangle', 0.16, 0.05);
        break;
      case 'charge':
        this.tone(220, 880, 0.5, 'sawtooth', 0.06);
        break;
      case 'zap':
        this.noise(0.12, 0.08, 5000);
        this.tone(1800, 1400, 0.08, 'square', 0.05);
        break;
      case 'shoot':
        this.tone(1200, 200, 0.18, 'square', 0.12);
        break;
      case 'warn':
        this.tone(880 * p, 880 * p, 0.07, 'square', 0.08);
        this.tone(660 * p, 660 * p, 0.07, 'square', 0.08, 0.09);
        break;
      case 'bossHit':
        this.tone(180, 60, 0.3, 'sawtooth', 0.24);
        this.noise(0.2, 0.22, 2400);
        this.tone(1400, 700, 0.12, 'square', 0.1, 0.05);
        break;
      case 'explode':
        this.noise(0.9, 0.3, 900);
        this.tone(220, 30, 0.9, 'sawtooth', 0.2);
        break;
      case 'badge':
        [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, f, 0.1, 'triangle', 0.16, i * 0.06));
        break;
    }
  }

  private tone(
    from: number,
    to: number,
    duration: number,
    type: Wave,
    volume: number,
    delay = 0,
  ): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, from), start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + duration);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain).connect(master);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  private noise(duration: number, volume: number, cutoff: number): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return;
    if (!this.noiseBuffer) {
      const length = Math.floor(ctx.sampleRate * 0.6);
      this.noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    }
    const start = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    source.connect(filter).connect(gain).connect(master);
    source.start(start);
    source.stop(start + duration + 0.02);
  }

  private readMuted(): boolean {
    try {
      return this.storage?.getItem(MUTE_KEY) === '1';
    } catch {
      return false;
    }
  }
}

export const sfx = new Synth();

/**
 * Install the global audio hooks once: unlock on the first gesture, `M` to
 * mute. `onMuteChange` lets the HUD show a toast.
 */
export function installAudioHooks(onMuteChange: (muted: boolean) => void): void {
  if (typeof window === 'undefined') return;
  const unlock = () => sfx.unlock();
  window.addEventListener('keydown', unlock);
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', (event) => {
    if (event.code !== 'KeyM' || event.repeat) return;
    onMuteChange(sfx.toggleMute());
  });
}
