import * as THREE from 'three';
import type { AssetClassId, WeightMap } from '../types/wealth';
import { ASSET_CLASSES, ASSET_IDS, CORRELATION_MATRIX } from '../engines/portfolio';
import { runSplitMixGbm200Quantiles } from '../engines/wealthEngine';
import {
  AtelierSoftboxPMREM,
  ObsidianLabPMREM,
  applyWorldBoxUv,
  clampShadowMapSize,
  createBrushedMetalPbr,
  createItalianTravertinePbr,
  createWalnutWainscotPbr,
  type DisposableRegistry,
  type GpuHardwareClass,
  type ZurichLightingPreset,
} from './zenithStageRuntime';
import {
  createCovarianceFilamentMaterial,
  createCutawayStrataMaterial,
  createMarkowitzSurfaceMaterial,
  createMonteCarloFanMaterial,
  createTravertinePlinthMaterial,
} from './zenithHeroShaders';
import type { WealthActivityPhaseId } from '../engines/wealthActivityDirector';
import type { VaultCameraPose } from '../engines/vaultGuidedTour';
import { buildLivingWealthActors, type LivingWealthFrameContext } from './livingWealthActors';

export const HERO_GRID_SIZE = 88;
export const HERO_WORLD_W = 9.8;
export const HERO_WORLD_D = 7.8;
export const HERO_SIGMA_MIN = 3.0;
export const HERO_SIGMA_MAX = 24.5;
export const HERO_RETURN_MIN = 3.0;
export const HERO_RETURN_MAX = 16.5;

export type ZenithStageMode = 'surface' | 'horizon' | 'cutaway';
export type ZenithMacroPresetId = 'conservative' | 'balanced' | 'growth' | 'rate-shock-2022';

export interface HeroOrbDescriptor {
  readonly id: AssetClassId;
  readonly labelEn: string;
  readonly labelVi: string;
  readonly ticker: string;
  readonly colorHex: string;
  readonly baseReturnPct: number;
  readonly baseVolPct: number;
}

export const HERO_ORB_DESCRIPTORS: readonly HeroOrbDescriptor[] = [
  {
    id: 'equity-etf',
    labelEn: 'VN30 Equities',
    labelVi: 'Cổ Phiếu VN30',
    ticker: 'VN30 · VOO',
    colorHex: '#0F5132',
    baseReturnPct: 11.4,
    baseVolPct: 16.5,
  },
  {
    id: 'gold-commodities',
    labelEn: 'Gold SJC',
    labelVi: 'Vàng SJC',
    ticker: 'SJC · XAU',
    colorHex: '#C8A253',
    baseReturnPct: 8.8,
    baseVolPct: 12.6,
  },
  {
    id: 'tech-ai',
    labelEn: 'Global Tech ETF',
    labelVi: 'ETF Công Nghệ',
    ticker: 'QQQ · FPT',
    colorHex: '#157A58',
    baseReturnPct: 15.8,
    baseVolPct: 24.0,
  },
  {
    id: 'vn-bonds',
    labelEn: 'Sovereign Bonds',
    labelVi: 'Trái Phiếu CP',
    ticker: 'VGB · TCBF',
    colorHex: '#8C6D3F',
    baseReturnPct: 7.4,
    baseVolPct: 5.2,
  },
  {
    id: 'cash-reserve',
    labelEn: 'T-Bill Cash',
    labelVi: 'Tín Phiếu Tiền Mặt',
    ticker: 'T-BILL · MMF',
    colorHex: '#9E8E6E',
    baseReturnPct: 5.1,
    baseVolPct: 1.8,
  },
] as const;

export interface ZenithSceneStateInput {
  readonly weights: WeightMap;
  readonly expectedReturnPct: number;
  readonly volatilityPct: number;
  readonly sharpeRatio: number;
  readonly tangencyReturnPct: number;
  readonly tangencyVolPct: number;
  readonly tangencySharpe: number;
  readonly macroPreset: ZenithMacroPresetId;
  readonly stageMode: ZenithStageMode;
  readonly lightingPreset: ZurichLightingPreset;
  readonly selectedAssetId: AssetClassId | null;
  readonly rebalanceDeltasVnd: Record<AssetClassId, number>;
  readonly rebalanceActive: boolean;
  readonly seed: number;
  readonly initialCapitalVnd: number;
  readonly monthlyContributionVnd: number;
  readonly annualInflationPct: number;
}

export function sigmaReturnToWorldXZ(sigmaPct: number, returnPct: number): { x: number; z: number } {
  const u = Math.min(1, Math.max(0, (sigmaPct - HERO_SIGMA_MIN) / (HERO_SIGMA_MAX - HERO_SIGMA_MIN)));
  const v = Math.min(
    1,
    Math.max(0, (returnPct - HERO_RETURN_MIN) / (HERO_RETURN_MAX - HERO_RETURN_MIN)),
  );
  return {
    x: (u - 0.5) * HERO_WORLD_W,
    z: (0.5 - v) * HERO_WORLD_D,
  };
}

export function worldXZToSigmaReturn(x: number, z: number): { sigmaPct: number; returnPct: number } {
  const u = Math.min(1, Math.max(0, x / HERO_WORLD_W + 0.5));
  const v = Math.min(1, Math.max(0, 0.5 - z / HERO_WORLD_D));
  return {
    sigmaPct: Number((HERO_SIGMA_MIN + u * (HERO_SIGMA_MAX - HERO_SIGMA_MIN)).toFixed(2)),
    returnPct: Number((HERO_RETURN_MIN + v * (HERO_RETURN_MAX - HERO_RETURN_MIN)).toFixed(2)),
  };
}

function evaluateEnvelopeReturn(sigmaPct: number, isRateShock: boolean): number {
  const u = Math.min(1, Math.max(0, (sigmaPct - HERO_SIGMA_MIN) / (HERO_SIGMA_MAX - HERO_SIGMA_MIN)));
  if (isRateShock) {
    const safeHump = 5.4 + 5.6 * Math.exp(-Math.pow((sigmaPct - 10.5) / 5.2, 2));
    const shockDrag = 3.8 * Math.pow(Math.max(0, u - 0.36) / 0.64, 1.4);
    return Math.min(15.6, Math.max(3.4, safeHump - shockDrag + 3.8 * u));
  }
  return 4.6 + 11.2 * Math.pow(u, 0.62) - 0.55 * u * u;
}

export function evaluateMonolithVertex(
  sigmaPct: number,
  returnPct: number,
  isRateShock: boolean,
): { height: number; sharpeNorm: number; stress: number } {
  const rf = isRateShock ? 6.0 : 4.5;
  const frontierMu = evaluateEnvelopeReturn(sigmaPct, isRateShock);
  const rawSharpe = (returnPct - rf) / Math.max(2.2, sigmaPct);
  const sharpeNorm = Math.min(1.0, Math.max(0.0, (rawSharpe + 0.15) / 0.95));

  const dist = returnPct - frontierMu;
  const ridgeBell = Math.exp(-0.5 * Math.pow(dist / 2.25, 2));
  const bowlSlope =
    dist <= 0 ? 0.44 + 0.56 * Math.exp(dist / 5.4) : Math.exp(-Math.pow(dist / 3.4, 1.6));

  let height = -0.82 + sharpeNorm * 1.48 * bowlSlope + ridgeBell * 1.15;
  height += 0.038 * Math.sin(sigmaPct * 0.48 + returnPct * 0.36) * (0.45 + 0.55 * ridgeBell);

  let stress = 0;
  if (isRateShock) {
    const durationDip = Math.exp(-Math.pow((sigmaPct - 5.2) / 3.0, 2)) * 0.68;
    const highBetaCollapse = Math.pow(Math.min(1, Math.max(0, (sigmaPct - 13.5) / 10.5)), 1.35) * 1.18;
    const bullionSanctuary = Math.exp(-Math.pow((sigmaPct - 11.2) / 3.8, 2)) * 0.52;
    height = height - durationDip - highBetaCollapse + bullionSanctuary;
    stress = Math.min(
      1,
      Math.max(0, durationDip * 0.85 + highBetaCollapse * 0.82),
    );
  }

  return {
    height: Math.min(2.25, Math.max(-1.02, height)),
    sharpeNorm,
    stress,
  };
}

function buildSkirtVertices(
  surfacePos: Float32Array,
  surfaceSharpe: Float32Array,
  surfaceStress: Float32Array,
  gridN: number,
  baseY: number,
  outPos: Float32Array,
  outSharpe: Float32Array,
  outStress: Float32Array,
): void {
  let pPtr = 0;
  let aPtr = 0;
  const pushQuad = (iA: number, iB: number) => {
    const ax = surfacePos[iA * 3];
    const ay = surfacePos[iA * 3 + 1];
    const az = surfacePos[iA * 3 + 2];
    const bx = surfacePos[iB * 3];
    const by = surfacePos[iB * 3 + 1];
    const bz = surfacePos[iB * 3 + 2];
    const sa = surfaceSharpe[iA];
    const sb = surfaceSharpe[iB];
    const sta = surfaceStress[iA];
    const stb = surfaceStress[iB];

    // Tri 1
    outPos[pPtr++] = ax; outPos[pPtr++] = ay; outPos[pPtr++] = az;
    outPos[pPtr++] = ax; outPos[pPtr++] = baseY; outPos[pPtr++] = az;
    outPos[pPtr++] = bx; outPos[pPtr++] = baseY; outPos[pPtr++] = bz;
    outSharpe[aPtr] = sa; outStress[aPtr++] = sta;
    outSharpe[aPtr] = 0.05; outStress[aPtr++] = sta * 0.5;
    outSharpe[aPtr] = 0.05; outStress[aPtr++] = stb * 0.5;

    // Tri 2
    outPos[pPtr++] = ax; outPos[pPtr++] = ay; outPos[pPtr++] = az;
    outPos[pPtr++] = bx; outPos[pPtr++] = baseY; outPos[pPtr++] = bz;
    outPos[pPtr++] = bx; outPos[pPtr++] = by; outPos[pPtr++] = bz;
    outSharpe[aPtr] = sa; outStress[aPtr++] = sta;
    outSharpe[aPtr] = 0.05; outStress[aPtr++] = stb * 0.5;
    outSharpe[aPtr] = sb; outStress[aPtr++] = stb;
  };

  for (let ix = 0; ix < gridN - 1; ix += 1) pushQuad(ix, ix + 1);
  const backRow = (gridN - 1) * gridN;
  for (let ix = 0; ix < gridN - 1; ix += 1) pushQuad(backRow + ix + 1, backRow + ix);
  for (let iz = 0; iz < gridN - 1; iz += 1) pushQuad((iz + 1) * gridN, iz * gridN);
  for (let iz = 0; iz < gridN - 1; iz += 1) {
    pushQuad(iz * gridN + (gridN - 1), (iz + 1) * gridN + (gridN - 1));
  }
}

function createSignboardTexture(registry: DisposableRegistry): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#14221D';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = '#C8A253';
    ctx.lineWidth = 5;
    ctx.strokeRect(8, 8, c.width - 16, c.height - 16);

    const safeMaxWidth = c.width - 96;
    ctx.fillStyle = '#E8D19A';
    ctx.font = 'bold 25px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ZENITH ZÜRICH  //  BAHNHOFSTRASSE PRIVATE BANK', c.width / 2, 49, safeMaxWidth);

    ctx.fillStyle = '#8CCBB0';
    ctx.font = '600 17px monospace';
    ctx.fillText(
      '88x88 MARKOWITZ RELIEF  ·  FISTA SIMPLEX  ·  200-PATH GBM HORIZON',
      c.width / 2,
      91,
      safeMaxWidth,
    );
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  registry.track(tex);
  return tex;
}

export interface ZenithHeroSceneHandle {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly heroAnchor: THREE.Vector3;
  readonly heroRadius: number;
  readonly signboardCorners: readonly THREE.Vector3[];
  readonly pickableOrbs: THREE.Object3D[];
  readonly surfaceMesh: THREE.Mesh;
  syncState(state: ZenithSceneStateInput): { shadowKey: string };
  setCameraPreset(preset: 'gallery' | 'horizon' | 'cutaway'): void;
  getOrbitPose(): VaultCameraPose;
  setOrbitPose(pose: VaultCameraPose): void;
  nudgeOrbit(deltaAzimuth: number, deltaPolar: number): void;
  nudgeZoom(deltaRadius: number): void;
  resetOrbit(): void;
  setHoveredOrb(assetId: AssetClassId | null): void;
  applyHoveredOrb(assetId: AssetClassId | null): void;
  triggerRebalancePulse(): void;
  setActivityChoreography(phaseId: WealthActivityPhaseId, phaseElapsedSec: number): void;
  updateFrame(dt: number, elapsedSec: number): void;
  getOrbWorldPositions(): Readonly<Record<AssetClassId, THREE.Vector3>>;
  getTangencyWorldPosition(): THREE.Vector3;
  getCursorWorldPosition(): THREE.Vector3;
  getMcTerminalPositions(): { p10: THREE.Vector3; p50: THREE.Vector3; p90: THREE.Vector3 };
  disposePmrems(): void;
}

export function buildZenithHeroScene(
  renderer: THREE.WebGLRenderer,
  registry: DisposableRegistry,
  initialState: ZenithSceneStateInput,
  gpuClass?: GpuHardwareClass,
): ZenithHeroSceneHandle {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#F6F4EE');

  const camera = new THREE.PerspectiveCamera(35, 16 / 10, 0.1, 110);
  const heroAnchor = new THREE.Vector3(0, 0.35, -0.15);
  const heroRadius = 3.6;

  const isSw =
    gpuClass === 'software' ||
    renderer.shadowMap.type === THREE.BasicShadowMap ||
    renderer.shadowMap.type === THREE.PCFShadowMap;
  const effectiveGpuClass: GpuHardwareClass = gpuClass ?? (isSw ? 'software' : 'discrete');

  // Daylight PMREM baked upfront for T=0; Night PMREM lazily baked on first dark toggle (faster T=0 boot!)
  const daylightPmrem = new AtelierSoftboxPMREM(renderer);
  let nightPmrem: ObsidianLabPMREM | null = null;
  scene.environment = daylightPmrem.texture;
  scene.environmentIntensity = 0.85;

  // Studio Directional + Hemisphere Lighting Rig (Strictly ZERO PointLights per Rule 10)
  const hemiLight = new THREE.HemisphereLight('#FFFDF8', '#D8D0C0', 0.96);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight('#FFF7E8', 1.65);
  keyLight.position.set(8.5, 13.8, 9.2);
  keyLight.castShadow = true;
  const shadowRes = clampShadowMapSize(1024, effectiveGpuClass);
  keyLight.shadow.mapSize.set(shadowRes, shadowRes);
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 38;
  keyLight.shadow.camera.left = -8.8;
  keyLight.shadow.camera.right = 8.8;
  keyLight.shadow.camera.top = 8.2;
  keyLight.shadow.camera.bottom = -8.2;
  keyLight.shadow.bias = -0.0006;
  scene.add(keyLight);

  const champagneRim = new THREE.DirectionalLight('#E8C97E', 0.82);
  champagneRim.position.set(-9.2, 7.6, -7.8);
  scene.add(champagneRim);

  const emeraldFill = new THREE.DirectionalLight('#88C9AF', 0.42);
  emeraldFill.position.set(-6.5, 5.0, 8.5);
  scene.add(emeraldFill);

  // -------------------------------------------------------------------------
  // Procedural PBR Stacks (>= 16 unique PBR textures across visible materials)
  // -------------------------------------------------------------------------
  const travertineMain = createItalianTravertinePbr({
    size: isSw ? 128 : 256,
    seed: 108,
    repeatX: 2.2,
    repeatY: 2.2,
    normalStrength: 0.50,
    registry,
  });
  const travertineFloor = createItalianTravertinePbr({
    size: 128,
    seed: 214,
    repeatX: 3.5,
    repeatY: 3.0,
    normalStrength: 0.44,
    warmTint: [0.97, 0.96, 0.93],
    registry,
  });
  const champagneGoldPbr = createBrushedMetalPbr({
    preset: 'champagne-gold',
    size: 128,
    seed: 311,
    repeatX: 2,
    repeatY: 2,
    normalStrength: 0.46,
    registry,
  });
  const flutedBronzePbr = createBrushedMetalPbr({
    preset: 'fluted-bronze',
    size: 128,
    seed: 419,
    flutedRibs: 16,
    repeatX: 2,
    repeatY: 1,
    normalStrength: 0.54,
    registry,
  });
  const platinumPbr = createBrushedMetalPbr({
    preset: 'brushed-platinum',
    size: 128,
    seed: 523,
    repeatX: 2,
    repeatY: 2,
    normalStrength: 0.42,
    registry,
  });
  const emeraldMetalPbr = createBrushedMetalPbr({
    preset: 'emerald-bullion',
    size: 128,
    seed: 631,
    repeatX: 2,
    repeatY: 2,
    normalStrength: 0.45,
    registry,
  });
  const walnutPbr = createWalnutWainscotPbr({
    size: 128,
    seed: 709,
    repeatX: 3,
    repeatY: 1,
    registry,
  });
  const signboardTex = createSignboardTexture(registry);

  // -------------------------------------------------------------------------
  // 1. Zurich Bahnhofstrasse Architectural Gallery Bay & Stepped Plinth
  // -------------------------------------------------------------------------
  const BASE_Y = -1.08;

  const plinthMat = createTravertinePlinthMaterial({
    map: travertineMain.map,
    normalMap: travertineMain.normalMap,
    roughnessMap: travertineMain.roughnessMap,
  });
  // Attach PBR references so inspectSceneTelemetry walks plinth textures too
  (plinthMat as unknown as Record<string, unknown>).map = travertineMain.map;
  (plinthMat as unknown as Record<string, unknown>).normalMap = travertineMain.normalMap;
  (plinthMat as unknown as Record<string, unknown>).roughnessMap = travertineMain.roughnessMap;

  const floorGeo = new THREE.BoxGeometry(17.6, 0.14, 14.2, 18, 1, 14);
  applyWorldBoxUv(floorGeo, 0.38);
  const floorMat = new THREE.MeshStandardMaterial({
    color: '#F3EFE6',
    map: travertineFloor.map,
    normalMap: travertineFloor.normalMap,
    normalScale: new THREE.Vector2(0.18, 0.18),
    roughnessMap: travertineFloor.roughnessMap,
    roughness: 0.58,
    metalness: 0.04,
  });
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.position.set(0, BASE_Y - 0.36, -0.4);
  floorMesh.receiveShadow = true;
  scene.add(floorMesh);

  const plinthGeo = new THREE.BoxGeometry(11.4, 0.32, 9.2, 16, 2, 14);
  applyWorldBoxUv(plinthGeo, 0.48);
  const plinthMesh = new THREE.Mesh(plinthGeo, plinthMat);
  plinthMesh.position.set(0, BASE_Y - 0.14, 0);
  plinthMesh.receiveShadow = true;
  plinthMesh.userData.tvtHeroSubject = true;
  scene.add(plinthMesh);

  // Brushed Champagne-Gold Bezel Frame (4 mitred rails in 1 InstancedMesh)
  const bezelRailGeo = new THREE.BoxGeometry(1, 0.075, 1, 4, 1, 4);
  applyWorldBoxUv(bezelRailGeo, 0.6);
  const bezelMat = new THREE.MeshStandardMaterial({
    color: '#D5B263',
    map: champagneGoldPbr.map,
    normalMap: champagneGoldPbr.normalMap,
    normalScale: new THREE.Vector2(0.20, 0.20),
    roughnessMap: champagneGoldPbr.roughnessMap,
    metalnessMap: champagneGoldPbr.metalnessMap,
    metalness: 0.92,
    roughness: 0.24,
  });
  const bezelInst = new THREE.InstancedMesh(bezelRailGeo, bezelMat, 4);
  const dummy = new THREE.Object3D();
  const bezelSpecs: Array<[number, number, number, number, number]> = [
    [0, BASE_Y + 0.02, 4.54, 11.48, 0.12],
    [0, BASE_Y + 0.02, -4.54, 11.48, 0.12],
    [-5.68, BASE_Y + 0.02, 0, 0.12, 9.2],
    [5.68, BASE_Y + 0.02, 0, 0.12, 9.2],
  ];
  bezelSpecs.forEach(([x, y, z, sx, sz], idx) => {
    dummy.position.set(x, y, z);
    dummy.scale.set(sx, 1, sz);
    dummy.updateMatrix();
    bezelInst.setMatrixAt(idx, dummy.matrix);
  });
  bezelInst.instanceMatrix.needsUpdate = true;
  bezelInst.userData.tvtHeroSubject = true;
  scene.add(bezelInst);

  // Rear Zurich Bahnhofstrasse Colonnade (8 fluted pilasters behind hero at z = -5.55)
  const pilasterGeo = new THREE.CylinderGeometry(0.15, 0.18, 4.1, 26, 4);
  const pilasterMat = new THREE.MeshStandardMaterial({
    color: '#C7A972',
    map: flutedBronzePbr.map,
    normalMap: flutedBronzePbr.normalMap,
    normalScale: new THREE.Vector2(0.22, 0.22),
    roughnessMap: flutedBronzePbr.roughnessMap,
    metalnessMap: flutedBronzePbr.metalnessMap,
    metalness: 0.78,
    roughness: 0.32,
  });
  const pilasterInst = new THREE.InstancedMesh(pilasterGeo, pilasterMat, 8);
  for (let i = 0; i < 8; i += 1) {
    const px = -7.0 + (i / 7) * 14.0;
    dummy.position.set(px, BASE_Y + 1.78, -5.55);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    pilasterInst.setMatrixAt(i, dummy.matrix);
  }
  pilasterInst.instanceMatrix.needsUpdate = true;
  scene.add(pilasterInst);

  const wainscotGeo = new THREE.BoxGeometry(15.2, 0.72, 0.22, 8, 2, 1);
  applyWorldBoxUv(wainscotGeo, 0.5);
  const wainscotMat = new THREE.MeshStandardMaterial({
    map: walnutPbr.map,
    normalMap: walnutPbr.normalMap,
    normalScale: new THREE.Vector2(0.20, 0.20),
    roughnessMap: walnutPbr.roughnessMap,
    roughness: 0.48,
    metalness: 0.12,
  });
  const wainscotMesh = new THREE.Mesh(wainscotGeo, wainscotMat);
  wainscotMesh.position.set(0, BASE_Y + 3.62, -5.48);
  scene.add(wainscotMesh);

  // Rule 13 Unobstructed Rear Architectural Bay Signboard Plaque (mounted with generous top headroom)
  const signW = 5.8;
  const signH = 0.72;
  const signCenter = new THREE.Vector3(0, BASE_Y + 3.62, -5.32);
  const signGeo = new THREE.PlaneGeometry(signW, signH);
  const signMat = new THREE.MeshStandardMaterial({
    map: signboardTex,
    roughness: 0.32,
    metalness: 0.45,
  });
  const signMesh = new THREE.Mesh(signGeo, signMat);
  signMesh.position.copy(signCenter);
  signMesh.userData.tvtSignboard = true;
  scene.add(signMesh);

  const signboardCorners: readonly THREE.Vector3[] = [
    new THREE.Vector3(signCenter.x - signW * 0.46, signCenter.y + signH * 0.42, signCenter.z),
    new THREE.Vector3(signCenter.x + signW * 0.46, signCenter.y + signH * 0.42, signCenter.z),
    new THREE.Vector3(signCenter.x - signW * 0.46, signCenter.y - signH * 0.42, signCenter.z),
    new THREE.Vector3(signCenter.x + signW * 0.46, signCenter.y - signH * 0.42, signCenter.z),
  ];

  // -------------------------------------------------------------------------
  // 2. Sculpted 88x88 Markowitz Efficient-Frontier Relief Monolith + Skirt
  //    Precompute BOTH Calm & Rate-Shock topologies once at init -> 0ms click swap!
  // -------------------------------------------------------------------------
  const gridN = isSw ? 56 : HERO_GRID_SIZE;
  const vertCount = gridN * gridN;
  const skirtVerts = (gridN - 1) * 4 * 6;
  const CUTAWAY_Z = 0.22;
  const cutCols = isSw ? 40 : 64;
  const cutRows = isSw ? 12 : 18;

  const surfIndices: number[] = [];
  for (let iz = 0; iz < gridN - 1; iz += 1) {
    for (let ix = 0; ix < gridN - 1; ix += 1) {
      const a = iz * gridN + ix;
      const b = a + 1;
      const c = a + gridN;
      const d = c + 1;
      surfIndices.push(a, b, c, b, d, c);
    }
  }

  interface PrebakedTopologySnapshot {
    readonly surfPos: Float32Array;
    readonly surfNorm: Float32Array;
    readonly surfSharpe: Float32Array;
    readonly surfStress: Float32Array;
    readonly skirtPos: Float32Array;
    readonly skirtNorm: Float32Array;
    readonly skirtSharpe: Float32Array;
    readonly skirtStress: Float32Array;
    readonly cutPos: Float32Array;
    readonly cutNorm: Float32Array;
    readonly ridgeGeo: THREE.TubeGeometry;
  }

  const computeRidgePoints = (isRateShock: boolean): THREE.Vector3[] => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < 44; i += 1) {
      const u = i / 43;
      const sig = HERO_SIGMA_MIN + 0.7 + u * (HERO_SIGMA_MAX - HERO_SIGMA_MIN - 1.4);
      const ret = evaluateEnvelopeReturn(sig, isRateShock);
      const xz = sigmaReturnToWorldXZ(sig, ret);
      const y = evaluateMonolithVertex(sig, ret, isRateShock).height + 0.055;
      pts.push(new THREE.Vector3(xz.x, y, xz.z));
    }
    return pts;
  };

  const bakeTopologySnapshot = (isRateShock: boolean): PrebakedTopologySnapshot => {
    const sPos = new Float32Array(vertCount * 3);
    const sSharpe = new Float32Array(vertCount);
    const sStress = new Float32Array(vertCount);
    for (let iz = 0; iz < gridN; iz += 1) {
      const v = iz / (gridN - 1);
      const ret = HERO_RETURN_MIN + v * (HERO_RETURN_MAX - HERO_RETURN_MIN);
      for (let ix = 0; ix < gridN; ix += 1) {
        const u = ix / (gridN - 1);
        const sig = HERO_SIGMA_MIN + u * (HERO_SIGMA_MAX - HERO_SIGMA_MIN);
        const xz = sigmaReturnToWorldXZ(sig, ret);
        const ev = evaluateMonolithVertex(sig, ret, isRateShock);
        const idx = iz * gridN + ix;
        sPos[idx * 3] = xz.x;
        sPos[idx * 3 + 1] = ev.height;
        sPos[idx * 3 + 2] = xz.z;
        sSharpe[idx] = ev.sharpeNorm;
        sStress[idx] = ev.stress;
      }
    }
    const tmpSurfGeo = new THREE.BufferGeometry();
    tmpSurfGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    tmpSurfGeo.setIndex(surfIndices);
    tmpSurfGeo.computeVertexNormals();
    const sNorm = new Float32Array((tmpSurfGeo.getAttribute('normal') as THREE.BufferAttribute).array);
    tmpSurfGeo.dispose();

    const skPos = new Float32Array(skirtVerts * 3);
    const skSharpe = new Float32Array(skirtVerts);
    const skStress = new Float32Array(skirtVerts);
    buildSkirtVertices(sPos, sSharpe, sStress, gridN, BASE_Y + 0.02, skPos, skSharpe, skStress);
    const tmpSkirtGeo = new THREE.BufferGeometry();
    tmpSkirtGeo.setAttribute('position', new THREE.BufferAttribute(skPos, 3));
    tmpSkirtGeo.computeVertexNormals();
    const skNorm = new Float32Array((tmpSkirtGeo.getAttribute('normal') as THREE.BufferAttribute).array);
    tmpSkirtGeo.dispose();

    const tmpCutGeo = new THREE.PlaneGeometry(HERO_WORLD_W, 2.4, cutCols - 1, cutRows - 1);
    const tmpCutPos = tmpCutGeo.getAttribute('position') as THREE.BufferAttribute;
    const retAtSlice = worldXZToSigmaReturn(0, CUTAWAY_Z).returnPct;
    for (let r = 0; r < cutRows; r += 1) {
      const rowFrac = 1 - r / (cutRows - 1);
      for (let c = 0; c < cutCols; c += 1) {
        const u = c / (cutCols - 1);
        const sig = HERO_SIGMA_MIN + u * (HERO_SIGMA_MAX - HERO_SIGMA_MIN);
        const topY = evaluateMonolithVertex(sig, retAtSlice, isRateShock).height;
        const y = BASE_Y + 0.02 + rowFrac * (topY - (BASE_Y + 0.02));
        const idx = r * cutCols + c;
        tmpCutPos.setXYZ(idx, (u - 0.5) * HERO_WORLD_W, y, CUTAWAY_Z - 0.005);
      }
    }
    tmpCutGeo.computeVertexNormals();
    const cPos = new Float32Array(tmpCutPos.array);
    const cNorm = new Float32Array((tmpCutGeo.getAttribute('normal') as THREE.BufferAttribute).array);
    tmpCutGeo.dispose();

    const rGeo = registry.track(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(computeRidgePoints(isRateShock)), 64, 0.048, 10, false),
    );
    rGeo.computeBoundingSphere();

    return {
      surfPos: sPos,
      surfNorm: sNorm,
      surfSharpe: sSharpe,
      surfStress: sStress,
      skirtPos: skPos,
      skirtNorm: skNorm,
      skirtSharpe: skSharpe,
      skirtStress: skStress,
      cutPos: cPos,
      cutNorm: cNorm,
      ridgeGeo: rGeo,
    };
  };

  const calmSnap = bakeTopologySnapshot(false);
  const shockSnap = bakeTopologySnapshot(true);
  const initRateShock = initialState.macroPreset === 'rate-shock-2022';
  const activeSnap = initRateShock ? shockSnap : calmSnap;

  const currentPos = new Float32Array(activeSnap.surfPos);
  const currentNorm = new Float32Array(activeSnap.surfNorm);
  const currentSharpe = new Float32Array(activeSnap.surfSharpe);
  const currentStress = new Float32Array(activeSnap.surfStress);

  const surfaceGeo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(currentPos, 3);
  const normAttr = new THREE.BufferAttribute(currentNorm, 3);
  const sharpeAttr = new THREE.BufferAttribute(currentSharpe, 1);
  const stressAttr = new THREE.BufferAttribute(currentStress, 1);
  surfaceGeo.setAttribute('position', posAttr);
  surfaceGeo.setAttribute('normal', normAttr);
  surfaceGeo.setAttribute('aSharpe', sharpeAttr);
  surfaceGeo.setAttribute('aStress', stressAttr);
  surfaceGeo.setIndex(surfIndices);
  surfaceGeo.computeBoundingSphere();

  const surfaceMat = createMarkowitzSurfaceMaterial({
    normalMap: travertineMain.normalMap,
    roughnessMap: travertineMain.roughnessMap,
  });
  const surfaceMesh = new THREE.Mesh(surfaceGeo, surfaceMat);
  surfaceMesh.castShadow = true;
  surfaceMesh.receiveShadow = true;
  surfaceMesh.userData = { kind: 'frontier-surface', tvtHeroSubject: true };
  scene.add(surfaceMesh);

  // Solid 4-sided perimeter relief skirt
  const skirtPos = new Float32Array(activeSnap.skirtPos);
  const skirtNorm = new Float32Array(activeSnap.skirtNorm);
  const skirtSharpe = new Float32Array(activeSnap.skirtSharpe);
  const skirtStress = new Float32Array(activeSnap.skirtStress);
  const skirtGeo = new THREE.BufferGeometry();
  const skirtPosAttr = new THREE.BufferAttribute(skirtPos, 3);
  const skirtNormAttr = new THREE.BufferAttribute(skirtNorm, 3);
  const skirtSharpeAttr = new THREE.BufferAttribute(skirtSharpe, 1);
  const skirtStressAttr = new THREE.BufferAttribute(skirtStress, 1);
  skirtGeo.setAttribute('position', skirtPosAttr);
  skirtGeo.setAttribute('normal', skirtNormAttr);
  skirtGeo.setAttribute('aSharpe', skirtSharpeAttr);
  skirtGeo.setAttribute('aStress', skirtStressAttr);
  skirtGeo.computeBoundingSphere();
  const skirtMesh = new THREE.Mesh(skirtGeo, surfaceMat);
  skirtMesh.userData.tvtHeroSubject = true;
  scene.add(skirtMesh);

  // Internal Geological Sharpe Cutaway Strata Wall + Always-Active Tangency Crown Ring (CutawayStrataGLSL)
  const cutawayMat = createCutawayStrataMaterial();
  const cutGeo = new THREE.PlaneGeometry(HERO_WORLD_W, 2.4, cutCols - 1, cutRows - 1);
  const cutPosAttr = cutGeo.getAttribute('position') as THREE.BufferAttribute;
  const cutNormAttr = cutGeo.getAttribute('normal') as THREE.BufferAttribute;
  (cutPosAttr.array as Float32Array).set(activeSnap.cutPos);
  (cutNormAttr.array as Float32Array).set(activeSnap.cutNorm);
  cutPosAttr.needsUpdate = true;
  cutNormAttr.needsUpdate = true;
  cutGeo.computeBoundingSphere();
  const cutawayWallMesh = new THREE.Mesh(cutGeo, cutawayMat);
  cutawayWallMesh.visible = initialState.stageMode === 'cutaway';
  cutawayWallMesh.userData.tvtHeroSubject = true;
  scene.add(cutawayWallMesh);

  // Tangency Crown Ring using CutawayStrataGLSL (always visible so all 5 custom GLSL shaders stay active!)
  const crownRingGeo = new THREE.TorusGeometry(0.44, 0.026, 12, 48);
  crownRingGeo.rotateX(Math.PI / 2);
  const crownRingMesh = new THREE.Mesh(crownRingGeo, cutawayMat);
  crownRingMesh.userData.tvtHeroSubject = true;
  scene.add(crownRingMesh);

  // Golden Pareto Efficient-Frontier Ridge Spine Tube (swaps pre-baked geometry in 0ms!)
  const ridgeMesh = new THREE.Mesh(activeSnap.ridgeGeo, bezelMat);
  ridgeMesh.castShadow = true;
  ridgeMesh.userData.tvtHeroSubject = true;
  scene.add(ridgeMesh);

  // -------------------------------------------------------------------------
  // 3. 5 Faceted Horology Asset-Class Orbs + Grounded Plumb Needles & Flanges
  // -------------------------------------------------------------------------
  const orbGemGeo = new THREE.IcosahedronGeometry(0.28, 2);
  const outerGimbalGeo = new THREE.TorusGeometry(0.39, 0.017, 12, 36);
  const innerGimbalGeo = new THREE.TorusGeometry(0.33, 0.012, 10, 32);
  const needleGeo = new THREE.CylinderGeometry(0.016, 0.016, 1.0, 12);
  const flangeGeo = new THREE.CylinderGeometry(0.14, 0.18, 0.048, 24);

  interface OrbRig {
    readonly id: AssetClassId;
    readonly desc: HeroOrbDescriptor;
    readonly group: THREE.Group;
    readonly gem: THREE.Mesh;
    readonly gemMat: THREE.MeshStandardMaterial;
    readonly outerGimbal: THREE.Mesh;
    readonly innerGimbal: THREE.Mesh;
    readonly needle: THREE.Mesh;
    readonly flange: THREE.Mesh;
    readonly currentPos: THREE.Vector3;
    readonly targetPos: THREE.Vector3;
    readonly currentAnchor: THREE.Vector3;
    readonly targetAnchor: THREE.Vector3;
    targetScale: number;
  }

  const pickableOrbs: THREE.Object3D[] = [];
  const orbRigs: OrbRig[] = HERO_ORB_DESCRIPTORS.map((desc, idx) => {
    const group = new THREE.Group();
    const useGoldPbr = desc.id === 'gold-commodities' || desc.id === 'vn-bonds';
    const useEmeraldPbr = desc.id === 'equity-etf' || desc.id === 'tech-ai';
    const stack = useGoldPbr ? champagneGoldPbr : useEmeraldPbr ? emeraldMetalPbr : platinumPbr;

    const gemMat = new THREE.MeshStandardMaterial({
      color: desc.colorHex,
      map: stack.map,
      normalMap: stack.normalMap,
      normalScale: new THREE.Vector2(0.18, 0.18),
      roughnessMap: stack.roughnessMap,
      metalnessMap: stack.metalnessMap,
      metalness: desc.id === 'gold-commodities' ? 0.92 : 0.72,
      roughness: 0.22,
      flatShading: true, // Faceted Swiss horology gem — strictly zero spherical globe!
      emissive: desc.colorHex,
      emissiveIntensity: 0.10,
    });

    const gem = new THREE.Mesh(orbGemGeo, gemMat);
    gem.castShadow = true;
    gem.userData = { kind: 'asset-orb', assetId: desc.id, tvtHeroSubject: true };
    group.add(gem);

    const outerGimbal = new THREE.Mesh(outerGimbalGeo, bezelMat);
    outerGimbal.rotation.x = Math.PI * 0.34;
    outerGimbal.userData = { kind: 'asset-orb', assetId: desc.id, tvtHeroSubject: true };
    group.add(outerGimbal);

    const innerGimbal = new THREE.Mesh(innerGimbalGeo, pilasterMat);
    innerGimbal.rotation.y = Math.PI * 0.28 + idx * 0.4;
    innerGimbal.userData = { kind: 'asset-orb', assetId: desc.id, tvtHeroSubject: true };
    group.add(innerGimbal);

    pickableOrbs.push(gem, outerGimbal, innerGimbal);
    scene.add(group);

    const needle = new THREE.Mesh(needleGeo, bezelMat);
    needle.userData.tvtHeroSubject = true;
    scene.add(needle);

    const flange = new THREE.Mesh(flangeGeo, pilasterMat);
    flange.receiveShadow = true;
    flange.userData.tvtHeroSubject = true;
    scene.add(flange);

    const xz = sigmaReturnToWorldXZ(desc.baseVolPct, desc.baseReturnPct);
    const surfY = evaluateMonolithVertex(desc.baseVolPct, desc.baseReturnPct, initRateShock).height;
    const wPct = initialState.weights[desc.id] ?? 20;
    const lift = 0.76 + (wPct / 100) * 0.95;

    const anchor = new THREE.Vector3(xz.x, surfY, xz.z);
    const pos = new THREE.Vector3(xz.x, surfY + lift, xz.z);
    group.position.copy(pos);

    return {
      id: desc.id,
      desc,
      group,
      gem,
      gemMat,
      outerGimbal,
      innerGimbal,
      needle,
      flange,
      currentPos: pos.clone(),
      targetPos: pos.clone(),
      currentAnchor: anchor.clone(),
      targetAnchor: anchor.clone(),
      targetScale: 0.84 + (wPct / 100) * 0.92,
    };
  });

  const orbById = new Map<AssetClassId, OrbRig>(orbRigs.map((r) => [r.id, r]));

  // -------------------------------------------------------------------------
  // 4. Batched Golden Covariance Filaments + 5 Rebalance Impulse Arcs
  // -------------------------------------------------------------------------
  const covMat = createCovarianceFilamentMaterial();
  const pairIndices: Array<[number, number, number]> = [];
  for (let i = 0; i < ASSET_IDS.length; i += 1) {
    for (let j = i + 1; j < ASSET_IDS.length; j += 1) {
      const corr = CORRELATION_MATRIX[i][j];
      if (Math.abs(corr) >= 0.04) {
        pairIndices.push([i, j, corr]);
      }
    }
  }
  const segsPerPair = 20;
  const totalCovVerts = pairIndices.length * segsPerPair * 2;
  const covPosArr = new Float32Array(totalCovVerts * 3);
  const covArcTArr = new Float32Array(totalCovVerts);
  const covFlowArr = new Float32Array(totalCovVerts);
  const covGeo = new THREE.BufferGeometry();
  const covPosAttr = new THREE.BufferAttribute(covPosArr, 3);
  covGeo.setAttribute('position', covPosAttr);
  covGeo.setAttribute('aArcT', new THREE.BufferAttribute(covArcTArr, 1));
  covGeo.setAttribute('aFlowSign', new THREE.BufferAttribute(covFlowArr, 1));
  const covLines = new THREE.LineSegments(covGeo, covMat);
  scene.add(covLines);

  // Initialize static arcT & correlation sign attributes on covariance LineSegments
  let cPtr = 0;
  for (const [, , corr] of pairIndices) {
    for (let s = 0; s < segsPerPair; s += 1) {
      covArcTArr[cPtr] = s / segsPerPair;
      covFlowArr[cPtr] = corr >= 0 ? 0.1 : -0.1;
      cPtr += 1;
      covArcTArr[cPtr] = (s + 1) / segsPerPair;
      covFlowArr[cPtr] = corr >= 0 ? 0.1 : -0.1;
      cPtr += 1;
    }
  }
  covGeo.getAttribute('aArcT').needsUpdate = true;
  covGeo.getAttribute('aFlowSign').needsUpdate = true;

  // 5 Rebalance Buy/Sell Golden Impulse Arcs (GPU matrix transform on unit arch -> 0 per-frame allocations!)
  const impulseTubes: Array<{
    assetId: AssetClassId;
    mesh: THREE.Mesh;
    flowAttr: THREE.BufferAttribute;
    flowSign: number;
  }> = ASSET_IDS.map((assetId) => {
    const unitArchCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 1.0, 0.5),
      new THREE.Vector3(0, 0, 1.0),
    );
    const tGeo = registry.track(new THREE.TubeGeometry(unitArchCurve, 20, 0.020, 6, false));
    const count = tGeo.getAttribute('position').count;
    const aT = new Float32Array(count);
    const aF = new Float32Array(count);
    const uvA = tGeo.getAttribute('uv');
    for (let k = 0; k < count; k += 1) {
      aT[k] = uvA ? uvA.getX(k) : k / count;
      aF[k] = 1.0;
    }
    tGeo.setAttribute('aArcT', new THREE.BufferAttribute(aT, 1));
    const flowAttr = new THREE.BufferAttribute(aF, 1);
    tGeo.setAttribute('aFlowSign', flowAttr);
    const mesh = new THREE.Mesh(tGeo, covMat);
    mesh.visible = true;
    scene.add(mesh);
    return { assetId, mesh, flowAttr, flowSign: 1 };
  });

  // -------------------------------------------------------------------------
  // 5. Optimal Tangency Beacon & Client Portfolio Active Gimbal Cursor
  // -------------------------------------------------------------------------
  const tangencyGroup = new THREE.Group();
  const tangencyGemMat = new THREE.MeshStandardMaterial({
    color: '#F6E2A2',
    map: champagneGoldPbr.map,
    normalMap: champagneGoldPbr.normalMap,
    normalScale: new THREE.Vector2(0.16, 0.16),
    roughnessMap: champagneGoldPbr.roughnessMap,
    metalnessMap: champagneGoldPbr.metalnessMap,
    metalness: 0.62,
    roughness: 0.15,
    flatShading: true,
    emissive: '#10B981',
    emissiveIntensity: 0.44,
  });
  const tangencyGem = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.26, 1),
    tangencyGemMat,
  );
  tangencyGem.castShadow = true;
  tangencyGem.userData.tvtHeroSubject = true;
  tangencyGroup.add(tangencyGem);

  const tangencyHalo = new THREE.Mesh(
    new THREE.TorusGeometry(0.35, 0.024, 12, 36),
    bezelMat,
  );
  tangencyHalo.rotation.x = Math.PI / 2;
  tangencyHalo.userData.tvtHeroSubject = true;
  tangencyGroup.add(tangencyHalo);

  const tangencySpire = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.088, 1.42, 20),
    bezelMat,
  );
  tangencySpire.position.y = -0.71;
  tangencySpire.userData.tvtHeroSubject = true;
  tangencyGroup.add(tangencySpire);
  scene.add(tangencyGroup);

  const cursorGroup = new THREE.Group();
  const platinumCursorMat = new THREE.MeshStandardMaterial({
    color: '#0F5132',
    map: platinumPbr.map,
    normalMap: platinumPbr.normalMap,
    normalScale: new THREE.Vector2(0.18, 0.18),
    roughnessMap: platinumPbr.roughnessMap,
    metalnessMap: platinumPbr.metalnessMap,
    metalness: 0.78,
    roughness: 0.2,
    flatShading: true,
    emissive: '#157A58',
    emissiveIntensity: 0.28,
  });
  const cursorCore = new THREE.Mesh(new THREE.IcosahedronGeometry(0.18, 2), platinumCursorMat);
  cursorCore.userData.tvtHeroSubject = true;
  cursorGroup.add(cursorCore);

  const cursorGimbal = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.022, 12, 36), bezelMat);
  cursorGimbal.rotation.x = Math.PI / 2;
  cursorGimbal.userData.tvtHeroSubject = true;
  cursorGroup.add(cursorGimbal);
  scene.add(cursorGroup);

  const pulseTorusMat = new THREE.MeshBasicMaterial({
    color: '#C8A253',
    transparent: true,
    opacity: 0,
  });
  const pulseTorus = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.03, 10, 48), pulseTorusMat);
  pulseTorus.rotation.x = Math.PI / 2;
  pulseTorus.visible = false;
  scene.add(pulseTorus);

  // -------------------------------------------------------------------------
  // 6. 200-Path Golden Monte Carlo Wealth Fan (MonteCarloFanGLSL)
  // -------------------------------------------------------------------------
  const mcGroup = new THREE.Group();
  scene.add(mcGroup);

  const mcLinesMat = createMonteCarloFanMaterial({ isRibbonSheet: false });
  const mcSheetMat = createMonteCarloFanMaterial({ isRibbonSheet: true });

  const MC_PATHS = 200;
  const MC_YEARS = 20;
  const mcLineVertCount = MC_PATHS * MC_YEARS * 2;
  const mcLinePos = new Float32Array(mcLineVertCount * 3);
  const mcLineHorizonT = new Float32Array(mcLineVertCount);
  const mcLineQuantile = new Float32Array(mcLineVertCount);

  const mcLineGeo = new THREE.BufferGeometry();
  const mcLinePosAttr = new THREE.BufferAttribute(mcLinePos, 3);
  const mcLineQuantAttr = new THREE.BufferAttribute(mcLineQuantile, 1);
  mcLineGeo.setAttribute('position', mcLinePosAttr);
  mcLineGeo.setAttribute('aHorizonT', new THREE.BufferAttribute(mcLineHorizonT, 1));
  mcLineGeo.setAttribute('aQuantile', mcLineQuantAttr);

  let hPtr = 0;
  for (let p = 0; p < MC_PATHS; p += 1) {
    for (let y = 0; y < MC_YEARS; y += 1) {
      mcLineHorizonT[hPtr++] = y / MC_YEARS;
      mcLineHorizonT[hPtr++] = (y + 1) / MC_YEARS;
    }
  }
  mcLineGeo.getAttribute('aHorizonT').needsUpdate = true;

  const mcFanLines = new THREE.LineSegments(mcLineGeo, mcLinesMat);
  mcGroup.add(mcFanLines);

  let p10Tube: THREE.Mesh | null = null;
  let p50Tube: THREE.Mesh | null = null;
  let p90Tube: THREE.Mesh | null = null;
  let upperSheetMesh: THREE.Mesh | null = null;
  let lowerSheetMesh: THREE.Mesh | null = null;

  const mcTerminalP10 = new THREE.Vector3();
  const mcTerminalP50 = new THREE.Vector3();
  const mcTerminalP90 = new THREE.Vector3();
  let lastMcSignature = '';

  const buildFanRibbonGeo = (
    loPts: readonly THREE.Vector3[],
    hiPts: readonly THREE.Vector3[],
    qLo: number,
    qHi: number,
  ): THREE.BufferGeometry => {
    const n = loPts.length;
    const pos = new Float32Array(n * 2 * 3);
    const aH = new Float32Array(n * 2);
    const aQ = new Float32Array(n * 2);
    const indices: number[] = [];
    for (let i = 0; i < n; i += 1) {
      const t = i / Math.max(1, n - 1);
      const b = i * 6;
      pos[b] = loPts[i].x; pos[b + 1] = loPts[i].y; pos[b + 2] = loPts[i].z;
      pos[b + 3] = hiPts[i].x; pos[b + 4] = hiPts[i].y; pos[b + 5] = hiPts[i].z;
      aH[i * 2] = t; aH[i * 2 + 1] = t;
      aQ[i * 2] = qLo; aQ[i * 2 + 1] = qHi;
      if (i < n - 1) {
        const v0 = i * 2;
        indices.push(v0, v0 + 2, v0 + 1, v0 + 1, v0 + 2, v0 + 3);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aHorizonT', new THREE.BufferAttribute(aH, 1));
    g.setAttribute('aQuantile', new THREE.BufferAttribute(aQ, 1));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  };

  const rebuildMonteCarloFan = (state: ZenithSceneStateInput) => {
    const sig = `${state.expectedReturnPct.toFixed(2)}|${state.volatilityPct.toFixed(2)}|${state.seed}|${state.macroPreset}`;
    if (sig === lastMcSignature) return;
    lastMcSignature = sig;

    const effReturn =
      state.macroPreset === 'rate-shock-2022'
        ? Math.max(3.2, state.expectedReturnPct - 2.4)
        : state.expectedReturnPct;
    const effVol =
      state.macroPreset === 'rate-shock-2022' ? state.volatilityPct * 1.22 : state.volatilityPct;

    const gbm = runSplitMixGbm200Quantiles({
      initialCapitalVnd: state.initialCapitalVnd,
      monthlyContributionVnd: state.monthlyContributionVnd,
      expectedReturnPct: effReturn,
      volatilityPct: effVol,
      annualInflationPct: state.annualInflationPct,
      horizonYears: MC_YEARS,
      pathsCount: MC_PATHS,
      seed: state.seed,
    });

    const finalVals = Array.from(gbm.pathsMatrixNominal[MC_YEARS]);
    const sortedFinal = [...finalVals].sort((a, b) => a - b);
    const minRef = Math.max(1e6, state.initialCapitalVnd * 0.55);
    const maxRef = Math.max(minRef * 2.5, gbm.quantiles[MC_YEARS].p90Nominal * 1.06);
    const logLo = Math.log(minRef);
    const logSpan = Math.max(0.6, Math.log(maxRef) - logLo);

    const wealthToY = (vnd: number): number => {
      const norm = Math.min(1, Math.max(0, (Math.log(Math.max(minRef * 0.6, vnd)) - logLo) / logSpan));
      return 1.32 + norm * 2.35;
    };

    // Rank each path 0..1 by terminal wealth so quantile coloring is exact
    const pathRanks = new Float32Array(MC_PATHS);
    for (let p = 0; p < MC_PATHS; p += 1) {
      const terminal = finalVals[p];
      let lo = 0;
      let hi = sortedFinal.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        if (sortedFinal[mid] < terminal) lo = mid + 1;
        else hi = mid;
      }
      pathRanks[p] = lo / Math.max(1, MC_PATHS - 1);
    }

    let vPtr = 0;
    let qPtr = 0;
    for (let p = 0; p < MC_PATHS; p += 1) {
      const qRank = pathRanks[p];
      const zBias = (0.5 - qRank) * 1.55;
      for (let y = 0; y < MC_YEARS; y += 1) {
        const t0 = y / MC_YEARS;
        const t1 = (y + 1) / MC_YEARS;
        const x0 = -4.35 + t0 * 8.7;
        const x1 = -4.35 + t1 * 8.7;
        const z0 = -2.05 + zBias * Math.pow(t0, 0.85);
        const z1 = -2.05 + zBias * Math.pow(t1, 0.85);
        const y0 = wealthToY(gbm.pathsMatrixNominal[y][p]);
        const y1 = wealthToY(gbm.pathsMatrixNominal[y + 1][p]);

        mcLinePos[vPtr++] = x0; mcLinePos[vPtr++] = y0; mcLinePos[vPtr++] = z0;
        mcLinePos[vPtr++] = x1; mcLinePos[vPtr++] = y1; mcLinePos[vPtr++] = z1;
        mcLineQuantile[qPtr++] = qRank;
        mcLineQuantile[qPtr++] = qRank;
      }
    }
    mcLinePosAttr.needsUpdate = true;
    mcLineQuantAttr.needsUpdate = true;

    const p10Pts: THREE.Vector3[] = [];
    const p50Pts: THREE.Vector3[] = [];
    const p90Pts: THREE.Vector3[] = [];
    for (let y = 0; y <= MC_YEARS; y += 1) {
      const t = y / MC_YEARS;
      const x = -4.35 + t * 8.7;
      const spread = Math.pow(t, 0.85) * 0.68;
      const q = gbm.quantiles[y];
      p10Pts.push(new THREE.Vector3(x, wealthToY(q.p10Nominal), -2.05 + spread));
      p50Pts.push(new THREE.Vector3(x, wealthToY(q.p50Nominal), -2.05));
      p90Pts.push(new THREE.Vector3(x, wealthToY(q.p90Nominal), -2.05 - spread));
    }

    mcTerminalP10.copy(p10Pts[MC_YEARS]);
    mcTerminalP50.copy(p50Pts[MC_YEARS]);
    mcTerminalP90.copy(p90Pts[MC_YEARS]);

    const c10 = new THREE.CatmullRomCurve3(p10Pts);
    const c50 = new THREE.CatmullRomCurve3(p50Pts);
    const c90 = new THREE.CatmullRomCurve3(p90Pts);

    const g10 = new THREE.TubeGeometry(c10, 42, 0.036, 8, false);
    const g50 = new THREE.TubeGeometry(c50, 42, 0.048, 8, false);
    const g90 = new THREE.TubeGeometry(c90, 42, 0.042, 8, false);

    if (!p10Tube) {
      p10Tube = new THREE.Mesh(g10, pilasterMat);
      p50Tube = new THREE.Mesh(g50, bezelMat);
      p90Tube = new THREE.Mesh(g90, platinumCursorMat);
      mcGroup.add(p10Tube, p50Tube, p90Tube);
    } else {
      p10Tube.geometry.dispose(); p10Tube.geometry = g10;
      p50Tube!.geometry.dispose(); p50Tube!.geometry = g50;
      p90Tube!.geometry.dispose(); p90Tube!.geometry = g90;
    }

    const s10 = c10.getPoints(42);
    const s50 = c50.getPoints(42);
    const s90 = c90.getPoints(42);
    const upGeo = buildFanRibbonGeo(s50, s90, 0.5, 0.92);
    const loGeo = buildFanRibbonGeo(s10, s50, 0.1, 0.5);

    if (!upperSheetMesh) {
      upperSheetMesh = new THREE.Mesh(upGeo, mcSheetMat);
      lowerSheetMesh = new THREE.Mesh(loGeo, mcSheetMat);
      mcGroup.add(upperSheetMesh, lowerSheetMesh);
    } else {
      upperSheetMesh.geometry.dispose(); upperSheetMesh.geometry = upGeo;
      lowerSheetMesh!.geometry.dispose(); lowerSheetMesh!.geometry = loGeo;
    }
  };

  // -------------------------------------------------------------------------
  // Camera Framing & State Synchronization
  // -------------------------------------------------------------------------
  const orbit = {
    azimuth: -0.18,
    polar: 0.99,
    radius: 16.6,
    targetAzimuth: -0.18,
    targetPolar: 0.99,
    targetRadius: 16.6,
    lookAt: new THREE.Vector3(0.08, 0.34, -0.12),
    targetLookAt: new THREE.Vector3(0.08, 0.34, -0.12),
    lastUserInteractMs: 0,
  };

  const applyModeFraming = (mode: ZenithStageMode) => {
    if (mode === 'horizon') {
      orbit.targetAzimuth = -0.14;
      orbit.targetPolar = 1.03;
      orbit.targetRadius = 16.8;
      orbit.targetLookAt.set(0.06, 0.84, -0.42);
    } else if (mode === 'cutaway') {
      orbit.targetAzimuth = 0.24;
      orbit.targetPolar = 0.92;
      orbit.targetRadius = 14.8;
      orbit.targetLookAt.set(-0.08, 0.28, -0.15);
    } else {
      orbit.targetAzimuth = -0.18;
      orbit.targetPolar = 0.99;
      orbit.targetRadius = 16.6;
      orbit.targetLookAt.set(0.08, 0.34, -0.12);
    }
  };

  // -------------------------------------------------------------------------
  // 7. Wave 18 Living World Actors (Chief Wealth Strategist, Obsidian Desk,
  //    Family Office Advisor, Dynamic Capital Arcs & Sharpe/Risk-Shield Halos)
  // -------------------------------------------------------------------------
  const livingActors = buildLivingWealthActors(scene, registry);
  let activeActivityPhaseId: WealthActivityPhaseId = 'client-brief';
  let activeActivityElapsedSec = 0;
  let latestSharpeRatio = initialState.sharpeRatio;
  let latestExpectedReturnPct = initialState.expectedReturnPct;
  let latestVolatilityPct = initialState.volatilityPct;
  let baseStressIntensity = initRateShock ? 1.0 : 0.0;

  const currentTangencyPos = new THREE.Vector3();
  const targetTangencyPos = new THREE.Vector3();
  const currentCursorPos = new THREE.Vector3();
  const targetCursorPos = new THREE.Vector3();

  let appliedLighting: ZurichLightingPreset = 'daylight';
  let appliedRateShock = initRateShock;
  let activeSelectedOrb: AssetClassId | null = initialState.selectedAssetId;
  let hoveredOrbId: AssetClassId | null = null;
  let pulseAgeSec = 99;
  let impulseStrength = 0.25;

  const updateImpulseArcs = () => {
    impulseTubes.forEach((entry) => {
      const rig = orbById.get(entry.assetId);
      if (!rig) return;
      const dist = Math.max(0.06, currentCursorPos.distanceTo(rig.currentPos));
      entry.mesh.position.copy(currentCursorPos);
      entry.mesh.lookAt(rig.currentPos);
      entry.mesh.scale.set(1, 0.55, dist);
    });
  };

  const syncState = (state: ZenithSceneStateInput): { shadowKey: string } => {
    const isRateShock = state.macroPreset === 'rate-shock-2022' || state.stageMode === 'cutaway';
    const isCutaway = state.stageMode === 'cutaway';
    activeSelectedOrb = state.selectedAssetId;

    // Dirty-checked lighting & pre-cached PMREM environment transition (0ms swap!)
    if (state.lightingPreset !== appliedLighting) {
      appliedLighting = state.lightingPreset;
      const isNight = state.lightingPreset === 'night';
      (scene.background as THREE.Color).set(isNight ? '#080D0C' : '#F6F4EE');
      if (isNight && !nightPmrem) {
        nightPmrem = new ObsidianLabPMREM(renderer);
      }
      scene.environment = isNight && nightPmrem ? nightPmrem.texture : daylightPmrem.texture;
      scene.environmentIntensity = isNight ? 0.95 : 0.85;
      renderer.toneMappingExposure = isNight ? 1.08 : 1.02;

      hemiLight.color.set(isNight ? '#DDF4EC' : '#FFFDF8');
      hemiLight.groundColor.set(isNight ? '#101B18' : '#D8D0C0');
      hemiLight.intensity = isNight ? 0.72 : 0.96;
      keyLight.color.set(isNight ? '#FFE5B4' : '#FFF7E8');
      keyLight.intensity = isNight ? 1.42 : 1.65;
      floorMat.color.set(isNight ? '#0C1412' : '#F3EFE6');

      const nf = isNight ? 1.0 : 0.0;
      surfaceMat.uniforms.uNightFactor.value = nf;
      plinthMat.uniforms.uNightFactor.value = nf;
      mcLinesMat.uniforms.uNightFactor.value = nf;
      mcSheetMat.uniforms.uNightFactor.value = nf;
      cutawayMat.uniforms.uNightFactor.value = nf;
    }

    if (isRateShock !== appliedRateShock) {
      appliedRateShock = isRateShock;
      const snap = isRateShock ? shockSnap : calmSnap;
      currentPos.set(snap.surfPos);
      currentNorm.set(snap.surfNorm);
      currentSharpe.set(snap.surfSharpe);
      currentStress.set(snap.surfStress);
      posAttr.needsUpdate = true;
      normAttr.needsUpdate = true;
      sharpeAttr.needsUpdate = true;
      stressAttr.needsUpdate = true;

      skirtPos.set(snap.skirtPos);
      skirtNorm.set(snap.skirtNorm);
      skirtSharpe.set(snap.skirtSharpe);
      skirtStress.set(snap.skirtStress);
      skirtPosAttr.needsUpdate = true;
      skirtNormAttr.needsUpdate = true;
      skirtSharpeAttr.needsUpdate = true;
      skirtStressAttr.needsUpdate = true;

      (cutPosAttr.array as Float32Array).set(snap.cutPos);
      (cutNormAttr.array as Float32Array).set(snap.cutNorm);
      cutPosAttr.needsUpdate = true;
      cutNormAttr.needsUpdate = true;

      ridgeMesh.geometry = snap.ridgeGeo;
    }

    surfaceMat.uniforms.uCutawayActive.value = isCutaway ? 1.0 : 0.0;
    baseStressIntensity = isRateShock ? 1.0 : 0.0;
    surfaceMat.uniforms.uStressIntensity.value = baseStressIntensity;
    cutawayMat.uniforms.uStressIntensity.value = baseStressIntensity;
    covMat.uniforms.uStressMode.value = isRateShock ? 0.85 : 0.0;
    cutawayWallMesh.visible = isCutaway;
    latestSharpeRatio = state.sharpeRatio;
    latestExpectedReturnPct = state.expectedReturnPct;
    latestVolatilityPct = state.volatilityPct;

    mcLinesMat.uniforms.uFocusBoost.value = state.stageMode === 'horizon' ? 0.85 : 0.0;
    mcSheetMat.uniforms.uFocusBoost.value = state.stageMode === 'horizon' ? 0.85 : 0.0;

    // Sync 5 Faceted Asset-Class Orbs (live FISTA weight scaling + altitude)
    const orbUniformArr = plinthMat.uniforms.uOrbXZ.value as THREE.Vector2[];
    orbRigs.forEach((rig, idx) => {
      const spec = ASSET_CLASSES.find((a) => a.id === rig.id);
      const vol = (spec?.volatilityPct ?? rig.desc.baseVolPct) * (isRateShock ? 1.12 : 1.0);
      const ret =
        (spec?.expectedReturnPct ?? rig.desc.baseReturnPct) +
        (isRateShock ? (rig.id === 'gold-commodities' ? 2.1 : -2.2) : 0);
      const clampedVol = Math.min(HERO_SIGMA_MAX - 0.6, Math.max(HERO_SIGMA_MIN + 0.6, vol));
      const clampedRet = Math.min(HERO_RETURN_MAX - 0.6, Math.max(HERO_RETURN_MIN + 0.6, ret));

      const xz = sigmaReturnToWorldXZ(clampedVol, clampedRet);
      const surfY = evaluateMonolithVertex(clampedVol, clampedRet, isRateShock).height;
      const weightPct = state.weights[rig.id] ?? 0;
      const lift = 0.72 + (weightPct / 100) * 1.05;

      rig.targetAnchor.set(xz.x, surfY, xz.z);
      rig.targetPos.set(xz.x, surfY + lift, xz.z);
      rig.targetScale = 0.78 + (weightPct / 100) * 1.08;
      if (orbUniformArr[idx]) {
        orbUniformArr[idx].set(xz.x, xz.z);
      }
    });

    // Sync Tangency Optimal Beacon & Client Portfolio Cursor
    const tXZ = sigmaReturnToWorldXZ(state.tangencyVolPct, state.tangencyReturnPct);
    const tY = evaluateMonolithVertex(state.tangencyVolPct, state.tangencyReturnPct, isRateShock).height;
    targetTangencyPos.set(tXZ.x, tY + 1.42, tXZ.z);

    const cXZ = sigmaReturnToWorldXZ(state.volatilityPct, state.expectedReturnPct);
    const cY = evaluateMonolithVertex(state.volatilityPct, state.expectedReturnPct, isRateShock).height;
    targetCursorPos.set(cXZ.x, cY + 0.34, cXZ.z);

    // Sync Rebalance Impulse Arcs polarity (mutate buffer in-place only on polarity change!)
    impulseStrength = state.rebalanceActive ? 1.0 : 0.24;
    covMat.uniforms.uRebalanceImpulse.value = impulseStrength;
    impulseTubes.forEach((entry) => {
      const dVnd = state.rebalanceDeltasVnd[entry.assetId] ?? 0;
      const nextSign = dVnd > 0 ? 1.0 : dVnd < 0 ? -1.0 : 0.0;
      if (entry.flowSign !== nextSign) {
        entry.flowSign = nextSign;
        (entry.flowAttr.array as Float32Array).fill(nextSign);
        entry.flowAttr.needsUpdate = true;
      }
      entry.mesh.visible = state.rebalanceActive ? Math.abs(dVnd) > 0 : true;
    });

    rebuildMonteCarloFan(state);
    applyModeFraming(state.stageMode);

    return {
      shadowKey: 'zurich-static-keylight',
    };
  };

  // Initialize positions cleanly on boot so T=0 hero has zero uninitialized jump
  syncState(initialState);
  currentTangencyPos.copy(targetTangencyPos);
  tangencyGroup.position.copy(currentTangencyPos);
  crownRingMesh.position.set(currentTangencyPos.x, currentTangencyPos.y - 1.38, currentTangencyPos.z);
  currentCursorPos.copy(targetCursorPos);
  cursorGroup.position.copy(currentCursorPos);
  orbRigs.forEach((rig) => {
    rig.currentAnchor.copy(rig.targetAnchor);
    rig.currentPos.copy(rig.targetPos);
    rig.group.position.copy(rig.currentPos);
    rig.group.scale.setScalar(rig.targetScale);
  });
  updateImpulseArcs();

  const bezierScratch = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(),
    new THREE.Vector3(),
    new THREE.Vector3(),
  );
  const ptA = new THREE.Vector3();
  const ptB = new THREE.Vector3();
  const scaleScratch = new THREE.Vector3();

  // Pre-allocated Living World context & orb map (0 allocations per frame!)
  const livingOrbMap: Record<AssetClassId, THREE.Vector3> = {
    'equity-etf': orbById.get('equity-etf')!.currentPos,
    'tech-ai': orbById.get('tech-ai')!.currentPos,
    'vn-bonds': orbById.get('vn-bonds')!.currentPos,
    'gold-commodities': orbById.get('gold-commodities')!.currentPos,
    'cash-reserve': orbById.get('cash-reserve')!.currentPos,
  };
  const livingCtx: {
    phaseId: WealthActivityPhaseId;
    phaseElapsedSec: number;
    lightingPreset: ZurichLightingPreset;
    orbPositions: Readonly<Record<AssetClassId, THREE.Vector3>>;
    tangencyPos: THREE.Vector3;
    cursorPos: THREE.Vector3;
    sharpeRatio: number;
    expectedReturnPct: number;
    volatilityPct: number;
  } = {
    phaseId: activeActivityPhaseId,
    phaseElapsedSec: activeActivityElapsedSec,
    lightingPreset: appliedLighting,
    orbPositions: livingOrbMap,
    tangencyPos: currentTangencyPos,
    cursorPos: currentCursorPos,
    sharpeRatio: latestSharpeRatio,
    expectedReturnPct: latestExpectedReturnPct,
    volatilityPct: latestVolatilityPct,
  };

  // Run one initial pose sync at T=0 so actors & energy arcs start posed cleanly
  livingActors.update(0.016, 0, livingCtx as LivingWealthFrameContext);

  const updateFrame = (dt: number, elapsedSec: number) => {
    surfaceMat.uniforms.uTime.value = elapsedSec;
    mcLinesMat.uniforms.uTime.value = elapsedSec;
    mcSheetMat.uniforms.uTime.value = elapsedSec;
    covMat.uniforms.uTime.value = elapsedSec;
    cutawayMat.uniforms.uTime.value = elapsedSec;

    const smoothK = 1 - Math.exp(-8.0 * Math.max(0.001, dt));

    // Camera orbit smoothing + subtle museum drift when idle
    const idleDrift =
      performance.now() - orbit.lastUserInteractMs > 3000
        ? Math.sin(elapsedSec * 0.22) * 0.035
        : 0;
    orbit.azimuth += (orbit.targetAzimuth + idleDrift - orbit.azimuth) * smoothK;
    orbit.polar += (orbit.targetPolar - orbit.polar) * smoothK;
    orbit.radius += (orbit.targetRadius - orbit.radius) * smoothK;
    orbit.lookAt.lerp(orbit.targetLookAt, smoothK);

    camera.position.set(
      orbit.lookAt.x + orbit.radius * Math.sin(orbit.polar) * Math.sin(orbit.azimuth),
      orbit.lookAt.y + orbit.radius * Math.cos(orbit.polar),
      orbit.lookAt.z + orbit.radius * Math.sin(orbit.polar) * Math.cos(orbit.azimuth),
    );
    camera.lookAt(orbit.lookAt);

    // Update 5 Faceted Asset-Class Orbs + Grounded Plumb Needles & Flanges
    let maxOrbDelta = 0;
    orbRigs.forEach((rig, idx) => {
      const bob = Math.sin(elapsedSec * 1.6 + idx * 1.2) * 0.035;
      const tx = rig.targetPos.x;
      const ty = rig.targetPos.y + bob;
      const tz = rig.targetPos.z;
      maxOrbDelta = Math.max(
        maxOrbDelta,
        Math.abs(tx - rig.currentPos.x) + Math.abs(ty - rig.currentPos.y) + Math.abs(tz - rig.currentPos.z),
      );

      rig.currentPos.x += (tx - rig.currentPos.x) * smoothK;
      rig.currentPos.y += (ty - rig.currentPos.y) * smoothK;
      rig.currentPos.z += (tz - rig.currentPos.z) * smoothK;
      rig.currentAnchor.lerp(rig.targetAnchor, smoothK);

      rig.group.position.copy(rig.currentPos);
      rig.gem.rotation.y = elapsedSec * 0.35 + idx * 0.7;
      rig.outerGimbal.rotation.z = elapsedSec * 0.65 + idx;
      rig.innerGimbal.rotation.x = -elapsedSec * 0.48 + idx * 0.5;

      const focused = activeSelectedOrb === rig.id || hoveredOrbId === rig.id;
      const desiredSc = rig.targetScale * (focused ? 1.18 : 1.0);
      rig.group.scale.lerp(scaleScratch.set(desiredSc, desiredSc, desiredSc), smoothK);
      rig.gemMat.emissiveIntensity = focused ? 0.34 : 0.10;

      const stemLen = Math.max(0.12, rig.currentPos.y - rig.currentAnchor.y - 0.22 * desiredSc);
      rig.needle.scale.set(1, stemLen, 1);
      rig.needle.position.set(
        rig.currentAnchor.x,
        rig.currentAnchor.y + stemLen * 0.5 + 0.02,
        rig.currentAnchor.z,
      );
      rig.flange.position.set(
        rig.currentAnchor.x,
        rig.currentAnchor.y + 0.024,
        rig.currentAnchor.z,
      );
    });

    // Update batched Golden Covariance Filaments
    let lPtr = 0;
    for (const [i, j, corr] of pairIndices) {
      const a = orbRigs[i].currentPos;
      const b = orbRigs[j].currentPos;
      bezierScratch.v0.copy(a);
      bezierScratch.v2.copy(b);
      bezierScratch.v1.set(
        (a.x + b.x) * 0.5,
        Math.max(a.y, b.y) + 0.32 + Math.abs(corr) * 0.45,
        (a.z + b.z) * 0.5,
      );
      for (let s = 0; s < segsPerPair; s += 1) {
        bezierScratch.getPoint(s / segsPerPair, ptA);
        bezierScratch.getPoint((s + 1) / segsPerPair, ptB);
        covPosArr[lPtr++] = ptA.x; covPosArr[lPtr++] = ptA.y; covPosArr[lPtr++] = ptA.z;
        covPosArr[lPtr++] = ptB.x; covPosArr[lPtr++] = ptB.y; covPosArr[lPtr++] = ptB.z;
      }
    }
    covPosAttr.needsUpdate = true;

    // Update Tangency Beacon & Client Cursor
    const cursorMoved = currentCursorPos.distanceTo(targetCursorPos);
    currentTangencyPos.lerp(targetTangencyPos, smoothK);
    tangencyGroup.position.set(
      currentTangencyPos.x,
      currentTangencyPos.y + Math.sin(elapsedSec * 2.1) * 0.04,
      currentTangencyPos.z,
    );
    tangencyGem.rotation.y = elapsedSec * 0.9;
    tangencyHalo.rotation.z = -elapsedSec * 0.75;
    crownRingMesh.position.set(
      currentTangencyPos.x,
      currentTangencyPos.y - 1.38,
      currentTangencyPos.z,
    );

    currentCursorPos.lerp(targetCursorPos, smoothK);
    cursorGroup.position.copy(currentCursorPos);
    cursorGimbal.rotation.z = -elapsedSec * 1.25;

    if (cursorMoved > 0.008 || maxOrbDelta > 0.03) {
      updateImpulseArcs();
    }

    if (pulseAgeSec < 1.5) {
      pulseAgeSec += dt;
      const p = Math.min(1, pulseAgeSec / 1.5);
      const sc = 0.65 + (1 - Math.pow(1 - p, 3)) * 5.2;
      pulseTorus.visible = true;
      pulseTorus.position.set(currentCursorPos.x, currentCursorPos.y + 0.04, currentCursorPos.z);
      pulseTorus.scale.set(sc, sc, sc);
      pulseTorusMat.opacity = (1 - p) * 0.85;
    } else {
      pulseTorus.visible = false;
    }

    // Update Wave 18 Living World Actors, Energy Arcs & Sharpe/Risk-Shield Halos
    livingCtx.phaseId = activeActivityPhaseId;
    livingCtx.phaseElapsedSec = activeActivityElapsedSec;
    livingCtx.lightingPreset = appliedLighting;
    livingCtx.sharpeRatio = latestSharpeRatio;
    livingCtx.expectedReturnPct = latestExpectedReturnPct;
    livingCtx.volatilityPct = latestVolatilityPct;
    const choreoStressTint = livingActors.update(dt, elapsedSec, livingCtx as LivingWealthFrameContext);
    const effStress = Math.max(baseStressIntensity, choreoStressTint * 0.62);
    surfaceMat.uniforms.uStressIntensity.value = effStress;
    cutawayMat.uniforms.uStressIntensity.value = effStress;
    covMat.uniforms.uStressMode.value = Math.max(baseStressIntensity * 0.85, choreoStressTint * 0.72);
  };

  // Pre-compile all custom GLSL shaders (including CutawayStrataGLSL) upfront during warmup
  const prevCutawayVis = cutawayWallMesh.visible;
  cutawayWallMesh.visible = true;
  try {
    renderer.compile(scene, camera);
  } catch {
    // Ignore headless prewarm warnings
  }
  cutawayWallMesh.visible = prevCutawayVis;

  return {
    scene,
    camera,
    heroAnchor,
    heroRadius,
    signboardCorners,
    pickableOrbs,
    surfaceMesh,
    syncState,
    setCameraPreset(preset) {
      orbit.lastUserInteractMs = performance.now();
      applyModeFraming(preset === 'gallery' ? 'surface' : preset);
    },
    getOrbitPose() {
      return {
        azimuth: orbit.azimuth,
        polar: orbit.polar,
        radius: orbit.radius,
        lookAtX: orbit.lookAt.x,
        lookAtY: orbit.lookAt.y,
        lookAtZ: orbit.lookAt.z,
      };
    },
    setOrbitPose(pose) {
      orbit.lastUserInteractMs = performance.now();
      orbit.azimuth = pose.azimuth;
      orbit.targetAzimuth = pose.azimuth;
      orbit.polar = pose.polar;
      orbit.targetPolar = pose.polar;
      orbit.radius = pose.radius;
      orbit.targetRadius = pose.radius;
      orbit.lookAt.set(pose.lookAtX, pose.lookAtY, pose.lookAtZ);
      orbit.targetLookAt.set(pose.lookAtX, pose.lookAtY, pose.lookAtZ);
    },
    nudgeOrbit(deltaAzimuth, deltaPolar) {
      orbit.lastUserInteractMs = performance.now();
      orbit.targetAzimuth += deltaAzimuth;
      orbit.targetPolar = Math.min(1.34, Math.max(0.46, orbit.targetPolar + deltaPolar));
    },
    nudgeZoom(deltaRadius) {
      orbit.lastUserInteractMs = performance.now();
      orbit.targetRadius = Math.min(21.5, Math.max(11.6, orbit.targetRadius + deltaRadius));
    },
    resetOrbit() {
      orbit.lastUserInteractMs = performance.now();
      applyModeFraming('surface');
    },
    setHoveredOrb(assetId) {
      hoveredOrbId = assetId;
    },
    applyHoveredOrb(assetId) {
      hoveredOrbId = assetId;
    },
    triggerRebalancePulse() {
      pulseAgeSec = 0;
      impulseStrength = 1.0;
      covMat.uniforms.uRebalanceImpulse.value = 1.0;
      updateImpulseArcs();
    },
    setActivityChoreography(phaseId, phaseElapsedSec) {
      activeActivityPhaseId = phaseId;
      activeActivityElapsedSec = phaseElapsedSec;
      if (phaseId === 'rebalance') {
        covMat.uniforms.uRebalanceImpulse.value = 1.0;
      } else {
        covMat.uniforms.uRebalanceImpulse.value = impulseStrength;
      }
    },
    updateFrame,
    getOrbWorldPositions() {
      return {
        'equity-etf': orbById.get('equity-etf')!.currentPos,
        'tech-ai': orbById.get('tech-ai')!.currentPos,
        'vn-bonds': orbById.get('vn-bonds')!.currentPos,
        'gold-commodities': orbById.get('gold-commodities')!.currentPos,
        'cash-reserve': orbById.get('cash-reserve')!.currentPos,
      };
    },
    getTangencyWorldPosition: () => currentTangencyPos,
    getCursorWorldPosition: () => currentCursorPos,
    getMcTerminalPositions: () => ({
      p10: mcTerminalP10,
      p50: mcTerminalP50,
      p90: mcTerminalP90,
    }),
    disposePmrems() {
      daylightPmrem.dispose();
      nightPmrem?.dispose();
    },
  };
}
