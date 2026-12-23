/**
 * Architectural 3D sand-particle target generators for:
 *  - Astrolabe Symbol (Cinematic Loading animation -> morphs into Hero Bust!)
 *  - 01 / 03: The Pyramids of Giza (3 stepped masonry pyramids with crumbling floating base)
 *  - 02 / 03: Persepolis (Gate of All Nations portal, twin Lamassu winged bulls, Faravahar, 4 Apadana columns)
 *  - 03 / 03: The Colosseum (Elliptical broken travertine outer wall with true arched arcades & inner cavea)
 *
 * All targets share the exact same 320 x 320 (102,400 particles) RGBA Float32 layout
 * as buildSandFigureData.ts so a single GPGPU engine morphs fluidly between every shape!
 */

import type { SandFigureData } from "./buildSandFigureData";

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

function rotateY(x: number, y: number, z: number, a: number): [number, number, number] {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [x * c + z * s, y, -x * s + z * c];
}

function rotateX(x: number, y: number, z: number, a: number): [number, number, number] {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [x, y * c - z * s, y * s + z * c];
}

interface Pt {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  ao: number;
  isDarkFleck: number;
  kind: number;
  grainScale: number;
}

function packDataset(texSize: number, seed: number, sampler: (rand: () => number, i: number, count: number) => Pt): SandFigureData {
  const count = texSize * texSize;
  const homeData = new Float32Array(count * 4);
  const normalData = new Float32Array(count * 4);
  const metaData = new Float32Array(count * 4);
  const rand = createRng(seed);

  for (let i = 0; i < count; i++) {
    const i4 = i * 4;
    const pt = sampler(rand, i, count);
    const grainSeed = rand();
    const colorTemp = rand();

    const jAmp = pt.kind < 0.85 ? 0.16 : 0.1;
    const [fnx, fny, fnz] = normalize3(
      pt.nx + (rand() - 0.5) * jAmp,
      pt.ny + (rand() - 0.5) * jAmp,
      pt.nz + (rand() - 0.5) * jAmp
    );

    homeData[i4 + 0] = pt.x;
    homeData[i4 + 1] = pt.y;
    homeData[i4 + 2] = pt.z;
    homeData[i4 + 3] = pt.kind;

    normalData[i4 + 0] = fnx;
    normalData[i4 + 1] = fny;
    normalData[i4 + 2] = fnz;
    normalData[i4 + 3] = grainSeed;

    metaData[i4 + 0] = pt.ao;
    metaData[i4 + 1] = pt.isDarkFleck;
    metaData[i4 + 2] = pt.grainScale;
    metaData[i4 + 3] = colorTemp;
  }

  return { texSize, count, homeData, normalData, metaData };
}

/* ========================================================================== */
/* LOADING SYMBOL — Ancient Astronomical Concentric Bronze-Sand Astrolabe     */
/* ========================================================================== */
export function buildAstrolabeData(texSize = 320): SandFigureData {
  return packDataset(texSize, 40192831, (rand) => {
    const band = rand();
    let x = 0;
    let y = 0;
    let z = 0;
    let nx = 0;
    let ny = 0;
    let nz = 1;
    let ao = 0.92;
    let kind = rand() * 0.82;
    let grainScale = 0.72 + rand() * 0.45;
    let isDarkFleck = rand() < 0.07 ? 1 : 0;

    if (band < 0.34) {
      // Outer segmented astronomical ring (4 monumental arcs matching Section 06 Gateway!)
      const seg = Math.floor(rand() * 4);
      const segStart = seg * (Math.PI * 0.5) + 0.14;
      const segAngle = segStart + rand() * (Math.PI * 0.5 - 0.28);
      const rad = 0.92 + rand() * 0.18;
      x = Math.cos(segAngle) * rad;
      y = Math.sin(segAngle) * rad;
      z = (rand() - 0.5) * 0.08;
      const rim = (rad - 0.92) / 0.18;
      [nx, ny, nz] = normalize3(Math.cos(segAngle) * (rim - 0.5) * 1.4, Math.sin(segAngle) * (rim - 0.5) * 1.4, 0.9);
      ao = 0.78 + 0.24 * Math.sin(rim * Math.PI);
    } else if (band < 0.58) {
      // Middle Persian engraved compass ring + 8 rosettes
      if (rand() < 0.35) {
        const idx = Math.floor(rand() * 8);
        const a0 = idx * (Math.PI / 4);
        const cx = Math.cos(a0) * 0.66;
        const cy = Math.sin(a0) * 0.66;
        const pa = rand() * Math.PI * 2;
        const pr = (0.045 + 0.025 * Math.abs(Math.cos(pa * 6))) * Math.sqrt(rand());
        x = cx + Math.cos(pa) * pr;
        y = cy + Math.sin(pa) * pr;
        z = 0.04 + (rand() - 0.5) * 0.04;
        [nx, ny, nz] = normalize3(Math.cos(pa) * 0.5, Math.sin(pa) * 0.5, 0.92);
        ao = 1.02;
      } else {
        const a = rand() * Math.PI * 2;
        const rad = 0.62 + rand() * 0.085;
        x = Math.cos(a) * rad;
        y = Math.sin(a) * rad;
        z = (rand() - 0.5) * 0.06;
        [nx, ny, nz] = normalize3(Math.cos(a) * 0.35, Math.sin(a) * 0.35, 0.92);
        ao = 0.88;
      }
    } else if (band < 0.78) {
      // Inner astronomical meridian arcs & 4 cardinal sun-spokes
      if (rand() < 0.45) {
        const spoke = Math.floor(rand() * 8);
        const a = spoke * (Math.PI / 4);
        const t = 0.24 + rand() * 0.68;
        const w = (rand() - 0.5) * 0.024;
        x = Math.cos(a) * t - Math.sin(a) * w;
        y = Math.sin(a) * t + Math.cos(a) * w;
        z = (rand() - 0.5) * 0.04;
        [nx, ny, nz] = normalize3(0.3, 0.3, 0.9);
      } else {
        const a = rand() * Math.PI * 2;
        const rad = 0.34 + rand() * 0.05;
        x = Math.cos(a) * rad;
        y = Math.sin(a) * rad;
        z = (rand() - 0.5) * 0.05;
        [nx, ny, nz] = normalize3(Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0.94);
      }
      ao = 0.95;
    } else if (band < 0.89) {
      // Central solar eclipse / swirling core rosette
      const a = rand() * Math.PI * 2;
      const r = Math.pow(rand(), 0.75) * 0.22;
      const swirl = a + r * 4.5;
      x = Math.cos(swirl) * r;
      y = Math.sin(swirl) * r;
      z = 0.03 + (rand() - 0.5) * 0.06;
      [nx, ny, nz] = normalize3(Math.cos(a) * 0.4, Math.sin(a) * 0.4, 0.92);
      ao = 1.04;
    } else {
      // Ambient drifting golden sand halo
      const a = rand() * Math.PI * 2;
      const r = 0.3 + rand() * 1.45;
      x = Math.cos(a) * r;
      y = Math.sin(a) * r;
      z = (rand() - 0.5) * 0.5;
      [nx, ny, nz] = normalize3(0.6, 0.5, 0.6);
      kind = 0.94 + rand() * 0.06;
      grainScale = 0.42 + rand() * 0.44;
      isDarkFleck = rand() < 0.2 ? 1 : 0;
    }

    return { x, y, z, nx, ny, nz, ao, isDarkFleck, kind, grainScale };
  });
}

/* ========================================================================== */
/* MONUMENT 01 / 03 — THE PYRAMIDS OF GIZA (Three Stepped Sandstone Pyramids) */
/* ========================================================================== */
function sampleSinglePyramid(
  rand: () => number,
  cx: number,
  cy: number,
  cz: number,
  halfBase: number,
  height: number,
  rotY: number,
  isRim: boolean
): Pt {
  // Sample across the 4 sloped triangular faces (area-weighted: u = sqrt(rand) near base)
  const face = Math.floor(rand() * 4);
  const s = Math.sqrt(rand()); // 0 at apex -> 1 at base (uniform area on triangle!)
  const t = (rand() - 0.5) * 2.0; // -1..+1 along horizontal edge at height s

  // Quantize subtly into weathered stepped limestone block courses!
  const courses = 26;
  const stepS = Math.floor(s * courses) / courses;
  const withinCourse = s * courses - Math.floor(s * courses);
  // Subtle masonry block bump & mortar indentation
  const blockCol = Math.floor((t + 1) * 14 * Math.max(0.15, s));
  const mortar = withinCourse < 0.14 ? -0.012 : 0.008;
  const blockJitter = (((blockCol * 73 + Math.floor(s * courses) * 31) % 11) / 11 - 0.5) * 0.022;

  const r = (stepS * 0.72 + s * 0.28) * halfBase;
  const lxRaw = t * r;
  const lyRaw = (1.0 - s) * height;
  const lzRaw = r + mortar + blockJitter;

  let lx = 0;
  let ly = lyRaw;
  let lz = 0;
  let lnx = 0;
  let lny = halfBase / Math.hypot(halfBase, height);
  let lnz = height / Math.hypot(halfBase, height);

  if (face === 0) {
    lx = lxRaw; lz = lzRaw;
  } else if (face === 1) {
    lx = lzRaw; lz = -lxRaw;
    lnx = lnz; lnz = 0;
  } else if (face === 2) {
    lx = -lxRaw; lz = -lzRaw;
    lnz = -lnz;
  } else {
    lx = -lzRaw; lz = lxRaw;
    lnx = -lnz; lnz = 0;
  }

  // Crumbling sandstone erosion at bottom edges & porous floating underside
  const bottomErode = smoothstep(0.76, 1.0, s);
  const rimDisp = isRim
    ? 0.018 + Math.pow(rand(), 1.35) * (0.06 + bottomErode * 0.22)
    : (rand() - 0.5) * (0.018 + bottomErode * 0.045);

  lx += lnx * rimDisp;
  ly += lny * rimDisp - (isRim ? bottomErode * rand() * 0.12 : 0);
  lz += lnz * rimDisp;

  const [rx, ry, rz] = rotateY(lx, ly, lz, rotY);
  const [rnx, rny, rnz] = rotateY(lnx, lny, lnz, rotY);

  // Subtle ambient darkening in masonry grooves & near floating underside
  const ao = clamp(0.76 + (withinCourse < 0.16 ? -0.14 : 0.1) + (1 - bottomErode) * 0.14, 0.45, 1.04);

  return {
    x: cx + rx,
    y: cy + ry,
    z: cz + rz,
    nx: rnx,
    ny: rny,
    nz: rnz,
    ao,
    isDarkFleck: rand() < (withinCourse < 0.16 ? 0.18 : 0.06) ? 1 : 0,
    kind: isRim ? 0.86 + rand() * 0.08 : rand() * 0.83,
    grainScale: isRim ? 0.46 + rand() * 0.45 : 0.72 + Math.pow(rand(), 1.5) * 0.55,
  };
}

export function buildPyramidsData(texSize = 320): SandFigureData {
  return packDataset(texSize, 25601001, (rand) => {
    const r = rand();
    let pt: Pt;
    if (r < 0.075) {
      // Floating desert sand mist crumbling off bottom underside & sunlit right corner
      const a = rand() * Math.PI * 2;
      const rad = 0.25 + Math.pow(rand(), 0.78) * 1.45;
      const x = Math.cos(a) * rad * 1.15;
      const z = Math.sin(a) * rad * 0.85;
      const y = -0.34 - Math.pow(rand(), 1.35) * 0.34 + smoothstep(0.3, 1.4, x) * 0.35 * rand();
      const [nx, ny, nz] = normalize3(0.7, 0.5, 0.5);
      pt = {
        x, y, z, nx, ny, nz,
        ao: 0.9,
        isDarkFleck: rand() < 0.25 ? 1 : 0,
        kind: 0.94 + rand() * 0.06,
        grainScale: 0.38 + rand() * 0.44,
      };
    } else {
      const isRim = rand() < 0.11;
      const pick = rand();
      if (pick < 0.58) {
        // Great Pyramid front-center at iconic 3/4 diagonal angle
        pt = sampleSinglePyramid(rand, 0.02, -0.36, 0.18, 0.86, 1.18, 0.62, isRim);
      } else if (pick < 0.86) {
        // Second Pyramid rising behind-left
        pt = sampleSinglePyramid(rand, -0.78, -0.26, -0.45, 0.62, 0.86, 0.56, isRim);
      } else {
        // Third smaller Pyramid rising behind-right
        pt = sampleSinglePyramid(rand, 0.88, -0.18, -0.62, 0.36, 0.52, 0.68, isRim);
      }
    }

    // Gentle perspective tilt matching reference camera elevation
    const [tx, ty, tz] = rotateX(pt.x, pt.y + 0.02, pt.z, 0.15);
    const [tnx, tny, tnz] = rotateX(pt.nx, pt.ny, pt.nz, 0.15);
    return { ...pt, x: tx, y: ty, z: tz, nx: tnx, ny: tny, nz: tnz };
  });
}

/* ========================================================================== */
/* MONUMENT 02 / 03 — PERSEPOLIS (Gate of All Nations + Lamassu + Columns)    */
/* ========================================================================== */
function sampleBoxSurface(
  rand: () => number,
  cx: number, cy: number, cz: number,
  sx: number, sy: number, sz: number,
  isRim: boolean
): { x: number; y: number; z: number; nx: number; ny: number; nz: number } {
  const ax = sy * sz;
  const ay = sx * sz;
  const az = sx * sy;
  const total = ax + ay + az;
  const pick = rand() * total;
  const sign = rand() < 0.5 ? -1 : 1;
  let x = (rand() - 0.5) * sx;
  let y = (rand() - 0.5) * sy;
  let z = (rand() - 0.5) * sz;
  let nx = 0, ny = 0, nz = 0;

  if (pick < ax) {
    x = sign * sx * 0.5; nx = sign;
  } else if (pick < ax + ay) {
    y = sign * sy * 0.5; ny = sign;
  } else {
    z = sign * sz * 0.5; nz = sign;
  }
  const j = isRim ? 0.015 + rand() * 0.06 : (rand() - 0.5) * 0.014;
  return { x: cx + x + nx * j, y: cy + y + ny * j, z: cz + z + nz * j, nx, ny, nz };
}

function sampleCylinder(
  rand: () => number,
  cx: number, yBot: number, cz: number,
  rad: number, height: number,
  fluted: boolean,
  isRim: boolean
): { x: number; y: number; z: number; nx: number; ny: number; nz: number } {
  const a = rand() * Math.PI * 2;
  const t = rand();
  const flute = fluted ? Math.sin(a * 16) * 0.009 : 0;
  const r = rad + flute + (isRim ? rand() * 0.035 : (rand() - 0.5) * 0.008);
  const x = cx + Math.cos(a) * r;
  const y = yBot + t * height;
  const z = cz + Math.sin(a) * r;
  return { x, y, z, nx: Math.cos(a), ny: 0.08, nz: Math.sin(a) };
}

function sampleLamassu(rand: () => number, cx: number, cy: number, cz: number, isRim: boolean): Pt {
  const part = rand();
  let s: { x: number; y: number; z: number; nx: number; ny: number; nz: number };
  let ao = 0.9;

  if (part < 0.2) {
    // Stepped stone plinth underneath guardian bull
    s = sampleBoxSurface(rand, cx, cy + 0.07, cz, 0.34, 0.14, 0.58, isRim);
    ao = 0.78;
  } else if (part < 0.48) {
    // Muscular bull body + legs
    if (rand() < 0.55) {
      s = sampleBoxSurface(rand, cx, cy + 0.36, cz - 0.02, 0.25, 0.26, 0.44, isRim);
    } else {
      const leg = Math.floor(rand() * 4);
      const lx = cx + (leg % 2 === 0 ? -0.08 : 0.08);
      const lz = cz + (leg < 2 ? 0.14 : -0.16);
      s = sampleCylinder(rand, lx, cy + 0.12, lz, 0.048, 0.24, false, isRim);
    }
    ao = 0.86;
  } else if (part < 0.76) {
    // Sweeping arched feathered wings rising diagonally backward!
    const u = rand(); // 0 root -> 1 wing tip
    const v = rand(); // 0 bottom edge -> 1 upper feather curve
    const side = rand() < 0.5 ? -1 : 1;
    const wx = cx + side * (0.125 + v * 0.028);
    const wz = cz + 0.05 - u * 0.42;
    const wy = cy + 0.40 + Math.pow(u, 1.35) * 0.42 + v * 0.14 * (1 - u * 0.35);
    const feather = Math.sin(u * 26.0) * 0.008;
    s = {
      x: wx + side * feather,
      y: wy,
      z: wz,
      nx: side * 0.85,
      ny: 0.45,
      nz: 0.25,
    };
    ao = 0.96;
  } else {
    // Crowned bearded royal human head facing forward (+Z)
    const a = rand() * Math.PI * 2;
    const p = rand();
    const isCrown = p > 0.62;
    const r = isCrown ? 0.095 : 0.085;
    const y = cy + (isCrown ? 0.66 + (p - 0.62) * 0.34 : 0.48 + p * 0.28);
    s = {
      x: cx + Math.cos(a) * r,
      y,
      z: cz + 0.17 + Math.sin(a) * r,
      nx: Math.cos(a),
      ny: isCrown ? 0.35 : 0.15,
      nz: Math.sin(a),
    };
    ao = 1.02;
  }

  return {
    ...s,
    ao,
    isDarkFleck: rand() < 0.08 ? 1 : 0,
    kind: isRim ? 0.86 + rand() * 0.08 : rand() * 0.83,
    grainScale: isRim ? 0.44 + rand() * 0.4 : 0.68 + rand() * 0.46,
  };
}

export function buildPersepolisData(texSize = 320): SandFigureData {
  return packDataset(texSize, 51802002, (rand) => {
    const r = rand();
    let pt: Pt;

    if (r < 0.075) {
      // Drifting porous sand base & right-side wind stream
      const x = -1.25 + rand() * 2.55;
      const z = -0.85 + rand() * 1.75;
      const y = -0.44 - Math.pow(rand(), 1.3) * 0.34 + smoothstep(0.4, 1.3, x) * 0.42 * rand();
      const [nx, ny, nz] = normalize3(0.7, 0.5, 0.5);
      pt = {
        x, y, z, nx, ny, nz,
        ao: 0.88,
        isDarkFleck: rand() < 0.24 ? 1 : 0,
        kind: 0.94 + rand() * 0.06,
        grainScale: 0.38 + rand() * 0.42,
      };
    } else {
      const isRim = rand() < 0.1;
      const p = rand();
      if (p < 0.19) {
        // Stepped stone terrace platform beneath portal & colonnade
        const tier = rand() < 0.55 ? 0 : 1;
        const s = sampleBoxSurface(
          rand,
          -0.06,
          tier === 0 ? -0.42 : -0.32,
          -0.06,
          tier === 0 ? 2.1 : 1.78,
          0.11,
          tier === 0 ? 1.28 : 1.02,
          isRim
        );
        pt = { ...s, ao: 0.74, isDarkFleck: rand() < 0.1 ? 1 : 0, kind: isRim ? 0.86 + rand() * 0.08 : rand() * 0.83, grainScale: 0.72 + rand() * 0.44 };
      } else if (p < 0.47) {
        // Monumental Gate of All Nations portal piers + thick lintel + Faravahar winged relief
        const sub = rand();
        let s: { x: number; y: number; z: number; nx: number; ny: number; nz: number };
        if (sub < 0.34) {
          // Left portal jamb
          s = sampleBoxSurface(rand, -0.14, 0.26, 0.05, 0.28, 1.16, 0.36, isRim);
        } else if (sub < 0.68) {
          // Right portal jamb
          s = sampleBoxSurface(rand, 0.68, 0.26, 0.05, 0.28, 1.16, 0.36, isRim);
        } else if (sub < 0.91) {
          // Heavy carved upper entablature lintel
          s = sampleBoxSurface(rand, 0.27, 0.76, 0.05, 1.14, 0.34, 0.4, isRim);
        } else {
          // Winged Faravahar emblem relief across front of lintel!
          const u = (rand() - 0.5) * 2.0;
          const wingH = 0.095 * (1 - Math.abs(u) * 0.45);
          s = {
            x: 0.27 + u * 0.36,
            y: 0.76 + (rand() - 0.5) * wingH - Math.abs(u) * 0.02,
            z: 0.275,
            nx: u * 0.2,
            ny: 0.35,
            nz: 0.92,
          };
        }
        pt = { ...s, ao: 0.92, isDarkFleck: rand() < 0.09 ? 1 : 0, kind: isRim ? 0.86 + rand() * 0.08 : rand() * 0.83, grainScale: 0.68 + rand() * 0.45 };
      } else if (p < 0.75) {
        // Twin colossal Lamassu winged bull guardians flanking doorway
        const side = rand() < 0.54 ? -0.14 : 0.68;
        pt = sampleLamassu(rand, side, -0.28, 0.26, isRim);
      } else {
        // Four tall fluted Apadana columns with double-bull capitals on left terrace
        const cols = [
          { x: -0.56, z: -0.16, h: 1.08, r: 0.068 },
          { x: -0.84, z: -0.28, h: 0.96, r: 0.062 },
          { x: -1.10, z: -0.12, h: 0.78, r: 0.052 },
          { x: -0.74, z: -0.54, h: 0.72, r: 0.050 },
        ];
        const col = cols[Math.floor(rand() * cols.length)];
        let s: { x: number; y: number; z: number; nx: number; ny: number; nz: number };
        if (rand() < 0.8) {
          s = sampleCylinder(rand, col.x, -0.28, col.z, col.r, col.h, true, isRim);
        } else {
          // Double-bull capital crown
          s = sampleBoxSurface(rand, col.x, -0.28 + col.h + 0.07, col.z, col.r * 3.8, 0.14, col.r * 2.4, isRim);
        }
        pt = { ...s, ao: 0.94, isDarkFleck: rand() < 0.07 ? 1 : 0, kind: isRim ? 0.86 + rand() * 0.08 : rand() * 0.83, grainScale: 0.62 + rand() * 0.44 };
      }
    }

    // Rotate 3/4 view matching reference image (portal facing right-front, columns left)
    const [rx, ry, rz] = rotateY(pt.x, pt.y - 0.06, pt.z, -0.44);
    const [rnx, rny, rnz] = rotateY(pt.nx, pt.ny, pt.nz, -0.44);
    const [tx, ty, tz] = rotateX(rx, ry, rz, 0.12);
    const [tnx, tny, tnz] = rotateX(rnx, rny, rnz, 0.12);
    return { ...pt, x: tx, y: ty, z: tz, nx: tnx, ny: tny, nz: tnz };
  });
}

/* ========================================================================== */
/* MONUMENT 03 / 03 — THE COLOSSEUM (Arched Broken Outer Wall + Inner Cavea)  */
/* ========================================================================== */
export function buildColosseumData(texSize = 320): SandFigureData {
  return packDataset(texSize, 80030003, (rand) => {
    const r = rand();
    let pt: Pt;

    if (r < 0.075) {
      // Crumbling desert dust drifting off base & right arched façade
      const a = rand() * Math.PI * 2;
      const rad = 0.72 + rand() * 0.65;
      const x = Math.cos(a) * rad * 1.18;
      const z = Math.sin(a) * rad * 0.92;
      const y = -0.34 - Math.pow(rand(), 1.3) * 0.28 + smoothstep(0.45, 1.35, x) * 0.55 * rand();
      const [nx, ny, nz] = normalize3(0.7, 0.5, 0.5);
      pt = {
        x, y, z, nx, ny, nz,
        ao: 0.9,
        isDarkFleck: rand() < 0.25 ? 1 : 0,
        kind: 0.94 + rand() * 0.06,
        grainScale: 0.38 + rand() * 0.42,
      };
    } else {
      const isRim = rand() < 0.1;
      const rxOuter = 1.04;
      const rzOuter = 0.86;
      const isInner = rand() < 0.34;

      if (isInner) {
        // Stepped elliptical interior seating bowl (cavea) + arena floor
        const a = rand() * Math.PI * 2;
        const ringT = rand(); // 0 inner arena wall -> 1 upper rim
        const steps = 7;
        const stepT = Math.floor(ringT * steps) / steps;
        const radScale = 0.42 + (stepT * 0.7 + ringT * 0.3) * 0.52;
        const x = Math.cos(a) * rxOuter * radScale;
        const z = Math.sin(a) * rzOuter * radScale;
        const y = -0.26 + stepT * 0.56 + (rand() - 0.5) * 0.02;
        const [nx, ny, nz] = normalize3(-Math.cos(a) * 0.6, 0.72, -Math.sin(a) * 0.6);
        pt = {
          x, y, z, nx, ny, nz,
          ao: 0.66 + stepT * 0.3,
          isDarkFleck: rand() < 0.12 ? 1 : 0,
          kind: isRim ? 0.86 + rand() * 0.08 : rand() * 0.83,
          grainScale: 0.64 + rand() * 0.42,
        };
      } else {
        // Iconic outer travertine façade with authentic broken 4th story & true OPEN ARCHES!
        let a = 0;
        let yNorm = 0;
        let accepted = false;
        let maxHeight = 1.0;
        let tierIndex = 0;

        // Rejection-sample cleanly around open arched windows & broken roofline
        for (let attempt = 0; attempt < 10; attempt++) {
          a = rand() * Math.PI * 2;
          // Broken iconic silhouette: full 4 stories on back-left (a around 2.1..4.7),
          // jagged step down to 3 stories on front-right!
          const highArc = smoothstep(1.65, 2.05, a) * (1 - smoothstep(4.55, 4.95, a));
          const jagged = Math.sin(a * 19.0) * 0.035;
          maxHeight = 0.68 + highArc * 0.32 + jagged;
          yNorm = rand() * maxHeight;

          // 32 travertine arcade bays around the ellipse
          const bays = 32;
          const bayPos = (a / (Math.PI * 2)) * bays;
          const bayFrac = bayPos - Math.floor(bayPos); // 0..1 within one arch bay

          // 4 horizontal stories (0..0.24, 0.24..0.48, 0.48..0.72, 0.72..1.0)
          tierIndex = Math.min(3, Math.floor(yNorm / 0.245));
          const tierFrac = (yNorm - tierIndex * 0.245) / 0.245;

          // True open semicircular arches in tiers 0, 1, 2 + rectangular attic windows in tier 3
          let inOpening = false;
          if (tierIndex < 3) {
            const dx = (bayFrac - 0.5) / 0.28;
            if (Math.abs(dx) < 1.0) {
              if (tierFrac > 0.12 && tierFrac < 0.52) {
                inOpening = true;
              } else if (tierFrac >= 0.52 && tierFrac < 0.78) {
                const dy = (tierFrac - 0.52) / 0.26;
                if (dx * dx + dy * dy < 1.0) inOpening = true;
              }
            }
          } else {
            // 4th story attic square windows every other bay
            if (Math.floor(bayPos) % 2 === 0 && Math.abs(bayFrac - 0.5) < 0.17 && tierFrac > 0.28 && tierFrac < 0.62) {
              inOpening = true;
            }
          }

          if (!inOpening) {
            accepted = true;
            break;
          }
        }

        // Wall thickness (outer façade + deep travertine arch depth)
        const thick = (rand() - 0.5) * 0.11;
        const rimPush = isRim ? rand() * 0.08 : 0;
        const x = Math.cos(a) * (rxOuter + thick + rimPush);
        const z = Math.sin(a) * (rzOuter + thick + rimPush);
        const y = -0.34 + yNorm * 1.12;

        // Horizontal cornice bands jutting slightly between stories
        const tierFrac = (yNorm - tierIndex * 0.245) / 0.245;
        const isCornice = tierFrac > 0.84 || tierFrac < 0.08;
        const corniceBoost = isCornice ? 0.025 : 0;

        const [nx, ny, nz] = normalize3(
          Math.cos(a),
          isCornice ? 0.42 : 0.1,
          Math.sin(a)
        );
        pt = {
          x: x + Math.cos(a) * corniceBoost,
          y,
          z: z + Math.sin(a) * corniceBoost,
          nx, ny, nz,
          ao: accepted ? (isCornice ? 1.02 : 0.86) : 0.6,
          isDarkFleck: rand() < 0.09 ? 1 : 0,
          kind: isRim ? 0.86 + rand() * 0.08 : rand() * 0.83,
          grainScale: isRim ? 0.45 + rand() * 0.42 : 0.68 + rand() * 0.44,
        };
      }
    }

    // Iconic elevated 3/4 view matching reference image (tilted forward to reveal inner bowl!)
    const [rx, ry, rz] = rotateY(pt.x, pt.y - 0.04, pt.z, 0.52);
    const [rnx, rny, rnz] = rotateY(pt.nx, pt.ny, pt.nz, 0.52);
    const [tx, ty, tz] = rotateX(rx, ry, rz, 0.34);
    const [tnx, tny, tnz] = rotateX(rnx, rny, rnz, 0.34);
    return { ...pt, x: tx, y: ty, z: tz, nx: tnx, ny: tny, nz: tnz };
  });
}
