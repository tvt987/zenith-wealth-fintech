import type { WealthActivityPhaseId } from './wealthActivityDirector';

export type VaultTourStopId =
  | 'cio-desk'
  | 'bullion-core'
  | 'risk-horizon'
  | 'vault-overview';

export interface VaultCameraPose {
  readonly azimuth: number;
  readonly polar: number;
  readonly radius: number;
  readonly lookAtX: number;
  readonly lookAtY: number;
  readonly lookAtZ: number;
}

export interface VaultTourStop {
  readonly id: VaultTourStopId;
  readonly index: number;
  readonly code: string;
  readonly titleEn: string;
  readonly titleVi: string;
  readonly shortEn: string;
  readonly shortVi: string;
  readonly captionEn: string;
  readonly captionVi: string;
  readonly linkedPhaseId: WealthActivityPhaseId;
  readonly pose: VaultCameraPose;
  readonly glideDurationSec: number;
  readonly dwellDurationSec: number;
}

/**
 * 4 bespoke cinematic viewpoints choreographed around the Zurich Bahnhofstrasse
 * Private Vault:
 *  01 Chief Investment Officer & Allocation Desk (Right terrace hero close-up)
 *  02 Sovereign Bullion & Asset Pillar Core (Faceted orbs, FISTA ridge & golden arcs)
 *  03 Monte Carlo Risk Horizon & Shield (Advisor tablet, 200-path fan & VaR shield)
 *  04 Full Swiss Private Vault Overview (Grand establishing gallery panorama)
 */
export const VAULT_TOUR_STOPS: readonly VaultTourStop[] = [
  {
    id: 'cio-desk',
    index: 0,
    code: '01',
    titleEn: '01 Chief Investment Officer & Allocation Desk',
    titleVi: '01 Giám Đốc Đầu Tư & Bàn Chiến Lược',
    shortEn: '01 CIO Desk',
    shortVi: '01 Bàn CIO',
    captionEn: 'Strategist briefing at the obsidian-brass portfolio telemetry desk',
    captionVi: 'Giám đốc chiến lược trình bày tại bàn điều phối đá obsidian & đồng',
    linkedPhaseId: 'client-brief',
    pose: {
      azimuth: -0.34,
      polar: 1.08,
      radius: 8.6,
      lookAtX: 4.55,
      lookAtY: 0.14,
      lookAtZ: 0.62,
    },
    glideDurationSec: 1.35,
    dwellDurationSec: 5.0,
  },
  {
    id: 'bullion-core',
    index: 1,
    code: '02',
    titleEn: '02 Sovereign Bullion & Asset Pillar Core',
    titleVi: '02 Trụ Tài Sản & Đỉnh Tiếp Tuyến Vàng',
    shortEn: '02 Bullion Core',
    shortVi: '02 Trụ Tài Sản',
    captionEn: 'Faceted horology asset pillars & golden FISTA rebalancing streams',
    captionVi: '5 trụ tài sản giác cắt Thụy Sĩ & dòng vốn tái cân bằng vàng',
    linkedPhaseId: 'rebalance',
    pose: {
      azimuth: 0.28,
      polar: 0.88,
      radius: 11.4,
      lookAtX: -0.22,
      lookAtY: 0.52,
      lookAtZ: -0.32,
    },
    glideDurationSec: 1.9,
    dwellDurationSec: 5.2,
  },
  {
    id: 'risk-horizon',
    index: 2,
    code: '03',
    titleEn: '03 Monte Carlo Risk Horizon & Shield',
    titleVi: '03 Chân Trời Monte Carlo & Lá Chắn VaR',
    shortEn: '03 Risk Shield',
    shortVi: '03 Lá Chắn VaR',
    captionEn: 'Family Office Advisor uplink, 200-path GBM horizon & VaR defense shield',
    captionVi: 'Cố vấn Family Office, 200 đường GBM & lá chắn phòng vệ VaR 99%',
    linkedPhaseId: 'stress-test',
    pose: {
      azimuth: 0.24,
      polar: 1.04,
      radius: 12.2,
      lookAtX: -2.05,
      lookAtY: 0.62,
      lookAtZ: -0.82,
    },
    glideDurationSec: 1.95,
    dwellDurationSec: 5.2,
  },
  {
    id: 'vault-overview',
    index: 3,
    code: '04',
    titleEn: '04 Full Swiss Private Vault Overview',
    titleVi: '04 Toàn Cảnh Hầm Gia Sản Thụy Sĩ',
    shortEn: '04 Vault Overview',
    shortVi: '04 Toàn Cảnh Hầm',
    captionEn: 'Bahnhofstrasse gallery overview with Alpha Lock Sharpe crown',
    captionVi: 'Toàn cảnh sảnh Bahnhofstrasse & hào quang chốt tối ưu Sharpe',
    linkedPhaseId: 'alpha-lock',
    pose: {
      azimuth: -0.18,
      polar: 0.99,
      radius: 16.6,
      lookAtX: 0.08,
      lookAtY: 0.34,
      lookAtZ: -0.12,
    },
    glideDurationSec: 1.9,
    dwellDurationSec: 5.5,
  },
] as const;

export type VaultTourStage = 'idle' | 'gliding' | 'dwelling';

export interface VaultTourState {
  readonly active: boolean;
  readonly stage: VaultTourStage;
  readonly stopIndex: number;
  readonly stageElapsedSec: number;
  readonly fromPose: VaultCameraPose;
  readonly transitionSeq: number;
}

export interface VaultTourStepResult {
  readonly state: VaultTourState;
  readonly pose: VaultCameraPose | null;
  readonly enteredStopIndex: number | null;
}

/**
 * Quintic C2 smoothstep: S2(t) = 6t^5 - 15t^4 + 10t^3.
 * Guarantees S2(0)=0, S2(1)=1, S2'(0)=S2'(1)=0, and S2''(0)=S2''(1)=0
 * for silky zero-jerk cinematic camera departures & arrivals.
 */
export function c2Smoothstep(t: number): number {
  if (!Number.isFinite(t)) return 0;
  const u = t <= 0 ? 0 : t >= 1 ? 1 : t;
  return u * u * u * (u * (u * 6 - 15) + 10);
}

/** Analytical first derivative S2'(t) = 30t^2(1 - t)^2 (zero at endpoints). */
export function c2SmoothstepDerivative(t: number): number {
  if (!Number.isFinite(t)) return 0;
  const u = t <= 0 ? 0 : t >= 1 ? 1 : t;
  const inv = 1 - u;
  return 30 * u * u * inv * inv;
}

/** Analytical second derivative S2''(t) = 60t(1 - t)(1 - 2t) (zero at endpoints). */
export function c2SmoothstepSecondDerivative(t: number): number {
  if (!Number.isFinite(t)) return 0;
  const u = t <= 0 ? 0 : t >= 1 ? 1 : t;
  const v = 60 * u * (1 - u) * (1 - 2 * u);
  return v === 0 ? 0 : v;
}

/** Shortest signed angular delta in [-PI, PI] for spherical azimuth glides. */
export function shortestAngleDelta(fromRad: number, toRad: number): number {
  const twoPi = Math.PI * 2;
  let delta = (toRad - fromRad) % twoPi;
  if (delta > Math.PI) delta -= twoPi;
  if (delta < -Math.PI) delta += twoPi;
  return delta;
}

export function interpolateVaultPoseC2(
  from: VaultCameraPose,
  to: VaultCameraPose,
  rawT: number,
  out?: {
    azimuth: number;
    polar: number;
    radius: number;
    lookAtX: number;
    lookAtY: number;
    lookAtZ: number;
  },
): VaultCameraPose {
  const s = c2Smoothstep(rawT);
  const dAz = shortestAngleDelta(from.azimuth, to.azimuth);
  const azimuth = from.azimuth + dAz * s;
  const polar = from.polar + (to.polar - from.polar) * s;
  const radius = from.radius + (to.radius - from.radius) * s;
  const lookAtX = from.lookAtX + (to.lookAtX - from.lookAtX) * s;
  const lookAtY = from.lookAtY + (to.lookAtY - from.lookAtY) * s;
  const lookAtZ = from.lookAtZ + (to.lookAtZ - from.lookAtZ) * s;

  if (out) {
    out.azimuth = azimuth;
    out.polar = polar;
    out.radius = radius;
    out.lookAtX = lookAtX;
    out.lookAtY = lookAtY;
    out.lookAtZ = lookAtZ;
    return out;
  }
  return { azimuth, polar, radius, lookAtX, lookAtY, lookAtZ };
}

export function getVaultTourStop(stopIndex: number): VaultTourStop {
  const count = VAULT_TOUR_STOPS.length;
  const normalized = ((Math.trunc(stopIndex) % count) + count) % count;
  return VAULT_TOUR_STOPS[normalized];
}

export function createInitialTourState(): VaultTourState {
  return {
    active: false,
    stage: 'idle',
    stopIndex: 0,
    stageElapsedSec: 0,
    fromPose: { ...VAULT_TOUR_STOPS[3].pose },
    transitionSeq: 0,
  };
}

export function startVaultTour(
  fromPose: VaultCameraPose,
  startIndex = 0,
  prevSeq = 0,
): VaultTourState {
  const stop = getVaultTourStop(startIndex);
  return {
    active: true,
    stage: 'gliding',
    stopIndex: stop.index,
    stageElapsedSec: 0,
    fromPose: { ...fromPose },
    transitionSeq: prevSeq + 1,
  };
}

export function jumpToTourStop(
  state: VaultTourState,
  fromPose: VaultCameraPose,
  stopIndex: number,
): VaultTourState {
  const stop = getVaultTourStop(stopIndex);
  return {
    active: true,
    stage: 'gliding',
    stopIndex: stop.index,
    stageElapsedSec: 0,
    fromPose: { ...fromPose },
    transitionSeq: state.transitionSeq + 1,
  };
}

export function cancelVaultTour(state: VaultTourState): VaultTourState {
  if (!state.active && state.stage === 'idle') return state;
  return {
    ...state,
    active: false,
    stage: 'idle',
    stageElapsedSec: 0,
  };
}

/**
 * Advances the 4-stop Guided Cinematic Camera Tour deterministically with clamped dt <= 0.25s
 * (preserves exact real-time 1.0x C2 glide pacing on both 60Hz GPU and paced SwiftShader
 * while defending against multi-second tab-resume spikes).
 * Writes interpolated camera coordinates into optional `poseOut` scratch object for 0 per-frame GC.
 */
export function advanceVaultTour(
  state: VaultTourState,
  dtSec: number,
  poseOut?: {
    azimuth: number;
    polar: number;
    radius: number;
    lookAtX: number;
    lookAtY: number;
    lookAtZ: number;
  },
): VaultTourStepResult {
  if (!state.active || state.stage === 'idle') {
    return { state, pose: null, enteredStopIndex: null };
  }

  const safeDt = Number.isFinite(dtSec) ? Math.min(0.25, Math.max(0, dtSec)) : 0;
  const stop = getVaultTourStop(state.stopIndex);
  const nextElapsed = state.stageElapsedSec + safeDt;

  if (state.stage === 'gliding') {
    const glideDur = Math.max(0.2, stop.glideDurationSec);
    if (nextElapsed >= glideDur) {
      const dwellRemainder = nextElapsed - glideDur;
      const pose = interpolateVaultPoseC2(state.fromPose, stop.pose, 1, poseOut);
      return {
        state: {
          ...state,
          stage: 'dwelling',
          stageElapsedSec: dwellRemainder,
        },
        pose,
        enteredStopIndex: null,
      };
    }
    const pose = interpolateVaultPoseC2(
      state.fromPose,
      stop.pose,
      nextElapsed / glideDur,
      poseOut,
    );
    return {
      state: {
        ...state,
        stageElapsedSec: nextElapsed,
      },
      pose,
      enteredStopIndex: null,
    };
  }

  // Dwelling stage with subtle cinema micro-parallax breathing
  const dwellDur = Math.max(0.5, stop.dwellDurationSec);
  if (nextElapsed >= dwellDur) {
    const nextIndex = (stop.index + 1) % VAULT_TOUR_STOPS.length;
    const driftAz = Math.sin(dwellDur * 0.55) * 0.018;
    const departPose: VaultCameraPose = {
      ...stop.pose,
      azimuth: stop.pose.azimuth + driftAz,
    };
    const nextState: VaultTourState = {
      active: true,
      stage: 'gliding',
      stopIndex: nextIndex,
      stageElapsedSec: 0,
      fromPose: departPose,
      transitionSeq: state.transitionSeq + 1,
    };
    const pose = interpolateVaultPoseC2(departPose, getVaultTourStop(nextIndex).pose, 0, poseOut);
    return {
      state: nextState,
      pose,
      enteredStopIndex: nextIndex,
    };
  }

  const driftAz = Math.sin(nextElapsed * 0.55) * 0.018;
  const pose = poseOut
    ? ((poseOut.azimuth = stop.pose.azimuth + driftAz),
      (poseOut.polar = stop.pose.polar),
      (poseOut.radius = stop.pose.radius),
      (poseOut.lookAtX = stop.pose.lookAtX),
      (poseOut.lookAtY = stop.pose.lookAtY),
      (poseOut.lookAtZ = stop.pose.lookAtZ),
      poseOut)
    : {
        ...stop.pose,
        azimuth: stop.pose.azimuth + driftAz,
      };

  return {
    state: {
      ...state,
      stageElapsedSec: nextElapsed,
    },
    pose,
    enteredStopIndex: null,
  };
}
