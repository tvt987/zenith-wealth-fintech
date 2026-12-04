import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { Currency, Locale, Theme } from '../types/wealth';
import { VND_PER_USD } from '../engines/format';
import {
  MACRO_REGIME_LIST,
  RETURN_MAX_PCT,
  RETURN_MIN_PCT,
  RISK_MAX_PCT,
  RISK_MIN_PCT,
  SURFACE_GRID_SIZE,
  SWISS_ASSET_IDS,
  SWISS_DEFAULT_WEIGHTS,
  SWISS_FLAGSHIP_AUM_USD,
  applyMacroRegime,
  computeAutoRebalanceTaxHarvest,
  computeMonteCarlo3DRibbons,
  solvePortfolioAtSurfacePoint,
  solvePortfolioForAssetFocus,
  worldXZToRiskReturn,
  type AutoRebalanceRecovery,
  type MacroRegimeId,
  type SwissAssetId,
  type SwissWeightMap,
} from '../engines/wealthSurface3dEngine';
import {
  createFpsTelemetryMeter,
  getReducedMotionScale,
  shouldRunAnimationLoop,
  WAVE9_STAGE_CONTROL_EVENT,
  type Wave9StageControlDetail,
} from '../engines/wave9Studio';
import {
  ActivityIcon,
  LandmarkIcon,
  LayersIcon,
  RefreshIcon,
  ShieldCheckIcon,
  SparklesIcon,
  SyncIcon,
  TrendUpIcon,
} from './Icons';

export interface WealthFrontier3DStageProps {
  locale: Locale;
  currency: Currency;
  theme: Theme;
  onSyncPortfolioToFire?: (expectedReturnPct: number, volatilityPct: number) => void;
}

type FrontierCameraPresetId = 'gallery' | 'tangency' | 'topdown';

const FRONTIER_CAMERA_PRESETS: Record<
  FrontierCameraPresetId,
  { azimuth: number; polar: number; radius: number }
> = {
  gallery: { azimuth: -0.34, polar: 0.96, radius: 13.8 },
  tangency: { azimuth: 0.28, polar: 0.78, radius: 11.4 },
  topdown: { azimuth: 0.0, polar: 0.36, radius: 15.2 },
};

function srgbChannelToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function fillLinearColorsFromSrgb(srcSrgb: Float32Array, dstLinear: Float32Array): void {
  for (let i = 0; i < srcSrgb.length; i += 1) {
    dstLinear[i] = srgbChannelToLinear(srcSrgb[i]);
  }
}

function formatUsdOrVnd(usdAmount: number, currency: Currency, locale: Locale): string {
  if (currency === 'VND') {
    const vnd = usdAmount * VND_PER_USD;
    const billions = vnd / 1_000_000_000;
    return locale === 'vi' ? `${billions.toFixed(1)} Tỷ ₫` : `${billions.toFixed(1)}B ₫`;
  }
  if (usdAmount >= 1_000_000) {
    return `$${(usdAmount / 1_000_000).toFixed(2)}M`;
  }
  return `$${(usdAmount / 1_000).toFixed(1)}K`;
}

/**
 * Builds an in-memory procedural Swiss gallery studio lighting environment
 * using PMREMGenerator (zero external HDR assets — 100% Strict CSP compliant).
 */
function createSwissStudioEnvironment(
  renderer: THREE.WebGLRenderer,
  isDark: boolean,
): { envMap: THREE.Texture; renderTarget: THREE.WebGLRenderTarget } {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(isDark ? '#0D1512' : '#F4F1EA');

  const overhead = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 14),
    new THREE.MeshBasicMaterial({
      color: isDark ? '#DCECE4' : '#FFFDF8',
      side: THREE.DoubleSide,
    }),
  );
  overhead.position.set(0, 7, 0);
  overhead.rotation.x = Math.PI / 2;
  envScene.add(overhead);

  const goldSoftbox = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 6),
    new THREE.MeshBasicMaterial({
      color: isDark ? '#D4AE5E' : '#F6E3B4',
      side: THREE.DoubleSide,
    }),
  );
  goldSoftbox.position.set(8, 3.2, 4);
  goldSoftbox.lookAt(0, 0, 0);
  envScene.add(goldSoftbox);

  const jadeSoftbox = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 6),
    new THREE.MeshBasicMaterial({
      color: isDark ? '#1B7A5A' : '#CBE5DA',
      side: THREE.DoubleSide,
    }),
  );
  jadeSoftbox.position.set(-8, 2.8, -4);
  jadeSoftbox.lookAt(0, 0, 0);
  envScene.add(jadeSoftbox);

  const renderTarget = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();

  overhead.geometry.dispose();
  (overhead.material as THREE.Material).dispose();
  goldSoftbox.geometry.dispose();
  (goldSoftbox.material as THREE.Material).dispose();
  jadeSoftbox.geometry.dispose();
  (jadeSoftbox.material as THREE.Material).dispose();

  return { envMap: renderTarget.texture, renderTarget };
}

/**
 * Builds the 4-sided architectural plinth skirt connecting the 36x36 surface perimeter
 * cleanly down to the Swiss Alabaster relief base plate.
 */
function buildSkirtPositions(
  surfacePositions: Float32Array,
  gridSize: number,
  baseY: number,
  target: Float32Array,
): void {
  let ptr = 0;
  const pushQuad = (idxA: number, idxB: number) => {
    const ax = surfacePositions[idxA * 3];
    const ay = surfacePositions[idxA * 3 + 1];
    const az = surfacePositions[idxA * 3 + 2];
    const bx = surfacePositions[idxB * 3];
    const by = surfacePositions[idxB * 3 + 1];
    const bz = surfacePositions[idxB * 3 + 2];

    // Triangle 1
    target[ptr++] = ax;
    target[ptr++] = ay;
    target[ptr++] = az;
    target[ptr++] = ax;
    target[ptr++] = baseY;
    target[ptr++] = az;
    target[ptr++] = bx;
    target[ptr++] = baseY;
    target[ptr++] = bz;

    // Triangle 2
    target[ptr++] = ax;
    target[ptr++] = ay;
    target[ptr++] = az;
    target[ptr++] = bx;
    target[ptr++] = baseY;
    target[ptr++] = bz;
    target[ptr++] = bx;
    target[ptr++] = by;
    target[ptr++] = bz;
  };

  // Front edge (iz = 0)
  for (let ix = 0; ix < gridSize - 1; ix += 1) {
    pushQuad(ix, ix + 1);
  }
  // Back edge (iz = gridSize - 1)
  const backRow = (gridSize - 1) * gridSize;
  for (let ix = 0; ix < gridSize - 1; ix += 1) {
    pushQuad(backRow + ix + 1, backRow + ix);
  }
  // Left edge (ix = 0)
  for (let iz = 0; iz < gridSize - 1; iz += 1) {
    pushQuad((iz + 1) * gridSize, iz * gridSize);
  }
  // Right edge (ix = gridSize - 1)
  for (let iz = 0; iz < gridSize - 1; iz += 1) {
    pushQuad(iz * gridSize + (gridSize - 1), (iz + 1) * gridSize + (gridSize - 1));
  }
}

/**
 * Updates the hairline iso-risk and iso-return cartographic wireframe overlay
 * hugging +0.015 above the morphed 36x36 surface.
 */
function buildContourLatticePositions(
  surfacePositions: Float32Array,
  gridSize: number,
  stride: number,
  target: Float32Array,
): void {
  let ptr = 0;
  const lift = 0.018;

  // Iso-return lines (rows)
  for (let iz = 0; iz < gridSize; iz += stride) {
    for (let ix = 0; ix < gridSize - 1; ix += 1) {
      const a = (iz * gridSize + ix) * 3;
      const b = (iz * gridSize + ix + 1) * 3;
      target[ptr++] = surfacePositions[a];
      target[ptr++] = surfacePositions[a + 1] + lift;
      target[ptr++] = surfacePositions[a + 2];
      target[ptr++] = surfacePositions[b];
      target[ptr++] = surfacePositions[b + 1] + lift;
      target[ptr++] = surfacePositions[b + 2];
    }
  }
  // Ensure top edge row included
  if ((gridSize - 1) % stride !== 0) {
    const iz = gridSize - 1;
    for (let ix = 0; ix < gridSize - 1; ix += 1) {
      const a = (iz * gridSize + ix) * 3;
      const b = (iz * gridSize + ix + 1) * 3;
      target[ptr++] = surfacePositions[a];
      target[ptr++] = surfacePositions[a + 1] + lift;
      target[ptr++] = surfacePositions[a + 2];
      target[ptr++] = surfacePositions[b];
      target[ptr++] = surfacePositions[b + 1] + lift;
      target[ptr++] = surfacePositions[b + 2];
    }
  }

  // Iso-risk lines (cols)
  for (let ix = 0; ix < gridSize; ix += stride) {
    for (let iz = 0; iz < gridSize - 1; iz += 1) {
      const a = (iz * gridSize + ix) * 3;
      const b = ((iz + 1) * gridSize + ix) * 3;
      target[ptr++] = surfacePositions[a];
      target[ptr++] = surfacePositions[a + 1] + lift;
      target[ptr++] = surfacePositions[a + 2];
      target[ptr++] = surfacePositions[b];
      target[ptr++] = surfacePositions[b + 1] + lift;
      target[ptr++] = surfacePositions[b + 2];
    }
  }
  if ((gridSize - 1) % stride !== 0) {
    const ix = gridSize - 1;
    for (let iz = 0; iz < gridSize - 1; iz += 1) {
      const a = (iz * gridSize + ix) * 3;
      const b = ((iz + 1) * gridSize + ix) * 3;
      target[ptr++] = surfacePositions[a];
      target[ptr++] = surfacePositions[a + 1] + lift;
      target[ptr++] = surfacePositions[a + 2];
      target[ptr++] = surfacePositions[b];
      target[ptr++] = surfacePositions[b + 1] + lift;
      target[ptr++] = surfacePositions[b + 2];
    }
  }
}

function buildRibbonSheetGeometry(
  lowerPts: readonly THREE.Vector3[],
  upperPts: readonly THREE.Vector3[],
): THREE.BufferGeometry {
  const n = lowerPts.length;
  const positions = new Float32Array(n * 2 * 3);
  const indices: number[] = [];

  for (let i = 0; i < n; i += 1) {
    const lo = lowerPts[i];
    const hi = upperPts[i];
    const base = i * 6;
    positions[base] = lo.x;
    positions[base + 1] = lo.y;
    positions[base + 2] = lo.z;
    positions[base + 3] = hi.x;
    positions[base + 4] = hi.y;
    positions[base + 5] = hi.z;

    if (i < n - 1) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export default function WealthFrontier3DStage({
  locale,
  currency,
  theme,
  onSyncPortfolioToFire,
}: WealthFrontier3DStageProps) {
  const [regime, setRegime] = useState<MacroRegimeId>('baseline');
  const [weights, setWeights] = useState<SwissWeightMap>(SWISS_DEFAULT_WEIGHTS);
  const [selectedAssetId, setSelectedAssetId] = useState<SwissAssetId | null>(null);
  const [showMonteCarloFan, setShowMonteCarloFan] = useState(false);
  const [rebalanceReceipt, setRebalanceReceipt] = useState<AutoRebalanceRecovery | null>(null);
  const [lastInteractionNote, setLastInteractionNote] = useState<string | null>(null);
  const [webglError, setWebglError] = useState(false);

  const surfaceState = useMemo(
    () => applyMacroRegime(regime, weights, SWISS_FLAGSHIP_AUM_USD),
    [regime, weights],
  );

  const monteCarlo3D = useMemo(
    () =>
      computeMonteCarlo3DRibbons({
        expectedReturnPct: surfaceState.portfolioMetrics.expectedReturnPct,
        volatilityPct: surfaceState.portfolioMetrics.volatilityPct,
        regime,
        initialAumUsd: SWISS_FLAGSHIP_AUM_USD,
      }),
    [
      surfaceState.portfolioMetrics.expectedReturnPct,
      surfaceState.portfolioMetrics.volatilityPct,
      regime,
    ],
  );

  // Refs shared with the 60fps Three.js loop (zero React re-renders per frame!)
  const [cameraPreset, setCameraPreset] = useState<FrontierCameraPresetId>('gallery');
  const [isSimPaused, setIsSimPaused] = useState<boolean>(false);
  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const surfaceStateRef = useRef(surfaceState);
  const monteCarloRef = useRef(monteCarlo3D);
  const showFanRef = useRef(showMonteCarloFan);
  const selectedAssetRef = useRef(selectedAssetId);
  const themeRef = useRef(theme);
  const localeRef = useRef(locale);
  const isSimPausedRef = useRef(false);
  const reducedMotionRef = useRef(false);
  const fpsTextRef = useRef<HTMLSpanElement | null>(null);
  const fpsDotRef = useRef<HTMLSpanElement | null>(null);
  const syncLoopStateRef = useRef<(() => void) | null>(null);
  const cameraPresetRef = useRef<FrontierCameraPresetId>('gallery');
  const cameraPresetTriggerRef = useRef(0);
  const pulseTriggerRef = useRef(0);
  const resetCameraTriggerRef = useRef(0);
  const regimeRef = useRef(regime);

  // Direct DOM refs for 3D-projected razor-sharp HTML labels
  const orbLabelRefs = useRef<Record<SwissAssetId, HTMLDivElement | null>>({
    global_equities: null,
    swiss_bonds: null,
    physical_gold: null,
    private_credit: null,
    fx_carry_hedge: null,
  });
  const tangencyLabelRef = useRef<HTMLDivElement | null>(null);
  const cursorLabelRef = useRef<HTMLDivElement | null>(null);
  const riskAxisLabelRef = useRef<HTMLDivElement | null>(null);
  const returnAxisLabelRef = useRef<HTMLDivElement | null>(null);
  const mcP90LabelRef = useRef<HTMLDivElement | null>(null);
  const mcP50LabelRef = useRef<HTMLDivElement | null>(null);
  const mcP10LabelRef = useRef<HTMLDivElement | null>(null);

  surfaceStateRef.current = surfaceState;
  monteCarloRef.current = monteCarlo3D;
  showFanRef.current = showMonteCarloFan;
  selectedAssetRef.current = selectedAssetId;
  themeRef.current = theme;
  localeRef.current = locale;
  regimeRef.current = regime;

  useEffect(() => {
    isSimPausedRef.current = isSimPaused;
    syncLoopStateRef.current?.();
  }, [isSimPaused]);

  const handleSelectCameraPreset = useCallback((preset: FrontierCameraPresetId) => {
    setCameraPreset(preset);
    cameraPresetRef.current = preset;
    cameraPresetTriggerRef.current = performance.now();
  }, []);

  const handleSelectRegime = useCallback((nextRegime: MacroRegimeId) => {
    setRegime(nextRegime);
    setRebalanceReceipt(null);
    setSelectedAssetId(null);
    setLastInteractionNote(null);
  }, []);

  const handleFocusAsset = useCallback((assetId: SwissAssetId) => {
    const activeRegime = regimeRef.current;
    const sol = solvePortfolioForAssetFocus(assetId, activeRegime);
    setWeights(sol.weights);
    setSelectedAssetId(assetId);
    setRebalanceReceipt(null);
    const orb = applyMacroRegime(activeRegime, sol.weights).assetOrbs.find((o) => o.id === assetId);
    if (orb) {
      setLastInteractionNote(
        `Anchored ${orb.name} (${sol.weights[assetId]}%) · σ ${sol.metrics.volatilityPct.toFixed(1)}% · μ ${sol.metrics.expectedReturnPct.toFixed(1)}%`,
      );
    }
  }, []);

  const handleSurfaceWorldClick = useCallback((worldX: number, worldZ: number) => {
    const activeRegime = regimeRef.current;
    const { riskPct, returnPct } = worldXZToRiskReturn(worldX, worldZ);
    const sol = solvePortfolioAtSurfacePoint(riskPct, returnPct, activeRegime);
    setWeights(sol.weights);
    setSelectedAssetId(null);
    setRebalanceReceipt(null);
    setLastInteractionNote(
      `Direct Surface Solve @ σ ${sol.metrics.volatilityPct.toFixed(1)}% · μ ${sol.metrics.expectedReturnPct.toFixed(1)}% · Sharpe ${sol.metrics.sharpeRatio.toFixed(2)}`,
    );
  }, []);

  const handleAutoRebalanceTaxHarvest = useCallback(() => {
    const receipt = computeAutoRebalanceTaxHarvest(weights, regime, SWISS_FLAGSHIP_AUM_USD);
    setWeights(receipt.postWeights);
    setSelectedAssetId(null);
    setRebalanceReceipt(receipt);
    pulseTriggerRef.current = performance.now();
    setLastInteractionNote(
      `Snapped to Optimal Tangency · Tax Alpha ${receipt.taxAlphaFormatted} · Sharpe ${receipt.sharpeBefore.toFixed(2)} -> ${receipt.sharpeAfter.toFixed(2)}`,
    );
  }, [weights, regime]);

  const handleToggleMonteCarloFan = useCallback(() => {
    setShowMonteCarloFan((prev) => !prev);
  }, []);

  const handleResetView = useCallback(() => {
    setCameraPreset('gallery');
    cameraPresetRef.current = 'gallery';
    resetCameraTriggerRef.current = performance.now();
  }, []);

  useEffect(() => {
    const onStudioControl = (event: Event) => {
      const detail = (event as CustomEvent<Wave9StageControlDetail>).detail;
      if (!detail) return;
      if (detail.action === 'toggle-pause') {
        setIsSimPaused((prev) => !prev);
      } else if (detail.action === 'reset-camera') {
        handleResetView();
      }
    };
    window.addEventListener(WAVE9_STAGE_CONTROL_EVENT, onStudioControl);
    return () => window.removeEventListener(WAVE9_STAGE_CONTROL_EVENT, onStudioControl);
  }, [handleResetView]);

  // Main 60fps Three.js PBR Stage Lifecycle
  useEffect(() => {
    const container = stageContainerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(true);
      return;
    }

    const width = Math.max(320, container.clientWidth);
    const height = Math.max(300, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.96;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.touchAction = 'pan-y';
    renderer.domElement.setAttribute('data-testid', 'frontier-3d-canvas');

    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const isDarkInit = themeRef.current === 'dark';
    let studioEnv = createSwissStudioEnvironment(renderer, isDarkInit);
    scene.environment = studioEnv.envMap;

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 120);

    // Warm Swiss Private Bank Architectural Studio Lighting Rig
    const hemiLight = new THREE.HemisphereLight(
      isDarkInit ? '#DCEEE5' : '#FFFBF2',
      isDarkInit ? '#17231E' : '#CFC5B4',
      isDarkInit ? 0.95 : 0.92,
    );
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#FFF6E5', 1.48);
    keyLight.position.set(8.5, 13.5, 9.5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 36;
    keyLight.shadow.camera.left = -8;
    keyLight.shadow.camera.right = 8;
    keyLight.shadow.camera.top = 8;
    keyLight.shadow.camera.bottom = -8;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const goldRimLight = new THREE.DirectionalLight('#E6CC8C', 0.85);
    goldRimLight.position.set(-9.5, 7.5, -7.5);
    scene.add(goldRimLight);

    const jadeFillLight = new THREE.DirectionalLight('#8AC7B0', 0.36);
    jadeFillLight.position.set(-6, 4.5, 9);
    scene.add(jadeFillLight);

    // ------------------------------------------------------------------
    // 1. Swiss Architectural Relief Base Plinth & Coordinate Grid
    // ------------------------------------------------------------------
    const BASE_Y = -1.62;
    const plinthGroup = new THREE.Group();
    scene.add(plinthGroup);

    const plinthGeo = new THREE.BoxGeometry(11.0, 0.18, 9.0);
    const plinthMat = new THREE.MeshPhysicalMaterial({
      color: isDarkInit ? '#131D1A' : '#EFEAE0',
      roughness: 0.48,
      metalness: 0.08,
      clearcoat: 0.2,
    });
    const plinthMesh = new THREE.Mesh(plinthGeo, plinthMat);
    plinthMesh.position.set(0, BASE_Y - 0.1, 0);
    plinthMesh.receiveShadow = true;
    plinthGroup.add(plinthMesh);

    const plinthRimGeo = new THREE.EdgesGeometry(plinthGeo);
    const plinthRimMat = new THREE.LineBasicMaterial({
      color: '#C8A24A',
      transparent: true,
      opacity: 0.65,
    });
    const plinthRim = new THREE.LineSegments(plinthRimGeo, plinthRimMat);
    plinthRim.position.copy(plinthMesh.position);
    plinthGroup.add(plinthRim);

    // Fine brass architectural base ticks underneath terrain
    const baseGridPts: number[] = [];
    const halfW = 5.2;
    const halfD = 4.2;
    for (let i = 0; i <= 6; i += 1) {
      const x = -halfW + (i / 6) * (halfW * 2);
      baseGridPts.push(x, BASE_Y + 0.004, -halfD, x, BASE_Y + 0.004, halfD);
    }
    for (let j = 0; j <= 5; j += 1) {
      const z = -halfD + (j / 5) * (halfD * 2);
      baseGridPts.push(-halfW, BASE_Y + 0.004, z, halfW, BASE_Y + 0.004, z);
    }
    const baseGridGeo = new THREE.BufferGeometry();
    baseGridGeo.setAttribute('position', new THREE.Float32BufferAttribute(baseGridPts, 3));
    const baseGridMat = new THREE.LineBasicMaterial({
      color: '#A67C2E',
      transparent: true,
      opacity: 0.24,
    });
    plinthGroup.add(new THREE.LineSegments(baseGridGeo, baseGridMat));

    // ------------------------------------------------------------------
    // 2. Sculpted 36x36 Parametric Risk-Return-Sharpe Topographic Surface
    // ------------------------------------------------------------------
    const initState = surfaceStateRef.current;
    const gridSize = SURFACE_GRID_SIZE;
    const vertCount = gridSize * gridSize;

    const currentPos = new Float32Array(initState.positions);
    const currentColors = new Float32Array(initState.colors.length);
    const targetLinearColors = new Float32Array(initState.colors.length);
    fillLinearColorsFromSrgb(initState.colors, currentColors);
    fillLinearColorsFromSrgb(initState.colors, targetLinearColors);

    const surfaceGeo = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(currentPos, 3);
    const colAttr = new THREE.BufferAttribute(currentColors, 3);
    surfaceGeo.setAttribute('position', posAttr);
    surfaceGeo.setAttribute('color', colAttr);

    const indices: number[] = [];
    for (let iz = 0; iz < gridSize - 1; iz += 1) {
      for (let ix = 0; ix < gridSize - 1; ix += 1) {
        const a = iz * gridSize + ix;
        const b = a + 1;
        const c = a + gridSize;
        const d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }
    surfaceGeo.setIndex(indices);
    surfaceGeo.computeVertexNormals();

    const surfaceMat = new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.44,
      metalness: 0.06,
      clearcoat: 0.18,
      clearcoatRoughness: 0.34,
      envMapIntensity: 0.48,
      side: THREE.DoubleSide,
    });

    const surfaceMesh = new THREE.Mesh(surfaceGeo, surfaceMat);
    surfaceMesh.receiveShadow = true;
    surfaceMesh.castShadow = true;
    surfaceMesh.userData = { kind: 'frontier-surface' };
    scene.add(surfaceMesh);

    // Architectural solid relief skirt connecting surface perimeter down to plinth
    const skirtQuads = (gridSize - 1) * 4;
    const skirtPositions = new Float32Array(skirtQuads * 6 * 3);
    buildSkirtPositions(currentPos, gridSize, BASE_Y, skirtPositions);
    const skirtGeo = new THREE.BufferGeometry();
    const skirtPosAttr = new THREE.BufferAttribute(skirtPositions, 3);
    skirtGeo.setAttribute('position', skirtPosAttr);
    skirtGeo.computeVertexNormals();
    const skirtMat = new THREE.MeshPhysicalMaterial({
      color: isDarkInit ? '#17231E' : '#E7E1D5',
      roughness: 0.62,
      metalness: 0.04,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
    });
    const skirtMesh = new THREE.Mesh(skirtGeo, skirtMat);
    scene.add(skirtMesh);

    // Subtle Swiss Topographic Iso-Contour Lattice Overlay
    const contourStride = 3;
    const lineCountRows = Math.floor((gridSize - 1) / contourStride) + 1 + ((gridSize - 1) % contourStride !== 0 ? 1 : 0);
    const totalSegments = lineCountRows * (gridSize - 1) * 2;
    const contourPositions = new Float32Array(totalSegments * 2 * 3);
    buildContourLatticePositions(currentPos, gridSize, contourStride, contourPositions);
    const contourGeo = new THREE.BufferGeometry();
    const contourPosAttr = new THREE.BufferAttribute(contourPositions, 3);
    contourGeo.setAttribute('position', contourPosAttr);
    const contourMat = new THREE.LineBasicMaterial({
      color: isDarkInit ? '#D4AE5E' : '#0B3D2E',
      transparent: true,
      opacity: isDarkInit ? 0.22 : 0.16,
    });
    const contourLines = new THREE.LineSegments(contourGeo, contourMat);
    scene.add(contourLines);

    // ------------------------------------------------------------------
    // 3. Glowing Golden Efficient Frontier Tangency Ridge Spline
    // ------------------------------------------------------------------
    const ridgeMat = new THREE.MeshPhysicalMaterial({
      color: '#D5B058',
      emissive: '#C8A24A',
      emissiveIntensity: 0.36,
      metalness: 0.92,
      roughness: 0.16,
      clearcoat: 0.7,
    });
    const currentRidgePts = initState.frontierRidge.map(
      (p) => new THREE.Vector3(p.position.x, p.position.y, p.position.z),
    );
    const ridgeMesh = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(currentRidgePts), 64, 0.052, 10, false),
      ridgeMat,
    );
    scene.add(ridgeMesh);

    // ------------------------------------------------------------------
    // 4. 5 Clickable Metallic/Glass Asset-Class Orbs + Plumb Needles
    // ------------------------------------------------------------------
    interface OrbRig {
      id: SwissAssetId;
      group: THREE.Group;
      sphere: THREE.Mesh;
      sphereMat: THREE.MeshPhysicalMaterial;
      collar: THREE.Mesh;
      pin: THREE.Mesh;
      baseRing: THREE.Mesh;
      currentPos: THREE.Vector3;
      currentAnchor: THREE.Vector3;
    }

    const orbSphereGeo = new THREE.SphereGeometry(0.27, 32, 32);
    const orbCollarGeo = new THREE.TorusGeometry(0.38, 0.017, 12, 48);
    const pinGeo = new THREE.CylinderGeometry(0.013, 0.013, 1, 8);
    const baseRingGeo = new THREE.RingGeometry(0.11, 0.19, 32);
    baseRingGeo.rotateX(-Math.PI / 2);

    const pinMat = new THREE.MeshStandardMaterial({
      color: '#C8A24A',
      metalness: 0.85,
      roughness: 0.25,
      transparent: true,
      opacity: 0.75,
    });
    const baseRingMat = new THREE.MeshBasicMaterial({
      color: '#C8A24A',
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
    });
    const collarMat = new THREE.MeshStandardMaterial({
      color: '#D8B45B',
      metalness: 0.92,
      roughness: 0.18,
    });

    const orbRigs: OrbRig[] = initState.assetOrbs.map((orb) => {
      const group = new THREE.Group();
      const sphereMat = new THREE.MeshPhysicalMaterial({
        color: orb.orbColorHex,
        metalness: orb.id === 'physical_gold' ? 0.92 : orb.id === 'swiss_bonds' ? 0.32 : 0.74,
        roughness: orb.id === 'physical_gold' ? 0.16 : 0.22,
        clearcoat: 0.85,
        clearcoatRoughness: 0.14,
        emissive: orb.orbColorHex,
        emissiveIntensity: 0.08,
      });

      const sphere = new THREE.Mesh(orbSphereGeo, sphereMat);
      sphere.castShadow = true;
      sphere.userData = { kind: 'asset-orb', assetId: orb.id };
      group.add(sphere);

      const collar = new THREE.Mesh(orbCollarGeo, collarMat);
      collar.rotation.x = Math.PI * 0.36;
      collar.userData = { kind: 'asset-orb', assetId: orb.id };
      group.add(collar);

      group.position.set(orb.position.x, orb.position.y, orb.position.z);
      scene.add(group);

      const pin = new THREE.Mesh(pinGeo, pinMat);
      scene.add(pin);

      const baseRing = new THREE.Mesh(baseRingGeo, baseRingMat);
      baseRing.position.set(orb.surfaceAnchor.x, orb.surfaceAnchor.y + 0.02, orb.surfaceAnchor.z);
      scene.add(baseRing);

      return {
        id: orb.id,
        group,
        sphere,
        sphereMat,
        collar,
        pin,
        baseRing,
        currentPos: new THREE.Vector3(orb.position.x, orb.position.y, orb.position.z),
        currentAnchor: new THREE.Vector3(
          orb.surfaceAnchor.x,
          orb.surfaceAnchor.y,
          orb.surfaceAnchor.z,
        ),
      };
    });

    const orbRigById = new Map<SwissAssetId, OrbRig>(orbRigs.map((r) => [r.id, r]));

    // ------------------------------------------------------------------
    // 5. Glowing Golden Covariance Filaments & Orbiting Signal Photons
    // ------------------------------------------------------------------
    const covarianceGroup = new THREE.Group();
    scene.add(covarianceGroup);

    const photonGeo = new THREE.SphereGeometry(0.044, 12, 12);
    const calmPhotonMat = new THREE.MeshBasicMaterial({ color: '#E8C978' });
    const stressPhotonMat = new THREE.MeshBasicMaterial({ color: '#E14962' });

    interface CovLinkVisual {
      fromId: SwissAssetId;
      toId: SwissAssetId;
      strength: number;
      isStressed: boolean;
      line: THREE.Line;
      photon: THREE.Mesh;
      phase: number;
    }

    let covVisuals: CovLinkVisual[] = [];
    let lastCovRegime: MacroRegimeId | null = null;

    const rebuildCovarianceVisuals = (state: typeof initState) => {
      covVisuals.forEach((v) => {
        covarianceGroup.remove(v.line);
        covarianceGroup.remove(v.photon);
        v.line.geometry.dispose();
        (v.line.material as THREE.Material).dispose();
      });

      covVisuals = state.covarianceLinks.map((link, idx) => {
        const lineGeo = new THREE.BufferGeometry();
        const pts = new Float32Array(25 * 3);
        lineGeo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
        const lineMat = new THREE.LineBasicMaterial({
          color: link.isStressed ? '#C9344E' : '#C8A24A',
          transparent: true,
          opacity: 0.34 + link.strength * 0.45,
        });
        const line = new THREE.Line(lineGeo, lineMat);
        covarianceGroup.add(line);

        const photon = new THREE.Mesh(
          photonGeo,
          link.isStressed ? stressPhotonMat : calmPhotonMat,
        );
        covarianceGroup.add(photon);

        return {
          fromId: link.fromId,
          toId: link.toId,
          strength: link.strength,
          isStressed: link.isStressed,
          line,
          photon,
          phase: (idx * 0.19) % 1,
        };
      });
      lastCovRegime = state.regime.id;
    };

    rebuildCovarianceVisuals(initState);

    // ------------------------------------------------------------------
    // 6. Luminous Optimal Tangency Portfolio Beacon
    // ------------------------------------------------------------------
    const tangencyGroup = new THREE.Group();
    const tangencyCrystalGeo = new THREE.OctahedronGeometry(0.25, 0);
    const tangencyCrystalMat = new THREE.MeshPhysicalMaterial({
      color: '#DFBC66',
      emissive: '#C8A24A',
      emissiveIntensity: 0.48,
      metalness: 0.96,
      roughness: 0.1,
      clearcoat: 1.0,
    });
    const tangencyCrystal = new THREE.Mesh(tangencyCrystalGeo, tangencyCrystalMat);
    tangencyGroup.add(tangencyCrystal);

    const tangencyHaloGeo = new THREE.TorusGeometry(0.42, 0.022, 12, 48);
    tangencyHaloGeo.rotateX(Math.PI / 2);
    const tangencyHaloMat = new THREE.MeshBasicMaterial({
      color: '#C8A24A',
      transparent: true,
      opacity: 0.78,
    });
    const tangencyHalo = new THREE.Mesh(tangencyHaloGeo, tangencyHaloMat);
    tangencyGroup.add(tangencyHalo);

    const tangencySpireGeo = new THREE.CylinderGeometry(0.018, 0.075, 1.35, 16, 1, true);
    const tangencySpireMat = new THREE.MeshBasicMaterial({
      color: '#D4AE5E',
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const tangencySpire = new THREE.Mesh(tangencySpireGeo, tangencySpireMat);
    tangencySpire.position.y = 0.35;
    tangencyGroup.add(tangencySpire);

    const currentTangencyPos = new THREE.Vector3(
      initState.tangencyBeacon.position.x,
      initState.tangencyBeacon.position.y,
      initState.tangencyBeacon.position.z,
    );
    tangencyGroup.position.copy(currentTangencyPos);
    scene.add(tangencyGroup);

    // ------------------------------------------------------------------
    // 7. Golden Client Portfolio Cursor + Auto-Rebalance Shockwave Pulse
    // ------------------------------------------------------------------
    const cursorGroup = new THREE.Group();
    const cursorCoreGeo = new THREE.SphereGeometry(0.18, 28, 28);
    const cursorCoreMat = new THREE.MeshPhysicalMaterial({
      color: '#0B3D2E',
      emissive: '#1B7A5A',
      emissiveIntensity: 0.42,
      metalness: 0.72,
      roughness: 0.16,
      clearcoat: 0.9,
    });
    const cursorCore = new THREE.Mesh(cursorCoreGeo, cursorCoreMat);
    cursorGroup.add(cursorCore);

    const cursorGimbalGeo = new THREE.TorusGeometry(0.31, 0.028, 12, 48);
    cursorGimbalGeo.rotateX(Math.PI / 2);
    const cursorGimbalMat = new THREE.MeshStandardMaterial({
      color: '#E5C36F',
      emissive: '#C8A24A',
      emissiveIntensity: 0.4,
      metalness: 0.94,
      roughness: 0.16,
    });
    const cursorGimbal = new THREE.Mesh(cursorGimbalGeo, cursorGimbalMat);
    cursorGroup.add(cursorGimbal);

    const cursorStemGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.48, 8);
    const cursorStem = new THREE.Mesh(cursorStemGeo, cursorGimbalMat);
    cursorStem.position.y = -0.14;
    cursorGroup.add(cursorStem);

    const currentCursorPos = new THREE.Vector3(
      initState.cursorPosition.x,
      initState.cursorPosition.y,
      initState.cursorPosition.z,
    );
    cursorGroup.position.copy(currentCursorPos);
    scene.add(cursorGroup);

    const pulseRingGeo = new THREE.TorusGeometry(0.45, 0.038, 12, 64);
    pulseRingGeo.rotateX(Math.PI / 2);
    const pulseRingMat = new THREE.MeshBasicMaterial({
      color: '#D4AE5E',
      transparent: true,
      opacity: 0,
    });
    const pulseRing = new THREE.Mesh(pulseRingGeo, pulseRingMat);
    scene.add(pulseRing);

    // ------------------------------------------------------------------
    // 8. 3D Monte Carlo 1,000-Path 20-Year Wealth Ribbon Group
    // ------------------------------------------------------------------
    const mcGroup = new THREE.Group();
    mcGroup.visible = false;
    scene.add(mcGroup);

    let mcSignature = '';
    const disposeMcGroupChildren = () => {
      while (mcGroup.children.length > 0) {
        const child = mcGroup.children[0];
        mcGroup.remove(child);
        if (child instanceof THREE.Mesh) {
          child.geometry.dispose();
          if (Array.isArray(child.material)) {
            child.material.forEach((m) => m.dispose());
          } else {
            child.material.dispose();
          }
        }
      }
    };

    const rebuildMonteCarloRibbons = () => {
      const mc = monteCarloRef.current;
      const sig = `${mc.regime}|${mc.terminalP90Usd}|${mc.terminalP50Usd}|${mc.terminalP10Usd}`;
      if (sig === mcSignature) return;
      mcSignature = sig;
      disposeMcGroupChildren();

      const p90Pts = mc.years.map((pt) => new THREE.Vector3(pt.p90Pos.x, pt.p90Pos.y, pt.p90Pos.z));
      const p50Pts = mc.years.map((pt) => new THREE.Vector3(pt.p50Pos.x, pt.p50Pos.y, pt.p50Pos.z));
      const p10Pts = mc.years.map((pt) => new THREE.Vector3(pt.p10Pos.x, pt.p10Pos.y, pt.p10Pos.z));

      const p90Curve = new THREE.CatmullRomCurve3(p90Pts);
      const p50Curve = new THREE.CatmullRomCurve3(p50Pts);
      const p10Curve = new THREE.CatmullRomCurve3(p10Pts);

      const sampledP90 = p90Curve.getPoints(48);
      const sampledP50 = p50Curve.getPoints(48);
      const sampledP10 = p10Curve.getPoints(48);

      // Luminous Ribbon Tubes
      const p90Tube = new THREE.Mesh(
        new THREE.TubeGeometry(p90Curve, 56, 0.058, 10, false),
        new THREE.MeshPhysicalMaterial({
          color: '#D6B156',
          emissive: '#C8A24A',
          emissiveIntensity: 0.42,
          metalness: 0.9,
          roughness: 0.16,
        }),
      );
      mcGroup.add(p90Tube);

      const p50Tube = new THREE.Mesh(
        new THREE.TubeGeometry(p50Curve, 56, 0.064, 10, false),
        new THREE.MeshPhysicalMaterial({
          color: '#0B3D2E',
          emissive: '#1B7A5A',
          emissiveIntensity: 0.35,
          metalness: 0.65,
          roughness: 0.2,
        }),
      );
      mcGroup.add(p50Tube);

      const p10Color = mc.regime === 'gfc_2008' ? '#B4233C' : '#1B7A5A';
      const p10Tube = new THREE.Mesh(
        new THREE.TubeGeometry(p10Curve, 56, 0.048, 10, false),
        new THREE.MeshPhysicalMaterial({
          color: p10Color,
          emissive: p10Color,
          emissiveIntensity: 0.26,
          metalness: 0.55,
          roughness: 0.26,
        }),
      );
      mcGroup.add(p10Tube);

      // Sculpted Translucent Confidence Fan Curtains (P50->P90 Gold & P10->P50 Jade)
      const upperSheet = new THREE.Mesh(
        buildRibbonSheetGeometry(sampledP50, sampledP90),
        new THREE.MeshPhysicalMaterial({
          color: '#C8A24A',
          transparent: true,
          opacity: 0.28,
          roughness: 0.3,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      mcGroup.add(upperSheet);

      const lowerSheet = new THREE.Mesh(
        buildRibbonSheetGeometry(sampledP10, sampledP50),
        new THREE.MeshPhysicalMaterial({
          color: mc.regime === 'gfc_2008' ? '#B4233C' : '#1B7A5A',
          transparent: true,
          opacity: 0.22,
          roughness: 0.32,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      mcGroup.add(lowerSheet);

      // Year-20 Terminal Nodes
      const termGeo = new THREE.SphereGeometry(0.115, 20, 20);
      const addNode = (vec: THREE.Vector3, hex: string) => {
        const node = new THREE.Mesh(
          termGeo.clone(),
          new THREE.MeshStandardMaterial({
            color: hex,
            emissive: hex,
            emissiveIntensity: 0.35,
            metalness: 0.82,
            roughness: 0.18,
          }),
        );
        node.position.copy(vec);
        mcGroup.add(node);
      };
      addNode(p90Pts[p90Pts.length - 1], '#D6B156');
      addNode(p50Pts[p50Pts.length - 1], '#0B3D2E');
      addNode(p10Pts[p10Pts.length - 1], p10Color);
      termGeo.dispose();

      // Anchor pillar connecting Year 0 ribbon start cleanly down toward terrain
      const origin = p50Pts[0];
      const stemH = Math.max(0.5, origin.y + 0.5);
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.018, 0.018, stemH, 10),
        new THREE.MeshBasicMaterial({
          color: '#C8A24A',
          transparent: true,
          opacity: 0.45,
        }),
      );
      stem.position.set(origin.x, origin.y - stemH * 0.5, origin.z);
      mcGroup.add(stem);
    };

    // ------------------------------------------------------------------
    // 9. Interactive Orbit + Raycast Direct Surface / Orb Manipulation
    // ------------------------------------------------------------------
    const orbit = {
      azimuth: -0.34,
      polar: 0.96,
      radius: 13.8,
      targetAzimuth: -0.34,
      targetPolar: 0.96,
      targetRadius: 13.8,
      dragging: false,
      downX: 0,
      downY: 0,
      lastX: 0,
      lastY: 0,
      movedDist: 0,
      lastInteractMs: 0,
    };
    const lookTarget = new THREE.Vector3(-0.15, 0.78, -0.32);

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const orbPickables: THREE.Object3D[] = orbRigs.flatMap((r) => [r.sphere, r.collar]);
    let hoveredOrbId: SwissAssetId | null = null;

    const getNdc = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    };

    const onPointerDown = (e: PointerEvent) => {
      orbit.dragging = true;
      orbit.downX = e.clientX;
      orbit.downY = e.clientY;
      orbit.lastX = e.clientX;
      orbit.lastY = e.clientY;
      orbit.movedDist = 0;
      orbit.lastInteractMs = performance.now();
    };

    const onPointerMove = (e: PointerEvent) => {
      if (orbit.dragging) {
        const dx = e.clientX - orbit.lastX;
        const dy = e.clientY - orbit.lastY;
        orbit.movedDist += Math.hypot(dx, dy);
        orbit.lastX = e.clientX;
        orbit.lastY = e.clientY;
        orbit.targetAzimuth -= dx * 0.0062;
        orbit.targetPolar = Math.min(1.36, Math.max(0.48, orbit.targetPolar - dy * 0.0048));
        orbit.lastInteractMs = performance.now();
        renderer.domElement.style.cursor = 'grabbing';
        return;
      }

      getNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(pointerNdc, camera);
      const orbHits = raycaster.intersectObjects(orbPickables, false);
      if (orbHits.length > 0) {
        hoveredOrbId = (orbHits[0].object.userData.assetId as SwissAssetId) ?? null;
        renderer.domElement.style.cursor = 'pointer';
      } else {
        hoveredOrbId = null;
        const surfaceHits = raycaster.intersectObject(surfaceMesh, false);
        renderer.domElement.style.cursor = surfaceHits.length > 0 ? 'pointer' : 'grab';
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const wasClick = orbit.dragging && orbit.movedDist < 7;
      orbit.dragging = false;
      renderer.domElement.style.cursor = 'grab';

      if (!wasClick) return;
      getNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(pointerNdc, camera);

      const orbHits = raycaster.intersectObjects(orbPickables, false);
      if (orbHits.length > 0) {
        const assetId = orbHits[0].object.userData.assetId as SwissAssetId | undefined;
        if (assetId) {
          handleFocusAsset(assetId);
          return;
        }
      }

      const surfaceHits = raycaster.intersectObject(surfaceMesh, false);
      if (surfaceHits.length > 0) {
        const hitPt = surfaceHits[0].point;
        handleSurfaceWorldClick(hitPt.x, hitPt.z);
      }
    };

    const onPointerLeave = () => {
      orbit.dragging = false;
      hoveredOrbId = null;
    };

    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && Math.abs(e.deltaY) < 4) return;
      // Only zoom when user scrolls horizontally/pinches or holds shift/alt so normal page scroll stays natural!
      if (e.shiftKey || e.ctrlKey) {
        e.preventDefault();
        orbit.targetRadius = Math.min(20.5, Math.max(10.8, orbit.targetRadius + e.deltaY * 0.01));
        orbit.lastInteractMs = performance.now();
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false });

    // Responsive ResizeObserver
    let stageW = width;
    let stageH = height;
    const resizeObserver = new ResizeObserver(() => {
      const nw = Math.max(280, container.clientWidth);
      const nh = Math.max(280, container.clientHeight);
      if (nw === stageW && nh === stageH) return;
      stageW = nw;
      stageH = nh;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh, false);
    });
    resizeObserver.observe(container);

    // ------------------------------------------------------------------
    // 10. 60fps Animation, Surface Morphing & 3D-to-2D Projection Loop
    // ------------------------------------------------------------------
    const projVec = new THREE.Vector3();
    const projectLabel = (
      el: HTMLDivElement | null,
      worldPos: THREE.Vector3,
      visible = true,
      offsetY = 0,
    ) => {
      if (!el) return;
      if (!visible) {
        el.style.opacity = '0';
        return;
      }
      projVec.copy(worldPos).project(camera);
      if (projVec.z > 1 || projVec.z < -1) {
        el.style.opacity = '0';
        return;
      }
      const px = (projVec.x * 0.5 + 0.5) * stageW;
      const py = (-projVec.y * 0.5 + 0.5) * stageH + offsetY;
      // Dynamically clamp using real element width so pills NEVER clip on mobile or desktop
      const halfW = Math.max(48, (el.offsetWidth || 120) * 0.5 + 10);
      const clampedX = Math.min(stageW - halfW, Math.max(halfW, px));
      const clampedY = Math.min(stageH - 20, Math.max(22, py));
      el.style.transform = `translate3d(${clampedX.toFixed(1)}px, ${clampedY.toFixed(1)}px, 0) translate(-50%, -50%)`;
      el.style.opacity = '1';
    };

    let rafId = 0;
    let lastTime = performance.now();
    let elapsedSec = 0;
    let appliedTheme = isDarkInit;
    let lastPulseHandled = 0;
    let lastResetHandled = 0;
    let lastPresetHandled = 0;
    let pulseAge = 99;
    let fanReveal = 0;
    let ridgeDirtyAccumulator = 0;
    let lastColorSourceRef: Float32Array = initState.colors;
    let isTabVisible = !document.hidden;
    let isInViewport = true;
    const fpsMeter = createFpsTelemetryMeter(500);
    fpsMeter.reset(lastTime);

    const reducedMotionQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    reducedMotionRef.current = Boolean(reducedMotionQuery?.matches);
    const onReducedMotionChange = (ev: MediaQueryListEvent) => {
      reducedMotionRef.current = ev.matches;
    };
    reducedMotionQuery?.addEventListener('change', onReducedMotionChange);

    const orbLabelYOffset: Record<SwissAssetId, number> = {
      global_equities: -12,
      swiss_bonds: -10,
      physical_gold: 18,
      private_credit: -22,
      fx_carry_hedge: 18,
    };

    const riskAxisAnchor = new THREE.Vector3(0, BASE_Y - 0.05, 4.78);
    const returnAxisAnchor = new THREE.Vector3(-5.68, BASE_Y - 0.05, 0);
    const curveScratch = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(),
      new THREE.Vector3(),
      new THREE.Vector3(),
    );
    const tempVec = new THREE.Vector3();
    const orbColorScratch = new THREE.Color();

    const pauseLoop = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (fpsTextRef.current) {
        fpsTextRef.current.textContent = fpsMeter.formatPaused(localeRef.current);
      }
      if (fpsDotRef.current) {
        fpsDotRef.current.style.backgroundColor = '#C8A24A';
      }
    };

    const resumeLoop = () => {
      if (
        rafId !== 0 ||
        !shouldRunAnimationLoop({
          tabVisible: isTabVisible,
          inViewport: isInViewport,
          userPaused: isSimPausedRef.current,
        })
      ) {
        return;
      }
      lastTime = performance.now();
      fpsMeter.reset(lastTime);
      if (fpsDotRef.current) {
        fpsDotRef.current.style.backgroundColor = '#1B7A5A';
      }
      rafId = window.requestAnimationFrame(animate);
    };

    const syncLoopState = () => {
      if (
        shouldRunAnimationLoop({
          tabVisible: isTabVisible,
          inViewport: isInViewport,
          userPaused: isSimPausedRef.current,
        })
      ) {
        resumeLoop();
      } else {
        pauseLoop();
      }
    };
    syncLoopStateRef.current = syncLoopState;

    const onVisibilityChange = () => {
      isTabVisible = !document.hidden;
      syncLoopState();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    const intersectionObserver =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              const entry = entries[0];
              if (!entry) return;
              isInViewport = entry.isIntersecting;
              syncLoopState();
            },
            { threshold: 0.05 },
          )
        : null;
    intersectionObserver?.observe(container);

    const animate = (now: number) => {
      if (
        !shouldRunAnimationLoop({
          tabVisible: isTabVisible,
          inViewport: isInViewport,
          userPaused: isSimPausedRef.current,
        })
      ) {
        rafId = 0;
        return;
      }
      rafId = window.requestAnimationFrame(animate);
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      const safeDt = Math.max(0.001, dt);
      lastTime = now;
      const motionScale = getReducedMotionScale(reducedMotionRef.current);
      elapsedSec += safeDt * motionScale;
      const elapsed = elapsedSec;

      const fpsSample = fpsMeter.sample(now);
      if (fpsSample && fpsTextRef.current) {
        fpsTextRef.current.textContent = fpsSample.label;
      }

      const targetState = surfaceStateRef.current;
      const isDarkNow = themeRef.current === 'dark';

      // Sync theme palette seamlessly without recreating WebGLRenderer
      if (isDarkNow !== appliedTheme) {
        appliedTheme = isDarkNow;
        studioEnv.renderTarget.dispose();
        studioEnv = createSwissStudioEnvironment(renderer, isDarkNow);
        scene.environment = studioEnv.envMap;
        hemiLight.color.set(isDarkNow ? '#DCEEE5' : '#FFFDF8');
        hemiLight.groundColor.set(isDarkNow ? '#17231E' : '#DDD5C7');
        plinthMat.color.set(isDarkNow ? '#131D1A' : '#EFEAE0');
        skirtMat.color.set(isDarkNow ? '#17231E' : '#E7E1D5');
        contourMat.color.set(isDarkNow ? '#D4AE5E' : '#0B3D2E');
        contourMat.opacity = isDarkNow ? 0.22 : 0.16;
      }

      // Handle camera presets & camera reset button
      if (cameraPresetTriggerRef.current !== lastPresetHandled) {
        lastPresetHandled = cameraPresetTriggerRef.current;
        const p = FRONTIER_CAMERA_PRESETS[cameraPresetRef.current];
        orbit.targetAzimuth = p.azimuth;
        orbit.targetPolar = p.polar;
        orbit.targetRadius = p.radius;
      }
      if (resetCameraTriggerRef.current !== lastResetHandled) {
        lastResetHandled = resetCameraTriggerRef.current;
        const p = FRONTIER_CAMERA_PRESETS.gallery;
        orbit.targetAzimuth = p.azimuth;
        orbit.targetPolar = p.polar;
        orbit.targetRadius = p.radius;
      }

      // Gentle ambient museum turntable drift when idle (> 2.5s after user drag)
      const fanActive = showFanRef.current;
      const mobileRadiusBoost = stageW < 520 ? 4.8 : 0;
      const desiredRadius =
        (fanActive ? Math.max(orbit.targetRadius, 16.0) : orbit.targetRadius) + mobileRadiusBoost;
      const desiredLookY = fanActive ? 1.72 : 0.78;
      lookTarget.y += (desiredLookY - lookTarget.y) * (1 - Math.exp(-5 * safeDt));

      const idleAzimuthDrift =
        !orbit.dragging && !reducedMotionRef.current && now - orbit.lastInteractMs > 2500
          ? Math.sin(elapsed * 0.24) * 0.07
          : 0;

      const camSmooth = 1 - Math.exp(-7.5 * safeDt);
      orbit.azimuth += (orbit.targetAzimuth + idleAzimuthDrift - orbit.azimuth) * camSmooth;
      orbit.polar += (orbit.targetPolar - orbit.polar) * camSmooth;
      orbit.radius += (desiredRadius - orbit.radius) * camSmooth;

      camera.position.set(
        lookTarget.x + orbit.radius * Math.sin(orbit.polar) * Math.sin(orbit.azimuth),
        lookTarget.y + orbit.radius * Math.cos(orbit.polar),
        lookTarget.z + orbit.radius * Math.sin(orbit.polar) * Math.cos(orbit.azimuth),
      );
      camera.lookAt(lookTarget);

      // Smooth 60fps Surface Deformation & Linearized Vertex Color Morphing
      if (targetState.colors !== lastColorSourceRef) {
        lastColorSourceRef = targetState.colors;
        fillLinearColorsFromSrgb(targetState.colors, targetLinearColors);
      }

      const morphK = 1 - Math.exp(-7.5 * safeDt);
      const scaleK = 1 - Math.exp(-10.0 * safeDt);
      let maxDelta = 0;
      const targetPos = targetState.positions;
      const targetCol = targetLinearColors;

      for (let i = 0; i < vertCount * 3; i += 1) {
        const dp = targetPos[i] - currentPos[i];
        if (Math.abs(dp) > 0.0004) {
          currentPos[i] += dp * morphK;
          if (Math.abs(dp) > maxDelta) maxDelta = Math.abs(dp);
        } else {
          currentPos[i] = targetPos[i];
        }

        const dc = targetCol[i] - currentColors[i];
        if (Math.abs(dc) > 0.0004) {
          currentColors[i] += dc * morphK;
          if (Math.abs(dc) > maxDelta) maxDelta = Math.abs(dc);
        } else {
          currentColors[i] = targetCol[i];
        }
      }

      if (maxDelta > 0.0005) {
        posAttr.needsUpdate = true;
        colAttr.needsUpdate = true;
        surfaceGeo.computeVertexNormals();

        buildSkirtPositions(currentPos, gridSize, BASE_Y, skirtPositions);
        skirtPosAttr.needsUpdate = true;
        skirtGeo.computeVertexNormals();

        buildContourLatticePositions(currentPos, gridSize, contourStride, contourPositions);
        contourPosAttr.needsUpdate = true;
      }

      // Morph Golden Tangency Ridge Spline cleanly
      let ridgeMaxDelta = 0;
      for (let i = 0; i < targetState.frontierRidge.length; i += 1) {
        const tp = targetState.frontierRidge[i].position;
        const cp = currentRidgePts[i];
        const dx = tp.x - cp.x;
        const dy = tp.y - cp.y;
        const dz = tp.z - cp.z;
        const dist = Math.abs(dx) + Math.abs(dy) + Math.abs(dz);
        if (dist > 0.001) {
          cp.x += dx * morphK;
          cp.y += dy * morphK;
          cp.z += dz * morphK;
          if (dist > ridgeMaxDelta) ridgeMaxDelta = dist;
        }
      }
      ridgeDirtyAccumulator += ridgeMaxDelta;
      if (ridgeDirtyAccumulator > 0.008) {
        ridgeDirtyAccumulator = 0;
        const nextGeo = new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3(currentRidgePts),
          60,
          0.052,
          8,
          false,
        );
        ridgeMesh.geometry.dispose();
        ridgeMesh.geometry = nextGeo;
      }

      // Animate 5 Asset-Class Orbs + Plumb Needles + Projected Labels
      const activeSelected = selectedAssetRef.current;
      targetState.assetOrbs.forEach((orb, idx) => {
        const rig = orbRigById.get(orb.id);
        if (!rig) return;
        const bob = Math.sin(elapsed * 1.85 + idx * 1.25) * 0.055;
        rig.currentPos.x += (orb.position.x - rig.currentPos.x) * morphK;
        rig.currentPos.y += (orb.position.y + bob - rig.currentPos.y) * morphK;
        rig.currentPos.z += (orb.position.z - rig.currentPos.z) * morphK;

        rig.currentAnchor.x += (orb.surfaceAnchor.x - rig.currentAnchor.x) * morphK;
        rig.currentAnchor.y += (orb.surfaceAnchor.y - rig.currentAnchor.y) * morphK;
        rig.currentAnchor.z += (orb.surfaceAnchor.z - rig.currentAnchor.z) * morphK;

        rig.group.position.copy(rig.currentPos);
        rig.collar.rotation.z = elapsed * 0.75 + idx;
        orbColorScratch.set(orb.orbColorHex);
        rig.sphereMat.color.lerp(orbColorScratch, morphK);

        const isFocused = activeSelected === orb.id || hoveredOrbId === orb.id;
        const targetScale = (0.86 + orb.weightPct / 155) * (isFocused ? 1.22 : 1.0);
        rig.group.scale.lerp(tempVec.set(targetScale, targetScale, targetScale), scaleK);
        rig.sphereMat.emissiveIntensity = isFocused ? 0.36 : 0.1;

        const pinHeight = Math.max(0.1, rig.currentPos.y - rig.currentAnchor.y - 0.16);
        rig.pin.scale.set(1, pinHeight, 1);
        rig.pin.position.set(
          rig.currentAnchor.x,
          rig.currentAnchor.y + pinHeight * 0.5,
          rig.currentAnchor.z,
        );
        rig.baseRing.position.set(
          rig.currentAnchor.x,
          rig.currentAnchor.y + 0.02,
          rig.currentAnchor.z,
        );

        projectLabel(
          orbLabelRefs.current[orb.id],
          tempVec.set(rig.currentPos.x, rig.currentPos.y + 0.44, rig.currentPos.z),
          stageW >= 480,
          orbLabelYOffset[orb.id],
        );
      });

      // Rebuild & Animate Glowing Covariance Filaments + Traveling Gold Photons
      if (lastCovRegime !== targetState.regime.id) {
        rebuildCovarianceVisuals(targetState);
      }
      covVisuals.forEach((cv) => {
        const a = orbRigById.get(cv.fromId);
        const b = orbRigById.get(cv.toId);
        if (!a || !b) return;
        curveScratch.v0.copy(a.currentPos);
        curveScratch.v2.copy(b.currentPos);
        curveScratch.v1.set(
          (a.currentPos.x + b.currentPos.x) * 0.5,
          Math.max(a.currentPos.y, b.currentPos.y) + 0.36 + cv.strength * 0.5,
          (a.currentPos.z + b.currentPos.z) * 0.5,
        );

        const attr = cv.line.geometry.getAttribute('position') as THREE.BufferAttribute;
        for (let s = 0; s <= 24; s += 1) {
          curveScratch.getPoint(s / 24, tempVec);
          attr.setXYZ(s, tempVec.x, tempVec.y, tempVec.z);
        }
        attr.needsUpdate = true;

        const tPhoton = (elapsed * (0.22 + cv.strength * 0.16) + cv.phase) % 1;
        curveScratch.getPoint(tPhoton, cv.photon.position);
      });

      // Animate Optimal Tangency Beacon
      const tb = targetState.tangencyBeacon.position;
      currentTangencyPos.x += (tb.x - currentTangencyPos.x) * morphK;
      currentTangencyPos.y += (tb.y + Math.sin(elapsed * 2.4) * 0.06 - currentTangencyPos.y) * morphK;
      currentTangencyPos.z += (tb.z - currentTangencyPos.z) * morphK;
      tangencyGroup.position.copy(currentTangencyPos);
      tangencyCrystal.rotation.y = elapsed * 1.1;
      const haloPulse = 1 + Math.sin(elapsed * 3.1) * 0.14;
      tangencyHalo.scale.set(haloPulse, haloPulse, haloPulse);

      projectLabel(
        tangencyLabelRef.current,
        tempVec.set(currentTangencyPos.x, currentTangencyPos.y + 0.68, currentTangencyPos.z),
        true,
        -18,
      );

      // Animate Golden Client Portfolio Cursor + Auto-Rebalance Shockwave Pulse
      const cp = targetState.cursorPosition;
      const cursorK = 1 - Math.exp(-10.5 * dt);
      currentCursorPos.x += (cp.x - currentCursorPos.x) * cursorK;
      currentCursorPos.y += (cp.y - currentCursorPos.y) * cursorK;
      currentCursorPos.z += (cp.z - currentCursorPos.z) * cursorK;
      cursorGroup.position.copy(currentCursorPos);
      cursorGimbal.rotation.z = -elapsed * 1.4;

      const cursorDistToTangency = currentCursorPos.distanceTo(currentTangencyPos);
      projectLabel(
        cursorLabelRef.current,
        tempVec.set(currentCursorPos.x, currentCursorPos.y + 0.42, currentCursorPos.z),
        stageW >= 480 && cursorDistToTangency > 0.72,
        16,
      );

      if (pulseTriggerRef.current !== lastPulseHandled) {
        lastPulseHandled = pulseTriggerRef.current;
        pulseAge = 0;
      }
      if (pulseAge < 1.35) {
        pulseAge += dt;
        const p = Math.min(1, pulseAge / 1.35);
        const eased = 1 - Math.pow(1 - p, 3);
        const sc = 0.65 + eased * 4.8;
        pulseRing.visible = true;
        pulseRing.position.set(currentCursorPos.x, currentCursorPos.y + 0.05, currentCursorPos.z);
        pulseRing.scale.set(sc, sc, sc);
        pulseRingMat.opacity = (1 - p) * 0.85;
      } else {
        pulseRing.visible = false;
      }

      // Animate 3D Monte Carlo 1,000-Path Wealth Ribbon Eruption
      if (fanActive) {
        rebuildMonteCarloRibbons();
        fanReveal = Math.min(1, fanReveal + dt * 2.2);
      } else {
        fanReveal = Math.max(0, fanReveal - dt * 3.0);
      }
      mcGroup.visible = fanReveal > 0.01;
      if (mcGroup.visible) {
        const eased = 1 - Math.pow(1 - fanReveal, 3);
        mcGroup.scale.set(eased, eased, eased);
        const lastYr = monteCarloRef.current.years[monteCarloRef.current.years.length - 1];
        projectLabel(
          mcP90LabelRef.current,
          tempVec.set(lastYr.p90Pos.x + 0.35, lastYr.p90Pos.y + 0.14, lastYr.p90Pos.z),
          fanReveal > 0.65,
        );
        projectLabel(
          mcP50LabelRef.current,
          tempVec.set(lastYr.p50Pos.x + 0.35, lastYr.p50Pos.y, lastYr.p50Pos.z),
          fanReveal > 0.65,
        );
        projectLabel(
          mcP10LabelRef.current,
          tempVec.set(lastYr.p10Pos.x + 0.35, lastYr.p10Pos.y - 0.14, lastYr.p10Pos.z),
          fanReveal > 0.65,
        );
      } else {
        projectLabel(mcP90LabelRef.current, tempVec, false);
        projectLabel(mcP50LabelRef.current, tempVec, false);
        projectLabel(mcP10LabelRef.current, tempVec, false);
      }

      // Project Architectural Axis Labels (hide left return axis pill when fan shifts camera down near legend)
      projectLabel(riskAxisLabelRef.current, riskAxisAnchor, stageW >= 480);
      projectLabel(returnAxisLabelRef.current, returnAxisAnchor, stageW >= 620 && fanReveal < 0.25);

      renderer.render(scene, camera);
    };

    syncLoopState();

    return () => {
      syncLoopStateRef.current = null;
      window.cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      intersectionObserver?.disconnect();
      reducedMotionQuery?.removeEventListener('change', onReducedMotionChange);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      renderer.domElement.removeEventListener('wheel', onWheel);

      disposeMcGroupChildren();
      covVisuals.forEach((v) => {
        v.line.geometry.dispose();
        (v.line.material as THREE.Material).dispose();
      });
      photonGeo.dispose();
      calmPhotonMat.dispose();
      stressPhotonMat.dispose();

      plinthGeo.dispose();
      plinthMat.dispose();
      plinthRimGeo.dispose();
      plinthRimMat.dispose();
      baseGridGeo.dispose();
      baseGridMat.dispose();

      surfaceGeo.dispose();
      surfaceMat.dispose();
      skirtGeo.dispose();
      skirtMat.dispose();
      contourGeo.dispose();
      contourMat.dispose();

      ridgeMesh.geometry.dispose();
      ridgeMat.dispose();

      orbSphereGeo.dispose();
      orbCollarGeo.dispose();
      pinGeo.dispose();
      baseRingGeo.dispose();
      pinMat.dispose();
      baseRingMat.dispose();
      collarMat.dispose();
      orbRigs.forEach((r) => r.sphereMat.dispose());

      tangencyCrystalGeo.dispose();
      tangencyCrystalMat.dispose();
      tangencyHaloGeo.dispose();
      tangencyHaloMat.dispose();
      tangencySpireGeo.dispose();
      tangencySpireMat.dispose();

      cursorCoreGeo.dispose();
      cursorCoreMat.dispose();
      cursorGimbalGeo.dispose();
      cursorGimbalMat.dispose();
      cursorStemGeo.dispose();
      pulseRingGeo.dispose();
      pulseRingMat.dispose();

      studioEnv.renderTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [handleFocusAsset, handleSurfaceWorldClick]);

  const isSevereStress = regime === 'gfc_2008';
  const metrics = surfaceState.portfolioMetrics;

  return (
    <section
      id="top"
      data-testid="frontier-3d-hero"
      className="vault-grid-bg relative border-b border-[var(--zw-border)]"
    >
      {/* Subtle Swiss Architectural Alabaster & Gold Wash */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-gradient-to-b from-[var(--zw-forest)]/[0.045] via-[var(--zw-gold)]/[0.025] to-transparent"
      />

      <div
        id="frontier-3d-stage"
        className="relative mx-auto max-w-7xl px-4 pb-6 pt-4 sm:px-6 lg:px-8 lg:pt-5"
      >
        {/* Compact Above-the-Fold Swiss Editorial Hero Masthead */}
        <div className="mb-3.5 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0 space-y-1.5">
            <div className="inline-flex max-w-full items-center gap-2 rounded-full border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-3 py-0.5 shadow-2xs">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--zw-emerald)]" />
              <span className="truncate font-mono-tabular text-[10px] font-bold tracking-[0.14em] text-[var(--zw-forest)] dark:text-[var(--zw-gold)]">
                ZENITH WEALTH v5.0 · 3D SWISS EFFICIENT FRONTIER · WEBGL PBR
              </span>
            </div>

            <h1 className="font-editorial text-3xl font-semibold tracking-tight text-[var(--zw-ink)] sm:text-4xl lg:text-[40px] lg:leading-[1.06]">
              {locale === 'vi' ? 'Đường Biên Hiệu Quả 3D & ' : 'Swiss Private Bank '}
              <span className="italic text-[var(--zw-forest)] dark:text-[var(--zw-gold)]">
                {locale === 'vi' ? 'Bề Mặt Rủi Ro — Lợi Nhuận' : '3D Risk-Yield Frontier'}
              </span>
            </h1>
          </div>

          {/* Right Authoritative Private Mandate Badge + Quick Workbench Jumps */}
          <div className="flex flex-wrap items-center gap-2.5 lg:justify-end">
            <div className="flex items-center gap-2.5 rounded-xl border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-3.5 py-2 shadow-2xs">
              <LandmarkIcon className="h-4 w-4 shrink-0 text-[var(--zw-gold)]" />
              <div className="leading-tight">
                <div className="font-mono-tabular text-[9px] font-bold uppercase tracking-[0.14em] text-[var(--zw-ink-muted)]">
                  GENEVA MANDATE AUM
                </div>
                <div className="font-mono-tabular text-sm font-bold text-[var(--zw-ink)]">
                  {formatUsdOrVnd(SWISS_FLAGSHIP_AUM_USD, currency, locale)}
                  <span className="ml-1.5 text-[10px] font-semibold text-[var(--zw-emerald)]">
                    · 36×36 PBR
                  </span>
                </div>
              </div>
            </div>

            {onSyncPortfolioToFire && (
              <button
                type="button"
                data-testid="sync-3d-to-fire"
                onClick={() =>
                  onSyncPortfolioToFire(metrics.expectedReturnPct, metrics.volatilityPct)
                }
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-3 py-2 text-[11px] font-semibold text-[var(--zw-ink)] transition-colors hover:border-[var(--zw-forest)] hover:text-[var(--zw-forest)] dark:hover:text-[var(--zw-gold)]"
              >
                <SyncIcon className="h-3.5 w-3.5 text-[var(--zw-gold)]" />
                <span>{locale === 'vi' ? 'Đồng Bộ FIRE' : 'Sync to FIRE'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Flagship 60fps Three.js PBR Stage Card */}
        <div className="zw-card relative overflow-hidden rounded-2xl border border-[var(--zw-border-strong)]">
          {/* Signature Swiss Top Gold-Emerald Hairline */}
          <div
            aria-hidden="true"
            className={`h-1 w-full bg-gradient-to-r transition-colors duration-500 ${
              isSevereStress
                ? 'from-[#B4233C] via-[#C8A24A] to-[#0B3D2E]'
                : 'from-[#0B3D2E] via-[#C8A24A] to-[#0B3D2E]'
            }`}
          />

          {/* Compact Swiss Studio Stage Header: Camera Presets + Live 500ms FPS Telemetry Pill */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--zw-border)] bg-[var(--zw-surface)] px-3.5 py-2">
            <div
              role="group"
              aria-label="3D Camera Presets"
              className="flex flex-wrap items-center gap-1"
            >
              {(
                [
                  { id: 'gallery' as const, en: 'SWISS GALLERY', vi: 'TOÀN CẢNH' },
                  { id: 'tangency' as const, en: 'TANGENCY PEAK', vi: 'ĐỈNH SHARPE' },
                  { id: 'topdown' as const, en: 'RISK-RETURN MAP', vi: 'BẢN ĐỒ RỦI RO' },
                ] as const
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  data-testid={`cam-preset-${preset.id}`}
                  aria-pressed={cameraPreset === preset.id}
                  onClick={() => handleSelectCameraPreset(preset.id)}
                  className={`font-mono-tabular cursor-pointer rounded-lg px-2 py-1 text-[10px] font-bold tracking-wider transition-colors ${
                    cameraPreset === preset.id
                      ? 'bg-[var(--zw-forest)] text-[var(--zw-forest-ink)]'
                      : 'border border-[var(--zw-border)] bg-[var(--zw-bg)] text-[var(--zw-ink-muted)] hover:border-[var(--zw-border-strong)] hover:text-[var(--zw-ink)]'
                  }`}
                >
                  {locale === 'vi' ? preset.vi : preset.en}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setIsSimPaused((prev) => !prev)}
                aria-pressed={isSimPaused}
                data-testid="frontier-3d-pause-toggle"
                title={locale === 'vi' ? 'Tạm dừng / Chạy 3D (Space)' : 'Play / Pause 3D (Space)'}
                className="font-mono-tabular cursor-pointer rounded-lg border border-[var(--zw-border)] bg-[var(--zw-bg)] px-2 py-1 text-[10px] font-bold text-[var(--zw-ink-muted)] transition-colors hover:border-[var(--zw-border-strong)] hover:text-[var(--zw-ink)]"
              >
                {isSimPaused ? (locale === 'vi' ? 'CHẠY' : 'PLAY') : (locale === 'vi' ? 'DỪNG' : 'PAUSE')}
              </button>

              {/* Throttled 500ms Live FPS / Frame-Time Telemetry Pill */}
              <span
                data-testid="fps-telemetry-pill"
                aria-label={locale === 'vi' ? 'Thông số khung hình 3D trực tiếp' : 'Live 3D FPS and Frame-Time telemetry'}
                className="font-mono-tabular inline-flex items-center gap-1.5 rounded-lg border border-[var(--zw-border-strong)] bg-[var(--zw-surface-elevated)] px-2.5 py-1 text-[10px] font-bold text-[var(--zw-ink)]"
              >
                <span
                  ref={fpsDotRef}
                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{ backgroundColor: isSimPaused ? '#C8A24A' : '#1B7A5A' }}
                />
                <span ref={fpsTextRef}>60 FPS · 16.7ms</span>
              </span>
            </div>
          </div>

          {/* 3D WebGL Gallery Viewport */}
          <div
            className={`relative h-[340px] w-full overflow-hidden sm:h-[420px] lg:h-[475px] ${
              theme === 'dark'
                ? 'bg-gradient-to-b from-[#0A110F] via-[#0E1714] to-[#131F1B]'
                : 'bg-gradient-to-b from-[#FAF8F3] via-[#F4F0E7] to-[#EAE4D6]'
            }`}
          >
            {/* Three.js Canvas Mount Target */}
            <div ref={stageContainerRef} className="h-full w-full" />

            {webglError && (
              <div className="absolute inset-0 flex items-center justify-center p-6 text-center">
                <div className="max-w-md rounded-xl border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] p-5">
                  <p className="font-editorial text-lg font-semibold text-[var(--zw-ink)]">
                    WebGL Hardware Acceleration Unavailable
                  </p>
                  <p className="mt-1 text-xs text-[var(--zw-ink-muted)]">
                    Quantitative engine telemetry and macro stress rebalancing remain live below.
                  </p>
                </div>
              </div>
            )}

            {/* 3D-Projected Razor-Sharp Swiss Typography Labels (Zero React Re-Renders @ 60fps) */}
            <div className="pointer-events-none absolute inset-0 overflow-hidden">
              {surfaceState.assetOrbs.map((orb) => {
                const isSelected = selectedAssetId === orb.id;
                return (
                  <div
                    key={orb.id}
                    ref={(el) => {
                      orbLabelRefs.current[orb.id] = el;
                    }}
                    style={{ opacity: 0 }}
                    className={`absolute left-0 top-0 whitespace-nowrap rounded-full border px-2 py-0.5 font-mono-tabular text-[10px] font-semibold shadow-sm backdrop-blur-sm transition-colors ${
                      isSelected
                        ? 'border-[#C8A24A] bg-[#0B3D2E] text-[#F7F5F0]'
                        : 'border-[#D2CBB9]/90 bg-[#FFFFFF]/88 text-[#141918] dark:border-[#31453E] dark:bg-[#0F1513]/88 dark:text-[#F5F2EA]'
                    }`}
                  >
                    <span>{orb.name}</span>
                    <span className="ml-1.5 font-bold text-[#A67C2E] dark:text-[#D4AE5E]">
                      {`${orb.weightPct}%`}
                    </span>
                  </div>
                );
              })}

              {/* Optimal Tangency Peak Callout */}
              <div
                ref={tangencyLabelRef}
                style={{ opacity: 0 }}
                className="absolute left-0 top-0 whitespace-nowrap rounded-full border border-[#C8A24A] bg-[#0B3D2E]/94 px-2.5 py-0.5 font-mono-tabular text-[9.5px] font-bold tracking-wider text-[#F7F5F0] shadow-md backdrop-blur-sm"
              >
                {`TANGENCY PEAK · SR ${surfaceState.tangencyBeacon.metrics.sharpeRatio.toFixed(2)}`}
              </div>

              {/* Client Portfolio Active Cursor Callout */}
              <div
                ref={cursorLabelRef}
                style={{ opacity: 0 }}
                className="absolute left-0 top-0 whitespace-nowrap rounded-full border border-[#0B3D2E] bg-[#FFFDF8]/94 px-2 py-0.5 font-mono-tabular text-[9px] font-bold tracking-wider text-[#0B3D2E] shadow-sm backdrop-blur-sm dark:border-[#D4AE5E] dark:bg-[#0F1513]/92 dark:text-[#E5C886]"
              >
                {`CLIENT · SR ${metrics.sharpeRatio.toFixed(2)}`}
              </div>

              {/* Architectural Axis Labels */}
              <div
                ref={riskAxisLabelRef}
                style={{ opacity: 0 }}
                className="absolute left-0 top-0 whitespace-nowrap rounded border border-[#D2CBB9]/80 bg-[#F7F5F0]/85 px-2 py-0.5 font-mono-tabular text-[9.5px] font-bold tracking-[0.12em] text-[#0B3D2E] dark:border-[#31453E] dark:bg-[#0F1513]/85 dark:text-[#D4AE5E]"
              >
                {`RISK σ: ${RISK_MIN_PCT}% → ${RISK_MAX_PCT}%`}
              </div>
              <div
                ref={returnAxisLabelRef}
                style={{ opacity: 0 }}
                className="absolute left-0 top-0 whitespace-nowrap rounded border border-[#D2CBB9]/80 bg-[#F7F5F0]/85 px-2 py-0.5 font-mono-tabular text-[9.5px] font-bold tracking-[0.12em] text-[#0B3D2E] dark:border-[#31453E] dark:bg-[#0F1513]/85 dark:text-[#D4AE5E]"
              >
                {`RETURN μ: ${RETURN_MIN_PCT}% → ${RETURN_MAX_PCT}%`}
              </div>

              {/* 3D Monte Carlo Terminal Year-20 Ribbon Badges */}
              <div
                ref={mcP90LabelRef}
                style={{ opacity: 0 }}
                className="absolute left-0 top-0 whitespace-nowrap rounded-full border border-[#C8A24A] bg-[#FFFDF8]/94 px-2 py-0.5 font-mono-tabular text-[10px] font-bold text-[#8E6A1C] shadow-sm dark:bg-[#0F1513]/92 dark:text-[#E5C36F]"
              >
                {`Y20 P90 ${formatUsdOrVnd(monteCarlo3D.terminalP90Usd, currency, locale)}`}
              </div>
              <div
                ref={mcP50LabelRef}
                style={{ opacity: 0 }}
                className="absolute left-0 top-0 whitespace-nowrap rounded-full border border-[#0B3D2E] bg-[#0B3D2E]/92 px-2 py-0.5 font-mono-tabular text-[10px] font-bold text-[#F7F5F0] shadow-sm"
              >
                {`Y20 P50 ${formatUsdOrVnd(monteCarlo3D.terminalP50Usd, currency, locale)}`}
              </div>
              <div
                ref={mcP10LabelRef}
                style={{ opacity: 0 }}
                className={`absolute left-0 top-0 whitespace-nowrap rounded-full border px-2 py-0.5 font-mono-tabular text-[10px] font-bold shadow-sm ${
                  isSevereStress
                    ? 'border-[#B4233C] bg-[#FFF5F6]/94 text-[#B4233C]'
                    : 'border-[#1B7A5A] bg-[#F4FBF8]/94 text-[#0B5E42]'
                }`}
              >
                {`Y20 P10 ${formatUsdOrVnd(monteCarlo3D.terminalP10Usd, currency, locale)}`}
              </div>
            </div>

            {/* Top-Left Minimal Regime Pill + Direct Interaction Hint */}
            <div className="pointer-events-none absolute left-3 top-3 flex max-w-[calc(100%-24px)] flex-col gap-1.5 sm:max-w-xs">
              <div
                data-testid="frontier-3d-regime-badge"
                className={`inline-flex w-fit items-center gap-2 rounded-full border px-3 py-1 font-mono-tabular text-[10px] font-bold tracking-[0.12em] shadow-xs backdrop-blur-md ${
                  isSevereStress
                    ? 'border-[#B4233C]/65 bg-[#FFF5F6]/92 text-[#B4233C] dark:bg-[#2A1016]/92 dark:text-[#FB7185]'
                    : regime === 'baseline'
                      ? 'border-[#0B3D2E]/30 bg-[#FFFFFF]/92 text-[#0B3D2E] dark:border-[#D4AE5E]/40 dark:bg-[#0F1513]/90 dark:text-[#D4AE5E]'
                      : 'border-[#A67C2E]/55 bg-[#FFFBF2]/92 text-[#8C651C] dark:bg-[#241D0E]/90 dark:text-[#E5C36F]'
                }`}
              >
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    isSevereStress
                      ? 'bg-[#B4233C]'
                      : regime === 'baseline'
                        ? 'bg-[#1B7A5A]'
                        : 'bg-[#C8A24A]'
                  }`}
                />
                <span>{surfaceState.regime.code}</span>
              </div>
              <div className="hidden w-fit rounded-lg border border-[var(--zw-border)]/80 bg-[var(--zw-surface)]/85 px-2.5 py-1 text-[10.5px] font-medium text-[var(--zw-ink-muted)] backdrop-blur-md sm:block">
                {lastInteractionNote ??
                  (locale === 'vi'
                    ? 'Nhấp trực tiếp bề mặt 3D hoặc Asset Orb để phân bổ · Kéo để xoay'
                    : 'Click directly on 3D surface or any Asset Orb to allocate · Drag to orbit')}
              </div>
            </div>

            {/* Top-Right Compact Swiss Quantitative HUD Card (Desktop/Tablet) */}
            <div
              data-testid="frontier-3d-hud"
              className="absolute right-3 top-3 hidden w-[278px] rounded-xl border border-[var(--zw-border-strong)] bg-[var(--zw-surface)]/92 p-3 shadow-lg backdrop-blur-md sm:block"
            >
              <div className="flex items-center justify-between gap-2 border-b border-[var(--zw-border)] pb-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  <ActivityIcon className="h-3.5 w-3.5 shrink-0 text-[var(--zw-gold)]" />
                  <span className="whitespace-nowrap font-mono-tabular text-[10px] font-bold tracking-[0.1em] text-[var(--zw-ink)]">
                    LIVE RISK-YIELD HUD
                  </span>
                </div>
                <span
                  className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 font-mono-tabular text-[9.5px] font-bold ${
                    metrics.efficiencyPct >= 97
                      ? 'bg-[#C8A24A]/20 text-[#8B661B] dark:text-[#E5C36F]'
                      : 'bg-[var(--zw-forest-soft)] text-[var(--zw-forest)] dark:text-[var(--zw-gold)]'
                  }`}
                >
                  {metrics.efficiencyPct >= 97 ? 'OPTIMAL 100%' : `EFF ${metrics.efficiencyPct}%`}
                </span>
              </div>

              <div className="mt-2 grid grid-cols-2 gap-2">
                <div className="rounded-lg border border-[var(--zw-border)] bg-[var(--zw-bg)]/80 px-2.5 py-1.5">
                  <div className="font-mono-tabular text-[9px] font-semibold uppercase tracking-wider text-[var(--zw-ink-muted)]">
                    SHARPE RATIO
                  </div>
                  <div
                    data-testid="hud-sharpe"
                    className={`mt-0.5 font-mono-tabular text-base font-bold ${
                      metrics.sharpeRatio < 0.35
                        ? 'text-[var(--zw-crimson)]'
                        : 'text-[var(--zw-forest)] dark:text-[var(--zw-emerald)]'
                    }`}
                  >
                    {metrics.sharpeRatio.toFixed(2)}
                  </div>
                </div>

                <div className="rounded-lg border border-[var(--zw-border)] bg-[var(--zw-bg)]/80 px-2.5 py-1.5">
                  <div className="whitespace-nowrap font-mono-tabular text-[9px] font-semibold tracking-wider text-[var(--zw-ink-muted)]">
                    RETURN μ / RISK σ
                  </div>
                  <div
                    data-testid="hud-return-risk"
                    className="mt-0.5 whitespace-nowrap font-mono-tabular text-sm font-bold text-[var(--zw-ink)]"
                  >
                    {`${metrics.expectedReturnPct.toFixed(1)}% / ${metrics.volatilityPct.toFixed(1)}%`}
                  </div>
                </div>

                <div
                  className={`rounded-lg border px-2.5 py-1.5 ${
                    metrics.portfolioDrawdownPct <= -12
                      ? 'border-[#B4233C]/45 bg-[#B4233C]/10'
                      : 'border-[var(--zw-border)] bg-[var(--zw-bg)]/80'
                  }`}
                >
                  <div className="font-mono-tabular text-[9px] font-semibold uppercase tracking-wider text-[var(--zw-ink-muted)]">
                    DRAWDOWN
                  </div>
                  <div
                    data-testid="hud-drawdown"
                    className={`mt-0.5 font-mono-tabular text-sm font-bold ${
                      metrics.portfolioDrawdownPct <= -12
                        ? 'text-[var(--zw-crimson)]'
                        : metrics.portfolioDrawdownPct >= 0
                          ? 'text-[var(--zw-emerald)]'
                          : 'text-[var(--zw-ink)]'
                    }`}
                  >
                    {`${metrics.portfolioDrawdownPct > 0 ? '+' : ''}${metrics.portfolioDrawdownPct.toFixed(1)}%`}
                  </div>
                </div>

                <div className="rounded-lg border border-[var(--zw-border)] bg-[var(--zw-bg)]/80 px-2.5 py-1.5">
                  <div className="font-mono-tabular text-[9px] font-semibold uppercase tracking-wider text-[var(--zw-ink-muted)]">
                    95% ANNUAL VaR
                  </div>
                  <div
                    data-testid="hud-var95"
                    className={`mt-0.5 font-mono-tabular text-sm font-bold ${
                      metrics.var95Pct <= -20 ? 'text-[var(--zw-crimson)]' : 'text-[var(--zw-gold)]'
                    }`}
                  >
                    {`${metrics.var95Pct.toFixed(1)}%`}
                  </div>
                </div>
              </div>

              {rebalanceReceipt && (
                <div
                  data-testid="hud-tax-alpha-pill"
                  className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-[#C8A24A]/70 bg-gradient-to-r from-[#0B3D2E] to-[#145843] px-2.5 py-1.5 text-[#F7F5F0]"
                >
                  <div className="min-w-0">
                    <div className="font-mono-tabular text-[8.5px] font-semibold tracking-wider text-[#E5C886]">
                      TAX-LOSS HARVEST ALPHA
                    </div>
                    <div className="font-mono-tabular text-xs font-bold">
                      {`Tax Alpha ${rebalanceReceipt.taxAlphaFormatted}`}
                    </div>
                  </div>
                  <span className="shrink-0 rounded bg-[#C8A24A]/25 px-1.5 py-0.5 font-mono-tabular text-[9.5px] font-bold text-[#F6DF9C]">
                    {`SR +${rebalanceReceipt.sharpeUplift.toFixed(2)}`}
                  </span>
                </div>
              )}
            </div>

            {/* Bottom-Left Subtle Legend + Reset View Button */}
            <div className="absolute bottom-3 left-3 flex items-center gap-2">
              <button
                type="button"
                onClick={handleResetView}
                data-testid="reset-3d-camera"
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--zw-border-strong)] bg-[var(--zw-surface)]/90 px-2.5 py-1 font-mono-tabular text-[10px] font-semibold text-[var(--zw-ink)] shadow-2xs backdrop-blur-md transition-colors hover:border-[var(--zw-gold)] hover:text-[var(--zw-gold)]"
              >
                <RefreshIcon className="h-3 w-3" />
                <span>Reset Orbit</span>
              </button>

              <div className="hidden items-center gap-2 rounded-lg border border-[var(--zw-border)]/80 bg-[var(--zw-surface)]/85 px-2.5 py-1 font-mono-tabular text-[9.5px] text-[var(--zw-ink-muted)] backdrop-blur-md md:inline-flex">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-[#1B7A5A]" />
                  <span>Sage Utility</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-[#0B3D2E]" />
                  <span>Emerald Ridge</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-[#C8A24A]" />
                  <span>Tangency Gold</span>
                </span>
                {regime !== 'baseline' && (
                  <span className="inline-flex items-center gap-1 font-semibold text-[#B4233C]">
                    <span className="h-2 w-2 rounded-full bg-[#B4233C]" />
                    <span>Drawdown Shock</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Mobile Compact Quantitative HUD (Shown cleanly below canvas on < 640px so canvas stays unobstructed) */}
          <div className="grid grid-cols-2 gap-2 border-t border-[var(--zw-border)] bg-[var(--zw-bg)]/75 p-3 sm:hidden">
            <div className="rounded-lg border border-[var(--zw-border)] bg-[var(--zw-surface)] px-2.5 py-1.5">
              <div className="font-mono-tabular text-[9px] font-semibold text-[var(--zw-ink-muted)]">
                SHARPE / EFF
              </div>
              <div className="font-mono-tabular text-sm font-bold text-[var(--zw-forest)] dark:text-[var(--zw-emerald)]">
                {`${metrics.sharpeRatio.toFixed(2)} · ${metrics.efficiencyPct}%`}
              </div>
            </div>
            <div className="rounded-lg border border-[var(--zw-border)] bg-[var(--zw-surface)] px-2.5 py-1.5">
              <div className="font-mono-tabular text-[9px] font-semibold text-[var(--zw-ink-muted)]">
                RETURN μ / RISK σ
              </div>
              <div className="font-mono-tabular text-sm font-bold text-[var(--zw-ink)]">
                {`${metrics.expectedReturnPct.toFixed(1)}% / ${metrics.volatilityPct.toFixed(1)}%`}
              </div>
            </div>
            <div className="rounded-lg border border-[var(--zw-border)] bg-[var(--zw-surface)] px-2.5 py-1.5">
              <div className="font-mono-tabular text-[9px] font-semibold text-[var(--zw-ink-muted)]">
                DRAWDOWN
              </div>
              <div
                className={`font-mono-tabular text-sm font-bold ${
                  metrics.portfolioDrawdownPct <= -12
                    ? 'text-[var(--zw-crimson)]'
                    : 'text-[var(--zw-ink)]'
                }`}
              >
                {`${metrics.portfolioDrawdownPct > 0 ? '+' : ''}${metrics.portfolioDrawdownPct.toFixed(1)}%`}
              </div>
            </div>
            <div className="rounded-lg border border-[var(--zw-border)] bg-[var(--zw-surface)] px-2.5 py-1.5">
              <div className="font-mono-tabular text-[9px] font-semibold text-[var(--zw-ink-muted)]">
                95% VaR
              </div>
              <div className="font-mono-tabular text-sm font-bold text-[var(--zw-gold)]">
                {`${metrics.var95Pct.toFixed(1)}%`}
              </div>
            </div>
          </div>

          {/* Primary Institutional Control Dock: Macro Stress Deformers + Auto-Rebalance TLH + 3D Monte Carlo Fan */}
          <div className="space-y-3 border-t border-[var(--zw-border)] bg-[var(--zw-surface)] p-3.5 sm:p-4">
            <div className="flex flex-col gap-2.5 xl:flex-row xl:items-center xl:justify-between">
              {/* 4 One-Click Macro Stress Deformer Buttons */}
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Macro Stress Regimes">
                <span className="mr-1 hidden font-mono-tabular text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--zw-ink-muted)] sm:inline">
                  MACRO SHOCK
                </span>
                {MACRO_REGIME_LIST.map((item) => {
                  const active = regime === item.id;
                  const isShockBtn = item.id === 'gfc_2008';
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-testid={`regime-${item.id}`}
                      onClick={() => handleSelectRegime(item.id)}
                      className={`cursor-pointer rounded-lg border px-2.5 py-1.5 font-mono-tabular text-[11px] font-bold tracking-wide transition-all ${
                        active
                          ? isShockBtn
                            ? 'border-[#B4233C] bg-[#B4233C] text-white shadow-xs'
                            : 'border-[var(--zw-forest)] bg-[var(--zw-forest)] text-[var(--zw-forest-ink)] shadow-xs'
                          : 'border-[var(--zw-border-strong)] bg-[var(--zw-bg)] text-[var(--zw-ink)] hover:border-[var(--zw-gold)] hover:text-[var(--zw-forest)] dark:hover:text-[var(--zw-gold)]'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>

              {/* 2 Signature Quantitative Action Triggers */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="btn-auto-rebalance"
                  onClick={handleAutoRebalanceTaxHarvest}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#C8A24A] bg-[#0B3D2E] px-3 py-1.5 font-mono-tabular text-[11px] font-bold tracking-wide text-[#F7F5F0] shadow-xs transition-all hover:bg-[#13523F]"
                >
                  <SparklesIcon className="h-3.5 w-3.5 text-[#E5C36F]" />
                  <span>AUTO-REBALANCE + TAX-LOSS HARVEST</span>
                </button>

                <button
                  type="button"
                  data-testid="btn-monte-carlo-fan"
                  aria-pressed={showMonteCarloFan}
                  onClick={handleToggleMonteCarloFan}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 font-mono-tabular text-[11px] font-bold tracking-wide transition-all ${
                    showMonteCarloFan
                      ? 'border-[#C8A24A] bg-[#C8A24A] text-[#141918] shadow-xs'
                      : 'border-[var(--zw-border-strong)] bg-[var(--zw-bg)] text-[var(--zw-ink)] hover:border-[var(--zw-gold)] hover:text-[var(--zw-gold)]'
                  }`}
                >
                  <LayersIcon className="h-3.5 w-3.5" />
                  <span>3D MONTE CARLO FAN</span>
                </button>
              </div>
            </div>

            {/* Active Rebalance / Monte Carlo Telemetry Readout Strip */}
            {(rebalanceReceipt || showMonteCarloFan) && (
              <div className="grid gap-2.5 md:grid-cols-2">
                {rebalanceReceipt && (
                  <div
                    data-testid="rebalance-tax-alpha-banner"
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#C8A24A]/65 bg-[var(--zw-gold-soft)] px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-2.5">
                      <ShieldCheckIcon className="h-4 w-4 shrink-0 text-[var(--zw-forest)] dark:text-[var(--zw-gold)]" />
                      <div>
                        <div className="font-mono-tabular text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--zw-gold)]">
                          TANGENCY REBALANCE &amp; TAX-LOSS HARVEST EXECUTED
                        </div>
                        <div className="font-mono-tabular text-xs font-bold text-[var(--zw-ink)]">
                          {`Tax Alpha ${rebalanceReceipt.taxAlphaFormatted} · Sharpe ${rebalanceReceipt.sharpeBefore.toFixed(2)} -> ${rebalanceReceipt.sharpeAfter.toFixed(2)} · Drawdown ${rebalanceReceipt.drawdownBeforePct.toFixed(1)}% -> ${rebalanceReceipt.drawdownAfterPct > 0 ? '+' : ''}${rebalanceReceipt.drawdownAfterPct.toFixed(1)}%`}
                        </div>
                      </div>
                    </div>
                    <span className="rounded-md bg-[#0B3D2E] px-2 py-0.5 font-mono-tabular text-[10px] font-bold text-[#E5C886]">
                      {`TURNOVER ${rebalanceReceipt.turnoverPct.toFixed(0)}% · ΣΔ=0`}
                    </span>
                  </div>
                )}

                {showMonteCarloFan && (
                  <div
                    data-testid="mc-ribbon-summary"
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--zw-forest)]/30 bg-[var(--zw-forest-soft)] px-3.5 py-2.5 ${
                      rebalanceReceipt ? '' : 'md:col-span-2'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <TrendUpIcon className="h-4 w-4 shrink-0 text-[var(--zw-forest)] dark:text-[var(--zw-emerald)]" />
                      <div>
                        <div className="font-mono-tabular text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--zw-forest)] dark:text-[var(--zw-gold)]">
                          {`3D MONTE CARLO 1,000-PATH WEALTH RIBBON · ${monteCarlo3D.horizonYears}Y HORIZON`}
                        </div>
                        <div className="font-mono-tabular text-xs font-bold text-[var(--zw-ink)]">
                          {`P90 ${formatUsdOrVnd(monteCarlo3D.terminalP90Usd, currency, locale)} · P50 ${formatUsdOrVnd(monteCarlo3D.terminalP50Usd, currency, locale)} · P10 ${formatUsdOrVnd(monteCarlo3D.terminalP10Usd, currency, locale)}`}
                        </div>
                      </div>
                    </div>
                    <span className="rounded-md border border-[var(--zw-emerald)]/40 bg-[var(--zw-surface)] px-2 py-0.5 font-mono-tabular text-[10px] font-bold text-[var(--zw-emerald)]">
                      {`2.5× GOAL PROB ${monteCarlo3D.successProbabilityPct.toFixed(1)}%`}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* 5 Interactive Swiss Asset-Class Orb Chips (2-Way Synced with 3D WebGL Orbs) */}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {SWISS_ASSET_IDS.map((assetId) => {
                const orb = surfaceState.assetOrbs.find((o) => o.id === assetId);
                if (!orb) return null;
                const focused = selectedAssetId === assetId;
                const delta = rebalanceReceipt?.deltasPct[assetId];
                return (
                  <button
                    key={assetId}
                    type="button"
                    data-testid={`orb-chip-${assetId}`}
                    onClick={() => handleFocusAsset(assetId)}
                    className={`min-w-0 cursor-pointer rounded-xl border p-2 text-left transition-all ${
                      focused
                        ? 'border-[#C8A24A] bg-[var(--zw-forest-soft)] ring-1 ring-[#C8A24A]/50'
                        : 'border-[var(--zw-border)] bg-[var(--zw-bg)]/70 hover:border-[var(--zw-gold)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/60 shadow-2xs"
                          style={{ backgroundColor: orb.orbColorHex }}
                        />
                        <span className="truncate text-[11px] font-semibold text-[var(--zw-ink)]">
                          {orb.name}
                        </span>
                      </span>
                      <span className="shrink-0 font-mono-tabular text-xs font-bold text-[var(--zw-forest)] dark:text-[var(--zw-gold)]">
                        {`${orb.weightPct}%`}
                      </span>
                    </div>

                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--zw-border)]/70">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.max(4, orb.weightPct)}%`,
                          backgroundColor: orb.orbColorHex,
                        }}
                      />
                    </div>

                    <div className="mt-1 flex items-center justify-between gap-1 font-mono-tabular text-[9.5px] text-[var(--zw-ink-muted)]">
                      <span className="truncate">{`μ ${orb.expectedReturnPct.toFixed(1)}% · σ ${orb.volatilityPct.toFixed(1)}%`}</span>
                      {delta !== undefined && delta !== 0 ? (
                        <span
                          className={`shrink-0 font-bold ${
                            delta > 0 ? 'text-[var(--zw-emerald)]' : 'text-[var(--zw-crimson)]'
                          }`}
                        >
                          {`${delta > 0 ? '+' : ''}${delta}%`}
                        </span>
                      ) : (
                        <span className="shrink-0 truncate text-[9px] text-[var(--zw-gold)]">
                          {orb.ticker}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
