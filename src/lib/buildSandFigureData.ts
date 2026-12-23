/**
 * Generates deterministic sculptural 3D sand-particle data for the central
 * faceless cloaked museum bust calibrated to exact 16:9 viewport proportions
 * matching reference-videos/figura1.mp4 and the visual reference image.
 *
 * Camera setup: PerspectiveCamera(34 deg) at z = 5.5 -> visible y range at z=0 is [-1.68, +1.68].
 *   - Head crown sits at y ≈ +0.46 (~36% from top, overlapping lower edge of "EMPIRES")
 *   - Head center at y ≈ +0.02 (~49% from top), chin at y ≈ -0.41 (~62% from top)
 *   - Draped shoulders start at y ≈ -0.34 (~60% from top) and sweep solidly to y = -1.78 (bottom edge)
 *
 * Texture layout: texSize x texSize (320 x 320 = 102,400 real-time GPU particles).
 *   homeData:   [x, y, z, kind]    0.00..0.85 dense sculpted core (overlapping solid matte sand)
 *                                  0.85..0.95 porous crumbling right-edge grains
 *                                  0.95..1.00 sparse drifting desert sand flecks
 *   normalData: [nx, ny, nz, seed] sculpted surface normal + per-grain random seed [0..1]
 *   metaData:   [ao, grainContrast, grainScale, colorTemp]
 */

export interface SandFigureData {
  texSize: number;
  count: number;
  homeData: Float32Array;
  normalData: Float32Array;
  metaData: Float32Array;
}

function createRng(seed: number) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function normalize3(x: number, y: number, z: number): [number, number, number] {
  const len = Math.hypot(x, y, z) || 1;
  return [x / len, y / len, z / len];
}

function rotateEuler(
  x: number,
  y: number,
  z: number,
  yaw: number,
  pitch: number,
  roll: number
): [number, number, number] {
  const cz = Math.cos(roll);
  const sz = Math.sin(roll);
  const x1 = x * cz - y * sz;
  const y1 = x * sz + y * cz;
  const z1 = z;

  const cx = Math.cos(pitch);
  const sx = Math.sin(pitch);
  const x2 = x1;
  const y2 = y1 * cx - z1 * sx;
  const z2 = y1 * sx + z1 * cx;

  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const x3 = x2 * cy + z2 * sy;
  const y3 = y2;
  const z3 = -x2 * sy + z2 * cy;

  return [x3, y3, z3];
}

interface SamplePt {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  ao: number;
  isDarkFleck: number;
}

/**
 * Dense front-facing sculptural ovoid head matching figura1.mp4 silhouette:
 * Crown at y ≈ +0.46, chin tilted gently down-left around y ≈ -0.41.
 */
function sampleHead(rand: () => number, isRim: boolean): SamplePt {
  // Sample almost exclusively on the visible front + limb hemisphere (-0.58pi .. +0.58pi)
  // so 100% of head particles contribute to thick, seamless solid coverage!
  const theta = (rand() - 0.5) * Math.PI * 1.16;
  // Cosine-area-balanced vertical sampling so poles don't bunch and cheeks stay ultra dense
  const uY = 2 * rand() - 1;
  const ly = uY;
  const sinPhi = Math.sqrt(Math.max(0, 1 - ly * ly));

  const lx = sinPhi * Math.sin(theta);
  const lz = sinPhi * Math.cos(theta);

  // Classic smooth faceless bust egg shape (slightly fuller cranium, soft tapered chin)
  const taper =
    ly < 0
      ? 1.0 - 0.22 * Math.pow(-ly, 1.38)
      : 1.0 + 0.045 * Math.sin(ly * Math.PI * 0.85);
  const chinPush =
    ly < -0.15 && lz > 0
      ? 0.055 * smoothstep(-0.15, -0.85, ly) * smoothstep(0.0, 0.9, lz)
      : 0;

  const rx = 0.355 * taper;
  const ry = 0.455;
  const rz = 0.365;

  let px = lx * rx;
  let py = ly * ry;
  let pz = lz * rz + chinPush;

  const [lnx, lny, lnz] = normalize3(lx / rx, ly / ry, lz / rz);

  // On porous rim, bias extra drifting grains along the sunlit right & top-right edge (matching figura1.mp4!)
  let depthJitter = (rand() - 0.5) * 0.018;
  if (isRim) {
    const rightBias = smoothstep(-0.15, 0.85, lnx);
    depthJitter = 0.01 + Math.pow(rand(), 1.35) * (0.045 + rightBias * 0.14);
  }
  px += lnx * depthJitter;
  py += lny * depthJitter;
  pz += lnz * depthJitter;

  // Head tilt matching reference: chin gently down-left, crown tilted subtly right
  const yaw = -0.36;
  const pitch = 0.16;
  const roll = -0.09;

  const [wx, wy, wz] = rotateEuler(px, py, pz, yaw, pitch, roll);
  const [wnx, wny, wnz] = rotateEuler(lnx, lny, lnz, yaw, pitch, roll);

  const chinShade = smoothstep(-0.7, -0.05, ly);
  const ao = 0.72 + 0.28 * chinShade;

  return {
    x: wx - 0.08,
    y: wy + 0.03,
    z: wz + 0.14,
    nx: wnx,
    ny: wny,
    nz: wnz,
    ao,
    isDarkFleck: rand() < 0.06 ? 1.0 : 0.0,
  };
}

/**
 * Slender shadowed neck connecting head smoothly into the draped shoulders.
 */
function sampleNeck(rand: () => number, isRim: boolean): SamplePt {
  const t = rand(); // 0 base -> 1 under skull
  const angle = (rand() - 0.5) * Math.PI * 1.1;
  const radius = 0.19 + (1 - t) * 0.065;
  const j = isRim ? 0.01 + rand() * 0.07 : (rand() - 0.5) * 0.016;
  const r = radius + j;

  const x = Math.sin(angle) * r + 0.02 - t * 0.045;
  const y = -0.52 + t * 0.34;
  const z = Math.cos(angle) * r * 0.86 + 0.02;

  const [nx, ny, nz] = normalize3(Math.sin(angle), 0.14, Math.cos(angle));
  const ao = 0.58 + 0.28 * (1 - t) + 0.14 * clamp(nx * 0.5 + 0.5, 0, 1);

  return {
    x,
    y,
    z,
    nx,
    ny,
    nz,
    ao,
    isDarkFleck: rand() < 0.08 ? 1.0 : 0.0,
  };
}

/**
 * Broad, thick, solid draped cloaked torso sweeping cleanly from y = -0.34
 * all the way to the bottom edge (y = -1.78), matching figura1.mp4's exact
 * rounded left shoulder, gentle chest contour, and broad luminous right slope
 * with subtle dark desert sand speckles & porous crumbling right edge!
 */
function sampleCloak(rand: () => number, isRim: boolean): SamplePt {
  // Uniform area-balanced vertical density so chest and lower cloak stay 100% solid!
  const v = Math.pow(rand(), 0.92); // 0 bottom edge (-1.78) .. 1 top collar (-0.34)
  const drop = 1.0 - v; // 0 at neck/collar, 1 at bottom

  // Front-facing 180-degree hemisphere (-0.52pi .. +0.52pi) -> zero wasted back particles!
  const u = (rand() - 0.5) * 2.0; // -1 left .. +1 right
  const angle = u * Math.PI * 0.52;

  const yTop = -0.34;
  const yBot = -1.78;
  const y = yBot + v * (yTop - yBot);

  // Exact silhouette widths calibrated to figura1.mp4 (00:00.0):
  // Rounded upper shoulders curving out to ~25% viewport width at bottom edge
  const shoulderCurve = Math.pow(smoothstep(0.0, 0.22, drop), 0.72);
  const leftWidth = 0.2 + shoulderCurve * 0.14 + Math.pow(drop, 0.82) * 0.39;
  const rightWidth = 0.24 + shoulderCurve * 0.18 + Math.pow(drop, 0.76) * 0.52;
  const sideMix = smoothstep(-0.35, 0.35, u);
  const rx = leftWidth * (1 - sideMix) + rightWidth * sideMix;
  const rz = 0.3 + Math.pow(drop, 0.72) * 0.34;

  // Torso center drifts subtly rightward from neck down to bottom edge
  const centerX = 0.03 + drop * 0.11;

  // Subtle organic cloth drape relief (sculpted collar ridge + soft diagonal cloak folds)
  const collarRidge =
    Math.exp(-Math.pow(v - (0.86 - 0.12 * u), 2) * 34.0) * 0.048;
  const diagPhase = u * 3.6 + drop * 3.1;
  const foldDepth =
    (Math.sin(diagPhase) * 0.028 + Math.cos(diagPhase * 1.9 + 0.6) * 0.012) *
    (0.25 + 0.75 * drop);

  // Porous crumbling right silhouette edge (signature feature of figura1.mp4!)
  let edgeOffset = (rand() - 0.5) * 0.022;
  if (isRim) {
    const rightEdgeBias = smoothstep(-0.05, 0.92, u);
    edgeOffset = 0.01 + Math.pow(rand(), 1.35) * (0.04 + rightEdgeBias * 0.19);
  }

  const x = centerX + Math.sin(angle) * (rx + foldDepth + collarRidge + edgeOffset);
  const z = Math.cos(angle) * (rz + foldDepth * 0.75 + collarRidge) + 0.04;

  // Smooth anatomical normals + gentle cloth fold slopes
  const foldSlope = Math.cos(diagPhase) * 0.22;
  const upwardBias = 0.2 + 0.36 * v;
  const [nx, ny, nz] = normalize3(
    Math.sin(angle) + foldSlope * 0.5,
    upwardBias,
    Math.cos(angle) + foldSlope * 0.25
  );

  // Subtle ambient shadow inside folds + slightly deeper left side
  const ao = clamp(
    0.78 + foldDepth * 1.8 + collarRidge * 1.6 + 0.12 * Math.max(0, Math.sin(angle)),
    0.55,
    1.04
  );

  // Subtle scattered darker mineral grains on the sunlit right shoulder & mid-torso
  // matching the organic speckled desert sand look in figura1.mp4!
  const rightSpeckleZone = smoothstep(-0.1, 0.85, u) * smoothstep(0.05, 0.85, v);
  const isDarkFleck = rand() < 0.045 + rightSpeckleZone * 0.065 ? 1.0 : 0.0;

  return { x, y, z, nx, ny, nz, ao, isDarkFleck };
}

/**
 * Crumbling desert sand grains floating loosely along the right edge of the head,
 * neck, and sweeping right shoulder (matching figura1.mp4 00:00.0–00:01.5!).
 */
function sampleRightCrumble(rand: () => number): SamplePt {
  const part = rand();
  if (part < 0.3) {
    // Trailing off upper-right of head & neck
    const t = rand();
    const y = -0.45 + t * 0.92;
    const edgeX = 0.22 + (1 - t) * 0.08 + Math.pow(rand(), 1.55) * 0.26;
    const z = (rand() - 0.5) * 0.32 + 0.1;
    const [nx, ny, nz] = normalize3(0.75, 0.45, 0.48);
    return {
      x: edgeX,
      y,
      z,
      nx,
      ny,
      nz,
      ao: 0.92,
      isDarkFleck: rand() < 0.35 ? 1.0 : 0.0,
    };
  } else {
    // Crumbling sand flecks drifting off the sunlit right shoulder contour down to bottom
    const v = rand();
    const drop = 1.0 - v;
    const y = -1.78 + v * 1.44;
    const centerX = 0.03 + drop * 0.11;
    const shoulderCurve = Math.pow(smoothstep(0.0, 0.22, drop), 0.72);
    const rightEdge =
      centerX + 0.24 + shoulderCurve * 0.18 + Math.pow(drop, 0.76) * 0.52;
    // Scatter mostly right along and just outside the right contour
    const driftOut = (rand() - 0.28) * 0.34;
    const x = rightEdge + driftOut;
    const z = (rand() - 0.5) * 0.36 + 0.06;
    const [nx, ny, nz] = normalize3(0.72, 0.48, 0.5);
    return {
      x,
      y,
      z,
      nx,
      ny,
      nz,
      ao: 0.92,
      isDarkFleck: rand() < 0.32 ? 1.0 : 0.0,
    };
  }
}

export function buildSandFigureData(texSize = 320): SandFigureData {
  const count = texSize * texSize;
  const homeData = new Float32Array(count * 4);
  const normalData = new Float32Array(count * 4);
  const metaData = new Float32Array(count * 4);
  const rand = createRng(18470529);

  for (let i = 0; i < count; i++) {
    const i4 = i * 4;
    const r = rand();
    const seed = rand();

    let pt: SamplePt;
    let kind: number;

    if (r < 0.065) {
      // Sparse crumbling right-edge desert sand flecks (Pass 1 soft alpha)
      pt = sampleRightCrumble(rand);
      kind = 0.94 + rand() * 0.06;
    } else {
      const isRim = rand() < 0.095;
      // 85% dense solid core (Pass 0 depth-sorted overlapping matte grains)
      // 8.5% porous crumbling rim (Pass 1)
      kind = isRim ? 0.855 + rand() * 0.08 : rand() * 0.84;

      const part = rand();
      if (part < 0.32) {
        pt = sampleHead(rand, isRim);
      } else if (part < 0.38) {
        pt = sampleNeck(rand, isRim);
      } else {
        pt = sampleCloak(rand, isRim);
      }
    }

    // Subtle micro-facet jitter for tactile mineral sand texture
    const jAmp = kind < 0.85 ? 0.14 : 0.1;
    const [fnx, fny, fnz] = normalize3(
      pt.nx + (rand() - 0.5) * jAmp,
      pt.ny + (rand() - 0.5) * jAmp,
      pt.nz + (rand() - 0.5) * jAmp
    );

    homeData[i4 + 0] = pt.x;
    homeData[i4 + 1] = pt.y;
    homeData[i4 + 2] = pt.z + (pt.isDarkFleck > 0.5 && kind < 0.85 ? 0.014 : 0);
    homeData[i4 + 3] = kind;

    normalData[i4 + 0] = fnx;
    normalData[i4 + 1] = fny;
    normalData[i4 + 2] = fnz;
    normalData[i4 + 3] = seed;

    // Fine organic grain scale: solid overlapping core grains + smaller crumbling edge flecks
    const grainScale =
      kind > 0.93
        ? 0.42 + rand() * 0.48
        : kind > 0.85
          ? 0.5 + rand() * 0.45
          : 0.82 + Math.pow(rand(), 1.4) * 0.56;

    const colorTemp = rand();

    metaData[i4 + 0] = pt.ao;
    metaData[i4 + 1] = pt.isDarkFleck;
    metaData[i4 + 2] = grainScale;
    metaData[i4 + 3] = colorTemp;
  }

  return { texSize, count, homeData, normalData, metaData };
}
