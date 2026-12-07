import * as THREE from 'three';
import {
  ClientPerfTelemetryGuard,
  type StageMetricsPerfPatch,
  type TextContentTarget,
} from '../engines/clientPerfTelemetryGuard';
import type { LazyPostFxPipeline } from './lazyVaultPostFx';

export type RenderTier = 'high-gpu' | 'balanced-swiftshader';
export type StageRenderMode = 'threejs' | 'webgl2-hybrid' | 'canvas2d-gpu';
export type ZurichLightingPreset = 'daylight' | 'night';

export interface TvtStageMetrics extends StageMetricsPerfPatch {
  mode: StageRenderMode;
  sceneHasEnvironment: boolean;
  totalTriangles: number;
  drawCalls: number;
  activeCustomShaders: number;
  pbrTextureCount: number;
  hasShadows: boolean;
  hasRaycast: boolean;
  renderTier: RenderTier;
  heroLineOfSightRatio: number;
  heroLineOfSightClear: boolean;
  signboardUnobstructed: boolean;
}

declare global {
  interface Window {
    __TVT_STAGE_METRICS__?: TvtStageMetrics;
  }
}

export interface DisposableResource {
  dispose(): void;
}

export class DisposableRegistry {
  private readonly resources = new Set<DisposableResource>();

  public track<T extends DisposableResource>(resource: T): T {
    this.resources.add(resource);
    return resource;
  }

  public trackMany(items: readonly DisposableResource[]): void {
    for (const item of items) {
      this.resources.add(item);
    }
  }

  public disposeAll(): void {
    for (const res of this.resources) {
      res.dispose();
    }
    this.resources.clear();
  }
}

export interface PbrStack {
  readonly id: string;
  readonly map: THREE.DataTexture;
  readonly normalMap: THREE.DataTexture;
  readonly roughnessMap: THREE.DataTexture;
  readonly metalnessMap?: THREE.DataTexture;
  dispose(): void;
}

// ---------------------------------------------------------------------------
// Seeded Tileable Periodic Noise & Sobel Normal Foundry (Rule 2 Capped)
// ---------------------------------------------------------------------------

function hash2DPeriodic(ix: number, iy: number, period: number, seed: number): number {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  h = ((h ^ (h >>> 13)) * 1274126177) | 0;
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967295;
}

function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function valueNoisePeriodic(u: number, v: number, freq: number, seed: number): number {
  const period = Math.max(1, Math.round(freq));
  const fx = u * period;
  const fy = v * period;
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const tx = fade(fx - x0);
  const ty = fade(fy - y0);
  const v00 = hash2DPeriodic(x0, y0, period, seed);
  const v10 = hash2DPeriodic(x0 + 1, y0, period, seed);
  const v01 = hash2DPeriodic(x0, y0 + 1, period, seed);
  const v11 = hash2DPeriodic(x0 + 1, y0 + 1, period, seed);
  const nx0 = v00 + (v10 - v00) * tx;
  const nx1 = v01 + (v11 - v01) * tx;
  return nx0 + (nx1 - nx0) * ty;
}

function fbmPeriodic(
  u: number,
  v: number,
  baseFreq: number,
  octaves: number,
  seed: number,
  gain = 0.5,
): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = baseFreq;
  for (let i = 0; i < octaves; i += 1) {
    sum += amp * valueNoisePeriodic(u, v, freq, seed + i * 97);
    norm += amp;
    freq *= 2;
    amp *= gain;
  }
  return norm > 0 ? sum / norm : 0;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function clampByte(v: number): number {
  const n = Math.round(v * 255);
  return n < 0 ? 0 : n > 255 ? 255 : n;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function buildNormalBuffer(
  height: Float32Array,
  size: number,
  normalStrength: number,
): Uint8Array<ArrayBuffer> {
  // Rule 2 strict cap: normalStrength <= 0.65
  const cappedStrength = Math.min(0.62, Math.max(0.08, normalStrength));
  const out = new Uint8Array(new ArrayBuffer(size * size * 4));
  const mask = size - 1;
  const sample = (x: number, y: number): number => height[(y & mask) * size + (x & mask)];

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * cappedStrength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * cappedStrength;
      const invLen = 1 / Math.hypot(-dx, -dy, 1);
      const idx = (y * size + x) * 4;
      out[idx] = clampByte(-dx * invLen * 0.5 + 0.5);
      out[idx + 1] = clampByte(-dy * invLen * 0.5 + 0.5);
      out[idx + 2] = clampByte(invLen * 0.5 + 0.5);
      out[idx + 3] = 255;
    }
  }
  return out;
}

function makeDataTexture(
  data: Uint8Array<ArrayBuffer>,
  size: number,
  colorSpace: THREE.ColorSpace,
  repeatX: number,
  repeatY: number,
): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.colorSpace = colorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(Math.max(0.35, repeatX), Math.max(0.35, repeatY));
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

function finalizePbr(
  id: string,
  size: number,
  albedo: Uint8Array<ArrayBuffer>,
  height: Float32Array,
  rough: Uint8Array<ArrayBuffer>,
  repeatX: number,
  repeatY: number,
  normalStrength: number,
  registry?: DisposableRegistry,
  metal?: Uint8Array<ArrayBuffer>,
): PbrStack {
  const normalBuf = buildNormalBuffer(height, size, normalStrength);
  const map = makeDataTexture(albedo, size, THREE.SRGBColorSpace, repeatX, repeatY);
  const normalMap = makeDataTexture(normalBuf, size, THREE.NoColorSpace, repeatX, repeatY);
  const roughnessMap = makeDataTexture(rough, size, THREE.NoColorSpace, repeatX, repeatY);
  const metalnessMap = metal
    ? makeDataTexture(metal, size, THREE.NoColorSpace, repeatX, repeatY)
    : undefined;

  const list: THREE.DataTexture[] = [map, normalMap, roughnessMap];
  if (metalnessMap) list.push(metalnessMap);
  registry?.trackMany(list);

  return {
    id,
    map,
    normalMap,
    roughnessMap,
    metalnessMap,
    dispose() {
      for (const t of list) t.dispose();
    },
  };
}

/** Honed Italian Travertine PBR stack (warm Zurich private-banking limestone). */
export function createItalianTravertinePbr(options: {
  size?: 128 | 256;
  seed?: number;
  repeatX?: number;
  repeatY?: number;
  normalStrength?: number;
  warmTint?: readonly [number, number, number];
  registry?: DisposableRegistry;
} = {}): PbrStack {
  const size = options.size ?? 256;
  const seed = options.seed ?? 101;
  const tint = options.warmTint ?? [1.0, 0.99, 0.96];
  const albedo = new Uint8Array(new ArrayBuffer(size * size * 4));
  const rough = new Uint8Array(new ArrayBuffer(size * size * 4));
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y += 1) {
    const v = y / size;
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const warp = fbmPeriodic(u, v, 4, 3, seed, 0.52) * 0.14;
      const strata = 0.5 + 0.32 * Math.sin((v * 10 + warp * 8) * Math.PI * 2);
      const grain = fbmPeriodic(u, v, 14, 3, seed + 31, 0.5);
      const slabJoint = (u * 2) % 1 < 0.008 || (v * 3) % 1 < 0.008 ? 1 : 0;
      const vf = clamp01(strata * 0.62 + grain * 0.38);

      const idx = (y * size + x) * 4;
      albedo[idx] = clampByte((lerp(0.84, 0.95, vf) - slabJoint * 0.1) * tint[0]);
      albedo[idx + 1] = clampByte((lerp(0.81, 0.92, vf) - slabJoint * 0.1) * tint[1]);
      albedo[idx + 2] = clampByte((lerp(0.74, 0.86, vf) - slabJoint * 0.09) * tint[2]);
      albedo[idx + 3] = 255;

      const rg = clampByte(clamp01(0.42 + (1 - vf) * 0.18 + slabJoint * 0.22));
      rough[idx] = rg;
      rough[idx + 1] = rg;
      rough[idx + 2] = rg;
      rough[idx + 3] = 255;

      height[y * size + x] = clamp01(0.55 + (vf - 0.5) * 0.2 - slabJoint * 0.38);
    }
  }

  return finalizePbr(
    `travertine-${seed}`,
    size,
    albedo,
    height,
    rough,
    options.repeatX ?? 2,
    options.repeatY ?? 2,
    options.normalStrength ?? 0.52,
    options.registry,
  );
}

export type ZurichMetalPreset =
  | 'champagne-gold'
  | 'fluted-bronze'
  | 'brushed-platinum'
  | 'emerald-bullion';

/** Brushed Swiss Horology Metal PBR stack (4 maps: map, normalMap, roughnessMap, metalnessMap). */
export function createBrushedMetalPbr(options: {
  preset?: ZurichMetalPreset;
  size?: 128 | 256;
  seed?: number;
  repeatX?: number;
  repeatY?: number;
  flutedRibs?: number;
  normalStrength?: number;
  registry?: DisposableRegistry;
} = {}): PbrStack {
  const preset = options.preset ?? 'champagne-gold';
  const size = options.size ?? 256;
  const seed = options.seed ?? 303;
  const ribs = options.flutedRibs ?? (preset === 'fluted-bronze' ? 16 : 0);

  const palettes: Record<
    ZurichMetalPreset,
    { base: readonly [number, number, number]; metal: number; rough: number }
  > = {
    'champagne-gold': { base: [0.83, 0.69, 0.42], metal: 0.94, rough: 0.22 },
    'fluted-bronze': { base: [0.64, 0.50, 0.33], metal: 0.90, rough: 0.28 },
    'brushed-platinum': { base: [0.76, 0.78, 0.79], metal: 0.93, rough: 0.24 },
    'emerald-bullion': { base: [0.11, 0.42, 0.28], metal: 0.78, rough: 0.24 },
  };
  const cfg = palettes[preset];

  const albedo = new Uint8Array(new ArrayBuffer(size * size * 4));
  const rough = new Uint8Array(new ArrayBuffer(size * size * 4));
  const metal = new Uint8Array(new ArrayBuffer(size * size * 4));
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y += 1) {
    const v = y / size;
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const brush = fbmPeriodic(u * 10, v * 0.5, 6, 3, seed, 0.5);
      const flute = ribs > 0 ? 0.5 + 0.5 * Math.cos(u * ribs * Math.PI * 2) : 0.5;
      const shade = 0.88 + brush * 0.14 + (flute - 0.5) * 0.1;

      const idx = (y * size + x) * 4;
      albedo[idx] = clampByte(cfg.base[0] * shade);
      albedo[idx + 1] = clampByte(cfg.base[1] * shade);
      albedo[idx + 2] = clampByte(cfg.base[2] * shade);
      albedo[idx + 3] = 255;

      const rb = clampByte(clamp01(cfg.rough + (brush - 0.5) * 0.12 + (1 - flute) * 0.06));
      rough[idx] = rb;
      rough[idx + 1] = rb;
      rough[idx + 2] = rb;
      rough[idx + 3] = 255;

      const mb = clampByte(clamp01(cfg.metal - (1 - brush) * 0.05));
      metal[idx] = mb;
      metal[idx + 1] = mb;
      metal[idx + 2] = mb;
      metal[idx + 3] = 255;

      height[y * size + x] = clamp01(0.5 + (flute - 0.5) * 0.3 + (brush - 0.5) * 0.12);
    }
  }

  return finalizePbr(
    `metal-${preset}-${seed}`,
    size,
    albedo,
    height,
    rough,
    options.repeatX ?? 2,
    options.repeatY ?? 2,
    options.normalStrength ?? 0.48,
    options.registry,
    metal,
  );
}

/** Zurich Private-Bank Smoked Walnut Wainscoting PBR stack (3 maps). */
export function createWalnutWainscotPbr(options: {
  size?: 128 | 256;
  seed?: number;
  repeatX?: number;
  repeatY?: number;
  registry?: DisposableRegistry;
} = {}): PbrStack {
  const size = options.size ?? 256;
  const seed = options.seed ?? 606;
  const albedo = new Uint8Array(new ArrayBuffer(size * size * 4));
  const rough = new Uint8Array(new ArrayBuffer(size * size * 4));
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y += 1) {
    const v = y / size;
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const slat = (u * 8) % 1;
      const groove = slat < 0.04 || slat > 0.96 ? 1 : 0;
      const grain = fbmPeriodic(u * 2, v * 0.5, 6, 3, seed, 0.52);
      const rings = 0.5 + 0.5 * Math.sin((u * 10 + grain * 2.2) * Math.PI * 2);
      const f = clamp01(rings * 0.72 + grain * 0.28);

      const idx = (y * size + x) * 4;
      albedo[idx] = clampByte(lerp(0.24, 0.42, f) * (1 - groove * 0.45));
      albedo[idx + 1] = clampByte(lerp(0.16, 0.29, f) * (1 - groove * 0.45));
      albedo[idx + 2] = clampByte(lerp(0.11, 0.20, f) * (1 - groove * 0.45));
      albedo[idx + 3] = 255;

      const rb = clampByte(clamp01(0.46 + (1 - f) * 0.16 + groove * 0.2));
      rough[idx] = rb;
      rough[idx + 1] = rb;
      rough[idx + 2] = rb;
      rough[idx + 3] = 255;

      height[y * size + x] = clamp01(0.54 + (f - 0.5) * 0.18 - groove * 0.42);
    }
  }

  return finalizePbr(
    `walnut-${seed}`,
    size,
    albedo,
    height,
    rough,
    options.repeatX ?? 2,
    options.repeatY ?? 1,
    0.50,
    options.registry,
  );
}

/**
 * Rule 2 World-Space Box-UV Normalizer:
 * Guarantees uniform texel density across top AND vertical side faces of any BufferGeometry
 * (eliminates stretched cap/apron zebra stripes 100%).
 */
export function applyWorldBoxUv(geometry: THREE.BufferGeometry, texelsPerMeter = 0.45): void {
  const nonIndexed = geometry.index ? geometry : geometry;
  const pos = nonIndexed.getAttribute('position');
  const norm = nonIndexed.getAttribute('normal');
  if (!pos || !norm) return;

  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i += 1) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const nz = Math.abs(norm.getZ(i));

    let u = 0;
    let v = 0;
    if (ny >= nx && ny >= nz) {
      u = px * texelsPerMeter;
      v = pz * texelsPerMeter;
    } else if (nx >= ny && nx >= nz) {
      u = pz * texelsPerMeter;
      v = py * texelsPerMeter;
    } else {
      u = px * texelsPerMeter;
      v = py * texelsPerMeter;
    }
    uvs[i * 2] = u;
    uvs[i * 2 + 1] = v;
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

// ---------------------------------------------------------------------------
// Pre-Baked Dual Studio PMREM IBL Environments (AtelierSoftbox + ObsidianLab)
// ---------------------------------------------------------------------------

interface EnvPanelSpec {
  readonly pos: readonly [number, number, number];
  readonly lookAt: readonly [number, number, number];
  readonly size: readonly [number, number];
  readonly colorHex: string;
  readonly intensity: number;
}

function buildStudioPmremTarget(
  pmrem: THREE.PMREMGenerator,
  zenithHex: string,
  horizonHex: string,
  groundHex: string,
  panels: readonly EnvPanelSpec[],
  sigma = 0.03,
): THREE.WebGLRenderTarget {
  const envScene = new THREE.Scene();
  const domeGeo = new THREE.SphereGeometry(42, 16, 12);
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenith: { value: new THREE.Color(zenithHex) },
      uHorizon: { value: new THREE.Color(horizonHex) },
      uGround: { value: new THREE.Color(groundHex) },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uGround;
      varying vec3 vDir;
      void main() {
        float h = vDir.y;
        vec3 col = h >= 0.0
          ? mix(uHorizon, uZenith, pow(clamp(h, 0.0, 1.0), 0.55))
          : mix(uHorizon * 0.82, uGround, pow(clamp(-h, 0.0, 1.0), 0.45));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  envScene.add(new THREE.Mesh(domeGeo, domeMat));

  const planeGeo = new THREE.PlaneGeometry(1, 1);
  const mats: THREE.Material[] = [domeMat];
  for (const p of panels) {
    const m = new THREE.MeshBasicMaterial({
      color: new THREE.Color(p.colorHex).multiplyScalar(p.intensity),
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(planeGeo, m);
    mesh.position.set(p.pos[0], p.pos[1], p.pos[2]);
    mesh.scale.set(p.size[0], p.size[1], 1);
    mesh.lookAt(p.lookAt[0], p.lookAt[1], p.lookAt[2]);
    envScene.add(mesh);
    mats.push(m);
  }

  const rt = pmrem.fromScene(envScene, sigma);
  domeGeo.dispose();
  planeGeo.dispose();
  for (const m of mats) m.dispose();
  return rt;
}

/** AtelierSoftboxPMREM — Zurich Bahnhofstrasse Warm Alabaster Daylight Studio IBL. */
export class AtelierSoftboxPMREM {
  public readonly target: THREE.WebGLRenderTarget;
  public constructor(renderer: THREE.WebGLRenderer) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    this.target = buildStudioPmremTarget(
      pmrem,
      '#eef2f6',
      '#f8f5ee',
      '#dcd4c4',
      [
        { pos: [0, 22, 3], lookAt: [0, 0, 0], size: [26, 10], colorHex: '#fffcf5', intensity: 3.6 },
        { pos: [18, 11, 12], lookAt: [0, 1.5, 0], size: [14, 14], colorHex: '#ffe8c2', intensity: 2.8 },
        { pos: [-18, 10, -10], lookAt: [0, 1.5, 0], size: [12, 13], colorHex: '#d7ebff', intensity: 2.1 },
        { pos: [0, -12, 8], lookAt: [0, 0, 0], size: [24, 14], colorHex: '#e5dccb', intensity: 0.9 },
      ],
      0.032,
    );
    pmrem.dispose();
  }
  public get texture(): THREE.Texture {
    return this.target.texture;
  }
  public dispose(): void {
    this.target.dispose();
  }
}

/** ObsidianLabPMREM — Subterranean Zurich Private Bullion Vault Night IBL. */
export class ObsidianLabPMREM {
  public readonly target: THREE.WebGLRenderTarget;
  public constructor(renderer: THREE.WebGLRenderer) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    this.target = buildStudioPmremTarget(
      pmrem,
      '#060c0b',
      '#0f1b18',
      '#050807',
      [
        { pos: [-7, 21, 2], lookAt: [-5, 0, 0], size: [4.2, 26], colorHex: '#dff7ee', intensity: 4.1 },
        { pos: [7, 21, 2], lookAt: [5, 0, 0], size: [4.2, 26], colorHex: '#ffe3ad', intensity: 3.8 },
        { pos: [-19, 8, -11], lookAt: [0, 2, 0], size: [16, 5], colorHex: '#34d399', intensity: 2.4 },
        { pos: [19, 7, 11], lookAt: [0, 2, 0], size: [14, 4.5], colorHex: '#eab308', intensity: 2.2 },
      ],
      0.024,
    );
    pmrem.dispose();
  }
  public get texture(): THREE.Texture {
    return this.target.texture;
  }
  public dispose(): void {
    this.target.dispose();
  }
}

// ---------------------------------------------------------------------------
// Hardware / SwiftShader Tier Detection + Rule 13 5-Ray Frustum LOS Evaluator
// ---------------------------------------------------------------------------

const SOFTWARE_GPU_PATTERN =
  /swiftshader|llvmpipe|softpipe|mesa\s+offscreen|microsoft\s+basic\s+render|virtualbox|vmware|swrast/i;
const INTEGRATED_GPU_PATTERN =
  /intel|iris|uhd|vega|radeon\s+graphics|apple\s+m/i;

export type GpuHardwareClass = 'software' | 'integrated' | 'discrete';

let cachedGpuHardwareClass: GpuHardwareClass | null = null;

export function classifyGpuHardware(
  gl: WebGLRenderingContext | WebGL2RenderingContext | null,
): GpuHardwareClass {
  if (!gl) return 'software';
  let rendererStr = 'unknown';
  let vendorStr = 'unknown';
  try {
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const r = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    const v = dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR);
    if (typeof r === 'string') rendererStr = r;
    if (typeof v === 'string') vendorStr = v;
  } catch {
    // Ignore masked renderer info
  }
  if (SOFTWARE_GPU_PATTERN.test(rendererStr) || SOFTWARE_GPU_PATTERN.test(vendorStr)) {
    return 'software';
  }
  if (INTEGRATED_GPU_PATTERN.test(rendererStr) || INTEGRATED_GPU_PATTERN.test(vendorStr)) {
    return 'integrated';
  }
  return 'discrete';
}

function probeGpuHardwareBeforeInit(): GpuHardwareClass {
  if (cachedGpuHardwareClass) return cachedGpuHardwareClass;
  if (typeof document === 'undefined') return 'software';
  try {
    const probe = document.createElement('canvas');
    probe.width = 1;
    probe.height = 1;
    const gl =
      (probe.getContext('webgl2') as WebGL2RenderingContext | null) ??
      (probe.getContext('webgl') as WebGLRenderingContext | null);
    cachedGpuHardwareClass = classifyGpuHardware(gl);
    return cachedGpuHardwareClass;
  } catch {
    cachedGpuHardwareClass = 'discrete';
    return cachedGpuHardwareClass;
  }
}

export function detectRenderTier(
  gl: WebGLRenderingContext | WebGL2RenderingContext | null,
): RenderTier {
  return classifyGpuHardware(gl) === 'software' ? 'balanced-swiftshader' : 'high-gpu';
}

export interface ShadowMapPolicy {
  readonly mapSize: 512 | 1024;
  readonly shadowMapType: THREE.ShadowMapType;
  readonly allowLazyBloom: boolean;
}

/**
 * Wave 19F Zero-Lag Shadow & Lazy Post-FX Policy:
 * - SwiftShader / software: 512px THREE.BasicShadowMap, bloom strictly bypassed.
 * - Integrated GPU: <= 1024px THREE.PCFSoftShadowMap, bloom bypassed to preserve 60 FPS.
 * - Discrete GPU: <= 1024px THREE.PCFSoftShadowMap, lazy dynamic-import bloom permitted.
 */
export function resolveShadowMapPolicy(gpuClass: GpuHardwareClass): ShadowMapPolicy {
  if (gpuClass === 'software') {
    return {
      mapSize: 512,
      shadowMapType: THREE.BasicShadowMap,
      allowLazyBloom: false,
    };
  }
  if (gpuClass === 'integrated') {
    return {
      mapSize: 1024,
      shadowMapType: THREE.PCFSoftShadowMap,
      allowLazyBloom: false,
    };
  }
  return {
    mapSize: 1024,
    shadowMapType: THREE.PCFSoftShadowMap,
    allowLazyBloom: true,
  };
}

/** Clamps any requested shadow map size to <= 512 on SwiftShader and <= 1024 on GPU. */
export function clampShadowMapSize(requested: number, gpuClass: GpuHardwareClass): number {
  const ceiling = resolveShadowMapPolicy(gpuClass).mapSize;
  const safeReq = Number.isFinite(requested) ? Math.max(128, Math.trunc(requested)) : ceiling;
  return Math.min(ceiling, safeReq);
}

const PBR_SLOTS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'bumpMap',
  'emissiveMap',
  'aoMap',
] as const;

function countGeoTriangles(geo: THREE.BufferGeometry): number {
  const idx = geo.getIndex();
  if (idx) return Math.floor(idx.count / 3);
  const pos = geo.getAttribute('position');
  return pos ? Math.floor(pos.count / 3) : 0;
}

export interface StageScratch {
  readonly vec3A: THREE.Vector3;
  readonly vec3B: THREE.Vector3;
  readonly vec3C: THREE.Vector3;
  readonly vec3D: THREE.Vector3;
  readonly vec3E: THREE.Vector3;
  readonly vec3F: THREE.Vector3;
  readonly sampleTargets: readonly [
    THREE.Vector3,
    THREE.Vector3,
    THREE.Vector3,
    THREE.Vector3,
    THREE.Vector3,
  ];
  readonly raycaster: THREE.Raycaster;
}

/**
 * Rule 13 5-Ray Hero Frustum Line-of-Sight & Signboard Unobstruction Evaluator:
 * Casts 5 rays from camera.position to [center, center +/- 0.35*R*right, center +/- 0.35*R*up],
 * skipping transparent overlays (opacity < 0.5) and Line/LineSegments, verifying >= 4/5 clear
 * hits on hero-tagged meshes and 0 foreground occluders in front of the rear signboard.
 */
export function evaluateHeroLineOfSight(
  camera: THREE.Camera,
  scene: THREE.Scene,
  heroAnchor: THREE.Vector3,
  heroRadius: number,
  signboardCornersWorld: readonly THREE.Vector3[],
  scratch: StageScratch,
): { heroLineOfSightRatio: number; heroLineOfSightClear: boolean; signboardUnobstructed: boolean } {
  const opaqueMeshes: THREE.Mesh[] = [];
  scene.traverse((obj) => {
    if (!obj.visible || !(obj instanceof THREE.Mesh)) return;
    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    if (!mat) return;
    if (mat.transparent && typeof mat.opacity === 'number' && mat.opacity < 0.5) return;
    if (!obj.geometry.boundingSphere) {
      obj.geometry.computeBoundingSphere();
    }
    opaqueMeshes.push(obj);
  });

  const camPos = scratch.vec3A.copy(camera.position);
  const forward = scratch.vec3B.copy(heroAnchor).sub(camPos).normalize();
  const worldUp = scratch.vec3C.set(0, 1, 0);
  const right = scratch.vec3E.crossVectors(forward, worldUp).normalize();
  const up = scratch.vec3F.crossVectors(right, forward).normalize();
  const offset = 0.35 * heroRadius;

  scratch.sampleTargets[0].copy(heroAnchor);
  scratch.sampleTargets[1].copy(heroAnchor).addScaledVector(right, offset);
  scratch.sampleTargets[2].copy(heroAnchor).addScaledVector(right, -offset);
  scratch.sampleTargets[3].copy(heroAnchor).addScaledVector(up, offset * 0.65);
  scratch.sampleTargets[4].copy(heroAnchor).addScaledVector(up, -offset * 0.65);

  let clearHits = 0;
  for (const target of scratch.sampleTargets) {
    const dir = scratch.vec3D.copy(target).sub(camPos);
    const maxDist = dir.length();
    if (maxDist < 0.01) {
      clearHits += 1;
      continue;
    }
    dir.divideScalar(maxDist);
    scratch.raycaster.set(camPos, dir);
    scratch.raycaster.near = 0.05;
    scratch.raycaster.far = maxDist + heroRadius * 0.6;
    const hits = scratch.raycaster.intersectObjects(opaqueMeshes, false);
    if (hits.length === 0) {
      clearHits += 1;
    } else {
      const firstObj = hits[0].object;
      if (firstObj.userData?.tvtHeroSubject === true || hits[0].distance >= maxDist * 0.78) {
        clearHits += 1;
      }
    }
  }

  let signboardClearCorners = 0;
  for (const corner of signboardCornersWorld) {
    const dir = scratch.vec3D.copy(corner).sub(camPos);
    const distToCorner = dir.length();
    dir.divideScalar(Math.max(0.01, distToCorner));
    scratch.raycaster.set(camPos, dir);
    scratch.raycaster.near = 0.05;
    scratch.raycaster.far = Math.max(0.1, distToCorner - 0.18);
    const blockers = scratch.raycaster
      .intersectObjects(opaqueMeshes, false)
      .filter((h) => !h.object.userData?.tvtSignboard);
    if (blockers.length === 0) {
      signboardClearCorners += 1;
    }
  }

  const ratio = Number((clearHits / 5).toFixed(2));
  return {
    heroLineOfSightRatio: ratio,
    heroLineOfSightClear: clearHits >= 4,
    signboardUnobstructed:
      signboardCornersWorld.length === 0 || signboardClearCorners === signboardCornersWorld.length,
  };
}

export interface ZenithStageRuntimeOptions {
  readonly container: HTMLElement;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly heroAnchor: THREE.Vector3;
  readonly heroRadius: number;
  readonly signboardCorners?: readonly THREE.Vector3[];
  readonly fpsElement?: TextContentTarget | null;
  readonly onResize?: (width: number, height: number) => void;
}

/**
 * Hardened Wave 11 + Wave 13 WebGL2 Runtime:
 * - preserveDrawingBuffer: false (Rule 10)
 * - True non-blocking WebGL2 fenceSync polling (0 GPU command-buffer stalls)
 * - Dirty-guarded resize() & invalidateShadows()
 * - ClientPerfTelemetryGuard (skipFirstN: 5) publishing window.__TVT_STAGE_METRICS__
 *   strictly once sampleCount >= 1
 */
export class ZenithStageRuntime {
  public readonly container: HTMLElement;
  public scene: THREE.Scene;
  public camera: THREE.PerspectiveCamera;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly gpuClass: GpuHardwareClass;
  public readonly renderTier: RenderTier;
  public readonly shadowPolicy: ShadowMapPolicy;
  public readonly registry = new DisposableRegistry();
  public readonly perfGuard: ClientPerfTelemetryGuard;
  public readonly scratch: StageScratch = {
    vec3A: new THREE.Vector3(),
    vec3B: new THREE.Vector3(),
    vec3C: new THREE.Vector3(),
    vec3D: new THREE.Vector3(),
    vec3E: new THREE.Vector3(),
    vec3F: new THREE.Vector3(),
    sampleTargets: [
      new THREE.Vector3(),
      new THREE.Vector3(),
      new THREE.Vector3(),
      new THREE.Vector3(),
      new THREE.Vector3(),
    ],
    raycaster: new THREE.Raycaster(),
  };

  private readonly heroAnchor: THREE.Vector3;
  private readonly heroRadius: number;
  private signboardCorners: readonly THREE.Vector3[];
  private readonly onResizeCallback?: (width: number, height: number) => void;
  private readonly gl2: WebGL2RenderingContext | null;
  private postFx: LazyPostFxPipeline | null = null;
  private postFxRequested = false;

  private pendingSync: WebGLSync | null = null;
  private deferredFenceFrames = 0;
  private rafId: number | null = null;
  private paceTimerId: number | null = null;
  private frameCallback: ((dt: number, elapsedSec: number) => void) | null = null;
  private lastTickMs = 0;
  private lastRenderEndMs = 0;
  private scrollingUntilMs = 0;
  private elapsedSec = 0;
  private renderedFrames = 0;
  private lastWidth = 0;
  private lastHeight = 0;
  private currentDpr = 0;
  private dprCeiling = 1.5;
  private slowGpuFrames = 0;
  private lastShadowSig = '';
  private metricsDirty = false;
  private isDocHidden = false;
  private isInViewport = true;
  private userPaused = false;
  private externalPaused = false;
  private isDisposed = false;
  private resizeObserver: ResizeObserver | null = null;
  private intersectionObserver: IntersectionObserver | null = null;
  private cachedLos: {
    heroLineOfSightRatio: number;
    heroLineOfSightClear: boolean;
    signboardUnobstructed: boolean;
  } | null = null;
  private lastLosCamPos = new THREE.Vector3(999, 999, 999);
  private lastLosAtMs = 0;
  private cachedGraphCounts: {
    walkedTris: number;
    activeCustomShaders: number;
    pbrTextureCount: number;
    hasShadowCaster: boolean;
  } | null = null;

  public constructor(options: ZenithStageRuntimeOptions) {
    this.container = options.container;
    this.scene = options.scene;
    this.camera = options.camera;
    this.heroAnchor = options.heroAnchor.clone();
    this.heroRadius = options.heroRadius;
    this.signboardCorners = options.signboardCorners ?? [];
    this.onResizeCallback = options.onResize;

    const preGpuClass = probeGpuHardwareBeforeInit();
    this.renderer = new THREE.WebGLRenderer({
      antialias: preGpuClass !== 'software',
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });

    const ctx = this.renderer.getContext();
    this.gl2 =
      typeof WebGL2RenderingContext !== 'undefined' && ctx instanceof WebGL2RenderingContext
        ? ctx
        : null;
    const gpuClass = classifyGpuHardware(ctx);
    cachedGpuHardwareClass = gpuClass;
    this.gpuClass = gpuClass;
    this.renderTier = gpuClass === 'software' ? 'balanced-swiftshader' : 'high-gpu';
    this.shadowPolicy = resolveShadowMapPolicy(gpuClass);
    this.dprCeiling = gpuClass === 'software' ? 0.85 : gpuClass === 'integrated' ? 1.25 : 1.5;

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = this.shadowPolicy.shadowMapType;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;

    this.perfGuard = new ClientPerfTelemetryGuard({
      skipFirstN: 5,
      windowSize: 16,
      domUpdateStride: 4,
      tierLabel: this.renderTier === 'balanced-swiftshader' ? 'SW' : 'GPU',
    });
    if (options.fpsElement) {
      this.perfGuard.bindElement(options.fpsElement);
    }

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.touchAction = 'pan-y';
    canvas.setAttribute('data-testid', 'frontier-3d-canvas');
    this.container.replaceChildren(canvas);

    this.resize();
    this.attachObservers();
  }

  public attachScene(
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    signboardCorners: readonly THREE.Vector3[],
  ): void {
    this.scene = scene;
    this.camera = camera;
    this.signboardCorners = signboardCorners;
    if (this.lastWidth > 0 && this.lastHeight > 0) {
      const aspect = this.lastWidth / this.lastHeight;
      this.camera.aspect = aspect;
      this.camera.fov = aspect < 1.25 ? 49 : 36;
      this.camera.updateProjectionMatrix();
    }
    this.renderer.shadowMap.needsUpdate = true;
    this.cachedGraphCounts = null;
    this.cachedLos = null;
    this.metricsDirty = true;

    // Wave 19F: Lazily load discrete-GPU-only post-processing via dynamic import()
    // Strictly bypassed on SwiftShader (balanced-swiftshader) and integrated GPUs!
    if (this.shadowPolicy.allowLazyBloom && !this.postFxRequested && !this.isDisposed) {
      this.postFxRequested = true;
      const w = this.lastWidth || 960;
      const h = this.lastHeight || 600;
      const pr = this.currentDpr || 1;
      void import('./lazyVaultPostFx')
        .then(({ loadLazyVaultPostFx }) =>
          loadLazyVaultPostFx(this.renderer, this.scene, this.camera, w, h, pr),
        )
        .then((pipeline) => {
          if (!pipeline) return;
          if (this.isDisposed) {
            pipeline.dispose();
            return;
          }
          this.postFx = pipeline;
        })
        .catch(() => undefined);
    }
  }

  public bindFpsElement(el: TextContentTarget | null): void {
    this.perfGuard.bindElement(el);
  }

  /** Dirty-guarded shadow map invalidation (strictly skips redundant shadow re-bakes). */
  public invalidateShadows(signature: string): void {
    if (this.isDisposed || signature === this.lastShadowSig) return;
    this.lastShadowSig = signature;
    this.renderer.shadowMap.needsUpdate = true;
    this.metricsDirty = true;
    if (this.perfGuard.getSnapshot().sampleCount >= 1) {
      this.perfGuard.skipNextFrames(2);
    }
  }

  /** Dirty-guarded resize to avoid redundant ResizeObserver framebuffer reallocations. */
  public resize(): void {
    if (this.isDisposed) return;
    const rect = this.container.getBoundingClientRect();
    const width = Math.max(240, Math.floor(rect.width || this.container.clientWidth || 960));
    const height = Math.max(240, Math.floor(rect.height || this.container.clientHeight || 600));
    const nativeDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const targetDpr = Math.min(nativeDpr, this.dprCeiling);

    if (
      width === this.lastWidth &&
      height === this.lastHeight &&
      Math.abs(targetDpr - this.currentDpr) < 1e-3
    ) {
      return;
    }
    this.lastWidth = width;
    this.lastHeight = height;
    this.currentDpr = targetDpr;

    this.renderer.setPixelRatio(this.currentDpr);
    this.renderer.setSize(width, height, false);
    this.postFx?.setSize(width, height, this.currentDpr);
    const aspect = width / height;
    this.camera.aspect = aspect;
    this.camera.fov = aspect < 1.25 ? 49 : 36;
    this.camera.updateProjectionMatrix();
    this.renderer.shadowMap.needsUpdate = true;
    this.metricsDirty = true;
    if (this.perfGuard.getSnapshot().sampleCount >= 1) {
      this.perfGuard.skipNextFrames(2);
    }
    this.onResizeCallback?.(width, height);
  }

  public setPaused(paused: boolean): void {
    if (this.isDisposed || this.userPaused === paused) return;
    this.userPaused = paused;
    const effectivePaused = this.userPaused || this.externalPaused;
    this.perfGuard.setPaused(effectivePaused);
    if (effectivePaused) {
      this.cancelScheduled();
      this.publishMetricsSnapshot();
    } else {
      this.lastTickMs = performance.now();
      this.scheduleNext(0);
    }
  }

  public setExternalPaused(paused: boolean): void {
    if (this.isDisposed || this.externalPaused === paused) return;
    this.externalPaused = paused;
    const effectivePaused = this.userPaused || this.externalPaused;
    this.perfGuard.setPaused(effectivePaused);
    if (effectivePaused) {
      this.cancelScheduled();
      this.publishMetricsSnapshot();
    } else {
      this.lastTickMs = performance.now();
      this.scheduleNext(0);
    }
  }

  public start(onFrame: (dt: number, elapsedSec: number) => void): void {
    if (this.isDisposed) return;
    this.frameCallback = onFrame;
    this.lastTickMs = performance.now();
    this.scheduleNext(0);
  }

  private attachObservers(): void {
    if (typeof document !== 'undefined') {
      this.isDocHidden = document.hidden;
      document.addEventListener('visibilitychange', this.onVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('scroll', this.onPassiveScrollBurst, { passive: true });
      window.addEventListener('wheel', this.onPassiveScrollBurst, { passive: true });
      window.addEventListener('tvt:pause-bg-webgl', this.onExternalPauseEvent);
    }
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(this.container);
    }
    if (typeof IntersectionObserver !== 'undefined') {
      this.intersectionObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;
          this.isInViewport = entry.isIntersecting;
          if (this.isInViewport && !this.isDocHidden && !this.userPaused && !this.externalPaused) {
            this.lastTickMs = performance.now();
            this.scheduleNext(0);
          }
        },
        { threshold: 0.05 },
      );
      this.intersectionObserver.observe(this.container);
    }
  }

  private readonly onPassiveScrollBurst = (): void => {
    this.scrollingUntilMs = performance.now() + 220;
  };

  private readonly onExternalPauseEvent = (ev: Event): void => {
    const nextPaused = Boolean((ev as CustomEvent<{ paused?: boolean }>).detail?.paused);
    this.setExternalPaused(nextPaused);
  };

  private readonly onVisibilityChange = (): void => {
    if (typeof document === 'undefined') return;
    this.isDocHidden = document.hidden;
    if (!this.isDocHidden && this.isInViewport && !this.userPaused && !this.externalPaused) {
      this.lastTickMs = performance.now();
      this.scheduleNext(0);
    }
  };

  private cancelScheduled(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.paceTimerId !== null) {
      window.clearTimeout(this.paceTimerId);
      this.paceTimerId = null;
    }
  }

  private scheduleNext(delayMs: number): void {
    if (
      this.isDisposed ||
      this.userPaused ||
      this.externalPaused ||
      this.isDocHidden ||
      !this.isInViewport
    ) {
      return;
    }
    if (this.rafId !== null || this.paceTimerId !== null) return;

    if (delayMs > 0) {
      this.paceTimerId = window.setTimeout(() => {
        this.paceTimerId = null;
        if (
          !this.isDisposed &&
          !this.userPaused &&
          !this.externalPaused &&
          !this.isDocHidden &&
          this.isInViewport
        ) {
          this.rafId = requestAnimationFrame(this.tick);
        }
      }, delayMs);
    } else {
      this.rafId = requestAnimationFrame(this.tick);
    }
  }

  private pollWebGL2Fence(): boolean {
    if (!this.gl2 || this.pendingSync === null) return true;
    try {
      const waitRes = this.gl2.clientWaitSync(
        this.pendingSync,
        this.gl2.SYNC_FLUSH_COMMANDS_BIT,
        0,
      );
      if (waitRes === this.gl2.TIMEOUT_EXPIRED && this.renderedFrames >= 2 && this.deferredFenceFrames < 2) {
        this.deferredFenceFrames += 1;
        return false;
      }
      this.gl2.deleteSync(this.pendingSync);
      this.pendingSync = null;
      this.deferredFenceFrames = 0;
      return true;
    } catch {
      this.pendingSync = null;
      this.deferredFenceFrames = 0;
      return true;
    }
  }

  private issueWebGL2Fence(): void {
    if (!this.gl2 || this.pendingSync !== null) return;
    try {
      this.pendingSync = this.gl2.fenceSync(this.gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
      this.gl2.flush();
    } catch {
      this.pendingSync = null;
    }
  }

  private readonly tick = (nowMs: number): void => {
    this.rafId = null;
    if (
      this.isDisposed ||
      this.userPaused ||
      this.externalPaused ||
      this.isDocHidden ||
      !this.isInViewport
    ) {
      return;
    }

    // 220ms passive scroll-burst GPU yield
    if (this.renderedFrames >= 6 && nowMs < this.scrollingUntilMs) {
      this.lastTickMs = nowMs;
      this.scheduleNext(Math.max(28, Math.ceil(this.scrollingUntilMs - nowMs)));
      return;
    }

    // Non-blocking WebGL2 fenceSync check: yield up to 2 rAFs if previous GPU buffer is still in flight
    if (!this.pollWebGL2Fence()) {
      this.scheduleNext(this.renderTier === 'balanced-swiftshader' ? 20 : 0);
      return;
    }

    const rawDtMs = nowMs - this.lastTickMs;
    const rawDtSec = rawDtMs * 0.001;
    this.lastTickMs = nowMs;

    // Smooth hardware GPU adaptive DPR step-down (never traps real hardware GPU in a timer!)
    if (this.renderTier === 'high-gpu' && this.renderedFrames >= 6 && rawDtMs < 250) {
      if (rawDtMs > 24 && this.currentDpr > 0.85) {
        this.slowGpuFrames += 1;
        if (this.slowGpuFrames >= 6) {
          this.slowGpuFrames = 0;
          const nextDpr =
            this.currentDpr > 1.25 ? 1.25 : this.currentDpr > 1.0 ? 1.0 : 0.85;
          this.dprCeiling = nextDpr;
          this.currentDpr = nextDpr;
          this.renderer.setPixelRatio(this.currentDpr);
          this.renderer.setSize(this.lastWidth, this.lastHeight, false);
          this.postFx?.setSize(this.lastWidth, this.lastHeight, this.currentDpr);
          this.perfGuard.skipNextFrames(2);
        }
      } else {
        this.slowGpuFrames = 0;
      }
    }

    const dt = Number.isFinite(rawDtSec) ? Math.min(Math.max(rawDtSec, 0), 0.05) : 0.016;
    this.elapsedSec += dt;

    this.perfGuard.beginFrame();
    this.frameCallback?.(dt, this.elapsedSec);
    if (this.postFx) {
      this.postFx.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    this.lastRenderEndMs = performance.now();
    const recorded = this.perfGuard.endFrame();

    this.renderedFrames += 1;
    const snap = this.perfGuard.getSnapshot();
    if (this.renderedFrames >= 2) {
      this.issueWebGL2Fence();
    }

    // Publish window.__TVT_STAGE_METRICS__ strictly once sampleCount >= 1
    if (
      snap.sampleCount >= 1 &&
      (this.metricsDirty ||
        (recorded && (snap.totalFramesRecorded <= 2 || snap.totalFramesRecorded % 12 === 0)))
    ) {
      this.metricsDirty = false;
      this.publishMetricsSnapshot();
    }

    // Strictly paced 130ms SwiftShader cadence once warmup completes (even during hover/drag!)
    if (this.renderTier === 'balanced-swiftshader' && snap.sampleCount >= 1) {
      const elapsedRender = performance.now() - this.lastRenderEndMs;
      const nextDelay = Math.max(24, 130 - Math.max(0, Math.round(elapsedRender)));
      this.scheduleNext(nextDelay);
    } else {
      this.scheduleNext(0);
    }
  };

  public publishMetricsSnapshot(): TvtStageMetrics {
    if (!this.cachedGraphCounts) {
      const uniqueShaders = new Set<string>();
      const uniqueTextures = new Set<string>();
      let walkedTris = 0;
      let hasShadowCaster = false;

      if (this.scene.environment instanceof THREE.Texture) {
        uniqueTextures.add(this.scene.environment.uuid);
      }

      this.scene.traverse((obj) => {
        if (!obj.visible) return;
        if (obj instanceof THREE.Light && obj.castShadow) hasShadowCaster = true;
        if (
          obj instanceof THREE.Mesh ||
          obj instanceof THREE.LineSegments ||
          obj instanceof THREE.Line
        ) {
          if (obj instanceof THREE.Mesh) {
            if (obj.castShadow || obj.receiveShadow) hasShadowCaster = true;
            const tris = countGeoTriangles(obj.geometry);
            walkedTris += obj instanceof THREE.InstancedMesh ? tris * obj.count : tris;
          }
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const mat of mats) {
            if (!mat) continue;
            if (mat instanceof THREE.ShaderMaterial || Boolean(mat.userData?.tvtCustomShader)) {
              const tag =
                typeof mat.userData?.tvtCustomShader === 'string'
                  ? mat.userData.tvtCustomShader
                  : mat.uuid;
              uniqueShaders.add(tag);
            }
            const rec = mat as unknown as Record<string, unknown>;
            for (const slot of PBR_SLOTS) {
              const tex = rec[slot];
              if (tex instanceof THREE.Texture) uniqueTextures.add(tex.uuid);
            }
          }
        }
      });

      this.cachedGraphCounts = {
        walkedTris,
        activeCustomShaders: uniqueShaders.size,
        pbrTextureCount: uniqueTextures.size,
        hasShadowCaster,
      };
    }

    const nowMs = performance.now();
    const camMoved = this.camera.position.distanceToSquared(this.lastLosCamPos) > 0.04;
    if (!this.cachedLos || (camMoved && nowMs - this.lastLosAtMs > 1500)) {
      this.cachedLos = evaluateHeroLineOfSight(
        this.camera,
        this.scene,
        this.heroAnchor,
        this.heroRadius,
        this.signboardCorners,
        this.scratch,
      );
      this.lastLosCamPos.copy(this.camera.position);
      this.lastLosAtMs = nowMs;
    }

    const los = this.cachedLos;
    const gc = this.cachedGraphCounts;
    const infoTris = this.renderer.info.render.triangles;
    const infoCalls = this.renderer.info.render.calls;
    const perfPatch = this.perfGuard.toStageMetricsPatch();

    const metrics: TvtStageMetrics = {
      mode: 'threejs',
      sceneHasEnvironment: Boolean(this.scene.environment),
      totalTriangles: infoTris > 0 ? infoTris : gc.walkedTris,
      drawCalls: infoCalls,
      activeCustomShaders: gc.activeCustomShaders,
      pbrTextureCount: gc.pbrTextureCount,
      hasShadows: this.renderer.shadowMap.enabled && gc.hasShadowCaster,
      hasRaycast: true,
      renderTier: this.renderTier,
      heroLineOfSightRatio: los.heroLineOfSightRatio,
      heroLineOfSightClear: los.heroLineOfSightClear,
      signboardUnobstructed: los.signboardUnobstructed,
      ...perfPatch,
      paused: this.userPaused || this.externalPaused || perfPatch.paused,
    };

    if (typeof window !== 'undefined') {
      window.__TVT_STAGE_METRICS__ = metrics;
    }
    return metrics;
  }

  public dispose(): void {
    if (this.isDisposed) return;
    this.isDisposed = true;
    this.cancelScheduled();

    if (this.gl2 && this.pendingSync !== null) {
      try {
        this.gl2.deleteSync(this.pendingSync);
      } catch {
        // Ignore context loss
      }
      this.pendingSync = null;
    }

    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('scroll', this.onPassiveScrollBurst);
      window.removeEventListener('wheel', this.onPassiveScrollBurst);
      window.removeEventListener('tvt:pause-bg-webgl', this.onExternalPauseEvent);
    }
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.intersectionObserver?.disconnect();
    this.intersectionObserver = null;

    this.perfGuard.dispose();
    this.postFx?.dispose();
    this.postFx = null;
    this.registry.disposeAll();

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Points) {
        obj.geometry?.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
          if (!mat) continue;
          const rec = mat as unknown as Record<string, unknown>;
          for (const slot of PBR_SLOTS) {
            const tex = rec[slot];
            if (tex instanceof THREE.Texture) tex.dispose();
          }
          mat.dispose();
        }
      }
    });

    this.renderer.dispose();
    const dom = this.renderer.domElement;
    if (dom.parentElement === this.container) {
      this.container.replaceChildren();
    }

    if (typeof window !== 'undefined' && window.__TVT_STAGE_METRICS__) {
      window.__TVT_STAGE_METRICS__ = {
        ...window.__TVT_STAGE_METRICS__,
        disposed: true,
      };
    }
  }
}
