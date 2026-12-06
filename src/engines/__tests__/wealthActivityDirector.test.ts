import { describe, expect, it } from 'vitest';
import {
  WEALTH_ACTIVITY_PHASES,
  advanceDirectorState,
  createInitialDirectorState,
  evaluateWealthChoreography,
  getWealthActivityPhaseSpec,
  selectActivityPhase,
  stepActivityPhase,
  toggleAutoCycle,
} from '../wealthActivityDirector';

const EMOJI_PATTERN = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

describe('Wave 18 Private Wealth Living Advisory Director Engine', () => {
  it('defines all 4 bilingual phases with clean step codes, unique postures, and zero UI emojis', () => {
    expect(WEALTH_ACTIVITY_PHASES).toHaveLength(4);
    expect(WEALTH_ACTIVITY_PHASES.map((p) => p.id)).toEqual([
      'client-brief',
      'rebalance',
      'stress-test',
      'alpha-lock',
    ]);
    expect(WEALTH_ACTIVITY_PHASES.map((p) => p.labelEn)).toEqual([
      'Client Brief',
      'Rebalance',
      'Stress Test',
      'Alpha Lock',
    ]);

    const strategistPostures = new Set<string>();
    const advisorPostures = new Set<string>();
    for (const phase of WEALTH_ACTIVITY_PHASES) {
      expect(phase.labelVi.length).toBeGreaterThan(3);
      expect(phase.summaryEn.length).toBeGreaterThan(10);
      expect(phase.summaryVi.length).toBeGreaterThan(10);
      expect(phase.durationSec).toBeGreaterThan(4);
      expect(EMOJI_PATTERN.test(phase.labelEn)).toBe(false);
      expect(EMOJI_PATTERN.test(phase.labelVi)).toBe(false);
      expect(EMOJI_PATTERN.test(phase.summaryEn)).toBe(false);
      expect(EMOJI_PATTERN.test(phase.summaryVi)).toBe(false);
      expect(EMOJI_PATTERN.test(phase.badgeEn)).toBe(false);
      expect(EMOJI_PATTERN.test(phase.badgeVi)).toBe(false);
      strategistPostures.add(phase.strategistPosture);
      advisorPostures.add(phase.advisorPosture);
    }
    expect(strategistPostures.size).toBe(4);
    expect(advisorPostures.size).toBe(4);
  });

  it('initializes at client-brief and transitions cleanly on manual phase selection and toggleAutoCycle', () => {
    const init = createInitialDirectorState(true);
    expect(init.activePhaseId).toBe('client-brief');
    expect(init.autoCycle).toBe(true);
    expect(init.phaseElapsedSec).toBe(0);
    expect(init.transitionSeq).toBe(0);

    const picked = selectActivityPhase(init, 'rebalance');
    expect(picked.activePhaseId).toBe('rebalance');
    expect(picked.autoCycle).toBe(false);
    expect(picked.phaseElapsedSec).toBe(0);
    expect(picked.transitionSeq).toBe(1);

    const reEnabled = toggleAutoCycle(picked);
    expect(reEnabled.autoCycle).toBe(true);
    expect(reEnabled.activePhaseId).toBe('rebalance');
  });

  it('steps forward and backward with wrap-around across all 4 choreography phases', () => {
    let state = createInitialDirectorState(false);
    state = stepActivityPhase(state, 1);
    expect(state.activePhaseId).toBe('rebalance');
    state = stepActivityPhase(state, 1);
    expect(state.activePhaseId).toBe('stress-test');
    state = stepActivityPhase(state, 1);
    expect(state.activePhaseId).toBe('alpha-lock');
    state = stepActivityPhase(state, 1);
    expect(state.activePhaseId).toBe('client-brief');

    const wrappedBack = stepActivityPhase(state, -1);
    expect(wrappedBack.activePhaseId).toBe('alpha-lock');
  });

  it('clamps dt <= 0.05s, ignores invalid deltas, and auto-cycles smoothly across all 4 phases', () => {
    let state = createInitialDirectorState(true);

    // Invalid / negative deltas do nothing
    expect(advanceDirectorState(state, -1)).toBe(state);
    expect(advanceDirectorState(state, Number.NaN)).toBe(state);

    // Huge tab-resume spike is strictly clamped to 0.05s
    const spiked = advanceDirectorState(state, 42.0);
    expect(spiked.phaseElapsedSec).toBeCloseTo(0.05, 6);
    expect(spiked.activePhaseId).toBe('client-brief');

    // Step through an entire phase duration when autoCycle is true
    const briefDur = getWealthActivityPhaseSpec('client-brief').durationSec;
    const steps = Math.ceil(briefDur / 0.05) + 1;
    for (let i = 0; i < steps; i += 1) {
      state = advanceDirectorState(state, 0.05);
    }
    expect(state.activePhaseId).toBe('rebalance');

    // When autoCycle is false, elapsed time advances without switching phases
    let manual = selectActivityPhase(state, 'stress-test');
    for (let i = 0; i < steps * 2; i += 1) {
      manual = advanceDirectorState(manual, 0.05);
    }
    expect(manual.activePhaseId).toBe('stress-test');
    expect(manual.phaseElapsedSec).toBeGreaterThan(briefDur);
  });

  it('evaluates bounded, domain-accurate choreography signals for every activity phase', () => {
    const brief = evaluateWealthChoreography('client-brief', 1.2);
    const rebal = evaluateWealthChoreography('rebalance', 1.5);
    const stress = evaluateWealthChoreography('stress-test', 1.15);
    const alpha = evaluateWealthChoreography('alpha-lock', 2.4);

    // Rebalance drives peak capital stream velocity & tablet uplink
    expect(rebal.capitalFlowSpeed).toBeGreaterThan(brief.capitalFlowSpeed * 2);
    expect(rebal.capitalFlowIntensity).toBeGreaterThan(0.95);
    expect(rebal.tabletUplinkIntensity).toBeGreaterThan(0.9);
    expect(rebal.shockWaveIntensity).toBe(0);

    // Stress Test activates VaR volatility shock ring & defensive hedge shield
    expect(stress.shockWaveIntensity).toBeGreaterThan(0.5);
    expect(stress.hedgeShieldOpacity).toBeGreaterThan(0.75);
    expect(stress.stressTint).toBeGreaterThan(0.75);
    expect(brief.shockWaveIntensity).toBe(0);
    expect(alpha.shockWaveIntensity).toBe(0);

    // Alpha Lock maximizes Sharpe halo glow, ascending alpha motes, and signs mandate
    expect(alpha.sharpeHaloGlow).toBeGreaterThan(brief.sharpeHaloGlow);
    expect(alpha.alphaMoteIntensity).toBeGreaterThan(0.95);
    expect(alpha.mandateSignProgress).toBe(1);
    expect(brief.mandateSignProgress).toBe(0);

    // All numeric channels are strictly finite and bounded
    for (const frame of [brief, rebal, stress, alpha]) {
      expect(Number.isFinite(frame.sharpeHaloScale)).toBe(true);
      expect(frame.capitalFlowIntensity).toBeGreaterThanOrEqual(0);
      expect(frame.capitalFlowIntensity).toBeLessThanOrEqual(1);
      expect(frame.hedgeShieldOpacity).toBeGreaterThanOrEqual(0);
      expect(frame.hedgeShieldOpacity).toBeLessThanOrEqual(1);
      expect(frame.shockWaveIntensity).toBeGreaterThanOrEqual(0);
      expect(frame.shockWaveIntensity).toBeLessThanOrEqual(1);
    }
  });
});
