import {
  memo,
  startTransition,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import type {
  AssetClassId,
  Currency,
  EfficientFrontierData,
  Locale,
  PortfolioMetrics,
  RebalanceSummary,
  Theme,
  WealthSimulationInput,
  WealthSimulationResult,
  WeightMap,
} from '../types/wealth';
import { formatCompactCurrency } from '../engines/format';
import { ASSET_IDS, normalizeWeights } from '../engines/portfolio';
import {
  solveFistaConstrainedSimplex,
  solveFistaMaxSharpeSimplex,
} from '../engines/frontierEngine';
import { computeRealFireCorpus } from '../engines/wealthEngine';
import {
  WAVE9_STAGE_CONTROL_EVENT,
  type Wave9StageControlDetail,
} from '../engines/wave9Studio';
import {
  WEALTH_ACTIVITY_PHASES,
  advanceDirectorState,
  createInitialDirectorState,
  getWealthActivityPhaseSpec,
  selectActivityPhase,
  toggleAutoCycle,
  type WealthActivityPhaseId,
  type WealthDirectorState,
} from '../engines/wealthActivityDirector';
import { VaultAudioFoley } from '../engines/vaultAudioFoley';
import {
  VAULT_TOUR_STOPS,
  advanceVaultTour,
  cancelVaultTour,
  createInitialTourState,
  getVaultTourStop,
  jumpToTourStop,
  startVaultTour,
  type VaultTourState,
} from '../engines/vaultGuidedTour';
import { ZenithStageRuntime, type ZurichLightingPreset } from '../stage3d/zenithStageRuntime';
import {
  HERO_ORB_DESCRIPTORS,
  buildZenithHeroScene,
  worldXZToSigmaReturn,
  type ZenithHeroSceneHandle,
  type ZenithMacroPresetId,
  type ZenithStageMode,
} from '../stage3d/zenithHeroScene';
import {
  ActivityIcon,
  CompassTourIcon,
  LandmarkIcon,
  LayersIcon,
  MoonIcon,
  RefreshIcon,
  ShieldCheckIcon,
  SparklesIcon,
  SunIcon,
  VolumeOffIcon,
  VolumeOnIcon,
} from './Icons';

export interface WealthFrontier3DStageProps {
  locale: Locale;
  currency: Currency;
  theme: Theme;
  targetWeights: WeightMap;
  portfolioMetrics: PortfolioMetrics;
  frontier: EfficientFrontierData;
  rebalanceSummary: RebalanceSummary;
  simulationInput: WealthSimulationInput;
  simulation: WealthSimulationResult;
  maxCashCapPct: number;
  macroPreset: ZenithMacroPresetId;
  stageMode: ZenithStageMode;
  replayStatus: {
    state: 'live' | 'verified' | 'tampered';
    prngCheck: string;
    digestShort: string;
    reason?: string;
  };
  onThemeToggle: () => void;
  onChangeWeights: (next: WeightMap, note?: string) => void;
  onChangeMaxCashCapPct: (capPct: number) => void;
  onChangeMacroPreset: (preset: ZenithMacroPresetId) => void;
  onChangeStageMode: (mode: ZenithStageMode) => void;
  onGenerateRebalanceOrders: () => void;
  onJumpDeepWorkbench: () => void;
  onSealReplayUrl: () => void;
}

const MACRO_PRESET_SPECS: ReadonlyArray<{
  id: ZenithMacroPresetId;
  en: string;
  vi: string;
  weights: WeightMap;
}> = [
  {
    id: 'conservative',
    en: 'Conservative',
    vi: 'Bảo Toàn Vốn',
    weights: {
      'equity-etf': 18,
      'tech-ai': 7,
      'vn-bonds': 44,
      'gold-commodities': 18,
      'cash-reserve': 13,
    },
  },
  {
    id: 'balanced',
    en: 'Balanced',
    vi: 'Cân Bằng',
    weights: {
      'equity-etf': 35,
      'tech-ai': 20,
      'vn-bonds': 25,
      'gold-commodities': 12,
      'cash-reserve': 8,
    },
  },
  {
    id: 'growth',
    en: 'Growth',
    vi: 'Tăng Trưởng',
    weights: {
      'equity-etf': 38,
      'tech-ai': 36,
      'vn-bonds': 11,
      'gold-commodities': 10,
      'cash-reserve': 5,
    },
  },
  {
    id: 'rate-shock-2022',
    en: '2022 Rate-Shock',
    vi: 'Sốc Lãi 2022',
    weights: {
      'equity-etf': 24,
      'tech-ai': 12,
      'vn-bonds': 22,
      'gold-commodities': 28,
      'cash-reserve': 14,
    },
  },
];

function capCashAndNormalize(
  raw: WeightMap,
  maxCashPct: number,
  lockedAssetId?: AssetClassId,
  lockedValuePct?: number,
): WeightMap {
  let next =
    lockedAssetId !== undefined && lockedValuePct !== undefined
      ? normalizeWeights(raw, lockedAssetId, lockedValuePct)
      : normalizeWeights(raw);
  if (next['cash-reserve'] > maxCashPct) {
    next = normalizeWeights(next, 'cash-reserve', maxCashPct);
  }
  return next;
}

function WealthFrontier3DStageInner({
  locale,
  currency,
  theme,
  targetWeights,
  portfolioMetrics,
  frontier,
  rebalanceSummary,
  simulationInput,
  simulation,
  maxCashCapPct,
  macroPreset,
  stageMode,
  replayStatus,
  onThemeToggle,
  onChangeWeights,
  onChangeMaxCashCapPct,
  onChangeMacroPreset,
  onChangeStageMode,
  onGenerateRebalanceOrders,
  onJumpDeepWorkbench,
  onSealReplayUrl,
}: WealthFrontier3DStageProps) {
  const isVi = locale === 'vi';
  const lightingPreset: ZurichLightingPreset = theme === 'dark' ? 'night' : 'daylight';

  const [selectedAssetId, setSelectedAssetId] = useState<AssetClassId>('equity-etf');
  const [pinnedAssetId, setPinnedAssetId] = useState<AssetClassId | null>(null);
  const [riskDialPct, setRiskDialPct] = useState<number>(58);
  const [rebalanceFlared, setRebalanceFlared] = useState<boolean>(false);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [webglUnavailable, setWebglUnavailable] = useState<boolean>(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(false);
  const [tourState, setTourState] = useState<VaultTourState>(() => createInitialTourState());
  const tourStateRef = useRef<VaultTourState>(tourState);
  const foleyRef = useRef<VaultAudioFoley | null>(null);
  const [directorState, setDirectorState] = useState<WealthDirectorState>(() =>
    createInitialDirectorState(true),
  );
  const directorRef = useRef<WealthDirectorState>(directorState);

  const stageMountRef = useRef<HTMLDivElement | null>(null);
  const fpsSpanRef = useRef<HTMLSpanElement | null>(null);
  const runtimeRef = useRef<ZenithStageRuntime | null>(null);
  const sceneHandleRef = useRef<ZenithHeroSceneHandle | null>(null);

  const orbPillRefs = useRef<Record<AssetClassId, HTMLDivElement | null>>({
    'equity-etf': null,
    'tech-ai': null,
    'vn-bonds': null,
    'gold-commodities': null,
    'cash-reserve': null,
  });
  const tangencyPillRef = useRef<HTMLDivElement | null>(null);
  const cursorPillRef = useRef<HTMLDivElement | null>(null);
  const mcP90PillRef = useRef<HTMLDivElement | null>(null);
  const mcP50PillRef = useRef<HTMLDivElement | null>(null);
  const mcP10PillRef = useRef<HTMLDivElement | null>(null);

  const deferredMacroPreset = useDeferredValue(macroPreset);
  const deferredMaxCashCapPct = useDeferredValue(maxCashCapPct);
  const deferredSimInput = useDeferredValue(simulationInput);

  const fistaTangency = useMemo(
    () =>
      solveFistaMaxSharpeSimplex({
        riskFreeRatePct: deferredMacroPreset === 'rate-shock-2022' ? 6.0 : 4.5,
        maxCashWeight: deferredMaxCashCapPct / 100,
      }),
    [deferredMacroPreset, deferredMaxCashCapPct],
  );

  const realFire = useMemo(
    () =>
      computeRealFireCorpus(
        deferredSimInput.monthlyRetirementExpenseVnd * 12,
        deferredSimInput.annualInflationPct,
        deferredSimInput.horizonYears,
        deferredSimInput.safeWithdrawalRatePct,
      ),
    [
      deferredSimInput.monthlyRetirementExpenseVnd,
      deferredSimInput.annualInflationPct,
      deferredSimInput.horizonYears,
      deferredSimInput.safeWithdrawalRatePct,
    ],
  );

  const rebalanceDeltaMap = useMemo<Record<AssetClassId, number>>(() => {
    const out: Record<AssetClassId, number> = {
      'equity-etf': 0,
      'tech-ai': 0,
      'vn-bonds': 0,
      'gold-commodities': 0,
      'cash-reserve': 0,
    };
    for (const t of rebalanceSummary.tickets) {
      out[t.assetId] = t.deltaVnd;
    }
    return out;
  }, [rebalanceSummary]);

  const sceneStatePayload = useMemo(
    () => ({
      weights: targetWeights,
      expectedReturnPct: portfolioMetrics.expectedReturnPct,
      volatilityPct: portfolioMetrics.volatilityPct,
      sharpeRatio: portfolioMetrics.sharpeRatio,
      tangencyReturnPct: fistaTangency.expectedReturnPct,
      tangencyVolPct: fistaTangency.volatilityPct,
      tangencySharpe: fistaTangency.sharpeRatio,
      macroPreset,
      stageMode,
      lightingPreset,
      selectedAssetId,
      rebalanceDeltasVnd: rebalanceDeltaMap,
      rebalanceActive: rebalanceFlared,
      seed: simulationInput.seed ?? 20261127,
      initialCapitalVnd: simulationInput.initialCapitalVnd,
      monthlyContributionVnd: simulationInput.monthlyContributionVnd,
      annualInflationPct: simulationInput.annualInflationPct,
    }),
    [
      targetWeights,
      portfolioMetrics.expectedReturnPct,
      portfolioMetrics.volatilityPct,
      portfolioMetrics.sharpeRatio,
      fistaTangency.expectedReturnPct,
      fistaTangency.volatilityPct,
      fistaTangency.sharpeRatio,
      macroPreset,
      stageMode,
      lightingPreset,
      selectedAssetId,
      rebalanceDeltaMap,
      rebalanceFlared,
      simulationInput.seed,
      simulationInput.initialCapitalVnd,
      simulationInput.monthlyContributionVnd,
      simulationInput.annualInflationPct,
    ],
  );

  const latestPayloadRef = useRef(sceneStatePayload);
  latestPayloadRef.current = sceneStatePayload;

  const handleOrbSelectOrPin = useCallback(
    (assetId: AssetClassId, togglePin = false) => {
      setSelectedAssetId(assetId);
      if (togglePin) {
        setPinnedAssetId((prev) => (prev === assetId ? null : assetId));
      }
      foleyRef.current?.playRebalanceTick('subtle');
    },
    [],
  );

  const cancelTourGracefully = useCallback(() => {
    const cur = tourStateRef.current;
    if (!cur.active) return;
    const cancelled = cancelVaultTour(cur);
    tourStateRef.current = cancelled;
    setTourState(cancelled);
  }, []);

  const cancelTourRef = useRef(cancelTourGracefully);
  cancelTourRef.current = cancelTourGracefully;

  // Opt-in Procedural Web Audio Foley lifecycle (ZERO AudioContext created until user clicks Sound: OFF)
  useEffect(() => {
    const foley = new VaultAudioFoley();
    foleyRef.current = foley;
    return () => {
      foley.dispose();
      foleyRef.current = null;
    };
  }, []);

  const handleSurfaceSolveAtWorld = useCallback(
    (worldX: number, worldZ: number) => {
      const { returnPct } = worldXZToSigmaReturn(worldX, worldZ);
      const solved = solveFistaConstrainedSimplex({
        targetReturnDecimal: returnPct / 100,
        maxCashWeight: maxCashCapPct / 100,
      });
      const mapped: WeightMap = {
        'equity-etf': Math.round(solved.weights['equity-etf'] * 100),
        'tech-ai': Math.round(solved.weights['tech-ai'] * 100),
        'vn-bonds': Math.round(solved.weights['vn-bonds'] * 100),
        'gold-commodities': Math.round(solved.weights['gold-commodities'] * 100),
        'cash-reserve': Math.round(solved.weights['cash-reserve'] * 100),
      };
      const finalWeights =
        pinnedAssetId !== null
          ? capCashAndNormalize(mapped, maxCashCapPct, pinnedAssetId, targetWeights[pinnedAssetId])
          : capCashAndNormalize(mapped, maxCashCapPct);
      onChangeWeights(finalWeights);
    },
    [maxCashCapPct, onChangeWeights, pinnedAssetId, targetWeights],
  );

  const onOrbClickRef = useRef(handleOrbSelectOrPin);
  onOrbClickRef.current = handleOrbSelectOrPin;
  const onSurfaceClickRef = useRef(handleSurfaceSolveAtWorld);
  onSurfaceClickRef.current = handleSurfaceSolveAtWorld;

  // Mount WebGL2 Runtime & Zurich Private Bank 3D Hero Scene ONCE (persistent <canvas>)
  useEffect(() => {
    const container = stageMountRef.current;
    if (!container) return;

    let rt: ZenithStageRuntime;
    let sceneHandle: ZenithHeroSceneHandle;
    const projScratch = new THREE.Vector3();
    let stageW = Math.max(320, container.clientWidth);
    let stageH = Math.max(320, container.clientHeight);

    let cachedRect = { left: 0, top: 0, width: stageW, height: stageH };
    const refreshCachedRect = () => {
      if (!runtimeRef.current) return;
      const r = runtimeRef.current.renderer.domElement.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        cachedRect = { left: r.left, top: r.top, width: r.width, height: r.height };
      }
    };

    try {
      const dummyScene = new THREE.Scene();
      const dummyCam = new THREE.PerspectiveCamera(35, stageW / stageH, 0.1, 110);
      rt = new ZenithStageRuntime({
        container,
        scene: dummyScene,
        camera: dummyCam,
        heroAnchor: new THREE.Vector3(0, 0.35, -0.15),
        heroRadius: 3.6,
        fpsElement: fpsSpanRef.current,
        onResize(w, h) {
          stageW = w;
          stageH = h;
          const r = container.getBoundingClientRect();
          cachedRect = { left: r.left, top: r.top, width: w, height: h };
        },
      });

      sceneHandle = buildZenithHeroScene(
        rt.renderer,
        rt.registry,
        latestPayloadRef.current,
        rt.gpuClass,
      );
      rt.attachScene(sceneHandle.scene, sceneHandle.camera, sceneHandle.signboardCorners);
    } catch {
      setWebglUnavailable(true);
      return;
    }

    runtimeRef.current = rt;
    sceneHandleRef.current = sceneHandle;

    const canvas = rt.renderer.domElement;
    refreshCachedRect();
    const pointerNdc = new THREE.Vector2();
    const hoverPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.08);
    const hoverPlaneHit = new THREE.Vector3();
    const drag = { active: false, moved: 0, lastX: 0, lastY: 0 };
    let lastHoverMs = 0;
    let lastHoverOrbKey: AssetClassId | null = null;
    let lastCursorStyle = 'grab';

    const updateNdc = (clientX: number, clientY: number): boolean => {
      if (cachedRect.width <= 0 || cachedRect.height <= 0) {
        refreshCachedRect();
      }
      if (cachedRect.width <= 0 || cachedRect.height <= 0) return false;
      pointerNdc.x = ((clientX - cachedRect.left) / cachedRect.width) * 2 - 1;
      pointerNdc.y = -((clientY - cachedRect.top) / cachedRect.height) * 2 + 1;
      return true;
    };

    const probeHoverRaycast = (clientX: number, clientY: number) => {
      if (!updateNdc(clientX, clientY)) return;
      rt.scratch.raycaster.setFromCamera(pointerNdc, sceneHandle.camera);
      const orbHits = rt.scratch.raycaster.intersectObjects(sceneHandle.pickableOrbs, false);
      let nextOrb: AssetClassId | null = null;
      let nextCursor = 'grab';
      if (orbHits.length > 0) {
        nextOrb = (orbHits[0].object.userData?.assetId as AssetClassId | undefined) ?? null;
        nextCursor = 'pointer';
      } else if (rt.scratch.raycaster.ray.intersectPlane(hoverPlane, hoverPlaneHit)) {
        if (Math.abs(hoverPlaneHit.x) <= 4.9 && Math.abs(hoverPlaneHit.z) <= 3.9) {
          nextCursor = 'pointer';
        }
      }
      if (lastHoverOrbKey !== nextOrb) {
        lastHoverOrbKey = nextOrb;
        sceneHandle.applyHoveredOrb(nextOrb);
      }
      if (lastCursorStyle !== nextCursor) {
        lastCursorStyle = nextCursor;
        canvas.style.cursor = nextCursor;
      }
    };

    const dispatchClickRaycast = (clientX: number, clientY: number) => {
      if (!updateNdc(clientX, clientY)) return;
      rt.scratch.raycaster.setFromCamera(pointerNdc, sceneHandle.camera);
      const orbHits = rt.scratch.raycaster.intersectObjects(sceneHandle.pickableOrbs, false);
      if (orbHits.length > 0) {
        const id = orbHits[0].object.userData?.assetId as AssetClassId | undefined;
        if (id) {
          onOrbClickRef.current(id, true);
          return;
        }
      }
      const surfHits = rt.scratch.raycaster.intersectObject(sceneHandle.surfaceMesh, false);
      if (surfHits.length > 0) {
        const pt = surfHits[0].point;
        onSurfaceClickRef.current(pt.x, pt.z);
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      drag.active = true;
      drag.moved = 0;
      drag.lastX = e.clientX;
      drag.lastY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (drag.active) {
        const dx = e.clientX - drag.lastX;
        const dy = e.clientY - drag.lastY;
        drag.moved += Math.hypot(dx, dy);
        drag.lastX = e.clientX;
        drag.lastY = e.clientY;
        if (drag.moved > 4) {
          cancelTourRef.current();
        }
        sceneHandle.nudgeOrbit(-dx * 0.006, -dy * 0.0046);
        if (lastCursorStyle !== 'grabbing') {
          lastCursorStyle = 'grabbing';
          canvas.style.cursor = 'grabbing';
        }
        return;
      }
      const now = performance.now();
      if (now - lastHoverMs < 50) return;
      lastHoverMs = now;
      if (
        e.clientX < cachedRect.left ||
        e.clientX > cachedRect.left + cachedRect.width ||
        e.clientY < cachedRect.top ||
        e.clientY > cachedRect.top + cachedRect.height
      ) {
        return;
      }
      probeHoverRaycast(e.clientX, e.clientY);
    };

    const onPointerUp = (e: PointerEvent) => {
      const wasClick = drag.active && drag.moved < 7;
      drag.active = false;
      lastCursorStyle = lastHoverOrbKey ? 'pointer' : 'grab';
      canvas.style.cursor = lastCursorStyle;
      if (!wasClick) return;
      dispatchClickRaycast(e.clientX, e.clientY);
    };

    const onPointerLeave = () => {
      drag.active = false;
      if (lastHoverOrbKey !== null) {
        lastHoverOrbKey = null;
        sceneHandle.applyHoveredOrb(null);
      }
    };

    // Rule 12 Strict Modifier-Only Wheel Zoom: bare wheel NEVER calls preventDefault()!
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) {
        e.preventDefault();
        cancelTourRef.current();
        sceneHandle.nudgeZoom(e.deltaY * 0.008);
      }
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    canvas.addEventListener('pointerleave', onPointerLeave);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('scroll', refreshCachedRect, { passive: true });

    const projectPoint2D = (
      worldPos: THREE.Vector3,
      yOffsetPx: number,
    ): { ok: boolean; x: number; y: number } => {
      projScratch.copy(worldPos).project(sceneHandle.camera);
      if (projScratch.z > 1 || projScratch.z < -1) {
        return { ok: false, x: 0, y: 0 };
      }
      const px = (projScratch.x * 0.5 + 0.5) * stageW;
      const py = (-projScratch.y * 0.5 + 0.5) * stageH + yOffsetPx;
      if (px < 36 || px > stageW - 36 || py < 24 || py > stageH - 36) {
        return { ok: false, x: px, y: py };
      }
      return { ok: true, x: px, y: py };
    };

    const applyPillPos = (
      el: HTMLDivElement | null,
      visible: boolean,
      px: number,
      py: number,
    ) => {
      if (!el) return;
      if (!visible || stageW < 620) {
        el.style.opacity = '0';
        return;
      }
      const halfW = Math.max(54, (el.offsetWidth || 112) * 0.5 + 8);
      const cx = Math.min(stageW - halfW, Math.max(halfW, px));
      const cy = Math.min(stageH - 46, Math.max(32, py));
      el.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0) translate(-50%, -50%)`;
      el.style.opacity = '1';
    };

    // Pre-allocated scratch buffers for Guided Tour & 2D callout placement (0 per-frame GC!)
    const tourPoseScratch = {
      azimuth: 0,
      polar: 0,
      radius: 16,
      lookAtX: 0,
      lookAtY: 0,
      lookAtZ: 0,
    };
    const placedPills = Array.from({ length: 8 }, () => ({ x: 0, y: 0 }));
    let lastTourWallMs = performance.now();
    let lastTourSeq = tourStateRef.current.transitionSeq;

    rt.start((dt, elapsedSec) => {
      const nowWallMs = performance.now();
      const prevTour = tourStateRef.current;
      if (prevTour.active) {
        const wallDtSec =
          prevTour.transitionSeq !== lastTourSeq
            ? dt
            : Math.min(0.25, Math.max(dt, (nowWallMs - lastTourWallMs) * 0.001));
        lastTourSeq = prevTour.transitionSeq;
        const step = advanceVaultTour(prevTour, wallDtSec, tourPoseScratch);
        tourStateRef.current = step.state;
        if (step.pose) {
          sceneHandle.setOrbitPose(step.pose);
        }
        if (step.enteredStopIndex !== null) {
          const stop = getVaultTourStop(step.enteredStopIndex);
          const syncedDir = selectActivityPhase(directorRef.current, stop.linkedPhaseId);
          directorRef.current = syncedDir;
          setDirectorState(syncedDir);
          setTourState(step.state);
          foleyRef.current?.playTourStopCue(step.enteredStopIndex);
          foleyRef.current?.playPhaseChord(stop.linkedPhaseId);
        }
      }
      lastTourWallMs = nowWallMs;

      const prevDir = directorRef.current;
      const nextDir = advanceDirectorState(prevDir, dt);
      directorRef.current = nextDir;
      if (nextDir.activePhaseId !== prevDir.activePhaseId) {
        setDirectorState(nextDir);
        foleyRef.current?.playPhaseChord(nextDir.activePhaseId);
      }
      sceneHandle.setActivityChoreography(nextDir.activePhaseId, nextDir.phaseElapsedSec);
      sceneHandle.updateFrame(dt, elapsedSec);

      const orbPositions = sceneHandle.getOrbWorldPositions();
      const modeNow = latestPayloadRef.current.stageMode;
      const showOrbs = modeNow !== 'horizon';
      let placedCount = 0;

      for (const id of ASSET_IDS) {
        const yOff = id === 'vn-bonds' && modeNow === 'surface' ? -16 : -22;
        const xNudge = id === 'vn-bonds' && modeNow === 'surface' ? -12 : 0;
        const pt = projectPoint2D(orbPositions[id], yOff);
        if (showOrbs && pt.ok) {
          const ox = pt.x + xNudge;
          let oy = pt.y;
          for (let i = 0; i < placedCount; i += 1) {
            const prev = placedPills[i];
            if (Math.abs(ox - prev.x) < 142 && Math.abs(oy - prev.y) < 36) {
              oy = oy >= prev.y ? prev.y + 36 : prev.y - 36;
            }
          }
          placedPills[placedCount].x = ox;
          placedPills[placedCount].y = oy;
          placedCount += 1;
          applyPillPos(orbPillRefs.current[id], true, ox, oy);
        } else {
          applyPillPos(orbPillRefs.current[id], false, 0, 0);
        }
      }

      const tangencyPt = projectPoint2D(sceneHandle.getTangencyWorldPosition(), -28);
      if (modeNow === 'surface' && tangencyPt.ok) {
        const tx = tangencyPt.x + 22;
        let ty = tangencyPt.y;
        for (let pass = 0; pass < 2; pass += 1) {
          for (let i = 0; i < placedCount; i += 1) {
            const op = placedPills[i];
            if (Math.abs(tx - op.x) < 154 && Math.abs(ty - op.y) < 40) {
              ty = Math.min(ty, op.y - 40);
            }
          }
        }
        placedPills[placedCount].x = tx;
        placedPills[placedCount].y = ty;
        placedCount += 1;
        applyPillPos(tangencyPillRef.current, true, tx, ty);
      } else {
        applyPillPos(tangencyPillRef.current, false, 0, 0);
      }

      const cursorPt = projectPoint2D(sceneHandle.getCursorWorldPosition(), -24);
      if (modeNow === 'surface' && cursorPt.ok) {
        const kx = cursorPt.x;
        let ky = cursorPt.y;
        for (let i = 0; i < placedCount; i += 1) {
          const op = placedPills[i];
          if (Math.abs(kx - op.x) < 146 && Math.abs(ky - op.y) < 38) {
            ky = ky <= op.y ? op.y - 38 : op.y + 38;
          }
        }
        placedPills[placedCount].x = kx;
        placedPills[placedCount].y = ky;
        placedCount += 1;
        applyPillPos(cursorPillRef.current, true, kx, ky);
      } else {
        applyPillPos(cursorPillRef.current, false, 0, 0);
      }

      const mcTerms = sceneHandle.getMcTerminalPositions();
      const showMcPills = modeNow === 'horizon';
      const p90 = projectPoint2D(mcTerms.p90, -16);
      const p50 = projectPoint2D(mcTerms.p50, 0);
      const p10 = projectPoint2D(mcTerms.p10, 16);
      const y90 = p90.y;
      const y50 = Math.max(p50.y, y90 + 32);
      const y10 = Math.max(p10.y, y50 + 32);
      applyPillPos(mcP90PillRef.current, showMcPills && p90.ok, p90.x, y90);
      applyPillPos(mcP50PillRef.current, showMcPills && p50.ok, p50.x, y50);
      applyPillPos(mcP10PillRef.current, showMcPills && p10.ok, p10.x, y10);
    });

    return () => {
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('wheel', onWheel);
      window.removeEventListener('scroll', refreshCachedRect);
      sceneHandle.disposePmrems();
      rt.dispose();
      runtimeRef.current = null;
      sceneHandleRef.current = null;
    };
  }, []);

  // Sync React state mutations -> 3D Scene (dirty-guarded shadow invalidation)
  useEffect(() => {
    const sh = sceneHandleRef.current;
    const rt = runtimeRef.current;
    if (!sh || !rt) return;
    const { shadowKey } = sh.syncState(sceneStatePayload);
    rt.invalidateShadows(shadowKey);
  }, [sceneStatePayload]);

  useEffect(() => {
    runtimeRef.current?.setPaused(isPaused);
    foleyRef.current?.setSuspended(isPaused);
  }, [isPaused]);

  useEffect(() => {
    const onControl = (event: Event) => {
      const detail = (event as CustomEvent<Wave9StageControlDetail>).detail;
      if (!detail) return;
      if (detail.action === 'toggle-pause') {
        setIsPaused((p) => !p);
      } else if (detail.action === 'reset-camera') {
        cancelTourRef.current();
        sceneHandleRef.current?.resetOrbit();
      }
    };
    window.addEventListener(WAVE9_STAGE_CONTROL_EVENT, onControl);
    return () => window.removeEventListener(WAVE9_STAGE_CONTROL_EVENT, onControl);
  }, []);

  const handleToggleSound = useCallback(() => {
    const foley = foleyRef.current;
    if (!foley) return;
    const nextEnabled = foley.toggle();
    setSoundEnabled(nextEnabled);
    if (nextEnabled) {
      foley.playPhaseChord(directorRef.current.activePhaseId);
    }
  }, []);

  const handleToggleTour = useCallback(() => {
    const cur = tourStateRef.current;
    if (cur.active) {
      cancelTourGracefully();
      return;
    }
    const pose = sceneHandleRef.current?.getOrbitPose() ?? VAULT_TOUR_STOPS[3].pose;
    const started = startVaultTour(pose, 0, cur.transitionSeq);
    tourStateRef.current = started;
    setTourState(started);
    setIsPaused(false);
    const stop = getVaultTourStop(0);
    const syncedDir = selectActivityPhase(directorRef.current, stop.linkedPhaseId);
    directorRef.current = syncedDir;
    setDirectorState(syncedDir);
    sceneHandleRef.current?.setActivityChoreography(stop.linkedPhaseId, 0);
    foleyRef.current?.playTourStopCue(0);
  }, [cancelTourGracefully]);

  const handleJumpTourStop = useCallback((stopIndex: number) => {
    const pose = sceneHandleRef.current?.getOrbitPose() ?? VAULT_TOUR_STOPS[3].pose;
    const nextTour = jumpToTourStop(tourStateRef.current, pose, stopIndex);
    tourStateRef.current = nextTour;
    setTourState(nextTour);
    setIsPaused(false);
    const stop = getVaultTourStop(stopIndex);
    const syncedDir = selectActivityPhase(directorRef.current, stop.linkedPhaseId);
    directorRef.current = syncedDir;
    setDirectorState(syncedDir);
    sceneHandleRef.current?.setActivityChoreography(stop.linkedPhaseId, 0);
    if (stop.linkedPhaseId === 'rebalance') {
      setRebalanceFlared(true);
      sceneHandleRef.current?.triggerRebalancePulse();
    }
    foleyRef.current?.playTourStopCue(stopIndex);
    foleyRef.current?.playPhaseChord(stop.linkedPhaseId);
  }, []);

  const handleRiskDialSlide = (dial: number) => {
    setRiskDialPct(dial);
    foleyRef.current?.playRebalanceTick('subtle');
    startTransition(() => {
      const targetReturnDec = (5.4 + (dial / 100) * 9.8) / 100;
      const solved = solveFistaConstrainedSimplex({
        targetReturnDecimal: targetReturnDec,
        maxCashWeight: maxCashCapPct / 100,
      });
      const raw: WeightMap = {
        'equity-etf': Math.round(solved.weights['equity-etf'] * 100),
        'tech-ai': Math.round(solved.weights['tech-ai'] * 100),
        'vn-bonds': Math.round(solved.weights['vn-bonds'] * 100),
        'gold-commodities': Math.round(solved.weights['gold-commodities'] * 100),
        'cash-reserve': Math.round(solved.weights['cash-reserve'] * 100),
      };
      const next =
        pinnedAssetId !== null
          ? capCashAndNormalize(raw, maxCashCapPct, pinnedAssetId, targetWeights[pinnedAssetId])
          : capCashAndNormalize(raw, maxCashCapPct);
      onChangeWeights(next);
    });
  };

  const handleCashCapSlide = (capPct: number) => {
    foleyRef.current?.playRebalanceTick('subtle');
    startTransition(() => {
      onChangeMaxCashCapPct(capPct);
      if (targetWeights['cash-reserve'] > capPct) {
        onChangeWeights(normalizeWeights(targetWeights, 'cash-reserve', capPct));
      }
    });
  };

  const handleActiveSleeveTilt = (weightPct: number) => {
    foleyRef.current?.playRebalanceTick('subtle');
    startTransition(() => {
      const effectiveWeight =
        selectedAssetId === 'cash-reserve' ? Math.min(maxCashCapPct, weightPct) : weightPct;
      const next = capCashAndNormalize(targetWeights, maxCashCapPct, selectedAssetId, effectiveWeight);
      onChangeWeights(next);
    });
  };

  const handlePresetClick = (spec: (typeof MACRO_PRESET_SPECS)[number]) => {
    foleyRef.current?.playRebalanceTick('crisp');
    startTransition(() => {
      onChangeMacroPreset(spec.id);
      const next =
        pinnedAssetId !== null
          ? capCashAndNormalize(spec.weights, maxCashCapPct, pinnedAssetId, targetWeights[pinnedAssetId])
          : capCashAndNormalize(spec.weights, maxCashCapPct);
      onChangeWeights(next, isVi ? spec.vi : spec.en);
    });
  };

  const handleSelectActivityPhase = useCallback((phaseId: WealthActivityPhaseId) => {
    const next = selectActivityPhase(directorRef.current, phaseId);
    directorRef.current = next;
    setDirectorState(next);
    sceneHandleRef.current?.setActivityChoreography(next.activePhaseId, 0);
    if (phaseId === 'rebalance') {
      setRebalanceFlared(true);
      sceneHandleRef.current?.triggerRebalancePulse();
    }
    foleyRef.current?.playPhaseChord(phaseId);
  }, []);

  const handleToggleAutoCycle = useCallback(() => {
    const next = toggleAutoCycle(directorRef.current);
    directorRef.current = next;
    setDirectorState(next);
  }, []);

  const handleTriggerRebalance = () => {
    setRebalanceFlared(true);
    const next = selectActivityPhase(directorRef.current, 'rebalance');
    directorRef.current = next;
    setDirectorState(next);
    sceneHandleRef.current?.setActivityChoreography('rebalance', 0);
    sceneHandleRef.current?.triggerRebalancePulse();
    foleyRef.current?.playPhaseChord('rebalance');
    onGenerateRebalanceOrders();
  };

  const activePhaseSpec = getWealthActivityPhaseSpec(directorState.activePhaseId);
  const activeTourStop = getVaultTourStop(tourState.stopIndex);

  const handleJumpWorkbenchClick = () => {
    setRebalanceFlared(true);
    sceneHandleRef.current?.triggerRebalancePulse();
    if (stageMode === 'cutaway') {
      onChangeStageMode('horizon');
    }
    onJumpDeepWorkbench();
  };

  const selectedOrbDesc =
    HERO_ORB_DESCRIPTORS.find((d) => d.id === selectedAssetId) ?? HERO_ORB_DESCRIPTORS[0];

  const modeBadgeLabel =
    stageMode === 'cutaway'
      ? isVi
        ? 'CHẾ ĐỘ: MẶT CẮT & SỤT GIẢM'
        : 'MODE: CUTAWAY DRAWDOWN'
      : stageMode === 'horizon'
        ? isVi
          ? 'CHẾ ĐỘ: CHÂN TRỜI GBM 200 ĐƯỜNG'
          : 'MODE: 200-PATH GBM HORIZON'
        : isVi
          ? 'CHẾ ĐỘ: MẶT BIÊN MARKOWITZ 88x88'
          : 'MODE: EFFICIENT SURFACE 88x88';

  const lightingBadgeLabel =
    lightingPreset === 'night'
      ? isVi
        ? 'ÁNH SÁNG: ĐÊM OBSIDIAN IBL'
        : 'IBL: OBSIDIAN NIGHT VAULT'
      : isVi
        ? 'ÁNH SÁNG: NGÀY ZÜRICH IBL'
        : 'IBL: ZURICH DAYLIGHT ATELIER';

  return (
    <section
      id="top"
      data-testid="frontier-3d-hero"
      className="vault-grid-bg border-b border-[var(--zw-border)]"
    >
      <div
        id="frontier-3d-stage"
        className="mx-auto max-w-[1440px] px-3 pb-3.5 pt-2.5 sm:px-4"
      >
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_372px]">
          {/* LEFT >=70% WIDTH: AAA ZURICH BAHNHOFSTRASSE 3D HERO STAGE (>=600px Canvas Height) */}
          <div className="zw-card flex min-w-0 flex-col overflow-hidden rounded-2xl border border-[var(--zw-border-strong)]">
            {/* Compact Stage Control & Telemetry Bar */}
            <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-[var(--zw-border)] bg-[var(--zw-surface)] px-3 py-2">
              <div
                role="group"
                aria-label="3D Stage Modes"
                className="flex flex-wrap items-center gap-1"
              >
                {(
                  [
                    { id: 'surface' as const, en: 'Efficient Surface', vi: 'Mặt Biên Hiệu Quả' },
                    { id: 'horizon' as const, en: 'Monte Carlo Horizon', vi: 'Chân Trời GBM' },
                    { id: 'cutaway' as const, en: 'Cutaway Drawdown', vi: 'Mặt Cắt Sụt Giảm' },
                  ] as const
                ).map((m) => {
                  const active = stageMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      data-testid={`stage-mode-${m.id}`}
                      aria-pressed={active}
                      onClick={() => {
                        cancelTourGracefully();
                        onChangeStageMode(m.id);
                      }}
                      className={`font-mono-tabular cursor-pointer whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                        active
                          ? m.id === 'cutaway'
                            ? 'bg-[#B4233C] text-white'
                            : 'bg-[var(--zw-forest)] text-[var(--zw-forest-ink)]'
                          : 'border border-[var(--zw-border)] bg-[var(--zw-bg)] text-[var(--zw-ink-muted)] hover:border-[var(--zw-gold)] hover:text-[var(--zw-ink)]'
                      }`}
                    >
                      {isVi ? m.vi : m.en}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {/* Wave 19F: 4-Stop Guided Cinematic Camera Tour Pill */}
                <button
                  type="button"
                  data-testid="stage-tour-toggle"
                  aria-pressed={tourState.active}
                  onClick={handleToggleTour}
                  className={`font-mono-tabular inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                    tourState.active
                      ? 'border-[#C8A253] bg-[var(--zw-forest)] text-[var(--zw-forest-ink)]'
                      : 'border-[var(--zw-border-strong)] bg-[var(--zw-bg)] text-[var(--zw-ink)] hover:border-[var(--zw-gold)] hover:text-[var(--zw-gold)]'
                  }`}
                >
                  <CompassTourIcon
                    className={`h-3.5 w-3.5 shrink-0 ${
                      tourState.active ? 'text-[#E5C886]' : 'text-[var(--zw-gold)]'
                    }`}
                  />
                  <span>
                    {tourState.active
                      ? `Tour ${activeTourStop.index + 1}/${VAULT_TOUR_STOPS.length}`
                      : isVi
                        ? 'Tour 3D'
                        : 'Tour'}
                  </span>
                </button>

                {/* Wave 19F: Opt-In Procedural Web Audio Swiss Vault Foley Pill (Muted by Default) */}
                <button
                  type="button"
                  data-testid="stage-sound-toggle"
                  aria-pressed={soundEnabled}
                  onClick={handleToggleSound}
                  className={`font-mono-tabular inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                    soundEnabled
                      ? 'border-[#C8A253] bg-[var(--zw-gold-soft)] text-[var(--zw-ink)]'
                      : 'border-[var(--zw-border-strong)] bg-[var(--zw-bg)] text-[var(--zw-ink-muted)] hover:border-[var(--zw-gold)] hover:text-[var(--zw-ink)]'
                  }`}
                >
                  {soundEnabled ? (
                    <VolumeOnIcon className="h-3.5 w-3.5 shrink-0 text-[var(--zw-forest)] dark:text-[var(--zw-gold)]" />
                  ) : (
                    <VolumeOffIcon className="h-3.5 w-3.5 shrink-0 text-[var(--zw-ink-muted)]" />
                  )}
                  <span>
                    {soundEnabled
                      ? isVi
                        ? 'Âm Thanh: BẬT'
                        : 'Sound: ON'
                      : isVi
                        ? 'Âm Thanh: TẮT'
                        : 'Sound: OFF'}
                  </span>
                </button>

                {/* Auto-Discovery altLighting Target: Obsidian Night <-> Zurich Daylight */}
                <button
                  type="button"
                  data-testid="stage-lighting-toggle"
                  onClick={onThemeToggle}
                  className="font-mono-tabular inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--zw-border-strong)] bg-[var(--zw-bg)] px-2.5 py-1 text-[11px] font-bold text-[var(--zw-ink)] transition-colors hover:border-[var(--zw-gold)] hover:text-[var(--zw-gold)]"
                >
                  {lightingPreset === 'night' ? (
                    <SunIcon className="h-3.5 w-3.5 shrink-0 text-[var(--zw-gold)]" />
                  ) : (
                    <MoonIcon className="h-3.5 w-3.5 shrink-0 text-[var(--zw-forest)]" />
                  )}
                  <span>
                    {lightingPreset === 'night'
                      ? isVi
                        ? 'Ngày Zürich'
                        : 'Zurich Daylight'
                      : isVi
                        ? 'Đêm Obsidian'
                        : 'Obsidian Night'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsPaused((p) => !p)}
                  aria-pressed={isPaused}
                  data-testid="frontier-3d-pause-toggle"
                  className="font-mono-tabular cursor-pointer whitespace-nowrap rounded-lg border border-[var(--zw-border)] bg-[var(--zw-bg)] px-2 py-1 text-[10.5px] font-bold text-[var(--zw-ink-muted)] hover:text-[var(--zw-ink)]"
                >
                  {isPaused ? (isVi ? 'Chạy' : 'Play') : isVi ? 'Dừng' : 'Pause'}
                </button>

                {/* Single Unified Rule 14 FPS Telemetry Pill */}
                <span
                  data-testid="fps-telemetry-pill"
                  className="font-mono-tabular inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--zw-border-strong)] bg-[var(--zw-surface-elevated)] px-2.5 py-1 text-[10.5px] font-bold text-[var(--zw-ink)]"
                >
                  <span
                    className="h-1.5 w-1.5 shrink-0 rounded-full"
                    style={{ backgroundColor: isPaused ? '#C8A253' : '#0F5132' }}
                  />
                  <span ref={fpsSpanRef}>WARMUP | SW</span>
                </span>
              </div>
            </div>

            {/* Primary 3D WebGL2 Canvas Viewport (>=600px height on Desktop, >=70% viewport width) */}
            <div className="relative h-[340px] w-full overflow-hidden bg-[#F6F4EE] sm:h-[460px] lg:h-[600px] dark:bg-[#080D0C]">
              <div ref={stageMountRef} className="h-full w-full" />

              {webglUnavailable && (
                <div className="absolute inset-0 flex items-center justify-center p-6 text-center">
                  <div className="max-w-md rounded-xl border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] p-4">
                    <p className="font-editorial text-lg font-semibold text-[var(--zw-ink)]">
                      WebGL2 Context Unavailable
                    </p>
                  </div>
                </div>
              )}

              {/* Dynamic 3D Projected Callout Pills (Rule 7 dynamic subtitles, Rule 11 zero) */}
              <div className="pointer-events-none absolute inset-0 overflow-hidden">
                {HERO_ORB_DESCRIPTORS.map((orb) => {
                  const wPct = targetWeights[orb.id] ?? 0;
                  const active = selectedAssetId === orb.id;
                  const pinned = pinnedAssetId === orb.id;
                  return (
                    <div
                      key={orb.id}
                      ref={(el) => {
                        orbPillRefs.current[orb.id] = el;
                      }}
                      style={{ opacity: 0 }}
                      className={`absolute left-0 top-0 whitespace-nowrap rounded-full border px-2 py-0.5 font-mono-tabular text-[10px] font-semibold shadow-xs ${
                        active
                          ? 'border-[#C8A253] bg-[#0F5132] text-[#F6F4EE]'
                          : 'border-[#D2CBB9] bg-[#FCFBF8]/94 text-[#141918] dark:border-[#2C4039] dark:bg-[#0D1513]/94 dark:text-[#F5F2EA]'
                      }`}
                    >
                      <span>{isVi ? orb.labelVi : orb.labelEn}</span>
                      <span className="ml-1.5 font-bold text-[#A67C2E] dark:text-[#D4AE5E]">
                        {`${wPct}%${pinned ? (isVi ? ' [GHIM]' : ' [PIN]') : ''}`}
                      </span>
                    </div>
                  );
                })}

                <div
                  ref={tangencyPillRef}
                  style={{ opacity: 0 }}
                  className="absolute left-0 top-0 whitespace-nowrap rounded-full border border-[#C8A253] bg-[#0F5132]/96 px-2.5 py-0.5 font-mono-tabular text-[9.5px] font-bold text-[#F6F4EE] shadow-xs"
                >
                  {isVi
                    ? `TIẾP TUYẾN FISTA · SR ${fistaTangency.sharpeRatio.toFixed(2)}`
                    : `FISTA TANGENCY · SR ${fistaTangency.sharpeRatio.toFixed(2)}`}
                </div>

                <div
                  ref={cursorPillRef}
                  style={{ opacity: 0 }}
                  className="absolute left-0 top-0 whitespace-nowrap rounded-full border border-[#108558] bg-[#FCFBF8]/95 px-2 py-0.5 font-mono-tabular text-[9.5px] font-bold text-[#0F5132] shadow-xs dark:border-[#34D399]/75 dark:bg-[#0D1513]/95 dark:text-[#34D399]"
                >
                  {isVi
                    ? `DANH MỤC · SR ${portfolioMetrics.sharpeRatio.toFixed(2)}`
                    : `PORTFOLIO · SR ${portfolioMetrics.sharpeRatio.toFixed(2)}`}
                </div>

                <div
                  ref={mcP90PillRef}
                  style={{ opacity: 0 }}
                  className="absolute left-0 top-0 whitespace-nowrap rounded-full border border-[#108558] bg-[#FCFBF8]/95 px-2 py-0.5 font-mono-tabular text-[10px] font-bold text-[#0F5132] dark:bg-[#0D1513]/95 dark:text-[#34D399]"
                >
                  {`${isVi ? '20N P90' : '20Y P90'} ${formatCompactCurrency(simulation.finalPoint.p90Real, currency, locale)}`}
                </div>
                <div
                  ref={mcP50PillRef}
                  style={{ opacity: 0 }}
                  className="absolute left-0 top-0 whitespace-nowrap rounded-full border border-[#C8A253] bg-[#0F5132]/95 px-2 py-0.5 font-mono-tabular text-[10px] font-bold text-[#F6F4EE]"
                >
                  {`${isVi ? '20N P50' : '20Y P50'} ${formatCompactCurrency(simulation.finalPoint.p50Real, currency, locale)}`}
                </div>
                <div
                  ref={mcP10PillRef}
                  style={{ opacity: 0 }}
                  className="absolute left-0 top-0 whitespace-nowrap rounded-full border border-[#B87333] bg-[#FCFBF8]/95 px-2 py-0.5 font-mono-tabular text-[10px] font-bold text-[#9A5B22] dark:bg-[#0D1513]/95 dark:text-[#E5B869]"
                >
                  {`${isVi ? '20N P10' : '20Y P10'} ${formatCompactCurrency(simulation.finalPoint.p10Real, currency, locale)}`}
                </div>
              </div>

              {/* Bottom-Right Live Status Pill + Active Guided Tour Viewpoint Controls (Solid Opaque Surface) */}
              <div className="absolute bottom-3 right-3 hidden flex-col items-end gap-1.5 sm:flex">
                {tourState.active && (
                  <div
                    data-testid="tour-active-banner"
                    className="inline-flex w-fit items-center gap-2 rounded-xl border border-[#C8A253] bg-[#FCFBF8]/96 px-2.5 py-1.5 font-mono-tabular text-[10px] font-bold text-[#141A18] shadow-xs dark:border-[#C8A253]/80 dark:bg-[#0D1513]/96 dark:text-[#F5F2EA]"
                  >
                    <CompassTourIcon className="h-3.5 w-3.5 shrink-0 text-[var(--zw-gold)]" />
                    <span className="whitespace-nowrap">
                      {isVi ? activeTourStop.titleVi : activeTourStop.titleEn}
                    </span>
                    <div
                      role="group"
                      aria-label={isVi ? 'Chọn điểm dừng Tour 3D' : 'Select Guided Tour Stop'}
                      className="inline-flex items-center gap-0.5 pl-1"
                    >
                      {VAULT_TOUR_STOPS.map((stop) => {
                        const isCur = stop.index === activeTourStop.index;
                        return (
                          <button
                            key={stop.id}
                            type="button"
                            data-testid={`tour-stop-${stop.index}`}
                            aria-label={isVi ? stop.titleVi : stop.titleEn}
                            aria-pressed={isCur}
                            onClick={() => handleJumpTourStop(stop.index)}
                            className={`h-5 cursor-pointer rounded px-1.5 text-[9.5px] font-bold transition-colors ${
                              isCur
                                ? 'bg-[#0F5132] text-[#F6F4EE]'
                                : 'bg-[var(--zw-surface-elevated)] text-[var(--zw-ink-muted)] hover:text-[var(--zw-ink)]'
                            }`}
                          >
                            {stop.code}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div
                  data-testid="hero-hud-status-pill"
                  className="pointer-events-none inline-flex w-fit items-center gap-2 rounded-full border border-[#C8A253]/70 bg-[#FCFBF8]/94 px-3 py-1 font-mono-tabular text-[10px] font-bold tracking-wider text-[#0F5132] shadow-xs dark:border-[#C8A253]/60 dark:bg-[#0D1513]/94 dark:text-[#E5C886]"
                >
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: activePhaseSpec.accentHex }}
                  />
                  <span>{`${isVi ? activePhaseSpec.badgeVi : activePhaseSpec.badgeEn} · ${lightingBadgeLabel}`}</span>
                  <span className="hidden 2xl:inline">{`· ${modeBadgeLabel}`}</span>
                </div>
              </div>

              {/* Bottom-Left Explicit Camera Zoom (+ / - / Reset) & Ctrl+Wheel Hint (Rule 12 + Rule 14 clear) */}
              <div className="absolute bottom-3 left-3 flex items-center gap-1.5">
                <div className="inline-flex items-center rounded-lg border border-[var(--zw-border-strong)] bg-[#FCFBF8]/94 p-0.5 shadow-xs dark:bg-[#0D1513]/94">
                  <button
                    type="button"
                    data-testid="zoom-in-3d"
                    aria-label={isVi ? 'Phóng to camera 3D' : 'Zoom in 3D camera'}
                    onClick={() => {
                      cancelTourGracefully();
                      sceneHandleRef.current?.nudgeZoom(-1.2);
                    }}
                    className="font-mono-tabular h-6 w-6 cursor-pointer rounded text-xs font-bold text-[var(--zw-ink)] hover:bg-[var(--zw-gold-soft)]"
                  >
                    +
                  </button>
                  <button
                    type="button"
                    data-testid="zoom-out-3d"
                    aria-label={isVi ? 'Thu nhỏ camera 3D' : 'Zoom out 3D camera'}
                    onClick={() => {
                      cancelTourGracefully();
                      sceneHandleRef.current?.nudgeZoom(1.2);
                    }}
                    className="font-mono-tabular h-6 w-6 cursor-pointer rounded text-xs font-bold text-[var(--zw-ink)] hover:bg-[var(--zw-gold-soft)]"
                  >
                    -
                  </button>
                  <button
                    type="button"
                    data-testid="reset-3d-camera"
                    onClick={() => {
                      cancelTourGracefully();
                      sceneHandleRef.current?.resetOrbit();
                    }}
                    className="font-mono-tabular inline-flex h-6 cursor-pointer items-center gap-1 rounded px-2 text-[10px] font-bold text-[var(--zw-ink)] hover:bg-[var(--zw-gold-soft)]"
                  >
                    <RefreshIcon className="h-3 w-3" />
                    <span>{isVi ? 'Góc Chuẩn' : 'Reset'}</span>
                  </button>
                </div>

                <span className="font-mono-tabular hidden whitespace-nowrap rounded-lg border border-[var(--zw-border)] bg-[#FCFBF8]/92 px-2 py-1 text-[9.5px] font-semibold text-[var(--zw-ink-muted)] xl:inline-block dark:bg-[#0D1513]/92">
                  {isVi
                    ? 'Nhấp khối cầu 3D để ghim tỷ trọng · Ctrl+Lăn chuột để thu phóng'
                    : 'Click 3D Orb to pin sleeve · Drag to orbit · Ctrl+Wheel zoom'}
                </span>
              </div>
            </div>

            {/* Private Wealth Living Advisory Director Bar (4 Interactive Phases + Auto-Cycle, Zero Emojis) */}
            <div
              data-testid="living-advisory-bar"
              className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--zw-border)] bg-[var(--zw-surface-elevated)] px-3 py-2"
            >
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: activePhaseSpec.accentHex }}
                />
                <span className="font-mono-tabular whitespace-nowrap text-[10px] font-bold tracking-[0.12em] text-[var(--zw-gold)]">
                  {isVi ? 'TƯ VẤN TRỰC QUAN' : 'LIVING ADVISORY'}
                </span>
                <span className="hidden truncate text-[11px] font-medium text-[var(--zw-ink-muted)] xl:inline">
                  {isVi ? activePhaseSpec.summaryVi : activePhaseSpec.summaryEn}
                </span>
              </div>

              <div
                role="group"
                aria-label={isVi ? 'Kịch bản hoạt động cố vấn 3D' : 'Living Advisory Choreography Phases'}
                className="flex flex-wrap items-center gap-1"
              >
                {WEALTH_ACTIVITY_PHASES.map((phase) => {
                  const active = directorState.activePhaseId === phase.id;
                  const activeStyle =
                    phase.id === 'stress-test'
                      ? 'border-[#B45309] bg-[#B45309] text-white'
                      : phase.id === 'rebalance'
                        ? 'border-[#C8A253] bg-[#142542] text-[#F6E2A2]'
                        : 'border-[#C8A253] bg-[var(--zw-forest)] text-[var(--zw-forest-ink)]';
                  return (
                    <button
                      key={phase.id}
                      type="button"
                      data-testid={`activity-phase-${phase.id}`}
                      aria-pressed={active}
                      onClick={() => handleSelectActivityPhase(phase.id)}
                      className={`font-mono-tabular inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1 text-[10.5px] font-bold transition-colors ${
                        active
                          ? activeStyle
                          : 'border-[var(--zw-border-strong)] bg-[var(--zw-surface)] text-[var(--zw-ink)] hover:border-[var(--zw-gold)] hover:text-[var(--zw-gold)]'
                      }`}
                    >
                      <span aria-hidden="true" className="text-[9.5px] opacity-75">
                        {phase.stepCode}
                      </span>
                      <span>{isVi ? phase.labelVi : phase.labelEn}</span>
                    </button>
                  );
                })}

                <button
                  type="button"
                  data-testid="activity-autocycle-toggle"
                  aria-pressed={directorState.autoCycle}
                  onClick={handleToggleAutoCycle}
                  className={`font-mono-tabular inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border px-2 py-1 text-[10px] font-bold transition-colors ${
                    directorState.autoCycle
                      ? 'border-[#C8A253] bg-[var(--zw-gold-soft)] text-[var(--zw-ink)]'
                      : 'border-[var(--zw-border)] bg-[var(--zw-bg)] text-[var(--zw-ink-muted)] hover:border-[var(--zw-gold)] hover:text-[var(--zw-ink)]'
                  }`}
                >
                  <span
                    className="h-1.5 w-1.5 shrink-0 rounded-full"
                    style={{
                      backgroundColor: directorState.autoCycle ? '#108558' : '#8A9490',
                    }}
                  />
                  <span>{isVi ? 'Tự Động' : 'Auto'}</span>
                </button>
              </div>
            </div>

            {/* Bottom 5 Faceted Asset-Class Orb Selector Strip (Zero Ellipsis, Mobile-Safe) */}
            <div className="grid grid-cols-2 gap-1.5 border-t border-[var(--zw-border)] bg-[var(--zw-surface)] p-2.5 sm:grid-cols-5">
              {HERO_ORB_DESCRIPTORS.map((orb) => {
                const wPct = targetWeights[orb.id] ?? 0;
                const focused = selectedAssetId === orb.id;
                const pinned = pinnedAssetId === orb.id;
                const deltaVnd = rebalanceDeltaMap[orb.id] ?? 0;
                return (
                  <button
                    key={orb.id}
                    type="button"
                    data-testid={`orb-chip-${orb.id}`}
                    onClick={() => handleOrbSelectOrPin(orb.id, false)}
                    className={`cursor-pointer rounded-xl border px-2.5 py-1.5 text-left transition-colors ${
                      focused
                        ? 'border-[#C8A253] bg-[var(--zw-forest-soft)]'
                        : 'border-[var(--zw-border)] bg-[var(--zw-bg)] hover:border-[var(--zw-gold)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--zw-ink)]">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: orb.colorHex }}
                        />
                        <span>{isVi ? orb.labelVi : orb.labelEn}</span>
                      </span>
                      <span className="font-mono-tabular text-[11px] font-bold text-[var(--zw-forest)] dark:text-[var(--zw-gold)]">
                        {`${wPct}%`}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-1 font-mono-tabular text-[9.5px] text-[var(--zw-ink-muted)]">
                      <span>{orb.ticker}</span>
                      {pinned ? (
                        <span className="font-bold text-[#A67C2E] dark:text-[#D4AE5E]">
                          {isVi ? 'ĐÃ GHIM' : 'PINNED'}
                        </span>
                      ) : rebalanceFlared && deltaVnd !== 0 ? (
                        <span
                          className={`font-bold ${
                            deltaVnd > 0 ? 'text-[var(--zw-emerald)]' : 'text-[var(--zw-crimson)]'
                          }`}
                        >
                          {deltaVnd > 0 ? (isVi ? 'MUA' : 'BUY') : isVi ? 'BÁN' : 'SELL'}
                        </span>
                      ) : (
                        <span>{`σ ${orb.baseVolPct}%`}</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* RIGHT 372px DRAWER: ZURICH PRIVATE BANK MANDATE, FISTA SIMPLEX & REPLAY CODEC */}
          <aside
            aria-label={isVi ? 'Bảng điều khiển danh mục Zürich' : 'Zurich Private Mandate Controls'}
            className="zw-card flex min-w-0 flex-col justify-between gap-3 rounded-2xl border border-[var(--zw-border-strong)] p-3.5"
          >
            <div className="space-y-3">
              {/* Mandate Header */}
              <div className="flex items-start justify-between gap-2 border-b border-[var(--zw-border)] pb-2.5">
                <div>
                  <div className="font-mono-tabular flex items-center gap-1.5 text-[10px] font-bold tracking-[0.12em] text-[var(--zw-gold)]">
                    <LandmarkIcon className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {isVi ? 'BÀN TƯ VẤN ZÜRICH BAHNHOFSTRASSE' : 'ZÜRICH BAHNHOFSTRASSE DESK'}
                    </span>
                  </div>
                  <h1 className="font-editorial mt-0.5 text-[22px] leading-tight font-bold text-[var(--zw-ink)]">
                    {isVi
                      ? 'Đường Biên Markowitz 3D & Tối Ưu FISTA'
                      : '3D Markowitz Relief & FISTA Desk'}
                  </h1>
                </div>
                <span className="font-mono-tabular shrink-0 rounded-md border border-[#C8A253]/50 bg-[var(--zw-gold-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--zw-gold)]">
                  {`SR ${portfolioMetrics.sharpeRatio.toFixed(2)}`}
                </span>
              </div>

              {/* 4 Live Quantitative KPIs */}
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-xl border border-[var(--zw-border)] bg-[var(--zw-bg)] px-2.5 py-2">
                  <div className="font-mono-tabular text-[9.5px] font-semibold text-[var(--zw-ink-muted)]">
                    {isVi ? 'LỢI NHUẬN μ / RỦI RO σ' : 'RETURN μ / VOL σ'}
                  </div>
                  <div
                    data-testid="hud-return-risk"
                    className="font-mono-tabular mt-0.5 text-sm font-bold text-[var(--zw-ink)]"
                  >
                    {`${portfolioMetrics.expectedReturnPct.toFixed(1)}% / ${portfolioMetrics.volatilityPct.toFixed(1)}%`}
                  </div>
                </div>

                <div className="rounded-xl border border-[var(--zw-border)] bg-[var(--zw-bg)] px-2.5 py-2">
                  <div className="font-mono-tabular text-[9.5px] font-semibold text-[var(--zw-ink-muted)]">
                    {isVi ? 'SHARPE / ĐỈNH FISTA' : 'SHARPE / FISTA MAX'}
                  </div>
                  <div
                    data-testid="hud-sharpe"
                    className="font-mono-tabular mt-0.5 text-sm font-bold text-[var(--zw-forest)] dark:text-[var(--zw-emerald)]"
                  >
                    {`${portfolioMetrics.sharpeRatio.toFixed(2)} / ${frontier.maxSharpe.sharpeRatio.toFixed(2)}`}
                  </div>
                </div>

                <div className="rounded-xl border border-[var(--zw-border)] bg-[var(--zw-bg)] px-2.5 py-2">
                  <div className="font-mono-tabular text-[9.5px] font-semibold text-[var(--zw-ink-muted)]">
                    {isVi ? 'TRUNG VỊ 20 NĂM (P50)' : '20Y GBM MEDIAN (P50)'}
                  </div>
                  <div className="font-mono-tabular mt-0.5 text-sm font-bold text-[var(--zw-ink)]">
                    {formatCompactCurrency(simulation.finalPoint.p50Real, currency, locale)}
                  </div>
                </div>

                <div className="rounded-xl border border-[var(--zw-border)] bg-[var(--zw-bg)] px-2.5 py-2">
                  <div className="font-mono-tabular text-[9.5px] font-semibold text-[var(--zw-ink-muted)]">
                    {isVi ? 'MỤC TIÊU FIRE THỰC' : 'REAL FIRE CORPUS'}
                  </div>
                  <div className="font-mono-tabular mt-0.5 text-sm font-bold text-[var(--zw-gold)]">
                    {formatCompactCurrency(realFire.fireInflationAdjustedVnd, currency, locale)}
                  </div>
                </div>
              </div>

              {/* 4 Macro / Strategy Regime Presets */}
              <div>
                <div className="font-mono-tabular mb-1.5 flex items-center justify-between text-[10px] font-bold text-[var(--zw-ink-muted)]">
                  <span>{isVi ? 'CHẾ ĐỘ KHẨU VỊ & VĨ MÔ' : 'MANDATE & SHOCK PRESETS'}</span>
                  <span>{`Σw = 100%`}</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {MACRO_PRESET_SPECS.map((p) => {
                    const active = macroPreset === p.id;
                    const isShock = p.id === 'rate-shock-2022';
                    return (
                      <button
                        key={p.id}
                        type="button"
                        data-testid={`preset-${p.id}`}
                        onClick={() => handlePresetClick(p)}
                        className={`font-mono-tabular cursor-pointer whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                          active
                            ? isShock
                              ? 'border-[#B4233C] bg-[#B4233C] text-white'
                              : 'border-[var(--zw-forest)] bg-[var(--zw-forest)] text-[var(--zw-forest-ink)]'
                            : 'border-[var(--zw-border-strong)] bg-[var(--zw-bg)] text-[var(--zw-ink)] hover:border-[var(--zw-gold)]'
                        }`}
                      >
                        {isVi ? p.vi : p.en}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Direct FISTA Simplex Controls: Risk Tolerance + Max Cash Cap <= 15% + Selected Orb Tilt */}
              <div className="space-y-2.5 rounded-xl border border-[var(--zw-border)] bg-[var(--zw-bg)] p-2.5">
                <div>
                  <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-[var(--zw-ink)]">
                    <span>{isVi ? 'Khẩu Vị Rủi Ro FISTA' : 'FISTA Risk Tolerance'}</span>
                    <span className="font-mono-tabular font-bold text-[var(--zw-forest)] dark:text-[var(--zw-gold)]">
                      {`${riskDialPct}%`}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={2}
                    value={riskDialPct}
                    aria-label={isVi ? 'Khẩu Vị Rủi Ro FISTA' : 'FISTA Risk Tolerance'}
                    data-testid="slider-fista-risk"
                    onChange={(e) => handleRiskDialSlide(Number(e.target.value))}
                    className="zw-slider bg-[var(--zw-border-strong)]"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-[var(--zw-ink)]">
                    <span>{isVi ? 'Trần Tiền Mặt IPS (<=15%)' : 'IPS Max Cash Cap (<=15%)'}</span>
                    <span className="font-mono-tabular font-bold text-[var(--zw-gold)]">
                      {`w_cash <= ${maxCashCapPct}%`}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={2}
                    max={15}
                    step={1}
                    value={maxCashCapPct}
                    aria-label={isVi ? 'Trần Tiền Mặt Tối Đa' : 'Max Cash Cap'}
                    data-testid="slider-max-cash-cap"
                    onChange={(e) => handleCashCapSlide(Number(e.target.value))}
                    className="zw-slider bg-[var(--zw-border-strong)]"
                  />
                </div>

                <div className="border-t border-[var(--zw-border)] pt-2">
                  <div className="mb-1 flex items-center justify-between gap-1 text-[11px] font-semibold text-[var(--zw-ink)]">
                    <span>
                      {isVi ? selectedOrbDesc.labelVi : selectedOrbDesc.labelEn}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setPinnedAssetId((prev) =>
                            prev === selectedAssetId ? null : selectedAssetId,
                          )
                        }
                        className={`font-mono-tabular cursor-pointer rounded border px-1.5 py-0.5 text-[9.5px] font-bold ${
                          pinnedAssetId === selectedAssetId
                            ? 'border-[#C8A253] bg-[#0F5132] text-white'
                            : 'border-[var(--zw-border-strong)] bg-[var(--zw-surface)] text-[var(--zw-ink-muted)]'
                        }`}
                      >
                        {pinnedAssetId === selectedAssetId
                          ? isVi
                            ? 'ĐÃ GHIM'
                            : 'PINNED'
                          : isVi
                            ? 'GHIM'
                            : 'PIN'}
                      </button>
                      <span className="font-mono-tabular font-bold text-[var(--zw-forest)] dark:text-[var(--zw-gold)]">
                        {`${targetWeights[selectedAssetId]}%`}
                      </span>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={selectedAssetId === 'cash-reserve' ? maxCashCapPct : 75}
                    step={1}
                    value={targetWeights[selectedAssetId]}
                    aria-label="Selected Asset Allocation"
                    data-testid="slider-selected-orb"
                    onChange={(e) => handleActiveSleeveTilt(Number(e.target.value))}
                    className="zw-slider bg-[var(--zw-border-strong)]"
                  />
                </div>
              </div>
            </div>

            {/* Action Triggers + Zero-Sum VND Receipt + Tamper-Evident ?replay= Proof */}
            <div className="space-y-2 border-t border-[var(--zw-border)] pt-2.5">
              <button
                type="button"
                data-testid="btn-generate-rebalance"
                onClick={handleTriggerRebalance}
                className="font-mono-tabular flex w-full cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#C8A253] bg-[#0F5132] px-3 py-2 text-[11px] font-bold text-[#F6F4EE] transition-colors hover:bg-[#146640]"
              >
                <SparklesIcon className="h-3.5 w-3.5 shrink-0 text-[#E5C886]" />
                <span>
                  {isVi ? 'Tạo Lệnh Tái Cân Bằng (ΣΔ = 0 ₫)' : 'Generate Rebalance Orders'}
                </span>
              </button>

              <div className="grid grid-cols-2 gap-1.5">
                {/* Auto-Discovery deepWorkbench Target */}
                <button
                  type="button"
                  data-testid="workbench-jump-btn"
                  onClick={handleJumpWorkbenchClick}
                  className="font-mono-tabular inline-flex cursor-pointer items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-[var(--zw-border-strong)] bg-[var(--zw-bg)] px-2.5 py-1.5 text-[10.5px] font-bold text-[var(--zw-ink)] transition-colors hover:border-[var(--zw-gold)] hover:text-[var(--zw-gold)]"
                >
                  <LayersIcon className="h-3.5 w-3.5 shrink-0 text-[var(--zw-gold)]" />
                  <span>{isVi ? 'Bàn Định Lượng' : 'Deep Workbench'}</span>
                </button>

                <button
                  type="button"
                  data-testid="btn-seal-replay"
                  onClick={onSealReplayUrl}
                  className="font-mono-tabular inline-flex cursor-pointer items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-[var(--zw-border-strong)] bg-[var(--zw-bg)] px-2.5 py-1.5 text-[10.5px] font-bold text-[var(--zw-ink)] transition-colors hover:border-[var(--zw-gold)] hover:text-[var(--zw-gold)]"
                >
                  <ShieldCheckIcon className="h-3.5 w-3.5 shrink-0 text-[var(--zw-emerald)]" />
                  <span>{isVi ? 'Niêm Phong URL' : 'Seal ?replay='}</span>
                </button>
              </div>

              {/* Zero-Sum VND & Deterministic Replay Verification Readout */}
              <div
                data-testid="replay-zero-sum-strip"
                className="flex items-center justify-between gap-2 rounded-lg border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)] px-2.5 py-1.5 font-mono-tabular text-[10px]"
              >
                <span className="inline-flex items-center gap-1 font-bold text-[var(--zw-emerald)]">
                  <ActivityIcon className="h-3 w-3 shrink-0" />
                  <span>{`ΣΔ = ${rebalanceSummary.netDeltaVnd} VND`}</span>
                </span>
                <span
                  className={`font-semibold ${
                    replayStatus.state === 'tampered'
                      ? 'text-[var(--zw-crimson)]'
                      : 'text-[var(--zw-ink-muted)]'
                  }`}
                >
                  {replayStatus.state === 'tampered'
                    ? `TAMPER: ${replayStatus.reason ?? 'INVALID'}`
                    : replayStatus.digestShort
                      ? `SHA ${replayStatus.digestShort}`
                      : `PRNG ${replayStatus.prngCheck}`}
                </span>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}

const WealthFrontier3DStage = memo(WealthFrontier3DStageInner);
export default WealthFrontier3DStage;
