"use client";

import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import type { ExperienceStage } from "./LostEmpiresWebGL";

interface SandRevealBackgroundProps {
  stage: ExperienceStage;
  disabled?: boolean;
  crystalHovered?: boolean;
}

interface CollageTile {
  src: string;
  /** Normalized destination box inside the 16:9 reveal atlas [0..1] */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Soft edge feather in px on the 2048x1152 atlas */
  feather?: number;
  /** Subtle per-tile color grading to harmonize with museum atmosphere */
  filter?: string;
}

const EGYPT_TILES: CollageTile[] = [
  // Full-bleed warm atmospheric base connecting tiles seamlessly across entire area
  {
    src: "/assets/painting-pyramids.png",
    x: 0.0,
    y: 0.0,
    w: 1.0,
    h: 1.0,
    feather: 0,
    filter: "brightness(0.68) contrast(0.95) saturate(0.76) sepia(0.22)",
  },
  // Left-mid hero excavation: weathered Great Sphinx of Giza
  {
    src: "/assets/world-egypt-sphinx.png",
    x: 0.01,
    y: 0.16,
    w: 0.44,
    h: 0.56,
    feather: 85,
    filter: "brightness(0.96) contrast(1.02) saturate(0.86) sepia(0.12)",
  },
  // Bottom-left archaeological detail: ancient painted limestone hieroglyphs & profile
  {
    src: "/assets/reveal-egypt-hieroglyphs.png",
    x: 0.04,
    y: 0.66,
    w: 0.30,
    h: 0.33,
    feather: 68,
    filter: "brightness(0.88) contrast(1.0) saturate(0.82) sepia(0.16)",
  },
  // Right-mid ancient reconstruction: Giza & tranquil Nile feluccas in golden light
  {
    src: "/assets/painting-nile.jpg",
    x: 0.56,
    y: 0.24,
    w: 0.43,
    h: 0.52,
    feather: 85,
    filter: "brightness(0.94) contrast(0.98) saturate(0.84) sepia(0.14)",
  },
  // Upper-right & lower-right ancient desert horizon & pyramids vista
  {
    src: "/assets/painting-pyramids.png",
    x: 0.52,
    y: 0.0,
    w: 0.48,
    h: 0.42,
    feather: 90,
    filter: "brightness(0.84) contrast(0.96) saturate(0.80) sepia(0.16)",
  },
];

const PERSIA_TILES: CollageTile[] = [
  // Full-bleed atmospheric Persepolis foundation across entire canvas
  {
    src: "/assets/world-persia-gate.png",
    x: 0.0,
    y: 0.0,
    w: 1.0,
    h: 1.0,
    feather: 0,
    filter: "brightness(0.62) contrast(0.96) saturate(0.74) sepia(0.24)",
  },
  // Left-mid archaeological relief: carved Persepolis Immortal guards in profile
  {
    src: "/assets/reveal-persia-relief.png",
    x: 0.02,
    y: 0.18,
    w: 0.37,
    h: 0.44,
    feather: 78,
    filter: "brightness(0.92) contrast(1.04) saturate(0.78) sepia(0.18)",
  },
  // Bottom-left present-day view: standing Persepolis columns & Zagros mountains
  {
    src: "/assets/reveal-persia-ruins.png",
    x: 0.04,
    y: 0.62,
    w: 0.34,
    h: 0.35,
    feather: 72,
    filter: "brightness(0.90) contrast(1.0) saturate(0.80) sepia(0.16)",
  },
  // Right-mid grand ancient reconstruction: sunlit Apadana Palace & royal colonnade
  {
    src: "/assets/world-persia-apadana.png",
    x: 0.54,
    y: 0.14,
    w: 0.45,
    h: 0.68,
    feather: 88,
    filter: "brightness(0.94) contrast(1.02) saturate(0.84) sepia(0.14)",
  },
  // Upper-center-left ancient citadel vista connecting top edges organically
  {
    src: "/assets/painting-center.jpg",
    x: 0.24,
    y: 0.0,
    w: 0.52,
    h: 0.36,
    feather: 90,
    filter: "brightness(0.78) contrast(0.96) saturate(0.76) sepia(0.20)",
  },
];

/* -------------------------------------------------------------------------- */
/* GLSL Ping-Pong Organic Wind-Eroded Reveal Mask Simulation                  */
/* -------------------------------------------------------------------------- */
const FULLSCREEN_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const GLSL_FBM = /* glsl */ `
float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.53);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.8, -0.6, 0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    v += a * vnoise(p);
    p = rot * p * 2.05;
    a *= 0.5;
  }
  return v;
}
`;

/**
 * Updates the organic reveal field R (r = reveal amount 0..1, g = fresh rim disturbance 0..1,
 * b/a = stored flow direction).
 * - Irregular noise-warped brush elongated along cursor velocity (never a sterile circle!)
 * - Smooth self-healing inward sand flow that fully recovers revealed areas within ~1.6-2.0s!
 */
const MASK_SIM_FRAG = /* glsl */ `
precision highp float;

uniform sampler2D uPrevMask;
uniform vec2 uCursorUv;
uniform vec2 uCursorVel;
uniform float uCursorSpeed;
uniform float uBrushActive;
uniform float uAspect;
uniform float uTime;
uniform float uDt;
uniform float uReset;

varying vec2 vUv;

${GLSL_FBM}

void main() {
  if (uReset > 0.5) {
    gl_FragColor = vec4(0.0, 0.0, 0.5, 0.5);
    return;
  }

  // Slight organic inward advection & multi-tap diffusion so sand naturally flows inward
  // as it re-covers revealed regions!
  vec2 texel = vec2(1.0 / 512.0, 1.0 / 288.0);
  float nAngle = fbm(vUv * 6.5 + vec2(uTime * 0.18, -uTime * 0.14)) * 6.28318;
  vec2 curlDrift = vec2(cos(nAngle), sin(nAngle)) * texel * 1.15;

  // Sample slightly blurred neighborhood for silky, organic edge closure
  vec4 cCenter = texture2D(uPrevMask, clamp(vUv + curlDrift, 0.0, 1.0));
  float nL = texture2D(uPrevMask, clamp(vUv + vec2(-texel.x * 2.2, 0.0), 0.0, 1.0)).r;
  float nR = texture2D(uPrevMask, clamp(vUv + vec2( texel.x * 2.2, 0.0), 0.0, 1.0)).r;
  float nD = texture2D(uPrevMask, clamp(vUv + vec2(0.0, -texel.y * 2.2), 0.0, 1.0)).r;
  float nU = texture2D(uPrevMask, clamp(vUv + vec2(0.0,  texel.y * 2.2), 0.0, 1.0)).r;

  // Inward erosion bias: minimum of neighbors slightly weighted pulls outer edges inward smoothly!
  float neighborMin = min(min(nL, nR), min(nD, nU));
  float neighborAvg = (nL + nR + nD + nU) * 0.25;
  float prevReveal = mix(cCenter.r, mix(neighborAvg, neighborMin, 0.42), clamp(uDt * 6.5, 0.0, 0.35));

  // Irregular noise-modulated re-cover rate -> complete organic refill in ~1.6 - 2.0 seconds!
  float closeNoise = fbm(vUv * 10.5 - vec2(uTime * 0.28, uTime * 0.18));
  float decayPerSec = 0.46 + closeNoise * 0.36; // ~1.5 - 2.1s full smooth return
  float reveal = max(0.0, prevReveal - decayPerSec * uDt);
  float rimEnergy = max(0.0, cCenter.g - uDt * 0.85);
  vec2 flow = cCenter.ba;

  // Brush excavation along cursor path (irregular wind-swept footprint, NEVER a rigid circle!)
  if (uBrushActive > 0.01) {
    vec2 diff = vUv - uCursorUv;
    vec2 aspectDiff = vec2(diff.x * uAspect, diff.y);

    // Elongate organically along cursor travel direction
    vec2 velDir = uCursorSpeed > 0.004 ? normalize(vec2(uCursorVel.x * uAspect, uCursorVel.y)) : vec2(1.0, 0.0);
    vec2 velPerp = vec2(-velDir.y, velDir.x);
    float along = dot(aspectDiff, velDir);
    float across = dot(aspectDiff, velPerp);
    float stretch = 1.0 + min(uCursorSpeed * 1.4, 0.48);
    vec2 stretched = vec2(along / stretch, across);

    // Multi-octave organic FBM edge distortion so opening looks brushed in real desert sand
    float edgeWarp = (fbm(vUv * 9.5 + vec2(uTime * 0.45, -uTime * 0.32)) - 0.5) * 0.11;
    float fineWarp = (vnoise(vUv * 28.0 + vec2(-uTime * 0.7, uTime * 0.5)) - 0.5) * 0.04;
    float dist = length(stretched) + edgeWarp + fineWarp;

    float radius = 0.135 + min(uCursorSpeed * 0.09, 0.055);
    float brush = (1.0 - smoothstep(radius * 0.24, radius, dist)) * uBrushActive;
    float outerCrest = (1.0 - smoothstep(radius * 0.58, radius * 1.28, dist)) * uBrushActive;

    reveal = max(reveal, clamp(reveal + brush * (0.48 + uDt * 18.0), 0.0, 1.0));
    rimEnergy = max(rimEnergy, outerCrest * 0.92);
    if (outerCrest > 0.05) {
      vec2 encVel = clamp(velDir * 0.5 + 0.5, 0.0, 1.0);
      flow = mix(flow, encVel, outerCrest * 0.5);
    }
  }

  gl_FragColor = vec4(reveal, rimEnergy, flow.x, flow.y);
}
`;

/**
 * Composites the buried historical collage strictly inside the organic granular reveal mask,
 * adding windswept piled sand crests & feathery mineral grain transitions along the edges!
 * Where reveal = 0, output alpha = 0 (100% transparent so existing section backgrounds remain untouched).
 */
const REVEAL_COMP_FRAG = /* glsl */ `
precision highp float;

uniform sampler2D uCollageTex;
uniform sampler2D uMaskTex;
uniform float uTime;
uniform float uSectionOpacity;
uniform vec3 uSandBaseCol;
uniform vec3 uSandHighlightCol;

varying vec2 vUv;

${GLSL_FBM}

void main() {
  if (uSectionOpacity < 0.005) discard;

  vec4 maskData = texture2D(uMaskTex, vUv);
  float rawReveal = maskData.r;
  float rimEnergy = maskData.g;
  vec2 flowDir = (maskData.ba - 0.5) * 2.0;

  if (rawReveal < 0.004 && rimEnergy < 0.01) discard;

  // Fine granular desert-sand feathering along the brushed reveal perimeter
  float macroNoise = fbm(vUv * 12.0 + flowDir * 0.18 + vec2(uTime * 0.09, -uTime * 0.06));
  float fineGrain = vnoise(vUv * 155.0 + vec2(uTime * 0.4, -uTime * 0.25));
  float streakNoise = fbm(vec2(vUv.x * 22.0 - vUv.y * 8.0, vUv.y * 14.0 + uTime * 0.12));

  // Organic wind-feathered reveal alpha: sharp enough to admire the architecture, feathery & sandy at edges!
  float feathered = rawReveal + (macroNoise - 0.48) * 0.26 + (fineGrain - 0.5) * 0.14;
  float imgAlpha = smoothstep(0.16, 0.72, feathered);

  // Subtle piled sunlit sand crest curling right around the excavated rim (matching reference images!)
  float rimBand = smoothstep(0.06, 0.42, feathered) * (1.0 - smoothstep(0.42, 0.84, feathered));
  float crestDensity = rimBand * (0.45 + 0.55 * streakNoise) * (0.65 + 0.35 * fineGrain);
  float outerHaze = smoothstep(0.04, 0.55, rimEnergy) * (1.0 - imgAlpha) * (0.24 + 0.4 * fineGrain);

  // Sample buried historical collage with slight warm atmospheric cohesion
  vec3 imgCol = texture2D(uCollageTex, vUv).rgb;
  // Gentle darkening near very outer viewport corners so it blends seamlessly with museum vignette
  float cornerDist = length((vUv - 0.5) * vec2(1.15, 1.0));
  imgCol *= mix(1.0, 0.76, smoothstep(0.45, 0.92, cornerDist));

  // Warm upper-right sunlight catching the brushed sand ridge
  float sunCatch = smoothstep(-0.2, 0.9, vUv.x * 0.65 + vUv.y * 0.55);
  vec3 sandRidgeCol = mix(uSandBaseCol, uSandHighlightCol, sunCatch * 0.75 + fineGrain * 0.32);

  // Combine revealed historical artwork + brushed sunlit sand ridge + subtle granular veil
  float sandCover = clamp(crestDensity * 0.92 + outerHaze * 0.58, 0.0, 1.0);
  vec3 finalCol = mix(imgCol, sandRidgeCol, clamp(sandCover * (1.0 - imgAlpha * 0.55), 0.0, 0.92));
  // Subtle sandy warmth glaze right at the rim
  finalCol += uSandHighlightCol * crestDensity * 0.18;

  float totalAlpha = clamp(max(imgAlpha * 0.96, sandCover * 0.88), 0.0, 1.0) * uSectionOpacity;
  if (totalAlpha < 0.008) discard;

  gl_FragColor = vec4(finalCol, totalAlpha);
}
`;

/* -------------------------------------------------------------------------- */
/* Real-Time Swirling Displaced Background Sand Grains (20,000+ Particles)    */
/* -------------------------------------------------------------------------- */
const BG_SAND_VERT = /* glsl */ `
attribute float aSeed;
attribute float aSize;
attribute float aEnergy;

uniform float uPixelRatio;
uniform float uSectionOpacity;
uniform vec3 uBaseCol;
uniform vec3 uLightCol;

varying float vAlpha;
varying vec3 vColor;
varying float vSeed;

void main() {
  vSeed = aSeed;
  // Particles ONLY become visibly displaced & luminous when swept by cursor (hidden/blended at rest!)
  float active = smoothstep(0.03, 0.68, aEnergy);
  if (active < 0.01 || uSectionOpacity < 0.01) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    vAlpha = 0.0;
    return;
  }

  gl_Position = vec4(position.xy, 0.0, 1.0);

  // Mix warm sunlit golden sand grains with occasional dark mineral grains for realistic texture
  float isDark = step(0.84, fract(aSeed * 23.17));
  vec3 sandCol = mix(uBaseCol, uLightCol, clamp(aEnergy * 0.85 + fract(aSeed * 11.7) * 0.35, 0.0, 1.0));
  vColor = mix(sandCol, sandCol * 0.42, isDark);

  vAlpha = active * (0.42 + fract(aSeed * 7.3) * 0.48) * uSectionOpacity;
  gl_PointSize = clamp(aSize * (0.75 + active * 0.65) * uPixelRatio, 1.2, 5.4 * uPixelRatio);
}
`;

const BG_SAND_FRAG = /* glsl */ `
precision highp float;

varying float vAlpha;
varying vec3 vColor;
varying float vSeed;

void main() {
  if (vAlpha < 0.01) discard;
  vec2 uv = gl_PointCoord - 0.5;
  float a = vSeed * 6.28318;
  float ca = cos(a), sa = sin(a);
  vec2 ruv = vec2(uv.x * ca - uv.y * sa, uv.x * sa + uv.y * ca);
  ruv.x *= 0.82 + fract(vSeed * 17.3) * 0.36;
  float d = length(ruv);
  float mask = smoothstep(0.5, 0.14, d);
  if (mask < 0.02) discard;
  gl_FragColor = vec4(vColor, mask * vAlpha);
}
`;

/**
 * Builds a single high-resolution feathered historical collage canvas texture per world
 * so the WebGL reveal shader renders all 4-5 historical views in one ultra-fast lookup.
 */
function buildCollageTexture(tiles: CollageTile[]): Promise<THREE.CanvasTexture> {
  return new Promise((resolve) => {
    const W = 1920;
    const H = 1080;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#16100a";
    ctx.fillRect(0, 0, W, H);

    let pending = tiles.length;
    const loadedImgs: Array<HTMLImageElement | null> = new Array(tiles.length).fill(null);

    const finalize = () => {
      tiles.forEach((tile, idx) => {
        const img = loadedImgs[idx];
        if (!img) return;
        const dx = Math.round(tile.x * W);
        const dy = Math.round(tile.y * H);
        const dw = Math.round(tile.w * W);
        const dh = Math.round(tile.h * H);

        // Draw into temporary tile canvas with cover-fit & elliptical feathered edges
        const tc = document.createElement("canvas");
        tc.width = dw;
        tc.height = dh;
        const tctx = tc.getContext("2d")!;

        // Cover-fit source aspect into destination box
        const srcAspect = img.naturalWidth / Math.max(1, img.naturalHeight);
        const dstAspect = dw / Math.max(1, dh);
        let sx = 0, sy = 0, sw = img.naturalWidth, sh = img.naturalHeight;
        if (srcAspect > dstAspect) {
          sw = img.naturalHeight * dstAspect;
          sx = (img.naturalWidth - sw) * 0.5;
        } else {
          sh = img.naturalWidth / dstAspect;
          sy = (img.naturalHeight - sh) * 0.42;
        }

        if (tile.filter) {
          tctx.filter = tile.filter;
        }
        tctx.drawImage(img, sx, sy, sw, sh, 0, 0, dw, dh);
        tctx.filter = "none";

        if (tile.feather && tile.feather > 0) {
          tctx.globalCompositeOperation = "destination-in";
          const cx = dw * 0.5;
          const cy = dh * 0.5;
          tctx.save();
          tctx.translate(cx, cy);
          tctx.scale(1, dh / dw);
          const rad = dw * 0.5;
          const grad = tctx.createRadialGradient(0, 0, rad * 0.46, 0, 0, rad);
          grad.addColorStop(0, "rgba(0,0,0,1)");
          grad.addColorStop(0.72, "rgba(0,0,0,0.92)");
          grad.addColorStop(1, "rgba(0,0,0,0)");
          tctx.fillStyle = grad;
          tctx.beginPath();
          tctx.arc(0, 0, rad, 0, Math.PI * 2);
          tctx.fill();
          tctx.restore();
        }

        ctx.drawImage(tc, dx, dy);
      });

      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.needsUpdate = true;
      resolve(tex);
    };

    tiles.forEach((tile, idx) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        loadedImgs[idx] = img;
        pending--;
        if (pending === 0) finalize();
      };
      img.onerror = () => {
        pending--;
        if (pending === 0) finalize();
      };
      img.src = tile.src;
    });
  });
}

export default function SandRevealBackground({
  stage,
  disabled = false,
  crystalHovered = false,
}: SandRevealBackgroundProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<ExperienceStage>(stage);
  const disabledRef = useRef<boolean>(disabled);
  const crystalHoverRef = useRef<boolean>(crystalHovered);
  const needsResetRef = useRef<boolean>(false);

  useEffect(() => {
    if (stageRef.current !== stage) {
      needsResetRef.current = true;
      stageRef.current = stage;
    }
  }, [stage]);

  disabledRef.current = disabled;
  crystalHoverRef.current = crystalHovered;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    let width = container.clientWidth || window.innerWidth;
    let height = container.clientHeight || window.innerHeight;

    const renderer = new THREE.WebGLRenderer({
      antialias: false,
      alpha: true,
      powerPreference: "high-performance",
      premultipliedAlpha: false,
    });
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    container.appendChild(renderer.domElement);

    const orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    // Ping-pong organic reveal mask FBO (512 x 288 for ultra-fast silky 60 FPS fluid erosion)
    const rtOpts: THREE.RenderTargetOptions = {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      depthBuffer: false,
      stencilBuffer: false,
      wrapS: THREE.ClampToEdgeWrapping,
      wrapT: THREE.ClampToEdgeWrapping,
    };
    let maskA = new THREE.WebGLRenderTarget(512, 288, rtOpts);
    let maskB = new THREE.WebGLRenderTarget(512, 288, rtOpts);

    const quadGeo = new THREE.PlaneGeometry(2, 2);

    const maskSimScene = new THREE.Scene();
    const maskSimMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: MASK_SIM_FRAG,
      uniforms: {
        uPrevMask: { value: maskA.texture },
        uCursorUv: { value: new THREE.Vector2(-5, -5) },
        uCursorVel: { value: new THREE.Vector2(0, 0) },
        uCursorSpeed: { value: 0 },
        uBrushActive: { value: 0 },
        uAspect: { value: width / Math.max(height, 1) },
        uTime: { value: 0 },
        uDt: { value: 0.016 },
        uReset: { value: 1.0 },
      },
    });
    maskSimScene.add(new THREE.Mesh(quadGeo, maskSimMat));

    // Clear initial FBOs to 0 (100% hidden initially!)
    renderer.setRenderTarget(maskA);
    renderer.render(maskSimScene, orthoCam);
    renderer.setRenderTarget(maskB);
    renderer.render(maskSimScene, orthoCam);
    renderer.setRenderTarget(null);
    maskSimMat.uniforms.uReset.value = 0.0;

    // Placeholder 1x1 dark texture until collage atlases finish building
    const emptyTex = new THREE.DataTexture(new Uint8Array([20, 14, 9, 255]), 1, 1);
    emptyTex.needsUpdate = true;

    let egyptCollageTex: THREE.CanvasTexture | null = null;
    let persiaCollageTex: THREE.CanvasTexture | null = null;
    let disposed = false;

    buildCollageTexture(EGYPT_TILES).then((tex) => {
      if (disposed) {
        tex.dispose();
        return;
      }
      egyptCollageTex = tex;
    });
    buildCollageTexture(PERSIA_TILES).then((tex) => {
      if (disposed) {
        tex.dispose();
        return;
      }
      persiaCollageTex = tex;
    });

    // Main display scene: (1) Brushed sand reveal composite quad + (2) 18,000 swirling sand grains!
    const displayScene = new THREE.Scene();

    const compMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: REVEAL_COMP_FRAG,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uCollageTex: { value: emptyTex },
        uMaskTex: { value: maskA.texture },
        uTime: { value: 0 },
        uSectionOpacity: { value: 0 },
        uSandBaseCol: { value: new THREE.Color("#8a683e") },
        uSandHighlightCol: { value: new THREE.Color("#e4c388") },
      },
    });
    const compQuad = new THREE.Mesh(quadGeo, compMat);
    compQuad.renderOrder = 1;
    displayScene.add(compQuad);

    // 18,000 real-time swirling background desert sand grains scattered across NDC [-1..1]
    // They burst outward along the cursor wake and flow back inward over 1.5-2.0s!
    const grainCount = 18000;
    const homeXY = new Float32Array(grainCount * 2);
    const posArr = new Float32Array(grainCount * 3);
    const velArr = new Float32Array(grainCount * 2);
    const energyArr = new Float32Array(grainCount);
    const seedArr = new Float32Array(grainCount);
    const sizeArr = new Float32Array(grainCount);

    let rSeed = 31415926;
    const rand = () => {
      rSeed = (rSeed * 1664525 + 1013904223) >>> 0;
      return rSeed / 4294967296;
    };

    for (let i = 0; i < grainCount; i++) {
      const hx = rand() * 2 - 1;
      const hy = rand() * 2 - 1;
      homeXY[i * 2 + 0] = hx;
      homeXY[i * 2 + 1] = hy;
      posArr[i * 3 + 0] = hx;
      posArr[i * 3 + 1] = hy;
      posArr[i * 3 + 2] = 0;
      seedArr[i] = rand();
      sizeArr[i] = 1.4 + Math.pow(rand(), 1.6) * 2.9;
    }

    const grainGeo = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(posArr, 3);
    const energyAttr = new THREE.BufferAttribute(energyArr, 1);
    grainGeo.setAttribute("position", posAttr);
    grainGeo.setAttribute("aEnergy", energyAttr);
    grainGeo.setAttribute("aSeed", new THREE.BufferAttribute(seedArr, 1));
    grainGeo.setAttribute("aSize", new THREE.BufferAttribute(sizeArr, 1));

    const grainMat = new THREE.ShaderMaterial({
      vertexShader: BG_SAND_VERT,
      fragmentShader: BG_SAND_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      uniforms: {
        uPixelRatio: { value: dpr },
        uSectionOpacity: { value: 0 },
        uBaseCol: { value: new THREE.Color("#a88250") },
        uLightCol: { value: new THREE.Color("#f4dba6") },
      },
    });
    const grainPoints = new THREE.Points(grainGeo, grainMat);
    grainPoints.frustumCulled = false;
    grainPoints.renderOrder = 2;
    displayScene.add(grainPoints);

    // Pointer tracking in normalized container coordinates
    const rawUv = new THREE.Vector2(-5, -5);
    const smoothUv = new THREE.Vector2(-5, -5);
    const prevUv = new THREE.Vector2(-5, -5);
    const velUv = new THREE.Vector2(0, 0);
    let hasPointer = false;
    let lastMoveMs = -10000;
    let brushActive = 0;

    const updateBrushFromClient = (clientX: number, clientY: number) => {
      const st = stageRef.current;
      if ((st !== "egypt" && st !== "persia") || disabledRef.current) return;
      const rect = container.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const u = (clientX - rect.left) / rect.width;
      const v = 1.0 - (clientY - rect.top) / rect.height;
      if (u < 0 || u > 1 || v < 0 || v > 1) return;

      lastMoveMs = performance.now();
      if (!hasPointer) {
        smoothUv.set(u, v);
        prevUv.set(u, v);
        hasPointer = true;
      }
      rawUv.set(u, v);
    };

    const onPointerMove = (e: PointerEvent) => {
      updateBrushFromClient(e.clientX, e.clientY);
    };

    const onTouchMove = (e: TouchEvent) => {
      const t = e.touches[0];
      if (t) updateBrushFromClient(t.clientX, t.clientY);
    };

    const onPointerLeave = () => {
      hasPointer = false;
      lastMoveMs = -10000;
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("pointerleave", onPointerLeave);
    window.addEventListener("touchend", onPointerLeave, { passive: true });

    const onResize = () => {
      width = container.clientWidth || window.innerWidth;
      height = container.clientHeight || window.innerHeight;
      const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
      renderer.setPixelRatio(nextDpr);
      renderer.setSize(width, height);
      maskSimMat.uniforms.uAspect.value = width / Math.max(height, 1);
      grainMat.uniforms.uPixelRatio.value = nextDpr;
    };
    window.addEventListener("resize", onResize);

    // Palettes harmonized cleanly to Egypt (warm amber-ochre) vs Persia (muted olive-gold)
    const egyptBase = new THREE.Color("#936e41");
    const egyptHigh = new THREE.Color("#ecc989");
    const persiaBase = new THREE.Color("#7f7045");
    const persiaHigh = new THREE.Color("#e4d294");

    let rafId = 0;
    let prevTime = performance.now();
    let elapsed = 0;
    let sectionOpacity = 0;
    let anyGrainActive = false;

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min((now - prevTime) / 1000, 0.04);
      prevTime = now;

      const st = stageRef.current;
      const isTargetStage = (st === "egypt" || st === "persia") && !disabledRef.current;

      // Smooth fade in/out exclusively on Egypt & Persia
      const targetOp = isTargetStage ? 1.0 : 0.0;
      sectionOpacity = THREE.MathUtils.lerp(
        sectionOpacity,
        targetOp,
        Math.min(1, dt * (targetOp > sectionOpacity ? 3.2 : 5.5))
      );

      // Reset mask & grains cleanly whenever entering a new stage so images start 100% hidden!
      if (needsResetRef.current) {
        needsResetRef.current = false;
        maskSimMat.uniforms.uReset.value = 1.0;
        renderer.setRenderTarget(maskA);
        renderer.render(maskSimScene, orthoCam);
        renderer.setRenderTarget(maskB);
        renderer.render(maskSimScene, orthoCam);
        renderer.setRenderTarget(null);
        maskSimMat.uniforms.uReset.value = 0.0;

        for (let i = 0; i < grainCount; i++) {
          posArr[i * 3 + 0] = homeXY[i * 2 + 0];
          posArr[i * 3 + 1] = homeXY[i * 2 + 1];
          velArr[i * 2 + 0] = 0;
          velArr[i * 2 + 1] = 0;
          energyArr[i] = 0;
        }
        posAttr.needsUpdate = true;
        energyAttr.needsUpdate = true;
        anyGrainActive = false;
        hasPointer = false;
      }

      if (sectionOpacity < 0.005) {
        renderer.clear();
        return;
      }

      if (!prefersReducedMotion) {
        elapsed += dt;
      }

      // Bind active world's collage atlas & sand colors
      const activeTex =
        st === "persia"
          ? persiaCollageTex ?? emptyTex
          : egyptCollageTex ?? emptyTex;
      compMat.uniforms.uCollageTex.value = activeTex;
      compMat.uniforms.uSandBaseCol.value.copy(st === "persia" ? persiaBase : egyptBase);
      compMat.uniforms.uSandHighlightCol.value.copy(st === "persia" ? persiaHigh : egyptHigh);
      grainMat.uniforms.uBaseCol.value.copy(st === "persia" ? persiaBase : egyptBase);
      grainMat.uniforms.uLightCol.value.copy(st === "persia" ? persiaHigh : egyptHigh);

      // Pointer velocity & brush state (pause background excavation while directly hovering crystal)
      const movingRecently = hasPointer && now - lastMoveMs < 140 && !crystalHoverRef.current;
      const targetBrush = isTargetStage && movingRecently ? 1.0 : 0.0;
      brushActive = THREE.MathUtils.lerp(
        brushActive,
        targetBrush,
        Math.min(1, dt * (targetBrush > brushActive ? 18 : 7))
      );

      prevUv.copy(smoothUv);
      smoothUv.lerp(rawUv, Math.min(1, dt * 22));
      const invDt = dt > 0.0001 ? 1 / dt : 60;
      velUv.subVectors(smoothUv, prevUv).multiplyScalar(invDt);
      const speedUv = Math.min(velUv.length(), 4.5);

      // 1. Update ping-pong organic fluid reveal mask FBO
      maskSimMat.uniforms.uPrevMask.value = maskA.texture;
      maskSimMat.uniforms.uCursorUv.value.copy(smoothUv);
      maskSimMat.uniforms.uCursorVel.value.copy(velUv);
      maskSimMat.uniforms.uCursorSpeed.value = speedUv;
      maskSimMat.uniforms.uBrushActive.value = brushActive;
      maskSimMat.uniforms.uTime.value = elapsed;
      maskSimMat.uniforms.uDt.value = dt;

      renderer.setRenderTarget(maskB);
      renderer.render(maskSimScene, orthoCam);
      renderer.setRenderTarget(null);
      [maskA, maskB] = [maskB, maskA];

      // 2. Update 18,000 swirling background sand particles with elastic 1.5-2.0s inward return!
      if (brushActive > 0.02 || anyGrainActive) {
        const aspect = width / Math.max(height, 1);
        const cxNdc = smoothUv.x * 2 - 1;
        const cyNdc = smoothUv.y * 2 - 1;
        const vxNdc = velUv.x * 2;
        const vyNdc = velUv.y * 2;
        const rad = 0.27 + Math.min(speedUv * 0.14, 0.12);
        const radSq = rad * rad;
        const damp = Math.pow(0.905, dt * 60);

        let stillMoving = false;
        for (let i = 0; i < grainCount; i++) {
          const i2 = i * 2;
          const i3 = i * 3;
          let e = energyArr[i];
          let px = posArr[i3 + 0];
          let py = posArr[i3 + 1];

          // Apply cursor burst & tangential swirl when within active brush radius
          if (brushActive > 0.02) {
            const dx = (px - cxNdc) * aspect;
            const dy = py - cyNdc;
            const d2 = dx * dx + dy * dy;
            if (d2 < radSq) {
              const d = Math.sqrt(d2) + 0.001;
              const f = 1 - d / rad;
              const inf = f * f * brushActive;
              const s = seedArr[i];
              const nx = dx / d;
              const ny = dy / d;
              // Radial outward push + directional wind streak + swirling curl!
              const swirl = Math.sin(px * 6.0 - py * 5.0 + elapsed * 3.0) * 0.9;
              const kickX = (nx * (1.45 + speedUv * 1.4) + vxNdc * (0.48 + s * 0.35) - ny * swirl) * inf;
              const kickY = (ny * (1.45 + speedUv * 1.4) + vyNdc * (0.48 + s * 0.35) + nx * swirl) * inf;
              velArr[i2 + 0] += (kickX / aspect) * dt * 8.5;
              velArr[i2 + 1] += kickY * dt * 8.5;
              e = Math.min(1, e + inf * (0.55 + speedUv * 0.45));
            }
          }

          if (e > 0.004 || Math.abs(velArr[i2 + 0]) > 0.0005 || Math.abs(velArr[i2 + 1]) > 0.0005) {
            stillMoving = true;
            const hx = homeXY[i2 + 0];
            const hy = homeXY[i2 + 1];
            const s = seedArr[i];
            // Natural inward spring return (~1.5 - 2.0s smooth glide back to cover the reveal!)
            const stiff = 2.4 + s * 1.5;
            const turbX = Math.sin(py * 9.0 + elapsed * 2.2 + s * 12.0) * 0.14 * e;
            const turbY = Math.cos(px * 9.0 - elapsed * 1.9 + s * 15.0) * 0.14 * e;

            let vx = (velArr[i2 + 0] + ((hx - px) * stiff + turbX) * dt) * damp;
            let vy = (velArr[i2 + 1] + ((hy - py) * stiff + turbY) * dt) * damp;
            px += vx * dt;
            py += vy * dt;

            velArr[i2 + 0] = vx;
            velArr[i2 + 1] = vy;
            posArr[i3 + 0] = px;
            posArr[i3 + 1] = py;

            const distHome = Math.hypot((px - hx) * aspect, py - hy);
            const targetE = Math.min(1, distHome * 2.4);
            e = e + (targetE - e) * Math.min(1, dt * (targetE > e ? 8.0 : 1.15));
            if (distHome < 0.004 && Math.hypot(vx, vy) < 0.008 && e < 0.015) {
              posArr[i3 + 0] = hx;
              posArr[i3 + 1] = hy;
              velArr[i2 + 0] = 0;
              velArr[i2 + 1] = 0;
              e = 0;
            }
            energyArr[i] = e;
          }
        }
        anyGrainActive = stillMoving;
        posAttr.needsUpdate = true;
        energyAttr.needsUpdate = true;
      }

      // 3. Render composite brushed reveal + swirling foreground sand rim
      compMat.uniforms.uMaskTex.value = maskA.texture;
      compMat.uniforms.uTime.value = elapsed;
      compMat.uniforms.uSectionOpacity.value = sectionOpacity;
      grainMat.uniforms.uSectionOpacity.value = sectionOpacity;

      renderer.render(displayScene, orthoCam);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("pointerleave", onPointerLeave);
      window.removeEventListener("touchend", onPointerLeave);
      window.removeEventListener("resize", onResize);

      maskA.dispose();
      maskB.dispose();
      quadGeo.dispose();
      maskSimMat.dispose();
      compMat.dispose();
      grainGeo.dispose();
      grainMat.dispose();
      emptyTex.dispose();
      egyptCollageTex?.dispose();
      persiaCollageTex?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-[15] h-full w-full select-none"
    />
  );
}
