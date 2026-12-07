import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import {
  VAULT_TOUR_STOPS,
  advanceVaultTour,
  c2Smoothstep,
  c2SmoothstepDerivative,
  c2SmoothstepSecondDerivative,
  cancelVaultTour,
  createInitialTourState,
  interpolateVaultPoseC2,
  jumpToTourStop,
  shortestAngleDelta,
  startVaultTour,
} from '../vaultGuidedTour';
import {
  VAULT_PHASE_CHORDS_HZ,
  VAULT_TOUR_CHIMES_HZ,
  VaultAudioFoley,
} from '../vaultAudioFoley';
import {
  clampShadowMapSize,
  resolveShadowMapPolicy,
} from '../../stage3d/zenithStageRuntime';

const REPO_ROOT = resolve(__dirname, '../../..');
const EMOJI_PATTERN = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

interface MockAudioStats {
  resumed: number;
  suspended: number;
  closed: number;
  oscillatorsStarted: number;
  bufferSourcesStarted: number;
  gainRamps: number;
}

function createMockAudioContext(): { ctx: AudioContext; stats: MockAudioStats } {
  const stats: MockAudioStats = {
    resumed: 0,
    suspended: 0,
    closed: 0,
    oscillatorsStarted: 0,
    bufferSourcesStarted: 0,
    gainRamps: 0,
  };

  let state: AudioContextState = 'suspended';

  const makeParam = (initial = 0) => ({
    value: initial,
    setValueAtTime(v: number) {
      this.value = v;
    },
    linearRampToValueAtTime(v: number) {
      this.value = v;
      stats.gainRamps += 1;
    },
    exponentialRampToValueAtTime(v: number) {
      this.value = v;
      stats.gainRamps += 1;
    },
    cancelScheduledValues() {
      // no-op
    },
  });

  const ctx = {
    get state() {
      return state;
    },
    currentTime: 1.0,
    sampleRate: 44100,
    destination: {} as AudioDestinationNode,
    resume: vi.fn(async () => {
      state = 'running';
      stats.resumed += 1;
    }),
    suspend: vi.fn(async () => {
      state = 'suspended';
      stats.suspended += 1;
    }),
    close: vi.fn(async () => {
      state = 'closed';
      stats.closed += 1;
    }),
    createGain: () => ({
      gain: makeParam(0.0001),
      connect: vi.fn(),
      disconnect: vi.fn(),
    }),
    createBiquadFilter: () => ({
      type: 'lowpass',
      frequency: makeParam(340),
      Q: makeParam(1),
      connect: vi.fn(),
      disconnect: vi.fn(),
    }),
    createOscillator: () => ({
      type: 'sine',
      frequency: makeParam(440),
      connect: vi.fn(),
      disconnect: vi.fn(),
      start: vi.fn(() => {
        stats.oscillatorsStarted += 1;
      }),
      stop: vi.fn(),
    }),
    createBuffer: (_ch: number, len: number) => ({
      getChannelData: () => new Float32Array(len),
    }),
    createBufferSource: () => ({
      buffer: null,
      loop: false,
      connect: vi.fn(),
      disconnect: vi.fn(),
      start: vi.fn(() => {
        stats.bufferSourcesStarted += 1;
      }),
      stop: vi.fn(),
    }),
  } as unknown as AudioContext;

  return { ctx, stats };
}

describe('Wave 19F — Zero-Lag Bundle Hygiene, Shadow Policy & React Concurrency', () => {
  it('1. enforces Vite modulePreload exclusions, preload-helper pinning, and lazy postprocessing split', () => {
    const viteCfg = readFileSync(resolve(REPO_ROOT, 'vite.config.ts'), 'utf-8');
    expect(viteCfg).toContain('resolveDependencies');
    expect(viteCfg).toContain("!dep.includes('ProjectDocsDrawer')");
    expect(viteCfg).toContain("!dep.includes('workbench-deep')");
    expect(viteCfg).toContain("!dep.includes('postprocessing')");
    expect(viteCfg).toContain("!dep.includes('three-postprocessing')");
    expect(viteCfg).toContain("n.includes('vite/preload-helper')");

    const postFxIdx = viteCfg.indexOf("'three-postprocessing'");
    const threeIdx = viteCfg.indexOf("'vendor-three'");
    expect(postFxIdx).toBeGreaterThan(-1);
    expect(threeIdx).toBeGreaterThan(postFxIdx);

    const lazyPostFxSrc = readFileSync(resolve(REPO_ROOT, 'src/stage3d/lazyVaultPostFx.ts'), 'utf-8');
    expect(lazyPostFxSrc).toContain("import('three/examples/jsm/postprocessing/EffectComposer.js')");
    expect(lazyPostFxSrc).toContain("import('three/examples/jsm/postprocessing/UnrealBloomPass.js')");
    expect(lazyPostFxSrc).toContain("import('three/examples/jsm/postprocessing/OutputPass.js')");
    expect(/^import\s+\{[^}]*(EffectComposer|UnrealBloomPass|OutputPass)/m.test(lazyPostFxSrc)).toBe(
      false,
    );
  });

  it('2. clamps shadow maps to 512 BasicShadowMap on SwiftShader and <=1024 on GPU with lazy bloom gated', () => {
    const swPolicy = resolveShadowMapPolicy('software');
    expect(swPolicy.mapSize).toBe(512);
    expect(swPolicy.shadowMapType).toBe(THREE.BasicShadowMap);
    expect(swPolicy.allowLazyBloom).toBe(false);

    const igpuPolicy = resolveShadowMapPolicy('integrated');
    expect(igpuPolicy.mapSize).toBe(1024);
    expect(igpuPolicy.shadowMapType).toBe(THREE.PCFSoftShadowMap);
    expect(igpuPolicy.allowLazyBloom).toBe(false);

    const dgpuPolicy = resolveShadowMapPolicy('discrete');
    expect(dgpuPolicy.mapSize).toBe(1024);
    expect(dgpuPolicy.shadowMapType).toBe(THREE.PCFSoftShadowMap);
    expect(dgpuPolicy.allowLazyBloom).toBe(true);

    expect(clampShadowMapSize(2048, 'software')).toBe(512);
    expect(clampShadowMapSize(2048, 'integrated')).toBe(1024);
    expect(clampShadowMapSize(2048, 'discrete')).toBe(1024);
    expect(clampShadowMapSize(256, 'software')).toBe(256);
  });

  it('3. wraps non-urgent quantitative updates in useDeferredValue & startTransition with zero forbidden patterns', () => {
    const checkedFiles = [
      'src/App.tsx',
      'src/components/WealthFrontier3DStage.tsx',
      'src/components/WorkbenchDeepSuite.tsx',
      'src/engines/vaultAudioFoley.ts',
      'src/engines/vaultGuidedTour.ts',
    ];

    for (const rel of checkedFiles) {
      const src = readFileSync(resolve(REPO_ROOT, rel), 'utf-8');
      expect(EMOJI_PATTERN.test(src)).toBe(false);
      expect(/backdrop-filter|backdrop-blur/i.test(src)).toBe(false);
      expect(/new\s+THREE\.PointLight\b/.test(src)).toBe(false);
    }

    for (const reactFile of [
      'src/App.tsx',
      'src/components/WealthFrontier3DStage.tsx',
      'src/components/WorkbenchDeepSuite.tsx',
    ]) {
      const src = readFileSync(resolve(REPO_ROOT, reactFile), 'utf-8');
      expect(src).toContain('useDeferredValue');
      expect(src).toContain('startTransition');
    }
  });
});

describe('Wave 19F — 4-Stop Guided Cinematic Camera Tour (C2 Smoothstep)', () => {
  it('4. defines 4 bilingual Swiss Private Vault viewpoints with zero UI emojis', () => {
    expect(VAULT_TOUR_STOPS).toHaveLength(4);
    expect(VAULT_TOUR_STOPS.map((s) => s.id)).toEqual([
      'cio-desk',
      'bullion-core',
      'risk-horizon',
      'vault-overview',
    ]);
    for (const stop of VAULT_TOUR_STOPS) {
      expect(EMOJI_PATTERN.test(stop.titleEn)).toBe(false);
      expect(EMOJI_PATTERN.test(stop.titleVi)).toBe(false);
      expect(EMOJI_PATTERN.test(stop.captionEn)).toBe(false);
      expect(EMOJI_PATTERN.test(stop.captionVi)).toBe(false);
      expect(stop.pose.radius).toBeGreaterThan(5);
      expect(stop.pose.polar).toBeGreaterThan(0.4);
      expect(stop.pose.polar).toBeLessThan(1.4);
    }
  });

  it('5. satisfies true C2 quintic smoothstep boundary conditions and shortest-angle spherical wrap', () => {
    expect(c2Smoothstep(-0.5)).toBe(0);
    expect(c2Smoothstep(0)).toBe(0);
    expect(c2Smoothstep(0.5)).toBeCloseTo(0.5, 9);
    expect(c2Smoothstep(1)).toBe(1);
    expect(c2Smoothstep(2.0)).toBe(1);

    // Zero velocity & zero acceleration at departure (t=0) and arrival (t=1)
    expect(c2SmoothstepDerivative(0)).toBe(0);
    expect(c2SmoothstepDerivative(1)).toBe(0);
    expect(c2SmoothstepDerivative(0.5)).toBeCloseTo(1.875, 6);
    expect(c2SmoothstepSecondDerivative(0)).toBe(0);
    expect(c2SmoothstepSecondDerivative(0.5)).toBe(0);
    expect(c2SmoothstepSecondDerivative(1)).toBe(0);

    // Strictly monotonic across [0, 1]
    let prev = -1;
    for (let i = 0; i <= 20; i += 1) {
      const val = c2Smoothstep(i / 20);
      expect(val).toBeGreaterThanOrEqual(prev);
      prev = val;
    }

    // Shortest angular delta wraps across +/-PI cleanly
    expect(shortestAngleDelta(Math.PI - 0.1, -Math.PI + 0.1)).toBeCloseTo(0.2, 6);
    expect(shortestAngleDelta(-Math.PI + 0.1, Math.PI - 0.1)).toBeCloseTo(-0.2, 6);

    const mid = interpolateVaultPoseC2(VAULT_TOUR_STOPS[0].pose, VAULT_TOUR_STOPS[1].pose, 0.5);
    expect(mid.radius).toBeCloseTo(
      (VAULT_TOUR_STOPS[0].pose.radius + VAULT_TOUR_STOPS[1].pose.radius) * 0.5,
      6,
    );
  });

  it('6. glides C2 smoothly through all 4 stops, clamps dt <= 0.25s, supports jump & graceful cancel', () => {
    const idle = createInitialTourState();
    expect(idle.active).toBe(false);
    expect(advanceVaultTour(idle, 0.016).pose).toBeNull();

    let state = startVaultTour(VAULT_TOUR_STOPS[3].pose, 0);
    expect(state.active).toBe(true);
    expect(state.stopIndex).toBe(0);
    expect(state.stage).toBe('gliding');

    // Tab-resume dt spike clamped to 0.25s
    const spiked = advanceVaultTour(state, 99);
    expect(spiked.state.stageElapsedSec).toBeCloseTo(0.25, 6);
    expect(spiked.pose).not.toBeNull();

    // Advance until tour enters stop 1
    let enteredStop: number | null = null;
    for (let i = 0; i < 400; i += 1) {
      const res = advanceVaultTour(state, 0.05);
      state = res.state;
      if (res.enteredStopIndex !== null) {
        enteredStop = res.enteredStopIndex;
        break;
      }
    }
    expect(enteredStop).toBe(1);
    expect(state.stopIndex).toBe(1);

    // Direct jump to stop 3
    const jumped = jumpToTourStop(state, VAULT_TOUR_STOPS[1].pose, 3);
    expect(jumped.active).toBe(true);
    expect(jumped.stopIndex).toBe(3);
    expect(jumped.stage).toBe('gliding');

    // Graceful cancel on manual drag/wheel
    const cancelled = cancelVaultTour(jumped);
    expect(cancelled.active).toBe(false);
    expect(cancelled.stage).toBe('idle');
    expect(advanceVaultTour(cancelled, 0.016).pose).toBeNull();
  });
});

describe('Wave 19F — Opt-In Procedural Web Audio Swiss Private Vault Foley', () => {
  it('7. stays muted by default with ZERO AudioContext created until explicit opt-in', () => {
    const createSpy = vi.fn(() => createMockAudioContext().ctx);
    const foley = new VaultAudioFoley({
      createAudioContext: createSpy,
      eventTarget: null,
      documentTarget: null,
    });

    expect(foley.getState().enabled).toBe(false);
    expect(foley.getState().contextCreated).toBe(false);
    expect(foley.getState().masterGain).toBe(0);

    // Cues while muted must NOT create AudioContext
    foley.playRebalanceTick();
    foley.playPhaseChord('alpha-lock');
    foley.playTourStopCue(0);
    expect(createSpy).not.toHaveBeenCalled();

    // Explicit opt-in creates AudioContext exactly once
    expect(foley.toggle()).toBe(true);
    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(foley.getState().enabled).toBe(true);
    expect(foley.getState().contextCreated).toBe(true);
    expect(foley.getState().masterGain).toBeGreaterThan(0);

    foley.dispose();
    expect(foley.getState().disposed).toBe(true);
  });

  it('8. synthesizes room bed, brass tumbler ticks, phase chords & auto-silences on pause/hidden/dispose', () => {
    const { ctx, stats } = createMockAudioContext();
    const target = new EventTarget();
    const docListeners = new Set<EventListenerOrEventListenerObject>();
    const fakeDoc = {
      hidden: false,
      addEventListener(_type: string, listener: EventListenerOrEventListenerObject) {
        docListeners.add(listener);
      },
      removeEventListener(_type: string, listener: EventListenerOrEventListenerObject) {
        docListeners.delete(listener);
      },
    };

    const foley = new VaultAudioFoley({
      createAudioContext: () => ctx,
      eventTarget: target,
      documentTarget: fakeDoc,
    });

    expect(VAULT_PHASE_CHORDS_HZ['alpha-lock'].length).toBeGreaterThanOrEqual(4);
    expect(VAULT_TOUR_CHIMES_HZ).toHaveLength(4);

    expect(foley.enable()).toBe(true);
    expect(stats.resumed).toBe(1);
    // Room bed allocates 1 noise buffer source + 2 harmonic drone oscillators
    expect(stats.bufferSourcesStarted).toBeGreaterThanOrEqual(1);
    expect(stats.oscillatorsStarted).toBeGreaterThanOrEqual(2);

    const oscBeforeCues = stats.oscillatorsStarted;
    foley.playRebalanceTick('crisp');
    foley.playPhaseChord('alpha-lock');
    foley.playTourStopCue(2);
    expect(stats.oscillatorsStarted).toBeGreaterThan(oscBeforeCues + 5);

    // 1) Auto-silence on tvt:pause-bg-webgl (Docs drawer / modal open)
    target.dispatchEvent(new CustomEvent('tvt:pause-bg-webgl', { detail: { paused: true } }));
    expect(foley.getState().suspended).toBe(true);
    expect(foley.getState().masterGain).toBe(0);
    expect(stats.suspended).toBe(1);

    // Resume on tvt:pause-bg-webgl paused=false
    target.dispatchEvent(new CustomEvent('tvt:pause-bg-webgl', { detail: { paused: false } }));
    expect(foley.getState().suspended).toBe(false);
    expect(stats.resumed).toBe(2);

    // 2) Auto-silence on document.hidden visibilitychange
    fakeDoc.hidden = true;
    for (const l of docListeners) {
      if (typeof l === 'function') l(new Event('visibilitychange'));
      else l.handleEvent(new Event('visibilitychange'));
    }
    expect(foley.getState().suspended).toBe(true);
    expect(stats.suspended).toBe(2);

    fakeDoc.hidden = false;
    for (const l of docListeners) {
      if (typeof l === 'function') l(new Event('visibilitychange'));
      else l.handleEvent(new Event('visibilitychange'));
    }
    expect(foley.getState().suspended).toBe(false);
    expect(stats.resumed).toBe(3);

    // 3) Auto-silence on explicit setSuspended (stage pause)
    foley.setSuspended(true);
    expect(foley.getState().suspended).toBe(true);
    expect(stats.suspended).toBe(3);

    // 4) Clean dispose closes AudioContext and removes listeners
    foley.dispose();
    expect(stats.closed).toBe(1);
    expect(docListeners.size).toBe(0);
    expect(foley.enable()).toBe(false);
  });

  it('9. falls back cleanly as a safe no-op when AudioContext is absent', () => {
    const foley = new VaultAudioFoley({
      createAudioContext: () => null,
      eventTarget: null,
      documentTarget: null,
    });

    expect(foley.enable()).toBe(false);
    expect(foley.toggle()).toBe(false);
    expect(foley.getState().enabled).toBe(false);
    expect(foley.getState().contextCreated).toBe(false);
    expect(() => {
      foley.playRebalanceTick();
      foley.playPhaseChord('rebalance');
      foley.playTourStopCue(3);
      foley.setSuspended(true);
      foley.disable();
      foley.dispose();
    }).not.toThrow();
  });
});
