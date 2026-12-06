import * as THREE from 'three';
import type { AssetClassId } from '../types/wealth';
import {
  evaluateWealthChoreography,
  getWealthActivityPhaseSpec,
  type WealthActivityPhaseId,
} from '../engines/wealthActivityDirector';
import type { DisposableRegistry, ZurichLightingPreset } from './zenithStageRuntime';

export interface LivingWealthFrameContext {
  readonly phaseId: WealthActivityPhaseId;
  readonly phaseElapsedSec: number;
  readonly lightingPreset: ZurichLightingPreset;
  readonly orbPositions: Readonly<Record<AssetClassId, THREE.Vector3>>;
  readonly tangencyPos: THREE.Vector3;
  readonly cursorPos: THREE.Vector3;
  readonly sharpeRatio: number;
  readonly expectedReturnPct: number;
  readonly volatilityPct: number;
}

export interface LivingWealthActorsHandle {
  readonly rootGroup: THREE.Group;
  update(dt: number, elapsedSec: number, ctx: LivingWealthFrameContext): number;
}

interface ArticulatedHumanRig {
  readonly root: THREE.Group;
  readonly torsoPivot: THREE.Group;
  readonly headPivot: THREE.Group;
  readonly leftEyeGroup: THREE.Group;
  readonly rightEyeGroup: THREE.Group;
  readonly leftArmPivot: THREE.Group;
  readonly leftForearmPivot: THREE.Group;
  readonly rightArmPivot: THREE.Group;
  readonly rightForearmPivot: THREE.Group;
}

const FLOOR_TOP_Y = -1.37;

function lerpAngle(current: number, target: number, k: number): number {
  return current + (target - current) * k;
}

function drawDeskTelemetryCanvas(
  canvas: HTMLCanvasElement,
  phaseId: WealthActivityPhaseId,
  sharpe: number,
  retPct: number,
  volPct: number,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const spec = getWealthActivityPhaseSpec(phaseId);

  ctx.fillStyle = '#091110';
  ctx.fillRect(0, 0, w, h);

  // Subtle brass frame border
  ctx.strokeStyle = spec.accentHex;
  ctx.lineWidth = 4;
  ctx.strokeRect(5, 5, w - 10, h - 10);

  // Header band
  ctx.fillStyle = '#10211C';
  ctx.fillRect(10, 10, w - 20, 34);
  ctx.fillStyle = spec.accentHex;
  ctx.fillRect(18, 22, 8, 8);

  ctx.fillStyle = '#F5EDD8';
  ctx.font = 'bold 15px monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`ZENITH DESK // ${spec.badgeEn}`, 34, 27);

  // Grid lines
  ctx.strokeStyle = 'rgba(200, 162, 83, 0.16)';
  ctx.lineWidth = 1;
  for (let gx = 24; gx < w - 24; gx += 38) {
    ctx.beginPath();
    ctx.moveTo(gx, 54);
    ctx.lineTo(gx, 138);
    ctx.stroke();
  }
  for (let gy = 58; gy <= 134; gy += 25) {
    ctx.beginPath();
    ctx.moveTo(20, gy);
    ctx.lineTo(w - 20, gy);
    ctx.stroke();
  }

  // Efficient Frontier glowing curve
  ctx.strokeStyle = phaseId === 'stress-test' ? '#F59E0B' : '#34D399';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  for (let i = 0; i <= 28; i += 1) {
    const u = i / 28;
    const px = 26 + u * (w - 52);
    const stressDip = phaseId === 'stress-test' ? Math.sin(u * Math.PI * 1.4) * 14 : 0;
    const py = 132 - Math.pow(u, 0.56) * 66 + stressDip;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();

  // Tangency peak marker
  const tx = 26 + 0.48 * (w - 52);
  const ty = 132 - Math.pow(0.48, 0.56) * 66;
  ctx.fillStyle = '#F6D98B';
  ctx.beginPath();
  ctx.arc(tx, ty, 6, 0, Math.PI * 2);
  ctx.fill();

  // Bottom KPI telemetry strip
  ctx.fillStyle = '#0F1B18';
  ctx.fillRect(10, 146, w - 20, 44);
  ctx.fillStyle = '#D5B263';
  ctx.font = 'bold 13px monospace';
  ctx.fillText(`SR ${sharpe.toFixed(2)}`, 20, 168);
  ctx.fillStyle = '#7DE3B7';
  ctx.fillText(`MU ${retPct.toFixed(1)}%`, 114, 168);
  ctx.fillStyle = phaseId === 'stress-test' ? '#FB923C' : '#D8E3DD';
  ctx.fillText(`SIG ${volPct.toFixed(1)}%`, 214, 168);
}

function drawAdvisorTabletCanvas(
  canvas: HTMLCanvasElement,
  phaseId: WealthActivityPhaseId,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const spec = getWealthActivityPhaseSpec(phaseId);

  ctx.fillStyle = '#0A1412';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = spec.accentHex;
  ctx.lineWidth = 4;
  ctx.strokeRect(5, 5, w - 10, h - 10);

  ctx.fillStyle = '#E8D19A';
  ctx.font = 'bold 13px monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('FAMILY OFFICE', 18, 24);

  ctx.fillStyle = spec.accentHex;
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'right';
  ctx.fillText(spec.stepCode, w - 18, 24);

  // Allocation donut on left
  const cx = 68;
  const cy = 96;
  const r = 36;
  const slices = [
    { frac: 0.35, color: '#108558' },
    { frac: 0.25, color: '#C8A253' },
    { frac: 0.20, color: '#28C388' },
    { frac: 0.12, color: '#E5B85A' },
    { frac: 0.08, color: '#8A9A92' },
  ];
  let ang = -Math.PI / 2;
  for (const s of slices) {
    const next = ang + s.frac * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, ang, next);
    ctx.closePath();
    ctx.fillStyle = s.color;
    ctx.fill();
    ang = next;
  }
  ctx.beginPath();
  ctx.arc(cx, cy, 18, 0, Math.PI * 2);
  ctx.fillStyle = '#0A1412';
  ctx.fill();

  // Horizontal pillar bars on right
  const bars = [
    { label: 'EQ', val: phaseId === 'stress-test' ? 0.52 : 0.78, color: '#28C388' },
    { label: 'BD', val: phaseId === 'stress-test' ? 0.86 : 0.62, color: '#C8A253' },
    { label: 'AU', val: phaseId === 'stress-test' ? 0.92 : 0.46, color: '#F4CE74' },
    { label: 'TC', val: phaseId === 'rebalance' ? 0.84 : 0.58, color: '#38D9A9' },
  ];
  ctx.textAlign = 'left';
  ctx.font = 'bold 11px monospace';
  bars.forEach((b, i) => {
    const y = 58 + i * 24;
    ctx.fillStyle = '#B7C7BF';
    ctx.fillText(b.label, 122, y + 6);
    ctx.fillStyle = '#192924';
    ctx.fillRect(146, y, 88, 12);
    ctx.fillStyle = b.color;
    ctx.fillRect(146, y, Math.round(88 * b.val), 12);
  });

  // Footer status line
  ctx.fillStyle = '#12241E';
  ctx.fillRect(12, h - 32, w - 24, 20);
  ctx.fillStyle = spec.accentHex;
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(spec.badgeEn, w / 2, h - 22);
}

/**
 * Builds a sculpted, expressive 3D human figure with strictly back-tilted hair
 * so the forehead, 3D sclera/iris/catchlight eyes, arched brows, nose, and smiling
 * mouth are 100% open, bright, and expressive from every angle.
 */
function buildSculptedExecutiveHuman(options: {
  readonly registry: DisposableRegistry;
  readonly skinHex: string;
  readonly hairHex: string;
  readonly templeSilverHex?: string;
  readonly suitHex: string;
  readonly lapelHex: string;
  readonly shirtHex: string;
  readonly trouserHex: string;
  readonly shoeHex: string;
  readonly goldMat: THREE.MeshStandardMaterial;
  readonly variant: 'strategist' | 'advisor';
}): ArticulatedHumanRig {
  const { registry, goldMat, variant } = options;
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => registry.track(g);
  const trackMat = <T extends THREE.Material>(m: T): T => registry.track(m);

  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: options.skinHex,
      roughness: 0.56,
      metalness: 0.02,
      emissive: '#3D2216',
      emissiveIntensity: 0.03,
    }),
  );
  const cheekMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#E09A84',
      roughness: 0.55,
      metalness: 0.0,
      transparent: true,
      opacity: 0.42,
    }),
  );
  const hairMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: options.hairHex,
      roughness: 0.56,
      metalness: 0.08,
    }),
  );
  const browMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#231A16',
      roughness: 0.6,
      metalness: 0.02,
    }),
  );
  const scleraMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#FDFDFB',
      roughness: 0.16,
      metalness: 0.0,
      emissive: '#FFFFFF',
      emissiveIntensity: 0.18,
    }),
  );
  const irisMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: variant === 'strategist' ? '#1E2D3D' : '#2E1F18',
      roughness: 0.18,
      metalness: 0.12,
    }),
  );
  const pupilMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#07090D',
    }),
  );
  const catchlightMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#FFFFFF',
    }),
  );
  const lipMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: variant === 'strategist' ? '#B96F62' : '#C5676B',
      roughness: 0.34,
      metalness: 0.04,
      emissive: '#4D1F1D',
      emissiveIntensity: 0.08,
    }),
  );
  const smileTeethMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#FFFDF7',
    }),
  );
  const suitMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: options.suitHex,
      roughness: 0.58,
      metalness: 0.08,
    }),
  );
  const lapelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: options.lapelHex,
      roughness: 0.42,
      metalness: 0.14,
    }),
  );
  const shirtMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: options.shirtHex,
      roughness: 0.44,
      metalness: 0.02,
      emissive: '#FFFFFF',
      emissiveIntensity: 0.08,
    }),
  );
  const trouserMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: options.trouserHex,
      roughness: 0.62,
      metalness: 0.06,
    }),
  );
  const shoeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: options.shoeHex,
      roughness: 0.24,
      metalness: 0.22,
    }),
  );
  const pocketSilkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#F2DFB2',
      roughness: 0.28,
      metalness: 0.24,
      emissive: '#C8A253',
      emissiveIntensity: 0.14,
    }),
  );

  const root = new THREE.Group();

  // --- Lower Body (Trousers & Polished Footwear, Grounded at Y = 0) ---
  const hipX = variant === 'strategist' ? 0.132 : 0.114;
  const legTopR = variant === 'strategist' ? 0.104 : 0.092;
  const legBotR = variant === 'strategist' ? 0.076 : 0.064;
  const legGeo = trackGeo(new THREE.CylinderGeometry(legTopR, legBotR, 1.02, 14));
  const shoeGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.09, 0.28));

  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(legGeo, trouserMat);
    leg.position.set(side * hipX, 0.58, 0);
    leg.castShadow = true;
    root.add(leg);

    const shoe = new THREE.Mesh(shoeGeo, shoeMat);
    shoe.position.set(side * hipX, 0.048, 0.055);
    shoe.castShadow = true;
    root.add(shoe);

    // Rounded toe cap
    const toe = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.068, 10, 8)), shoeMat);
    toe.scale.set(1.0, 0.65, 1.25);
    toe.position.set(side * hipX, 0.046, 0.18);
    root.add(toe);
  }

  // Pelvis / Belt Bridge
  const pelvis = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(variant === 'strategist' ? 0.245 : 0.225, 0.255, 0.18, 16)),
    trouserMat,
  );
  pelvis.scale.set(1.04, 1.0, 0.66);
  pelvis.position.set(0, 1.06, 0);
  root.add(pelvis);

  const belt = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(variant === 'strategist' ? 0.252 : 0.23, 0.252, 0.055, 16)),
    shoeMat,
  );
  belt.scale.set(1.04, 1.0, 0.68);
  belt.position.set(0, 1.13, 0);
  root.add(belt);

  const buckle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.075, 0.048, 0.032)), goldMat);
  buckle.position.set(0, 1.13, 0.172);
  root.add(buckle);

  // --- Articulated Upper Torso Pivot (Breathing & Lean) ---
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 1.14, 0);
  root.add(torsoPivot);

  const chestTopR = variant === 'strategist' ? 0.315 : 0.268;
  const waistR = variant === 'strategist' ? 0.242 : 0.205;
  const jacketUpper = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(chestTopR, waistR, 0.76, 18)),
    suitMat,
  );
  jacketUpper.scale.set(1.06, 1.0, 0.62);
  jacketUpper.position.set(0, 0.44, 0);
  jacketUpper.castShadow = true;
  torsoPivot.add(jacketUpper);

  // Tailored suit lower coat skirt
  const jacketLower = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(waistR * 1.04, waistR * 1.16, 0.26, 16)),
    suitMat,
  );
  jacketLower.scale.set(1.06, 1.0, 0.65);
  jacketLower.position.set(0, -0.02, 0);
  jacketLower.castShadow = true;
  torsoPivot.add(jacketLower);

  // Broad tailored shoulder line cap
  const shoulderCap = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(chestTopR * 0.96, chestTopR * 1.02, 0.12, 18)),
    suitMat,
  );
  shoulderCap.scale.set(1.1, 1.0, 0.62);
  shoulderCap.position.set(0, 0.80, 0);
  torsoPivot.add(shoulderCap);

  // Crisp White Dress Shirt V-Front & Angled Collar
  const shirtPanel = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.145, 0.38, 4)), shirtMat);
  shirtPanel.rotation.z = Math.PI;
  shirtPanel.rotation.y = Math.PI / 4;
  shirtPanel.scale.set(1.15, 1.0, 0.34);
  shirtPanel.position.set(0, 0.67, 0.172);
  torsoPivot.add(shirtPanel);

  // Crisp Collar Wings around neck
  const collarRing = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.118, 0.132, 0.085, 16, 1, false, -Math.PI * 0.85, Math.PI * 1.7)),
    shirtMat,
  );
  collarRing.position.set(0, 0.875, 0.01);
  torsoPivot.add(collarRing);

  // Sculpted Suit Peak Lapels (left & right)
  const lapelGeo = trackGeo(new THREE.BoxGeometry(0.088, 0.38, 0.036));
  for (const side of [-1, 1]) {
    const lapel = new THREE.Mesh(lapelGeo, lapelMat);
    lapel.position.set(side * 0.105, 0.64, 0.185);
    lapel.rotation.z = -side * 0.24;
    lapel.rotation.y = side * 0.18;
    torsoPivot.add(lapel);
  }

  if (variant === 'strategist') {
    // Champagne-Gold Silk Tie (Windsor knot + tapered blade)
    const knot = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.042, 0)), pocketSilkMat);
    knot.scale.set(1.0, 0.95, 0.65);
    knot.position.set(0, 0.815, 0.188);
    torsoPivot.add(knot);

    const tieBlade = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.056, 0.34, 0.022)), pocketSilkMat);
    tieBlade.position.set(0, 0.62, 0.194);
    torsoPivot.add(tieBlade);

    // Folded Champagne Silk Pocket Square on left breast (+X in local +Z frame)
    const pocketSquare = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.046, 0.068, 3)), pocketSilkMat);
    pocketSquare.position.set(0.175, 0.695, 0.192);
    pocketSquare.rotation.z = -0.22;
    pocketSquare.rotation.y = 0.24;
    torsoPivot.add(pocketSquare);

    // Welt pocket bar + double brass jacket buttons
    const pocketWelt = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.095, 0.016, 0.022)), lapelMat);
    pocketWelt.position.set(0.175, 0.665, 0.196);
    torsoPivot.add(pocketWelt);

    const btnGeo = trackGeo(new THREE.CylinderGeometry(0.017, 0.017, 0.018, 10));
    btnGeo.rotateX(Math.PI / 2);
    for (const by of [0.36, 0.22]) {
      const btn = new THREE.Mesh(btnGeo, goldMat);
      btn.position.set(0.025, by, 0.182);
      torsoPivot.add(btn);
    }
  } else {
    // Advisor: Champagne-Gold Pendant Necklace + Lapel Pin Brooch
    const pendantCord = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.105, 0.007, 6, 20, Math.PI)),
      goldMat,
    );
    pendantCord.rotation.x = Math.PI * 0.42;
    pendantCord.rotation.z = Math.PI;
    pendantCord.position.set(0, 0.82, 0.11);
    torsoPivot.add(pendantCord);

    const pendantGem = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.024, 0)), goldMat);
    pendantGem.position.set(0, 0.72, 0.196);
    torsoPivot.add(pendantGem);

    const brooch = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.024, 0)), pocketSilkMat);
    brooch.position.set(0.135, 0.69, 0.198);
    torsoPivot.add(brooch);
  }

  // --- Sculpted Neck & Expressive Head Pivot ---
  const neck = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.082, 0.094, 0.18, 14)),
    skinMat,
  );
  neck.position.set(0, 0.94, 0.01);
  torsoPivot.add(neck);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.22, 0.015);
  torsoPivot.add(headPivot);

  // Sculpted oval cranium (open bright face toward +Z)
  const cranium = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.232, 22, 16)), skinMat);
  cranium.scale.set(0.92, 1.07, 0.96);
  cranium.castShadow = true;
  headPivot.add(cranium);

  // Soft chin/jaw definition
  const chin = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.118, 14, 10)), skinMat);
  chin.scale.set(0.95, 0.78, 0.92);
  chin.position.set(0, -0.145, 0.068);
  headPivot.add(chin);

  // Sculpted Ears (+ Advisor gold pearl studs)
  const earGeo = trackGeo(new THREE.SphereGeometry(0.044, 10, 8));
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(earGeo, skinMat);
    ear.scale.set(0.55, 1.15, 0.75);
    ear.position.set(side * 0.212, -0.008, -0.004);
    headPivot.add(ear);

    if (variant === 'advisor') {
      const stud = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.018, 8, 6)), goldMat);
      stud.position.set(side * 0.218, -0.055, 0.005);
      headPivot.add(stud);
    }
  }

  // Sculpted Nose Bridge
  const nose = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.014, 0.026, 0.072, 10)), skinMat);
  nose.rotation.x = 0.26;
  nose.position.set(0, -0.012, 0.222);
  headPivot.add(nose);

  const noseTip = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.022, 10, 8)), skinMat);
  noseTip.position.set(0, -0.042, 0.232);
  headPivot.add(noseTip);

  // Warm Cheek Blushes
  const cheekGeo = trackGeo(new THREE.SphereGeometry(0.042, 10, 8));
  for (const side of [-1, 1]) {
    const cheek = new THREE.Mesh(cheekGeo, cheekMat);
    cheek.scale.set(1.15, 0.68, 0.35);
    cheek.position.set(side * 0.112, -0.036, 0.184);
    headPivot.add(cheek);
  }

  // Distinct 3D Eyes (White Sclera + Rich Iris + Pupil + Bright White Catchlight)
  const scleraGeo = trackGeo(new THREE.SphereGeometry(0.036, 14, 10));
  const irisGeo = trackGeo(new THREE.SphereGeometry(0.022, 12, 8));
  const pupilGeo = trackGeo(new THREE.SphereGeometry(0.012, 10, 8));
  const catchGeo = trackGeo(new THREE.SphereGeometry(0.0075, 8, 6));

  const buildEye = (side: -1 | 1): THREE.Group => {
    const g = new THREE.Group();
    g.position.set(side * 0.078, 0.028, 0.196);
    const sclera = new THREE.Mesh(scleraGeo, scleraMat);
    sclera.scale.set(1.08, 0.92, 0.72);
    g.add(sclera);

    const iris = new THREE.Mesh(irisGeo, irisMat);
    iris.scale.set(1.0, 1.0, 0.55);
    iris.position.set(0, 0, 0.020);
    g.add(iris);

    const pupil = new THREE.Mesh(pupilGeo, pupilMat);
    pupil.scale.set(1.0, 1.0, 0.5);
    pupil.position.set(0, 0, 0.027);
    g.add(pupil);

    const catchlight = new THREE.Mesh(catchGeo, catchlightMat);
    catchlight.position.set(0.009, 0.009, 0.032);
    g.add(catchlight);
    headPivot.add(g);
    return g;
  };
  const leftEyeGroup = buildEye(1);
  const rightEyeGroup = buildEye(-1);

  // Expressive Arched Eyebrows
  const browGeo = trackGeo(new THREE.TorusGeometry(0.044, 0.009, 6, 12, Math.PI * 0.68));
  for (const side of [-1, 1]) {
    const brow = new THREE.Mesh(browGeo, browMat);
    brow.position.set(side * 0.078, 0.068, 0.204);
    brow.rotation.z = Math.PI * 0.16 - side * 0.09;
    headPivot.add(brow);
  }

  // Warm Expressive Smiling Mouth (Upward Curved Smile Arc + Bright Subtle Smile Highlight)
  const smileArc = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.052, 0.011, 8, 16, Math.PI * 0.74)),
    lipMat,
  );
  smileArc.position.set(0, -0.054, 0.198);
  smileArc.rotation.z = Math.PI + Math.PI * 0.13;
  smileArc.rotation.x = 0.12;
  headPivot.add(smileArc);

  const smileFill = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.058, 0.016, 0.012)),
    smileTeethMat,
  );
  smileFill.position.set(0, -0.095, 0.202);
  headPivot.add(smileFill);

  // --- CRITICAL BACK-TILTED EXECUTIVE HAIR (NEVER COVERS FOREHEAD OR FACE +Z!) ---
  // Crown dome strictly thetaLength = 0.45*PI <= 0.5*PI, tilted backward rotation.x = -0.60, z = -0.058
  const hairCrown = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.244, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.45)),
    hairMat,
  );
  hairCrown.scale.set(0.95, 1.05, 0.98);
  hairCrown.position.set(0, 0.026, -0.058);
  hairCrown.rotation.x = -0.60;
  headPivot.add(hairCrown);

  // Rear occipital hair wrap (strictly behind Z = 0)
  const hairRear = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.228, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.48)),
    hairMat,
  );
  hairRear.scale.set(0.94, 1.02, 0.96);
  hairRear.position.set(0, -0.014, -0.075);
  hairRear.rotation.x = -Math.PI * 0.58;
  headPivot.add(hairRear);

  // Side temple sweeps (positioned cleanly at z = -0.048, behind cheekbones & eyes)
  const templeGeo = trackGeo(new THREE.BoxGeometry(0.046, 0.14, 0.12));
  const templeMat = options.templeSilverHex
    ? trackMat(
        new THREE.MeshStandardMaterial({
          color: options.templeSilverHex,
          roughness: 0.48,
          metalness: 0.15,
        }),
      )
    : hairMat;
  for (const side of [-1, 1]) {
    const temple = new THREE.Mesh(templeGeo, templeMat);
    temple.position.set(side * 0.205, 0.048, -0.052);
    temple.rotation.z = side * 0.16;
    headPivot.add(temple);
  }

  if (variant === 'advisor') {
    // Elegant sculpted back chignon / bun + champagne-gold hairpin bar (strictly behind head at z = -0.25)
    const chignon = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.105, 14, 10)), hairMat);
    chignon.position.set(0, 0.015, -0.245);
    headPivot.add(chignon);

    const hairPin = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.008, 0.008, 0.26, 8)), goldMat);
    hairPin.rotation.z = Math.PI * 0.36;
    hairPin.position.set(0, 0.025, -0.255);
    headPivot.add(hairPin);
  }

  // --- Articulated Arms (Shoulder -> Upper Arm -> Elbow -> Forearm -> Cuff -> Hand) ---
  const shoulderOffsetX = variant === 'strategist' ? 0.355 : 0.305;
  const upperArmGeo = trackGeo(new THREE.CylinderGeometry(0.076, 0.066, 0.42, 12));
  const elbowGeo = trackGeo(new THREE.SphereGeometry(0.066, 10, 8));
  const forearmGeo = trackGeo(new THREE.CylinderGeometry(0.062, 0.052, 0.38, 12));
  const cuffGeo = trackGeo(new THREE.CylinderGeometry(0.056, 0.054, 0.042, 10));
  const palmGeo = trackGeo(new THREE.BoxGeometry(0.075, 0.115, 0.044));
  const thumbGeo = trackGeo(new THREE.CylinderGeometry(0.014, 0.014, 0.055, 8));

  const buildArm = (side: -1 | 1): { armPivot: THREE.Group; forearmPivot: THREE.Group } => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * shoulderOffsetX, 0.78, 0.01);
    torsoPivot.add(armPivot);

    const shoulderSphere = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.095, 12, 10)), suitMat);
    armPivot.add(shoulderSphere);

    const upperArm = new THREE.Mesh(upperArmGeo, suitMat);
    upperArm.position.set(0, -0.21, 0);
    upperArm.castShadow = true;
    armPivot.add(upperArm);

    const forearmPivot = new THREE.Group();
    forearmPivot.position.set(0, -0.42, 0);
    armPivot.add(forearmPivot);

    const elbow = new THREE.Mesh(elbowGeo, suitMat);
    forearmPivot.add(elbow);

    const forearm = new THREE.Mesh(forearmGeo, suitMat);
    forearm.position.set(0, -0.19, 0);
    forearm.castShadow = true;
    forearmPivot.add(forearm);

    const cuff = new THREE.Mesh(cuffGeo, shirtMat);
    cuff.position.set(0, -0.385, 0);
    forearmPivot.add(cuff);

    const palm = new THREE.Mesh(palmGeo, skinMat);
    palm.position.set(0, -0.455, 0.008);
    forearmPivot.add(palm);

    const thumb = new THREE.Mesh(thumbGeo, skinMat);
    thumb.position.set(-side * 0.042, -0.435, 0.025);
    thumb.rotation.z = side * 0.55;
    forearmPivot.add(thumb);

    return { armPivot, forearmPivot };
  };

  const leftArm = buildArm(1);
  const rightArm = buildArm(-1);

  return {
    root,
    torsoPivot,
    headPivot,
    leftEyeGroup,
    rightEyeGroup,
    leftArmPivot: leftArm.armPivot,
    leftForearmPivot: leftArm.forearmPivot,
    rightArmPivot: rightArm.armPivot,
    rightForearmPivot: rightArm.forearmPivot,
  };
}

export function buildLivingWealthActors(
  scene: THREE.Scene,
  registry: DisposableRegistry,
): LivingWealthActorsHandle {
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => registry.track(g);
  const trackMat = <T extends THREE.Material>(m: T): T => registry.track(m);
  const trackTex = <T extends THREE.Texture>(t: T): T => registry.track(t);

  const rootGroup = new THREE.Group();
  rootGroup.name = 'living-wealth-actors-root';
  scene.add(rootGroup);

  // Shared Swiss Private-Bank Luxury Materials (Strictly ZERO PointLights!)
  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#D5B263',
      metalness: 0.88,
      roughness: 0.24,
      emissive: '#4D3B16',
      emissiveIntensity: 0.14,
    }),
  );
  const obsidianMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#111A18',
      metalness: 0.22,
      roughness: 0.26,
    }),
  );
  const obsidianTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#182824',
      metalness: 0.35,
      roughness: 0.32,
    }),
  );
  const accentStripMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#E7C572',
    }),
  );

  // -------------------------------------------------------------------------
  // 1. Chief Private Wealth Strategist (Right Gallery Terrace — 100% clear of bezel)
  // -------------------------------------------------------------------------
  const strategistBasePos = new THREE.Vector3(6.48, FLOOR_TOP_Y, 0.22);
  const strategistMedallion = new THREE.Group();
  strategistMedallion.position.copy(strategistBasePos);
  const daisRingGeo = trackGeo(new THREE.CylinderGeometry(0.54, 0.59, 0.045, 32));
  const daisRimGeo = trackGeo(new THREE.TorusGeometry(0.56, 0.020, 10, 36));
  daisRimGeo.rotateX(Math.PI / 2);

  const sDais = new THREE.Mesh(daisRingGeo, obsidianMat);
  sDais.position.y = 0.022;
  sDais.receiveShadow = true;
  strategistMedallion.add(sDais);

  const sDaisRim = new THREE.Mesh(daisRimGeo, brassMat);
  sDaisRim.position.y = 0.044;
  strategistMedallion.add(sDaisRim);
  rootGroup.add(strategistMedallion);

  const strategist = buildSculptedExecutiveHuman({
    registry,
    skinHex: '#E2B28E',
    hairHex: '#232024',
    templeSilverHex: '#949CA4',
    suitHex: '#132440', // Midnight-Blue Bespoke Suit
    lapelHex: '#1B3258',
    shirtHex: '#FAF8F2', // Crisp White Collar
    trouserHex: '#0F1D34',
    shoeHex: '#2A1A14',
    goldMat: brassMat,
    variant: 'strategist',
  });
  strategist.root.position.set(strategistBasePos.x, FLOOR_TOP_Y + 0.044, strategistBasePos.z);
  strategist.root.rotation.y = -0.60; // 3/4 facing Markowitz Frontier & Camera
  rootGroup.add(strategist.root);

  // Executive Brass Fountain Stylus in Strategist's Right Hand
  const stylus = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.011, 0.005, 0.24, 8)),
    brassMat,
  );
  stylus.position.set(0.02, -0.47, 0.09);
  stylus.rotation.x = Math.PI * 0.42;
  strategist.rightForearmPivot.add(stylus);

  // -------------------------------------------------------------------------
  // 2. Illuminated Obsidian-and-Brass Portfolio Strategy Desk
  // -------------------------------------------------------------------------
  const deskGroup = new THREE.Group();
  deskGroup.position.set(6.92, FLOOR_TOP_Y, 1.88);
  deskGroup.rotation.y = -0.44;
  rootGroup.add(deskGroup);

  // Sculpted obsidian desk slab + beveled brass edge trim
  const deskTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.66, 0.09, 0.84)), obsidianMat);
  deskTop.position.set(0, 1.02, 0);
  deskTop.castShadow = true;
  deskTop.receiveShadow = true;
  deskGroup.add(deskTop);

  const deskBrassBezel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.70, 0.036, 0.88)), brassMat);
  deskBrassBezel.position.set(0, 1.005, 0);
  deskGroup.add(deskBrassBezel);

  // Twin obsidian-brass architectural legs + central walnut-obsidian modesty panel
  const legPillarGeo = trackGeo(new THREE.BoxGeometry(0.14, 1.0, 0.72));
  const brassRibGeo = trackGeo(new THREE.BoxGeometry(0.04, 1.0, 0.76));
  for (const sx of [-0.68, 0.68]) {
    const leg = new THREE.Mesh(legPillarGeo, obsidianMat);
    leg.position.set(sx, 0.50, 0);
    leg.castShadow = true;
    deskGroup.add(leg);

    const rib = new THREE.Mesh(brassRibGeo, brassMat);
    rib.position.set(sx + (sx > 0 ? 0.065 : -0.065), 0.50, 0);
    deskGroup.add(rib);
  }

  const modestyPanel = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.24, 0.78, 0.09)),
    obsidianTrimMat,
  );
  modestyPanel.position.set(0, 0.54, 0.24);
  deskGroup.add(modestyPanel);

  // Illuminated recessed horizontal champagne strip along desk apron (MeshBasicMaterial)
  const deskGlowStrip = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.18, 0.028, 0.02)),
    accentStripMat,
  );
  deskGlowStrip.position.set(0, 0.88, 0.295);
  deskGroup.add(deskGlowStrip);

  // Glowing Sharpe / VaR Telemetry Monitor mounted cleanly on brass stanchion
  const monitorStanchion = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.036, 0.055, 0.24, 12)),
    brassMat,
  );
  monitorStanchion.position.set(0.16, 1.15, -0.06);
  deskGroup.add(monitorStanchion);

  const monitorHousing = new THREE.Group();
  monitorHousing.position.set(0.16, 1.44, -0.04);
  monitorHousing.rotation.x = -0.18;
  deskGroup.add(monitorHousing);

  const monitorFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.02, 0.62, 0.048)), obsidianMat);
  monitorFrame.castShadow = true;
  monitorHousing.add(monitorFrame);

  const monitorTrim = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.05, 0.65, 0.032)), brassMat);
  monitorTrim.position.z = -0.008;
  monitorHousing.add(monitorTrim);

  const deskScreenCanvas = document.createElement('canvas');
  deskScreenCanvas.width = 320;
  deskScreenCanvas.height = 200;
  drawDeskTelemetryCanvas(deskScreenCanvas, 'client-brief', 0.54, 10.3, 11.4);
  const deskScreenTex = trackTex(new THREE.CanvasTexture(deskScreenCanvas));
  deskScreenTex.colorSpace = THREE.SRGBColorSpace;
  deskScreenTex.needsUpdate = true;

  const deskScreenMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: deskScreenTex,
    }),
  );
  const deskScreenPlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.95, 0.55)), deskScreenMat);
  deskScreenPlane.position.z = 0.026;
  monitorHousing.add(deskScreenPlane);

  // Mandate Signature Folio & Golden Seal on Desk Left Surface
  const folioMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#F5EFE0',
      roughness: 0.4,
      metalness: 0.05,
      emissive: '#0F5132',
      emissiveIntensity: 0.06,
    }),
  );
  const mandateFolio = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.38, 0.022, 0.28)), folioMat);
  mandateFolio.position.set(-0.48, 1.076, 0.08);
  mandateFolio.rotation.y = 0.16;
  deskGroup.add(mandateFolio);

  const mandateSealMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#D5B263',
    }),
  );
  const mandateSeal = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 0.012, 18)),
    mandateSealMat,
  );
  mandateSeal.position.set(-0.38, 1.092, 0.14);
  deskGroup.add(mandateSeal);

  // Sleek Holographic Signal Emitter Puck on front-left desk corner (beam clears Strategist 100%)
  const deskSignalPuck = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.068, 0.082, 0.045, 18)),
    brassMat,
  );
  deskSignalPuck.position.set(-0.68, 1.088, 0.24);
  deskGroup.add(deskSignalPuck);

  const deskBeamOriginWorld = new THREE.Vector3();
  const deskBeamAnchorLocal = new THREE.Vector3(-0.68, 1.13, 0.24);

  // -------------------------------------------------------------------------
  // 3. Family Office Client Advisor + Illuminated Allocation Tablet (Left Flank)
  // -------------------------------------------------------------------------
  const advisorBasePos = new THREE.Vector3(-6.54, FLOOR_TOP_Y, -1.18);
  const advisorMedallion = new THREE.Group();
  advisorMedallion.position.copy(advisorBasePos);

  const aDais = new THREE.Mesh(daisRingGeo, obsidianMat);
  aDais.position.y = 0.022;
  aDais.receiveShadow = true;
  advisorMedallion.add(aDais);

  const aDaisRim = new THREE.Mesh(daisRimGeo, brassMat);
  aDaisRim.position.y = 0.044;
  advisorMedallion.add(aDaisRim);
  rootGroup.add(advisorMedallion);

  const advisor = buildSculptedExecutiveHuman({
    registry,
    skinHex: '#E8BA9B',
    hairHex: '#3A2319',
    suitHex: '#134234', // Swiss Alpine Emerald Private-Banking Blazer
    lapelHex: '#1B5A47',
    shirtHex: '#FAF6EC',
    trouserHex: '#1A2422',
    shoeHex: '#1B1A1C',
    goldMat: brassMat,
    variant: 'advisor',
  });
  advisor.root.position.set(advisorBasePos.x, FLOOR_TOP_Y + 0.044, advisorBasePos.z);
  advisor.root.rotation.y = 0.58; // 3/4 facing Markowitz Frontier & Camera
  rootGroup.add(advisor.root);

  // Illuminated Private-Banking Allocation Tablet cradled cleanly between Advisor's hands
  const tabletGroup = new THREE.Group();
  tabletGroup.position.set(0.0, 0.34, 0.55);
  tabletGroup.rotation.x = -0.44;
  advisor.torsoPivot.add(tabletGroup);

  const tabletBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.56, 0.38, 0.03)), obsidianMat);
  tabletBody.castShadow = true;
  tabletGroup.add(tabletBody);

  const tabletRim = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.585, 0.405, 0.02)), brassMat);
  tabletRim.position.z = -0.006;
  tabletGroup.add(tabletRim);

  const tabletCanvas = document.createElement('canvas');
  tabletCanvas.width = 256;
  tabletCanvas.height = 180;
  drawAdvisorTabletCanvas(tabletCanvas, 'client-brief');
  const tabletTex = trackTex(new THREE.CanvasTexture(tabletCanvas));
  tabletTex.colorSpace = THREE.SRGBColorSpace;
  tabletTex.needsUpdate = true;

  const tabletScreenMat = trackMat(new THREE.MeshBasicMaterial({ map: tabletTex }));
  const tabletScreen = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.51, 0.34)), tabletScreenMat);
  tabletScreen.position.z = 0.017;
  tabletGroup.add(tabletScreen);

  // Subtle translucent holographic uplink cone rising off the allocation tablet
  const tabletConeMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#34D399',
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const tabletCone = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.24, 0.44, 16, 1, true)),
    tabletConeMat,
  );
  tabletCone.rotation.x = Math.PI * 0.5;
  tabletCone.position.z = 0.24;
  tabletGroup.add(tabletCone);

  const tabletBeamOriginWorld = new THREE.Vector3();

  // -------------------------------------------------------------------------
  // 4. Animated Golden/Emerald Capital Rebalancing Energy Arcs + 24 Pulse Orbs
  // -------------------------------------------------------------------------
  const unitArcCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 1.0, 0.5),
    new THREE.Vector3(0, 0, 1.0),
  );
  const unitArcGeo = trackGeo(new THREE.TubeGeometry(unitArcCurve, 22, 0.026, 7, false));

  const goldArcMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#E5BD58',
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    }),
  );
  const emeraldArcMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#2ED396',
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    }),
  );

  interface EnergyArcSpec {
    readonly from: AssetClassId | 'desk' | 'tablet';
    readonly to: AssetClassId | 'tangency' | 'cursor';
    readonly archHeight: number;
    readonly mesh: THREE.Mesh;
    readonly isEmerald: boolean;
  }

  const ARC_DEFINITIONS: ReadonlyArray<{
    from: AssetClassId | 'desk' | 'tablet';
    to: AssetClassId | 'tangency' | 'cursor';
    archHeight: number;
    isEmerald: boolean;
  }> = [
    { from: 'vn-bonds', to: 'equity-etf', archHeight: 1.15, isEmerald: false },
    { from: 'equity-etf', to: 'tech-ai', archHeight: 1.25, isEmerald: true },
    { from: 'tech-ai', to: 'gold-commodities', archHeight: 1.35, isEmerald: false },
    { from: 'gold-commodities', to: 'vn-bonds', archHeight: 1.05, isEmerald: true },
    { from: 'cash-reserve', to: 'gold-commodities', archHeight: 1.18, isEmerald: false },
    { from: 'cash-reserve', to: 'equity-etf', archHeight: 1.42, isEmerald: true },
    { from: 'desk', to: 'tangency', archHeight: 1.88, isEmerald: false },
    { from: 'tablet', to: 'cursor', archHeight: 1.38, isEmerald: true },
  ];

  const energyArcs: EnergyArcSpec[] = ARC_DEFINITIONS.map((def) => {
    const mesh = new THREE.Mesh(unitArcGeo, def.isEmerald ? emeraldArcMat : goldArcMat);
    mesh.userData.tvtHeroSubject = true;
    rootGroup.add(mesh);
    return { ...def, mesh };
  });

  // 24 Traveling Glowing Capital Pulse Orbs (3 per arc in 1 InstancedMesh — zero allocations!)
  const PACKETS_PER_ARC = 3;
  const TOTAL_PACKETS = energyArcs.length * PACKETS_PER_ARC;
  const packetGeo = trackGeo(new THREE.OctahedronGeometry(0.106, 1));
  const packetMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#FFFFFF',
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    }),
  );
  const packetInst = new THREE.InstancedMesh(packetGeo, packetMat, TOTAL_PACKETS);
  packetInst.userData.tvtHeroSubject = true;
  rootGroup.add(packetInst);

  // -------------------------------------------------------------------------
  // 5. Sharpe Optimization Pulse Ring, Alpha Crown Motes & Risk-Shield Halo
  // -------------------------------------------------------------------------
  const sharpeHaloGroup = new THREE.Group();
  rootGroup.add(sharpeHaloGroup);

  const sharpeInnerMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#E7C568',
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    }),
  );
  const sharpeInnerRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.58, 0.024, 10, 48)),
    sharpeInnerMat,
  );
  sharpeInnerRing.rotation.x = Math.PI / 2;
  sharpeInnerRing.userData.tvtHeroSubject = true;
  sharpeHaloGroup.add(sharpeInnerRing);

  const sharpeOuterMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#28D494',
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    }),
  );
  const sharpeOuterRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.86, 0.018, 8, 56)),
    sharpeOuterMat,
  );
  sharpeOuterRing.rotation.x = Math.PI / 2;
  sharpeOuterRing.userData.tvtHeroSubject = true;
  sharpeHaloGroup.add(sharpeOuterRing);

  // Expanding Sharpe Optimization Pulse Wave Ring
  const sharpePulseMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#34D399',
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const sharpePulseDisc = new THREE.Mesh(
    trackGeo(new THREE.RingGeometry(0.46, 0.62, 48)),
    sharpePulseMat,
  );
  sharpePulseDisc.rotation.x = -Math.PI / 2;
  sharpePulseDisc.userData.tvtHeroSubject = true;
  sharpeHaloGroup.add(sharpePulseDisc);

  // 12 Ascending Alpha Crown Motes (1 InstancedMesh)
  const ALPHA_MOTE_COUNT = 12;
  const moteGeo = trackGeo(new THREE.OctahedronGeometry(0.055, 0));
  const moteMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#F5D57A',
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    }),
  );
  const alphaMotesInst = new THREE.InstancedMesh(moteGeo, moteMat, ALPHA_MOTE_COUNT);
  alphaMotesInst.userData.tvtHeroSubject = true;
  rootGroup.add(alphaMotesInst);

  // Amber Volatility Shock Wave Ring (sweeps frontier during Stress Test)
  const shockRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#F59E0B',
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  );
  const shockRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.0, 0.036, 10, 64)),
    shockRingMat,
  );
  shockRing.rotation.x = Math.PI / 2;
  shockRing.position.set(0, 0.42, 0);
  shockRing.visible = false;
  shockRing.userData.tvtHeroSubject = true;
  rootGroup.add(shockRing);

  // Defensive Risk-Shield Halo (protects Client Portfolio / Tangency Sanctuary in Stress Test)
  const shieldGroup = new THREE.Group();
  shieldGroup.visible = false;
  rootGroup.add(shieldGroup);

  const shieldShellMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#22C58B',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const shieldShell = new THREE.Mesh(trackGeo(new THREE.IcosahedronGeometry(0.92, 1)), shieldShellMat);
  shieldShell.userData.tvtHeroSubject = true;
  shieldGroup.add(shieldShell);

  const shieldWireMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#F0C764',
      wireframe: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  );
  const shieldWire = new THREE.Mesh(trackGeo(new THREE.IcosahedronGeometry(0.96, 1)), shieldWireMat);
  shieldWire.userData.tvtHeroSubject = true;
  shieldGroup.add(shieldWire);

  const shieldBeltMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#EAB308',
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  );
  const shieldBelt = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.04, 0.025, 10, 48)), shieldBeltMat);
  shieldBelt.rotation.x = Math.PI / 2;
  shieldBelt.userData.tvtHeroSubject = true;
  shieldGroup.add(shieldBelt);

  // -------------------------------------------------------------------------
  // Pre-allocated Scratch Objects & Cached Phase State (ZERO per-frame allocs!)
  // -------------------------------------------------------------------------
  const _ptA = new THREE.Vector3();
  const _ptB = new THREE.Vector3();
  const _dummy = new THREE.Object3D();
  const _colGold = new THREE.Color('#D89C24');
  const _colEmerald = new THREE.Color('#10A86E');
  const _colAmber = new THREE.Color('#EA580C');

  let lastRenderedPhaseKey = '';
  let packetPhaseT = 0;

  const paintPacketPalette = (phaseId: WealthActivityPhaseId) => {
    for (let i = 0; i < TOTAL_PACKETS; i += 1) {
      const arcIdx = Math.floor(i / PACKETS_PER_ARC);
      const isEm = energyArcs[arcIdx]?.isEmerald ?? false;
      if (phaseId === 'stress-test') {
        packetInst.setColorAt(i, i % 2 === 0 ? _colAmber : _colGold);
      } else if (phaseId === 'alpha-lock') {
        packetInst.setColorAt(i, i % 2 === 0 ? _colEmerald : _colGold);
      } else {
        packetInst.setColorAt(i, isEm ? _colEmerald : _colGold);
      }
    }
    if (packetInst.instanceColor) {
      packetInst.instanceColor.needsUpdate = true;
    }
  };
  paintPacketPalette('client-brief');

  const resolveArcEndpoint = (
    key: AssetClassId | 'desk' | 'tablet' | 'tangency' | 'cursor',
    ctx: LivingWealthFrameContext,
    out: THREE.Vector3,
  ): void => {
    if (key === 'desk') {
      out.copy(deskBeamOriginWorld);
      return;
    }
    if (key === 'tablet') {
      out.copy(tabletBeamOriginWorld);
      return;
    }
    if (key === 'tangency') {
      out.copy(ctx.tangencyPos);
      return;
    }
    if (key === 'cursor') {
      out.copy(ctx.cursorPos);
      return;
    }
    const p = ctx.orbPositions[key];
    if (p) {
      out.copy(p);
    } else {
      out.set(0, 0.5, 0);
    }
  };

  const update = (dt: number, elapsedSec: number, ctx: LivingWealthFrameContext): number => {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    const smoothK = 1 - Math.exp(-7.0 * safeDt);
    const choreo = evaluateWealthChoreography(ctx.phaseId, ctx.phaseElapsedSec);
    const spec = getWealthActivityPhaseSpec(ctx.phaseId);

    // Redraw desk monitor & tablet canvas textures strictly on phase or rounded metric change
    const renderKey = `${ctx.phaseId}|${ctx.sharpeRatio.toFixed(2)}|${ctx.expectedReturnPct.toFixed(1)}|${ctx.volatilityPct.toFixed(1)}`;
    if (renderKey !== lastRenderedPhaseKey) {
      lastRenderedPhaseKey = renderKey;
      drawDeskTelemetryCanvas(
        deskScreenCanvas,
        ctx.phaseId,
        ctx.sharpeRatio,
        ctx.expectedReturnPct,
        ctx.volatilityPct,
      );
      deskScreenTex.needsUpdate = true;
      drawAdvisorTabletCanvas(tabletCanvas, ctx.phaseId);
      tabletTex.needsUpdate = true;
      paintPacketPalette(ctx.phaseId);
      accentStripMat.color.set(spec.accentHex);
    }

    // -----------------------------------------------------------------------
    // A. Animate Chief Private Wealth Strategist (Breathing, Blinking, Poses)
    // -----------------------------------------------------------------------
    const breatheS = Math.sin(elapsedSec * 1.9);
    strategist.torsoPivot.scale.y = 1 + breatheS * 0.012;
    strategist.headPivot.position.y = 1.22 + breatheS * 0.008;

    // Periodic natural blink (~every 4.4s)
    const blinkCycleS = elapsedSec % 4.4;
    const eyeScaleYS = blinkCycleS > 4.24 ? 0.14 : 1.0;
    strategist.leftEyeGroup.scale.y = eyeScaleYS;
    strategist.rightEyeGroup.scale.y = eyeScaleYS;

    let sTorsoPitch = 0.02;
    let sHeadYaw = -0.14 + Math.sin(elapsedSec * 0.72) * 0.12;
    let sHeadPitch = 0.04 + Math.sin(elapsedSec * 1.05) * 0.03;
    let sRightArmX = -0.42;
    let sRightArmZ = -0.22;
    let sRightForeX = -0.78;
    let sLeftArmX = -0.26;
    let sLeftArmZ = 0.16;
    let sLeftForeX = -0.62;

    if (choreo.strategistPosture === 'briefing') {
      // Calm welcoming presentation gesture toward the Markowitz Frontier
      sRightArmX = -0.68 + Math.sin(elapsedSec * 1.6) * 0.14;
      sRightArmZ = -0.34 - Math.cos(elapsedSec * 1.2) * 0.08;
      sRightForeX = -0.82 + Math.sin(elapsedSec * 1.6) * 0.12;
      sLeftArmX = -0.32;
      sLeftArmZ = 0.18;
      sLeftForeX = -0.68;
    } else if (choreo.strategistPosture === 'conducting') {
      // Expressive rebalancing sweep guiding capital streams across asset pillars
      sTorsoPitch = 0.05;
      sHeadYaw = -0.22 + Math.sin(elapsedSec * 1.35) * 0.18;
      sRightArmX = -0.96 + Math.sin(elapsedSec * 2.4) * 0.24;
      sRightArmZ = -0.44 + Math.cos(elapsedSec * 1.8) * 0.20;
      sRightForeX = -0.66 + Math.sin(elapsedSec * 2.4) * 0.18;
      sLeftArmX = -0.58 + Math.cos(elapsedSec * 2.1) * 0.16;
      sLeftArmZ = 0.26;
      sLeftForeX = -0.84;
    } else if (choreo.strategistPosture === 'defensive') {
      // Alert VaR analysis leaning forward, guarding frontier & reading monitor
      sTorsoPitch = 0.09;
      sHeadYaw = -0.18 + Math.sin(elapsedSec * 2.1) * 0.14;
      sHeadPitch = 0.11;
      sRightArmX = -0.86;
      sRightArmZ = -0.28;
      sRightForeX = -1.04 + Math.sin(elapsedSec * 3.0) * 0.08;
      sLeftArmX = -0.52;
      sLeftArmZ = 0.22;
      sLeftForeX = -0.88;
    } else {
      // Alpha Lock: Signs golden mandate on desk then raises executive approval flourish
      const signWave = choreo.mandateSignProgress < 0.72 ? Math.sin(elapsedSec * 7.2) * 0.10 : 0;
      const flourish = choreo.mandateSignProgress >= 0.72 ? 1 : 0;
      sTorsoPitch = flourish ? 0.02 : 0.11;
      sHeadPitch = flourish ? -0.02 : 0.18;
      sHeadYaw = flourish ? -0.10 : 0.16;
      sRightArmX = flourish ? -0.94 : -0.74;
      sRightArmZ = flourish ? -0.36 : 0.12 + signWave;
      sRightForeX = flourish ? -0.58 : -0.82 + signWave * 0.6;
      sLeftArmX = -0.34;
      sLeftArmZ = 0.16;
      sLeftForeX = -0.74;
    }

    strategist.torsoPivot.rotation.x = lerpAngle(strategist.torsoPivot.rotation.x, sTorsoPitch, smoothK);
    strategist.headPivot.rotation.y = lerpAngle(strategist.headPivot.rotation.y, sHeadYaw, smoothK);
    strategist.headPivot.rotation.x = lerpAngle(strategist.headPivot.rotation.x, sHeadPitch, smoothK);
    strategist.rightArmPivot.rotation.x = lerpAngle(strategist.rightArmPivot.rotation.x, sRightArmX, smoothK);
    strategist.rightArmPivot.rotation.z = lerpAngle(strategist.rightArmPivot.rotation.z, sRightArmZ, smoothK);
    strategist.rightForearmPivot.rotation.x = lerpAngle(
      strategist.rightForearmPivot.rotation.x,
      sRightForeX,
      smoothK,
    );
    strategist.leftArmPivot.rotation.x = lerpAngle(strategist.leftArmPivot.rotation.x, sLeftArmX, smoothK);
    strategist.leftArmPivot.rotation.z = lerpAngle(strategist.leftArmPivot.rotation.z, sLeftArmZ, smoothK);
    strategist.leftForearmPivot.rotation.x = lerpAngle(
      strategist.leftForearmPivot.rotation.x,
      sLeftForeX,
      smoothK,
    );

    // Mandate Folio emerald-gold seal illumination during Alpha Lock
    const signedGlow = ctx.phaseId === 'alpha-lock' ? 0.25 + 0.35 * choreo.mandateSignProgress : 0.04;
    folioMat.emissiveIntensity = signedGlow;
    mandateSealMat.color.set(ctx.phaseId === 'alpha-lock' ? '#34D399' : '#D5B263');

    // -----------------------------------------------------------------------
    // B. Animate Family Office Client Advisor + Allocation Tablet
    // -----------------------------------------------------------------------
    const breatheA = Math.sin(elapsedSec * 1.75 + 1.4);
    advisor.torsoPivot.scale.y = 1 + breatheA * 0.011;
    advisor.headPivot.position.y = 1.22 + breatheA * 0.007;

    const blinkCycleA = (elapsedSec + 2.1) % 4.7;
    const eyeScaleYA = blinkCycleA > 4.54 ? 0.14 : 1.0;
    advisor.leftEyeGroup.scale.y = eyeScaleYA;
    advisor.rightEyeGroup.scale.y = eyeScaleYA;

    let aHeadYaw = 0.12 + Math.sin(elapsedSec * 0.68 + 0.8) * 0.12;
    let aHeadPitch = 0.08;
    let aTabletTilt = -0.44;
    let aTabletY = 0.34;
    let aRightArmX = -0.26;
    let aRightForeX = -1.20;
    let aLeftArmX = -0.26;
    let aLeftForeX = -1.20;

    if (choreo.advisorPosture === 'transmitting') {
      aHeadYaw = 0.18 + Math.sin(elapsedSec * 1.4) * 0.10;
      aHeadPitch = 0.02;
      aTabletTilt = -0.32 + Math.sin(elapsedSec * 2.2) * 0.05;
      aTabletY = 0.40;
      aRightArmX = -0.36 + Math.sin(elapsedSec * 2.2) * 0.05;
      aRightForeX = -1.24;
      aLeftArmX = -0.36;
      aLeftForeX = -1.24;
    } else if (choreo.advisorPosture === 'alert') {
      aHeadYaw = 0.22 + Math.sin(elapsedSec * 2.4) * 0.14;
      aHeadPitch = 0.06;
      aTabletTilt = -0.52;
      aTabletY = 0.37;
      aRightArmX = -0.30;
      aRightForeX = -1.26;
      aLeftArmX = -0.30;
      aLeftForeX = -1.26;
    } else if (choreo.advisorPosture === 'approving') {
      aHeadYaw = 0.08 + Math.sin(elapsedSec * 1.1) * 0.06;
      aHeadPitch = -0.02 + Math.sin(elapsedSec * 2.4) * 0.05;
      aTabletTilt = -0.34;
      aTabletY = 0.39;
      aRightArmX = -0.34;
      aRightForeX = -1.22;
      aLeftArmX = -0.34;
      aLeftForeX = -1.22;
    }

    advisor.headPivot.rotation.y = lerpAngle(advisor.headPivot.rotation.y, aHeadYaw, smoothK);
    advisor.headPivot.rotation.x = lerpAngle(advisor.headPivot.rotation.x, aHeadPitch, smoothK);
    advisor.leftArmPivot.rotation.x = lerpAngle(advisor.leftArmPivot.rotation.x, aLeftArmX, smoothK);
    advisor.leftArmPivot.rotation.z = lerpAngle(advisor.leftArmPivot.rotation.z, -0.05, smoothK);
    advisor.leftForearmPivot.rotation.x = lerpAngle(advisor.leftForearmPivot.rotation.x, aLeftForeX, smoothK);
    advisor.rightArmPivot.rotation.x = lerpAngle(advisor.rightArmPivot.rotation.x, aRightArmX, smoothK);
    advisor.rightArmPivot.rotation.z = lerpAngle(advisor.rightArmPivot.rotation.z, 0.05, smoothK);
    advisor.rightForearmPivot.rotation.x = lerpAngle(advisor.rightForearmPivot.rotation.x, aRightForeX, smoothK);

    tabletGroup.rotation.x = lerpAngle(tabletGroup.rotation.x, aTabletTilt, smoothK);
    tabletGroup.position.y = lerpAngle(tabletGroup.position.y, aTabletY, smoothK);

    const uplink = choreo.tabletUplinkIntensity;
    tabletConeMat.opacity = 0.06 + uplink * 0.20;
    tabletConeMat.color.set(ctx.phaseId === 'stress-test' ? '#F59E0B' : '#2ED396');

    // Compute world anchors for desk & tablet energy streams (0 allocations!)
    deskGroup.updateMatrixWorld(true);
    advisor.root.updateMatrixWorld(true);
    deskBeamOriginWorld.copy(deskBeamAnchorLocal).applyMatrix4(deskGroup.matrixWorld);
    tabletBeamOriginWorld.set(0, 0, 0.06).applyMatrix4(tabletGroup.matrixWorld);

    // -----------------------------------------------------------------------
    // C. Update Capital Rebalancing Energy Arcs + 24 Traveling Pulse Orbs
    // -----------------------------------------------------------------------
    packetPhaseT = (packetPhaseT + safeDt * choreo.capitalFlowSpeed) % 1000;
    const isNight = ctx.lightingPreset === 'night';
    const arcOpacityBase = (isNight ? 0.30 : 0.24) + choreo.capitalFlowIntensity * 0.62;
    const arcThickness = 0.76 + choreo.capitalFlowIntensity * 0.88;

    goldArcMat.opacity = Math.min(0.92, arcOpacityBase);
    emeraldArcMat.opacity = Math.min(0.90, arcOpacityBase * 0.95);
    goldArcMat.color.set(
      ctx.phaseId === 'stress-test'
        ? '#D97706'
        : isNight
          ? '#F4D072'
          : '#C68B1C',
    );
    emeraldArcMat.color.set(
      ctx.phaseId === 'stress-test'
        ? '#EAB308'
        : isNight
          ? '#34D399'
          : '#0E9B64',
    );
    packetMat.opacity = 0.50 + choreo.capitalFlowIntensity * 0.48;

    let pIdx = 0;
    for (let a = 0; a < energyArcs.length; a += 1) {
      const arc = energyArcs[a];
      resolveArcEndpoint(arc.from, ctx, _ptA);
      resolveArcEndpoint(arc.to, ctx, _ptB);

      const dist = Math.max(0.12, _ptA.distanceTo(_ptB));
      arc.mesh.position.copy(_ptA);
      arc.mesh.lookAt(_ptB);
      arc.mesh.scale.set(arcThickness, arc.archHeight, dist);

      // Midpoint control of exact quadratic arc matching unitArcCurve
      const mx = (_ptA.x + _ptB.x) * 0.5;
      const my = (_ptA.y + _ptB.y) * 0.5 + arc.archHeight;
      const mz = (_ptA.z + _ptB.z) * 0.5;

      const pScale = 0.62 + choreo.capitalFlowIntensity * 0.72;
      for (let k = 0; k < PACKETS_PER_ARC; k += 1) {
        const u = (packetPhaseT * 0.45 + a * 0.13 + k / PACKETS_PER_ARC) % 1;
        const inv = 1 - u;
        const px = inv * inv * _ptA.x + 2 * inv * u * mx + u * u * _ptB.x;
        const py = inv * inv * _ptA.y + 2 * inv * u * my + u * u * _ptB.y;
        const pz = inv * inv * _ptA.z + 2 * inv * u * mz + u * u * _ptB.z;

        const env = Math.sin(u * Math.PI);
        const sc = pScale * (0.42 + 0.68 * env);
        _dummy.position.set(px, py, pz);
        _dummy.rotation.set(elapsedSec * 2.2 + pIdx, elapsedSec * 1.7 + k, 0);
        _dummy.scale.setScalar(sc);
        _dummy.updateMatrix();
        packetInst.setMatrixAt(pIdx, _dummy.matrix);
        pIdx += 1;
      }
    }
    packetInst.instanceMatrix.needsUpdate = true;

    // -----------------------------------------------------------------------
    // D. Update Sharpe Optimization Pulse Ring & Alpha Crown Motes
    // -----------------------------------------------------------------------
    sharpeHaloGroup.position.set(ctx.tangencyPos.x, ctx.tangencyPos.y - 0.04, ctx.tangencyPos.z);
    sharpeHaloGroup.scale.setScalar(choreo.sharpeHaloScale);
    sharpeInnerRing.rotation.z = elapsedSec * 0.85;
    sharpeOuterRing.rotation.z = -elapsedSec * 0.58;
    sharpeInnerMat.opacity = 0.34 + choreo.sharpeHaloGlow * 0.56;
    sharpeOuterMat.opacity = 0.24 + choreo.sharpeHaloGlow * 0.58;

    const pulseWave = (elapsedSec * (ctx.phaseId === 'alpha-lock' ? 0.72 : 0.45)) % 1;
    const pulseScale = 0.85 + pulseWave * 1.45;
    sharpePulseDisc.scale.set(pulseScale, pulseScale, 1);
    sharpePulseMat.opacity = (1 - pulseWave) * (0.24 + choreo.sharpeHaloGlow * 0.42);
    sharpePulseMat.color.set(ctx.phaseId === 'stress-test' ? '#F59E0B' : '#34D399');

    // Ascending Golden-Emerald Alpha Motes around Tangency Peak
    moteMat.opacity = 0.14 + choreo.alphaMoteIntensity * 0.76;
    for (let m = 0; m < ALPHA_MOTE_COUNT; m += 1) {
      const frac = (elapsedSec * 0.32 + m / ALPHA_MOTE_COUNT) % 1;
      const angle = elapsedSec * 1.15 + (m / ALPHA_MOTE_COUNT) * Math.PI * 2;
      const rad = 0.42 + Math.sin(frac * Math.PI) * 0.44;
      const my = ctx.tangencyPos.y - 0.55 + frac * 1.48;
      const msc = (0.35 + choreo.alphaMoteIntensity * 0.85) * Math.sin(frac * Math.PI);
      _dummy.position.set(
        ctx.tangencyPos.x + Math.cos(angle) * rad,
        my,
        ctx.tangencyPos.z + Math.sin(angle) * rad,
      );
      _dummy.rotation.set(elapsedSec * 1.8 + m, angle, 0);
      _dummy.scale.setScalar(Math.max(0.01, msc));
      _dummy.updateMatrix();
      alphaMotesInst.setMatrixAt(m, _dummy.matrix);
    }
    alphaMotesInst.instanceMatrix.needsUpdate = true;

    // -----------------------------------------------------------------------
    // E. Update Amber Volatility Shock Wave & Defensive Hedge Shield Halo
    // -----------------------------------------------------------------------
    if (choreo.shockWaveIntensity > 0.01) {
      shockRing.visible = true;
      const swScale = 0.55 + choreo.shockWaveProgress * 4.65;
      shockRing.scale.set(swScale, swScale, 1);
      shockRing.position.set(0, 0.36 + Math.sin(choreo.shockWaveProgress * Math.PI) * 0.25, 0);
      shockRingMat.opacity = choreo.shockWaveIntensity * 0.82;
    } else {
      shockRing.visible = false;
      shockRingMat.opacity = 0;
    }

    if (choreo.hedgeShieldOpacity > 0.02) {
      shieldGroup.visible = true;
      shieldGroup.position.set(ctx.cursorPos.x, ctx.cursorPos.y + 0.24, ctx.cursorPos.z);
      shieldShell.rotation.y = elapsedSec * 0.45;
      shieldWire.rotation.y = -elapsedSec * 0.62;
      shieldBelt.rotation.z = elapsedSec * 1.1;
      const shieldPulse = 0.96 + 0.06 * Math.sin(elapsedSec * 3.4);
      shieldGroup.scale.setScalar(shieldPulse);
      shieldShellMat.opacity = choreo.hedgeShieldOpacity * 0.24;
      shieldWireMat.opacity = choreo.hedgeShieldOpacity * 0.62;
      shieldBeltMat.opacity = choreo.hedgeShieldOpacity * 0.78;
    } else {
      shieldGroup.visible = false;
      shieldShellMat.opacity = 0;
      shieldWireMat.opacity = 0;
      shieldBeltMat.opacity = 0;
    }

    return choreo.stressTint;
  };

  return {
    rootGroup,
    update,
  };
}
