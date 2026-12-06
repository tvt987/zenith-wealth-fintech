export type WealthActivityPhaseId =
  | 'client-brief'
  | 'rebalance'
  | 'stress-test'
  | 'alpha-lock';

export type StrategistPostureMode = 'briefing' | 'conducting' | 'defensive' | 'signing';
export type AdvisorPostureMode = 'reviewing' | 'transmitting' | 'alert' | 'approving';

export interface WealthActivityPhaseSpec {
  readonly id: WealthActivityPhaseId;
  readonly index: number;
  readonly stepCode: string;
  readonly labelEn: string;
  readonly labelVi: string;
  readonly summaryEn: string;
  readonly summaryVi: string;
  readonly badgeEn: string;
  readonly badgeVi: string;
  readonly accentHex: string;
  readonly durationSec: number;
  readonly strategistPosture: StrategistPostureMode;
  readonly advisorPosture: AdvisorPostureMode;
  readonly baseCapitalSpeed: number;
  readonly baseCapitalIntensity: number;
  readonly baseShockIntensity: number;
  readonly baseHedgeShield: number;
  readonly baseSharpeHaloBoost: number;
  readonly baseTabletUplink: number;
  readonly baseStressTint: number;
}

export const WEALTH_ACTIVITY_PHASES: readonly WealthActivityPhaseSpec[] = [
  {
    id: 'client-brief',
    index: 0,
    stepCode: '01',
    labelEn: 'Client Brief',
    labelVi: 'Tư Vấn Danh Mục',
    summaryEn: 'Baseline Markowitz frontier review at Zurich desk',
    summaryVi: 'Rà soát đường biên Markowitz nền tại bàn tư vấn',
    badgeEn: 'BRIEF · BASELINE',
    badgeVi: 'TƯ VẤN · NỀN',
    accentHex: '#C8A253',
    durationSec: 9.5,
    strategistPosture: 'briefing',
    advisorPosture: 'reviewing',
    baseCapitalSpeed: 0.42,
    baseCapitalIntensity: 0.34,
    baseShockIntensity: 0.0,
    baseHedgeShield: 0.0,
    baseSharpeHaloBoost: 0.38,
    baseTabletUplink: 0.28,
    baseStressTint: 0.0,
  },
  {
    id: 'rebalance',
    index: 1,
    stepCode: '02',
    labelEn: 'Rebalance',
    labelVi: 'Tái Cân Bằng Vốn',
    summaryEn: 'Golden capital arcs streaming across asset pillars',
    summaryVi: 'Dòng vốn vàng tái phân bổ động giữa các tài sản',
    badgeEn: 'REBALANCE · FLOW',
    badgeVi: 'TÁI CÂN BẰNG',
    accentHex: '#D8A93E',
    durationSec: 9.5,
    strategistPosture: 'conducting',
    advisorPosture: 'transmitting',
    baseCapitalSpeed: 1.48,
    baseCapitalIntensity: 1.0,
    baseShockIntensity: 0.0,
    baseHedgeShield: 0.14,
    baseSharpeHaloBoost: 0.62,
    baseTabletUplink: 0.96,
    baseStressTint: 0.0,
  },
  {
    id: 'stress-test',
    index: 2,
    stepCode: '03',
    labelEn: 'Stress Test',
    labelVi: 'Kiểm Thử Rủi Ro VaR',
    summaryEn: 'Amber VaR volatility wave · Defensive hedge shield live',
    summaryVi: 'Sóng biến động VaR · Kích hoạt lá chắn phòng vệ',
    badgeEn: 'VAR 99% · SHIELD',
    badgeVi: 'KIỂM THỬ VAR',
    accentHex: '#D97706',
    durationSec: 9.5,
    strategistPosture: 'defensive',
    advisorPosture: 'alert',
    baseCapitalSpeed: 0.92,
    baseCapitalIntensity: 0.68,
    baseShockIntensity: 1.0,
    baseHedgeShield: 0.95,
    baseSharpeHaloBoost: 0.45,
    baseTabletUplink: 0.78,
    baseStressTint: 0.86,
  },
  {
    id: 'alpha-lock',
    index: 3,
    stepCode: '04',
    labelEn: 'Alpha Lock',
    labelVi: 'Chốt Phân Bổ Tối Ưu',
    summaryEn: 'Emerald Sharpe halo crowns tangency · Mandate signed',
    summaryVi: 'Hào quang Sharpe ngọc lục bảo chốt đỉnh tiếp tuyến',
    badgeEn: 'ALPHA · LOCKED',
    badgeVi: 'CHỐT TỐI ƯU',
    accentHex: '#108558',
    durationSec: 9.5,
    strategistPosture: 'signing',
    advisorPosture: 'approving',
    baseCapitalSpeed: 0.68,
    baseCapitalIntensity: 0.72,
    baseShockIntensity: 0.0,
    baseHedgeShield: 0.32,
    baseSharpeHaloBoost: 1.0,
    baseTabletUplink: 0.64,
    baseStressTint: 0.0,
  },
] as const;

export interface WealthDirectorState {
  readonly activePhaseId: WealthActivityPhaseId;
  readonly phaseElapsedSec: number;
  readonly autoCycle: boolean;
  readonly transitionSeq: number;
}

export interface WealthChoreographyFrame {
  readonly phaseId: WealthActivityPhaseId;
  readonly phaseIndex: number;
  readonly normalizedProgress: number;
  readonly capitalFlowSpeed: number;
  readonly capitalFlowIntensity: number;
  readonly shockWaveProgress: number;
  readonly shockWaveIntensity: number;
  readonly hedgeShieldOpacity: number;
  readonly sharpeHaloScale: number;
  readonly sharpeHaloGlow: number;
  readonly alphaMoteIntensity: number;
  readonly tabletUplinkIntensity: number;
  readonly stressTint: number;
  readonly mandateSignProgress: number;
  readonly strategistPosture: StrategistPostureMode;
  readonly advisorPosture: AdvisorPostureMode;
}

const PHASE_MAP: Readonly<Record<WealthActivityPhaseId, WealthActivityPhaseSpec>> = {
  'client-brief': WEALTH_ACTIVITY_PHASES[0],
  rebalance: WEALTH_ACTIVITY_PHASES[1],
  'stress-test': WEALTH_ACTIVITY_PHASES[2],
  'alpha-lock': WEALTH_ACTIVITY_PHASES[3],
};

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function getWealthActivityPhaseSpec(phaseId: WealthActivityPhaseId): WealthActivityPhaseSpec {
  return PHASE_MAP[phaseId] ?? WEALTH_ACTIVITY_PHASES[0];
}

export function createInitialDirectorState(autoCycle = true): WealthDirectorState {
  return {
    activePhaseId: 'client-brief',
    phaseElapsedSec: 0,
    autoCycle,
    transitionSeq: 0,
  };
}

export function selectActivityPhase(
  state: WealthDirectorState,
  phaseId: WealthActivityPhaseId,
): WealthDirectorState {
  const validSpec = getWealthActivityPhaseSpec(phaseId);
  return {
    activePhaseId: validSpec.id,
    phaseElapsedSec: 0,
    autoCycle: false,
    transitionSeq: state.transitionSeq + 1,
  };
}

export function stepActivityPhase(
  state: WealthDirectorState,
  delta: 1 | -1,
): WealthDirectorState {
  const current = getWealthActivityPhaseSpec(state.activePhaseId);
  const count = WEALTH_ACTIVITY_PHASES.length;
  const nextIndex = (current.index + delta + count) % count;
  const nextSpec = WEALTH_ACTIVITY_PHASES[nextIndex];
  return {
    activePhaseId: nextSpec.id,
    phaseElapsedSec: 0,
    autoCycle: state.autoCycle,
    transitionSeq: state.transitionSeq + 1,
  };
}

export function toggleAutoCycle(state: WealthDirectorState): WealthDirectorState {
  return {
    ...state,
    autoCycle: !state.autoCycle,
  };
}

export function advanceDirectorState(
  state: WealthDirectorState,
  dtSec: number,
): WealthDirectorState {
  const safeDt = Number.isFinite(dtSec) ? Math.min(0.05, Math.max(0, dtSec)) : 0;
  if (safeDt <= 0) return state;

  const spec = getWealthActivityPhaseSpec(state.activePhaseId);
  const nextElapsed = state.phaseElapsedSec + safeDt;

  if (!state.autoCycle) {
    return {
      ...state,
      phaseElapsedSec: nextElapsed,
    };
  }

  if (nextElapsed >= spec.durationSec) {
    const nextIndex = (spec.index + 1) % WEALTH_ACTIVITY_PHASES.length;
    const nextSpec = WEALTH_ACTIVITY_PHASES[nextIndex];
    return {
      activePhaseId: nextSpec.id,
      phaseElapsedSec: nextElapsed - spec.durationSec,
      autoCycle: true,
      transitionSeq: state.transitionSeq + 1,
    };
  }

  return {
    ...state,
    phaseElapsedSec: nextElapsed,
  };
}

export function evaluateWealthChoreography(
  phaseId: WealthActivityPhaseId,
  phaseElapsedSec: number,
): WealthChoreographyFrame {
  const spec = getWealthActivityPhaseSpec(phaseId);
  const t = Number.isFinite(phaseElapsedSec) ? Math.max(0, phaseElapsedSec) : 0;
  const intro = clamp01(t / 0.65);
  const smoothIntro = intro * intro * (3 - 2 * intro);
  const normalizedProgress = clamp01((t % spec.durationSec) / spec.durationSec);

  const pulse = 0.5 + 0.5 * Math.sin(t * 2.6);
  const shockCycle = (t * 0.44) % 1;
  const shockEnvelope = spec.baseShockIntensity > 0 ? Math.sin(shockCycle * Math.PI) : 0;

  const sharpeHaloScale =
    1.0 +
    spec.baseSharpeHaloBoost * 0.24 * smoothIntro +
    (phaseId === 'alpha-lock' ? 0.08 * pulse : 0.03 * pulse);

  const alphaMoteIntensity =
    phaseId === 'alpha-lock'
      ? clamp01(0.35 + 0.65 * smoothIntro)
      : phaseId === 'rebalance'
        ? 0.26
        : 0.08;

  const mandateSignProgress =
    phaseId === 'alpha-lock' ? clamp01((t - 0.35) / 1.8) : 0;

  return {
    phaseId: spec.id,
    phaseIndex: spec.index,
    normalizedProgress,
    capitalFlowSpeed: spec.baseCapitalSpeed,
    capitalFlowIntensity: clamp01(spec.baseCapitalIntensity * (0.65 + 0.35 * smoothIntro)),
    shockWaveProgress: shockCycle,
    shockWaveIntensity: clamp01(spec.baseShockIntensity * shockEnvelope * smoothIntro),
    hedgeShieldOpacity: clamp01(spec.baseHedgeShield * smoothIntro * (0.85 + 0.15 * pulse)),
    sharpeHaloScale,
    sharpeHaloGlow: clamp01(spec.baseSharpeHaloBoost * (0.72 + 0.28 * pulse)),
    alphaMoteIntensity,
    tabletUplinkIntensity: clamp01(spec.baseTabletUplink * (0.7 + 0.3 * smoothIntro)),
    stressTint: clamp01(spec.baseStressTint * smoothIntro),
    mandateSignProgress,
    strategistPosture: spec.strategistPosture,
    advisorPosture: spec.advisorPosture,
  };
}
