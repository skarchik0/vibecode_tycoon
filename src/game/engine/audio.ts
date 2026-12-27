// Procedural Web Audio API synthesizer (0 KB external audio assets).
// AudioContext is lazily created strictly on the first user `pointerdown`.

const PITCH_JITTER = 0.1; // ±10%
const MAX_CLICKS_PER_SEC = 15;
const MIN_CLICK_INTERVAL_MS = 1000 / MAX_CLICKS_PER_SEC;
const DEFAULT_MASTER_VOLUME = 0.35;
const MUTED_STORAGE_KEY = 'vct_muted';

type WebkitWindow = Window & {
  webkitAudioContext?: typeof AudioContext;
};

function randomPitch(baseFreq: number, jitter = PITCH_JITTER): number {
  const factor = 1 + (Math.random() * 2 - 1) * jitter;
  return baseFreq * factor;
}

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private _muted = false;
  private _explicitSystemPause = false;
  private _visibilityHidden = false;
  private masterVolume = DEFAULT_MASTER_VOLUME;

  private lastKeyClickMs = -Infinity;
  private lastAlarmMs = -Infinity;
  private disposed = false;

  constructor() {
    if (typeof window !== 'undefined' && typeof document !== 'undefined') {
      try {
        this._muted = window.localStorage.getItem(MUTED_STORAGE_KEY) === '1';
      } catch {
        this._muted = false;
      }
      this._visibilityHidden = document.visibilityState === 'hidden';
      window.addEventListener('pointerdown', this.handleFirstPointerDown, {
        capture: true,
        passive: true,
      });
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }
  }

  /** Player mute toggle. When true, output is completely silent. */
  public get muted(): boolean {
    return this._muted;
  }

  public set muted(value: boolean) {
    this._muted = Boolean(value);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(MUTED_STORAGE_KEY, this._muted ? '1' : '0');
      } catch {
        /* ignore storage errors */
      }
    }
    this.syncMasterGain();
  }

  /** System pause flag (ads / background tab). When true, output is completely silent. */
  public get pausedBySystem(): boolean {
    return this._explicitSystemPause || this._visibilityHidden;
  }

  public set pausedBySystem(value: boolean) {
    this._explicitSystemPause = Boolean(value);
    if (!value && typeof document !== 'undefined') {
      this._visibilityHidden = document.visibilityState === 'hidden';
    }
    this.syncMasterGain();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public toggleMute(): boolean {
    this.muted = !this._muted;
    return this._muted;
  }

  public setPausedBySystem(paused: boolean): void {
    this.pausedBySystem = paused;
  }

  public isSilent(): boolean {
    return this.disposed || this._muted || this.pausedBySystem;
  }

  // ==========================================================================
  // SOUND EFFECTS
  // ==========================================================================

  /** Short mechanical keyboard clack, rate-limited to <= 15/sec. */
  public playKeyClick(): void {
    const ctx = this.getReadyContext();
    if (!ctx || !this.masterGain) return;

    const nowMs = performance.now();
    if (nowMs - this.lastKeyClickMs < MIN_CLICK_INTERVAL_MS) {
      return;
    }
    this.lastKeyClickMs = nowMs;

    const t = ctx.currentTime;
    const p = randomPitch(1);

    // Tactile switch transient
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(920 * p, t);
    osc.frequency.exponentialRampToValueAtTime(240 * p, t + 0.032);

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.28, t + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.038);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.042);

    // Crisp keycap noise tick
    this.scheduleNoiseBurst(ctx, t, 0.018, 2600 * p, 2.2, 0.14);
  }

  /** 8-bit cash register chord on SaaS project release. */
  public playRelease(): void {
    const ctx = this.getReadyContext();
    if (!ctx || !this.masterGain) return;

    const t = ctx.currentTime;
    const p = randomPitch(1);

    // Cash drawer bell ding (B5 -> E6) + 8-bit major chord shimmer
    this.scheduleTone(ctx, 'square', 987.77 * p, t, 0.055, 0.18);
    this.scheduleTone(ctx, 'square', 1318.51 * p, t + 0.055, 0.19, 0.2);

    const chord = [523.25, 659.25, 783.99]; // C5, E5, G5
    for (let i = 0; i < chord.length; i++) {
      const freq = (chord[i] ?? 523.25) * p;
      this.scheduleTone(ctx, 'triangle', freq, t + 0.055 + i * 0.012, 0.21, 0.14);
    }
  }

  /** Chiptune fanfare on viral critical click. */
  public playCrit(): void {
    const ctx = this.getReadyContext();
    if (!ctx || !this.masterGain) return;

    const t = ctx.currentTime;
    const p = randomPitch(1);
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 -> E5 -> G5 -> C6
    const step = 0.052;

    for (let i = 0; i < notes.length; i++) {
      const start = t + i * step;
      const dur = i === notes.length - 1 ? 0.16 : 0.06;
      const freq = (notes[i] ?? 523.25) * p;
      this.scheduleTone(ctx, 'square', freq, start, dur, 0.19);
    }
  }

  /** Censored megaphone bark / yell when scolding a slacking worker. */
  public playScold(): void {
    const ctx = this.getReadyContext();
    if (!ctx || !this.masterGain) return;

    const t = ctx.currentTime;
    const p = randomPitch(1);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1150 * p, t);
    filter.Q.setValueAtTime(3.2, t);
    filter.connect(this.masterGain);

    // Two punchy nasal megaphone syllables
    const bursts: readonly [number, number, number, number][] = [
      [0, 0.085, 360 * p, 470 * p],
      [0.1, 0.11, 430 * p, 270 * p],
    ];

    for (const [offset, dur, fStart, fEnd] of bursts) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(fStart, t + offset);
      osc.frequency.linearRampToValueAtTime(fEnd, t + offset + dur);

      gain.gain.setValueAtTime(0.0001, t + offset);
      gain.gain.linearRampToValueAtTime(0.34, t + offset + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + offset + dur);

      osc.connect(gain);
      gain.connect(filter);
      osc.start(t + offset);
      osc.stop(t + offset + dur + 0.01);
    }

    this.scheduleNoiseBurst(ctx, t, 0.05, 1400 * p, 2.5, 0.12);
  }

  /** Descending sad chiptune slide on worker burnout. */
  public playBurnout(): void {
    const ctx = this.getReadyContext();
    if (!ctx || !this.masterGain) return;

    const t = ctx.currentTime;
    const p = randomPitch(1);
    const steps: readonly [number, number, number][] = [
      [392.0 * p, 0, 0.08], // G4
      [369.99 * p, 0.08, 0.08], // F#4
      [349.23 * p, 0.16, 0.08], // F4
      [329.63 * p, 0.24, 0.18], // E4 -> slide down
    ];

    for (let i = 0; i < steps.length; i++) {
      const entry = steps[i];
      if (!entry) continue;
      const [freq, offset, dur] = entry;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t + offset);
      if (i === steps.length - 1) {
        osc.frequency.exponentialRampToValueAtTime(146.83 * p, t + offset + dur);
      }

      gain.gain.setValueAtTime(0.0001, t + offset);
      gain.gain.linearRampToValueAtTime(0.2, t + offset + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + offset + dur);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t + offset);
      osc.stop(t + offset + dur + 0.01);
    }
  }

  /** Juicy pop/splat when squashing a bug. */
  public playBugSquash(): void {
    const ctx = this.getReadyContext();
    if (!ctx || !this.masterGain) return;

    const t = ctx.currentTime;
    const p = randomPitch(1);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(210 * p, t);
    osc.frequency.exponentialRampToValueAtTime(620 * p, t + 0.025);
    osc.frequency.exponentialRampToValueAtTime(120 * p, t + 0.085);

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.36, t + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.095);

    this.scheduleNoiseBurst(ctx, t + 0.008, 0.045, 900 * p, 1.4, 0.16);
  }

  /** Classic upward coin blip on purchase. */
  public playBuy(): void {
    const ctx = this.getReadyContext();
    if (!ctx || !this.masterGain) return;

    const t = ctx.currentTime;
    const p = randomPitch(1);

    this.scheduleTone(ctx, 'square', 659.25 * p, t, 0.05, 0.18); // E5
    this.scheduleTone(ctx, 'square', 987.77 * p, t + 0.05, 0.11, 0.2); // B5
  }

  /** Urgent retro two-tone siren for `prod_down` crisis. */
  public playAlarm(): void {
    const ctx = this.getReadyContext();
    if (!ctx || !this.masterGain) return;

    const nowMs = performance.now();
    if (nowMs - this.lastAlarmMs < 250) {
      return;
    }
    this.lastAlarmMs = nowMs;

    const t = ctx.currentTime;
    const p = randomPitch(1);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2200, t);
    filter.connect(this.masterGain);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(840 * p, t);
    osc.frequency.setValueAtTime(560 * p, t + 0.11);
    osc.frequency.setValueAtTime(840 * p, t + 0.22);
    osc.frequency.setValueAtTime(560 * p, t + 0.33);

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.22, t + 0.012);
    gain.gain.setValueAtTime(0.22, t + 0.38);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.44);

    osc.connect(gain);
    gain.connect(filter);
    osc.start(t);
    osc.stop(t + 0.45);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    if (typeof window !== 'undefined') {
      window.removeEventListener('pointerdown', this.handleFirstPointerDown, true);
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    }

    if (this.ctx) {
      void this.ctx.close().catch(() => {
        /* ignore */
      });
      this.ctx = null;
    }
    this.masterGain = null;
    this.noiseBuffer = null;
  }

  // ==========================================================================
  // INTERNALS
  // ==========================================================================

  private readonly handleFirstPointerDown = (): void => {
    if (this.disposed) return;
    if (!this.ctx) {
      this.initContext();
    }
    if (this.ctx && this.ctx.state === 'suspended' && !this.isSilent()) {
      void this.ctx.resume().catch(() => {
        /* ignore */
      });
    }
  };

  private readonly handleVisibilityChange = (): void => {
    if (typeof document === 'undefined') return;
    this._visibilityHidden = document.visibilityState === 'hidden';
    this.syncMasterGain();
  };

  private initContext(): void {
    if (this.ctx || typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext ?? (window as WebkitWindow).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      const master = ctx.createGain();
      master.gain.setValueAtTime(this.isSilent() ? 0 : this.masterVolume, ctx.currentTime);
      master.connect(ctx.destination);

      this.ctx = ctx;
      this.masterGain = master;
      this.noiseBuffer = this.createNoiseBuffer(ctx);
    } catch {
      this.ctx = null;
      this.masterGain = null;
    }
  }

  private getReadyContext(): AudioContext | null {
    if (this.isSilent() || !this.ctx) {
      return null;
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {
        /* ignore */
      });
    }
    return this.ctx;
  }

  private syncMasterGain(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const target = this.isSilent() ? 0 : this.masterVolume;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(target, now);

    if (this.isSilent()) {
      if (this.ctx.state === 'running') {
        void this.ctx.suspend().catch(() => {
          /* ignore */
        });
      }
      return;
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {
        /* ignore */
      });
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * 0.15));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private scheduleTone(
    ctx: AudioContext,
    type: OscillatorType,
    freq: number,
    startTime: number,
    duration: number,
    peakGain: number,
  ): void {
    if (!this.masterGain) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.005);
  }

  private scheduleNoiseBurst(
    ctx: AudioContext,
    startTime: number,
    duration: number,
    centerFreq: number,
    q: number,
    peakGain: number,
  ): void {
    if (!this.masterGain || !this.noiseBuffer) return;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(centerFreq, startTime);
    filter.Q.setValueAtTime(q, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(peakGain, startTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(startTime);
    src.stop(startTime + duration + 0.005);
  }
}

export const audio = new AudioEngine();
