import type { WealthActivityPhaseId } from './wealthActivityDirector';

export interface VaultAudioFoleyState {
  readonly enabled: boolean;
  readonly suspended: boolean;
  readonly supported: boolean;
  readonly contextCreated: boolean;
  readonly disposed: boolean;
  readonly masterGain: number;
}

export interface VaultAudioFoleyOptions {
  /** Optional AudioContext factory for deterministic unit tests or custom wrappers. */
  readonly createAudioContext?: () => AudioContext | null;
  /** Optional window-like event target for tvt:pause-bg-webgl listeners. */
  readonly eventTarget?: Pick<EventTarget, 'addEventListener' | 'removeEventListener'> | null;
  /** Optional document-like target for visibilitychange listeners. */
  readonly documentTarget?: {
    readonly hidden: boolean;
    addEventListener(type: string, listener: EventListenerOrEventListenerObject): void;
    removeEventListener(type: string, listener: EventListenerOrEventListenerObject): void;
  } | null;
}

type AudioContextCtor = new () => AudioContext;

function resolveGlobalAudioContextCtor(): AudioContextCtor | null {
  if (typeof globalThis === 'undefined') return null;
  const g = globalThis as unknown as {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
  };
  return g.AudioContext ?? g.webkitAudioContext ?? null;
}

/**
 * Domain-authentic Geneva / Zurich Private Bank harmonic chord frequencies (Hz)
 * mapped cleanly to the 4 Living Advisory choreography phases.
 */
export const VAULT_PHASE_CHORDS_HZ: Readonly<Record<WealthActivityPhaseId, readonly number[]>> = {
  'client-brief': [293.66, 369.99, 440.0, 554.37], // Sunlit Dmaj7 marble greeting
  rebalance: [329.63, 493.88, 659.25], // Precision ascending brass fifth
  'stress-test': [220.0, 261.63, 329.63], // Poised low vault resonant triad
  'alpha-lock': [293.66, 440.0, 554.37, 659.25, 880.0], // Crystal-gold sovereign yield lock Dmaj9
};

/** Subtle tour stop crystal chime roots (Hz) for Stops 01..04. */
export const VAULT_TOUR_CHIMES_HZ: readonly number[] = [587.33, 659.25, 493.88, 739.99];

const MASTER_ACTIVE_GAIN = 0.22;
const SILENT_FLOOR_GAIN = 0.0001;

/**
 * Wave 19F Opt-In Procedural Web Audio Swiss Private Vault Foley Engine:
 * - Strictly muted by default (zero AudioContext allocated until explicit user opt-in).
 * - Zero external audio assets or CDN fetches ($0, strict CSP `default-src 'self'` compliant).
 * - Synthesizes quiet Bahnhofstrasse marble hall ambience, crisp horological brass tumbler
 *   ticks on rebalancing, and warm crystal-gold chords on sovereign allocation transitions.
 * - Auto-silences immediately on `tvt:pause-bg-webgl`, `document.hidden`, stage pause,
 *   Docs drawer open, or `dispose()`.
 */
export class VaultAudioFoley {
  private readonly createCtxFn: () => AudioContext | null;
  private readonly eventTarget: Pick<EventTarget, 'addEventListener' | 'removeEventListener'> | null;
  private readonly docTarget: VaultAudioFoleyOptions['documentTarget'];

  private ctx: AudioContext | null = null;
  private masterGainNode: GainNode | null = null;
  private roomNoiseSource: AudioBufferSourceNode | null = null;
  private droneOscA: OscillatorNode | null = null;
  private droneOscB: OscillatorNode | null = null;
  private transientNoiseBuffer: AudioBuffer | null = null;

  private enabled = false;
  private externalPaused = false;
  private stagePaused = false;
  private docHidden = false;
  private disposed = false;
  private lastTickMs = 0;

  public constructor(options: VaultAudioFoleyOptions = {}) {
    this.createCtxFn =
      options.createAudioContext ??
      (() => {
        const Ctor = resolveGlobalAudioContextCtor();
        if (!Ctor) return null;
        try {
          return new Ctor();
        } catch {
          return null;
        }
      });

    this.eventTarget =
      options.eventTarget !== undefined
        ? options.eventTarget
        : typeof window !== 'undefined'
          ? window
          : null;

    this.docTarget =
      options.documentTarget !== undefined
        ? options.documentTarget
        : typeof document !== 'undefined'
          ? document
          : null;

    this.docHidden = Boolean(this.docTarget?.hidden);

    this.eventTarget?.addEventListener('tvt:pause-bg-webgl', this.onPauseBgWebgl);
    this.docTarget?.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  public isSupported(): boolean {
    if (this.ctx) return true;
    return resolveGlobalAudioContextCtor() !== null;
  }

  public getState(): VaultAudioFoleyState {
    const suspended = this.isEffectivelySilenced();
    return {
      enabled: this.enabled,
      suspended,
      supported: this.isSupported(),
      contextCreated: this.ctx !== null,
      disposed: this.disposed,
      masterGain: !this.enabled || suspended || this.disposed ? 0 : MASTER_ACTIVE_GAIN,
    };
  }

  /**
   * Explicitly enable procedural vault foley (MUST be triggered from a user gesture).
   * Lazily allocates the Web Audio graph on first opt-in only.
   */
  public enable(): boolean {
    if (this.disposed) return false;
    if (!this.ctx) {
      const created = this.createCtxFn();
      if (!created) {
        this.enabled = false;
        return false;
      }
      this.ctx = created;
      this.buildAmbientRoomGraph(created);
    }
    this.enabled = true;
    this.syncAudioGate();
    return true;
  }

  public disable(): void {
    if (this.disposed) return;
    this.enabled = false;
    this.syncAudioGate();
  }

  public toggle(): boolean {
    if (this.enabled) {
      this.disable();
      return false;
    }
    return this.enable();
  }

  /** External suspension hook (e.g., 3D stage paused or Docs drawer open). */
  public setSuspended(paused: boolean): void {
    if (this.disposed) return;
    const next = Boolean(paused);
    if (this.stagePaused === next) return;
    this.stagePaused = next;
    this.syncAudioGate();
  }

  /** Crisp Swiss horological brass tumbler tick on rebalancing, slider commit, or orb pin. */
  public playRebalanceTick(emphasis: 'subtle' | 'crisp' = 'crisp'): void {
    if (!this.canPlayCue()) return;
    const nowMs = Date.now();
    if (nowMs - this.lastTickMs < 45) return;
    this.lastTickMs = nowMs;

    const ctx = this.ctx!;
    const master = this.masterGainNode!;
    const t0 = ctx.currentTime;
    const gainScale = emphasis === 'crisp' ? 1.0 : 0.62;

    try {
      // 1. Short high-Q mechanical escapement click (bandpass filtered impulse)
      if (this.transientNoiseBuffer) {
        const src = ctx.createBufferSource();
        src.buffer = this.transientNoiseBuffer;

        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(2650, t0);
        bp.Q.setValueAtTime(9.5, t0);

        const env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, t0);
        env.gain.linearRampToValueAtTime(0.32 * gainScale, t0 + 0.002);
        env.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.022);

        src.connect(bp);
        bp.connect(env);
        env.connect(master);
        src.start(t0);
        src.stop(t0 + 0.028);
      }

      // 2. Precision brass tumbler metallic ping (B6 + G7 partials)
      const freqs = [1975.53, 3135.96];
      freqs.forEach((hz, idx) => {
        const osc = ctx.createOscillator();
        osc.type = idx === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(hz, t0);

        const env = ctx.createGain();
        const peak = (idx === 0 ? 0.11 : 0.055) * gainScale;
        env.gain.setValueAtTime(0.0001, t0);
        env.gain.linearRampToValueAtTime(peak, t0 + 0.003);
        env.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.068);

        osc.connect(env);
        env.connect(master);
        osc.start(t0);
        osc.stop(t0 + 0.075);
      });
    } catch {
      // Safe no-op if audio node scheduling fails in restricted runtime
    }
  }

  /** Warm crystal-gold harmonic chord on sovereign allocation / choreography phase transitions. */
  public playPhaseChord(phaseId: WealthActivityPhaseId): void {
    if (!this.canPlayCue()) return;
    const ctx = this.ctx!;
    const master = this.masterGainNode!;
    const notes = VAULT_PHASE_CHORDS_HZ[phaseId] ?? VAULT_PHASE_CHORDS_HZ['client-brief'];
    const t0 = ctx.currentTime;

    if (phaseId === 'rebalance') {
      this.playRebalanceTick('crisp');
    }

    try {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(phaseId === 'stress-test' ? 980 : 2100, t0);
      lp.Q.setValueAtTime(0.7, t0);
      lp.connect(master);

      const staggerSec = phaseId === 'alpha-lock' ? 0.048 : 0.032;
      const decaySec = phaseId === 'alpha-lock' ? 1.35 : 0.92;

      notes.forEach((freq, idx) => {
        const start = t0 + idx * staggerSec;
        const osc = ctx.createOscillator();
        osc.type = idx === notes.length - 1 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, start);

        const env = ctx.createGain();
        const voicePeak = (0.095 / Math.sqrt(notes.length)) * (phaseId === 'alpha-lock' ? 1.15 : 0.92);
        env.gain.setValueAtTime(0.0001, start);
        env.gain.linearRampToValueAtTime(voicePeak, start + 0.034);
        env.gain.exponentialRampToValueAtTime(0.0001, start + decaySec);

        osc.connect(env);
        env.connect(lp);
        osc.start(start);
        osc.stop(start + decaySec + 0.04);
      });
    } catch {
      // Safe no-op
    }
  }

  /** Soft crystal detent cue when entering one of the 4 Guided Cinematic Camera Tour stops. */
  public playTourStopCue(stopIndex: number): void {
    if (!this.canPlayCue()) return;
    const ctx = this.ctx!;
    const master = this.masterGainNode!;
    const idx = ((stopIndex % VAULT_TOUR_CHIMES_HZ.length) + VAULT_TOUR_CHIMES_HZ.length) %
      VAULT_TOUR_CHIMES_HZ.length;
    const rootHz = VAULT_TOUR_CHIMES_HZ[idx];
    const t0 = ctx.currentTime;

    try {
      [rootHz, rootHz * 1.5].forEach((freq, voiceIdx) => {
        const start = t0 + voiceIdx * 0.04;
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);

        const env = ctx.createGain();
        const peak = voiceIdx === 0 ? 0.075 : 0.042;
        env.gain.setValueAtTime(0.0001, start);
        env.gain.linearRampToValueAtTime(peak, start + 0.025);
        env.gain.exponentialRampToValueAtTime(0.0001, start + 0.58);

        osc.connect(env);
        env.connect(master);
        osc.start(start);
        osc.stop(start + 0.62);
      });
    } catch {
      // Safe no-op
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.enabled = false;

    this.eventTarget?.removeEventListener('tvt:pause-bg-webgl', this.onPauseBgWebgl);
    this.docTarget?.removeEventListener('visibilitychange', this.onVisibilityChange);

    try {
      this.roomNoiseSource?.stop();
      this.roomNoiseSource?.disconnect();
    } catch {
      // Ignore already-stopped nodes
    }
    try {
      this.droneOscA?.stop();
      this.droneOscA?.disconnect();
    } catch {
      // Ignore
    }
    try {
      this.droneOscB?.stop();
      this.droneOscB?.disconnect();
    } catch {
      // Ignore
    }
    try {
      this.masterGainNode?.disconnect();
    } catch {
      // Ignore
    }

    this.roomNoiseSource = null;
    this.droneOscA = null;
    this.droneOscB = null;
    this.masterGainNode = null;
    this.transientNoiseBuffer = null;

    if (this.ctx) {
      const toClose = this.ctx;
      this.ctx = null;
      try {
        void toClose.close?.();
      } catch {
        // Ignore close errors
      }
    }
  }

  private isEffectivelySilenced(): boolean {
    return this.externalPaused || this.stagePaused || this.docHidden;
  }

  private canPlayCue(): boolean {
    return !this.disposed && this.enabled && !this.isEffectivelySilenced() && this.ctx !== null && this.masterGainNode !== null;
  }

  private readonly onPauseBgWebgl = (ev: Event): void => {
    const paused = Boolean((ev as CustomEvent<{ paused?: boolean }>).detail?.paused);
    if (this.externalPaused === paused) return;
    this.externalPaused = paused;
    this.syncAudioGate();
  };

  private readonly onVisibilityChange = (): void => {
    const hidden = Boolean(this.docTarget?.hidden);
    if (this.docHidden === hidden) return;
    this.docHidden = hidden;
    this.syncAudioGate();
  };

  private syncAudioGate(): void {
    if (!this.ctx || !this.masterGainNode) return;
    const shouldSilence = this.disposed || !this.enabled || this.isEffectivelySilenced();
    const now = this.ctx.currentTime;

    try {
      this.masterGainNode.gain.cancelScheduledValues(now);
      this.masterGainNode.gain.setValueAtTime(
        Math.max(SILENT_FLOOR_GAIN, this.masterGainNode.gain.value || SILENT_FLOOR_GAIN),
        now,
      );
      if (shouldSilence) {
        this.masterGainNode.gain.exponentialRampToValueAtTime(SILENT_FLOOR_GAIN, now + 0.035);
        if (this.ctx.state === 'running') {
          void this.ctx.suspend?.();
        }
      } else {
        if (this.ctx.state === 'suspended') {
          void this.ctx.resume?.();
        }
        this.masterGainNode.gain.exponentialRampToValueAtTime(MASTER_ACTIVE_GAIN, now + 0.08);
      }
    } catch {
      // Safe fallback if mock/restricted AudioParam rejects scheduling
    }
  }

  /**
   * Builds the quiet Zurich marble hall room bed:
   * - Seamless 2-second procedural pink-brown architectural air loop (lowpass @ 340Hz)
   * - Ultra-subtle travertine acoustic fifth resonance (D2 73.42Hz + A2 110Hz)
   */
  private buildAmbientRoomGraph(ctx: AudioContext): void {
    const master = ctx.createGain();
    master.gain.setValueAtTime(SILENT_FLOOR_GAIN, ctx.currentTime);
    master.connect(ctx.destination);
    this.masterGainNode = master;

    try {
      const sr = ctx.sampleRate || 44100;

      // Short transient buffer for horological escapement ticks (0.04s)
      const tickLen = Math.max(256, Math.floor(sr * 0.04));
      const tickBuf = ctx.createBuffer(1, tickLen, sr);
      const tickCh = tickBuf.getChannelData(0);
      let seed = 0x51a7c0de;
      for (let i = 0; i < tickLen; i += 1) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        const white = (seed / 0xffffffff) * 2 - 1;
        tickCh[i] = white * Math.exp(-i / (tickLen * 0.22));
      }
      this.transientNoiseBuffer = tickBuf;

      // 2-second architectural marble hall pink/brown noise bed
      const bedLen = Math.max(1024, Math.floor(sr * 2.0));
      const bedBuf = ctx.createBuffer(1, bedLen, sr);
      const bedCh = bedBuf.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < bedLen; i += 1) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        const white = (seed / 0xffffffff) * 2 - 1;
        b0 = 0.996 * b0 + white * 0.042;
        b1 = 0.985 * b1 + white * 0.028;
        b2 = 0.955 * b2 + white * 0.014;
        // Cosine edge crossfade for seamless zero-click looping
        const fadeEdge =
          i < 512 ? i / 512 : i > bedLen - 512 ? (bedLen - i) / 512 : 1.0;
        bedCh[i] = (b0 + b1 + b2) * 0.35 * fadeEdge;
      }

      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = bedBuf;
      noiseSrc.loop = true;

      const roomFilter = ctx.createBiquadFilter();
      roomFilter.type = 'lowpass';
      roomFilter.frequency.setValueAtTime(340, ctx.currentTime);
      roomFilter.Q.setValueAtTime(0.65, ctx.currentTime);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.11, ctx.currentTime);

      noiseSrc.connect(roomFilter);
      roomFilter.connect(noiseGain);
      noiseGain.connect(master);
      noiseSrc.start();
      this.roomNoiseSource = noiseSrc;

      // Warm subterranean marble hall harmonic resonance (D2 + A2)
      const droneFilter = ctx.createBiquadFilter();
      droneFilter.type = 'lowpass';
      droneFilter.frequency.setValueAtTime(220, ctx.currentTime);

      const droneGain = ctx.createGain();
      droneGain.gain.setValueAtTime(0.038, ctx.currentTime);

      const oscA = ctx.createOscillator();
      oscA.type = 'sine';
      oscA.frequency.setValueAtTime(73.42, ctx.currentTime);

      const oscB = ctx.createOscillator();
      oscB.type = 'sine';
      oscB.frequency.setValueAtTime(110.0, ctx.currentTime);

      oscA.connect(droneFilter);
      oscB.connect(droneFilter);
      droneFilter.connect(droneGain);
      droneGain.connect(master);

      oscA.start();
      oscB.start();
      this.droneOscA = oscA;
      this.droneOscB = oscB;
    } catch {
      // Keep master gain cleanly attached even if optional ambient nodes fail
    }
  }
}
