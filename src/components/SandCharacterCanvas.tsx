"use client";

import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { buildSandFigureData } from "@/lib/buildSandFigureData";

/* -------------------------------------------------------------------------- */
/* Shared GLSL 3D Simplex Noise & Curl Noise                                  */
/* -------------------------------------------------------------------------- */
const GLSL_NOISE = /* glsl */ `
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

float snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i  = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = mod289(i);
  vec4 p = permute(permute(permute(
             i.z + vec4(0.0, i1.z, i2.z, 1.0))
           + i.y + vec4(0.0, i1.y, i2.y, 1.0))
           + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2,p2), dot(p3,p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
}

vec3 curlNoise(vec3 p) {
  float e = 0.085;
  float n1 = snoise(vec3(p.x, p.y + e, p.z)) - snoise(vec3(p.x, p.y - e, p.z));
  float n2 = snoise(vec3(p.x, p.y, p.z + e)) - snoise(vec3(p.x, p.y, p.z - e));
  float n3 = snoise(vec3(p.x + e, p.y, p.z)) - snoise(vec3(p.x - e, p.y, p.z));
  return vec3(n1 - n2, n2 - n3, n3 - n1) / (2.0 * e + 0.0001);
}
`;

/* -------------------------------------------------------------------------- */
/* GPGPU Pass Shaders (figura1.mp4 lush sand parting, swirl & smooth return)  */
/* -------------------------------------------------------------------------- */
const SIM_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const VEL_FRAG = /* glsl */ `
precision highp float;

uniform sampler2D uPosTex;
uniform sampler2D uVelTex;
uniform sampler2D uHomeTex;
uniform sampler2D uNormalTex;
uniform float uTime;
uniform float uDt;
uniform vec3 uCursorPos;
uniform vec3 uCursorVel;
uniform float uCursorActive;
uniform float uCursorSpeed;

varying vec2 vUv;

${GLSL_NOISE}

void main() {
  vec4 posData = texture2D(uPosTex, vUv);
  vec4 velData = texture2D(uVelTex, vUv);
  vec4 homeData = texture2D(uHomeTex, vUv);
  vec4 normData = texture2D(uNormalTex, vUv);

  vec3 pos = posData.xyz;
  vec3 vel = velData.xyz;
  float wake = velData.w;

  vec3 home = homeData.xyz;
  float kind = homeData.w;
  vec3 nrm = normData.xyz;
  float seed = normData.w;

  float isRim = smoothstep(0.84, 0.94, kind);
  float isDust = smoothstep(0.93, 0.99, kind);

  // Gentle organic idle drift: core stays rock-solid & crisp, porous right edge & dust breathe subtly
  float driftScale = mix(0.0045, 0.036, isRim);
  driftScale = mix(driftScale, 0.095, isDust);
  vec3 idleCurl = curlNoise(home * 1.55 + vec3(uTime * 0.18, -uTime * 0.14, seed * 2.1));
  vec3 breeze = vec3(0.025, 0.015, 0.005) * (isRim * 0.65 + isDust * 1.4);
  vec3 target = home + idleCurl * driftScale + breeze * (0.5 + 0.5 * sin(uTime * 0.7 + seed * 10.0));

  // Smooth elastic spring pulling dispersed sand organically back into the thick bust.
  // Slightly quicker settle on upper head, slightly dreamier settle on sweeping torso plumes (like figura1.mp4!)
  float headBoost = smoothstep(-0.45, 0.25, home.y) * 3.8;
  float baseStiff = mix(9.2 + headBoost, 5.4, isRim);
  baseStiff = mix(baseStiff, 3.0, isDust);
  float stiffness = baseStiff * (0.76 + seed * 0.48);

  vec3 toTarget = target - pos;
  vec3 acc = toTarget * stiffness;

  // Swirling turbulence during active dispersion wake (decays cleanly so sand always re-solidifies!)
  if (wake > 0.01) {
    vec3 wakeCurl = curlNoise(pos * 2.1 + vec3(uTime * 0.55, -uTime * 0.35, seed * 0.7));
    acc += wakeCurl * wake * 2.35;
  }

  // Lush, responsive cursor parting & swirling sand cloud (matching figura1.mp4 00:02.0 -> 00:08.0!)
  if (uCursorActive > 0.01) {
    vec3 delta = pos - uCursorPos;
    vec3 scaled = vec3(delta.x, delta.y, delta.z * 0.42);
    float dist = length(scaled);

    // Responsive localized brush that widens gracefully on fast sweeps
    float radius = 0.34 + min(uCursorSpeed * 0.055, 0.24);
    if (dist < radius) {
      float falloff = 1.0 - smoothstep(0.0, radius, dist);
      float influence = falloff * falloff * uCursorActive;

      float speedNorm = clamp(uCursorSpeed / 3.8, 0.0, 1.0);
      vec3 dirOut = dist > 0.001
        ? normalize(vec3(delta.x, delta.y, delta.z * 0.25 + nrm.z * 0.2))
        : vec3(0.0, 1.0, 0.15);

      // Cohesive billowing swirl + directional advection along cursor travel
      vec3 flowDir = uCursorSpeed > 0.1 ? normalize(uCursorVel) : dirOut;
      vec3 perp = vec3(-flowDir.y, flowDir.x, 0.22 * (seed - 0.5));
      float curlSign = sin(dot(pos.xy, vec2(4.5, -3.8)) + uTime * 2.6);

      // Clean immediate parting around cursor + sweeping sand plume in direction of motion
      vec3 radialPart = dirOut * (3.1 + speedNorm * 3.4 + seed * 1.3);
      vec3 velDrag = uCursorVel * (2.6 + seed * 1.15);
      vec3 swirlKick = perp * (1.8 + uCursorSpeed * 1.15) * curlSign;
      vec3 noiseKick = curlNoise(pos * 2.7 + vec3(uTime * 1.0)) * (1.85 + speedNorm * 1.9);

      float weight = 0.85 + isRim * 0.25 + isDust * 0.35 + (seed - 0.5) * 0.32;
      acc += (radialPart + velDrag + swirlKick + noiseKick) * influence * weight;

      wake = min(1.0, wake + influence * (0.62 + speedNorm * 0.55));
    }
  }

  vel += acc * uDt;

  // Silky air-sand inertia damping (smooth outward billow + graceful return without wild overshoot)
  float damp = mix(0.885, 0.912, isDust);
  damp = mix(damp, 0.922, wake);
  vel *= pow(damp, uDt * 60.0);

  float spd = length(vel);
  if (spd > 5.8) {
    vel *= 5.8 / spd;
  }

  // Wake fades smoothly over ~0.65s so particles swirl out, hang briefly like fine dust, then flow home
  wake = max(0.0, wake - uDt * 1.55);

  gl_FragColor = vec4(vel, wake);
}
`;

const POS_FRAG = /* glsl */ `
precision highp float;

uniform sampler2D uPosTex;
uniform sampler2D uVelTex;
uniform sampler2D uHomeTex;
uniform float uDt;

varying vec2 vUv;

void main() {
  vec4 posData = texture2D(uPosTex, vUv);
  vec4 velData = texture2D(uVelTex, vUv);
  vec4 homeData = texture2D(uHomeTex, vUv);

  vec3 pos = posData.xyz;
  float energy = posData.w;
  vec3 vel = velData.xyz;
  float wake = velData.w;
  vec3 home = homeData.xyz;

  pos += vel * uDt;

  // Soft tether so stray dust never leaves the museum canvas
  vec3 offset = pos - home;
  float dist = length(offset);
  if (dist > 1.55) {
    pos = home + offset * (1.55 / dist);
    dist = 1.55;
  }

  // Displacement + speed drive the bright sunlit warm-sand reaction and grain crispness
  float speed = length(vel);
  float targetEnergy = clamp(dist * 1.55 + speed * 0.24 + wake * 0.65, 0.0, 1.0);
  float rate = targetEnergy > energy ? 15.0 : 2.6;
  energy = mix(energy, targetEnergy, clamp(uDt * rate, 0.0, 1.0));

  gl_FragColor = vec4(pos, energy);
}
`;

/* -------------------------------------------------------------------------- */
/* Render Shaders (Dense Solid Overlapping Sand Core + Crisp Dispersed Grains)*/
/* -------------------------------------------------------------------------- */
const PARTICLE_VERT = /* glsl */ `
attribute vec2 aRefUv;
attribute vec4 aNormalSeed;
attribute vec4 aMeta; // x=ao, y=isDarkFleck, z=grainScale, w=colorTemp
attribute float aKind;

uniform sampler2D uPosTex;
uniform sampler2D uVelTex;
uniform float uPixelRatio;
uniform float uScalePx;
uniform float uTime;
uniform float uReveal;
uniform float uPassMode; // 0.0 = Solid depth-sorted core bust, 1.0 = Porous crumbling edge flecks

varying vec3 vColor;
varying float vAlpha;
varying float vSeed;
varying float vEnergy;
varying float vPassMode;

void main() {
  bool isCore = aKind < 0.85;
  if ((uPassMode < 0.5 && !isCore) || (uPassMode > 0.5 && isCore)) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    vAlpha = 0.0;
    return;
  }

  vec4 posData = texture2D(uPosTex, aRefUv);
  vec4 velData = texture2D(uVelTex, aRefUv);

  vec3 pos = posData.xyz;
  float energy = posData.w;
  float speed = length(velData.xyz);

  vec3 nrm = normalize(aNormalSeed.xyz);
  float seed = aNormalSeed.w;
  float ao = aMeta.x;
  float isDarkFleck = aMeta.y;
  float grainScale = aMeta.z;
  float colorTemp = aMeta.w;

  float isRim = smoothstep(0.84, 0.94, aKind);
  float isDust = smoothstep(0.93, 0.99, aKind);

  // Warm upper-right museum spotlight matching figura1.mp4's exact shading:
  // Soft luminous pale desert sand on right half of head & right shoulder,
  // warm taupe-umber shadow wrapping smoothly across left cheek & left torso!
  vec3 lightDir = normalize(vec3(0.76, 0.46, 0.46));
  float ndotl = dot(nrm, lightDir);
  float keyLight = smoothstep(-0.32, 0.86, ndotl);

  // Subtle rim highlight along sunlit upper-right silhouette
  float viewRim = pow(clamp(1.0 - max(nrm.z, 0.0), 0.0, 1.0), 2.0);
  float rightSide = smoothstep(-0.35, 0.65, nrm.x + nrm.y * 0.25);
  float rimLight = viewRim * rightSide * 0.24;

  // Creamy, matte desert sand palette matching figura1.mp4 (00:00.0):
  vec3 shadowSand = mix(vec3(0.27, 0.21, 0.15),  vec3(0.35, 0.28, 0.20), colorTemp);
  vec3 midSand    = mix(vec3(0.60, 0.50, 0.37),  vec3(0.69, 0.59, 0.44), colorTemp);
  vec3 litSand    = mix(vec3(0.87, 0.78, 0.61),  vec3(0.92, 0.84, 0.69), colorTemp);

  vec3 baseCol = mix(shadowSand, midSand, smoothstep(0.0, 0.48, keyLight));
  baseCol = mix(baseCol, litSand, smoothstep(0.34, 1.0, keyLight));
  baseCol *= mix(0.72, 1.03, ao);
  baseCol += vec3(0.90, 0.80, 0.62) * rimLight;

  // Subtle dark mineral sand flecks mixed into the sunlit right slope & crumbling rim (like figura1.mp4!)
  if (isDarkFleck > 0.5) {
    baseCol *= mix(0.34, 0.52, colorTemp);
  } else {
    // Gentle organic grain-to-grain tonal variation (keeps bust tactile, never flat plastic)
    baseCol *= 0.92 + seed * 0.16;
  }

  // Slight warm dimming right at the very bottom 14% so "Enter gallery" stays crisp
  float bottomSoft = smoothstep(-1.76, -1.22, pos.y);
  baseCol *= mix(0.78, 1.0, bottomSoft);

  // Signature color reaction when disturbed by cursor (matching figura1.mp4 00:02.5 -> 00:07.5):
  // Dispersed grains brighten into luminous warm cream-sand while dark flecks keep rich contrast!
  float react = clamp(energy * 0.95 + speed * 0.07, 0.0, 1.0);
  vec3 dispersedWarm = mix(vec3(0.92, 0.85, 0.70), vec3(0.97, 0.92, 0.81), colorTemp);
  float reactWeight = isDarkFleck > 0.5 ? 0.18 : 0.64;
  vColor = mix(baseCol, dispersedWarm, smoothstep(0.06, 0.86, react) * reactWeight);

  // Solid opaque core when at rest, airy individual grains on crumbling rim/dust
  float baseAlpha = isCore
    ? 0.99
    : mix(0.86, 0.68 + 0.18 * sin(uTime * 0.9 + seed * 14.0), isDust);
  vAlpha = baseAlpha * uReveal;

  // Very subtle idle breathing
  vec3 finalPos = pos;
  finalPos.y += sin(uTime * 0.55) * 0.008;

  vec4 mvPosition = modelViewMatrix * vec4(finalPos, 1.0);
  gl_Position = projectionMatrix * mvPosition;

  // KEY TO THICK SOLID FILL AT REST + CRISP FINE SAND WHEN DISPERSED:
  // At rest (react = 0), core grains overlap seamlessly (~5-8.5 CSS px) -> 100% solid, dense bust!
  // When swept by cursor (react -> 1), grains tighten into crisp fine tumbling sand grains (~2.6-4.5 CSS px)!
  float depthScale = uScalePx / max(1.5, -mvPosition.z);
  float restSize = isCore
    ? grainScale * mix(1.0, 0.42, isDarkFleck)
    : grainScale * mix(0.55, 0.44, isDust);
  float dispersedScale = isCore ? mix(1.0, 0.54, smoothstep(0.05, 0.72, react)) : 1.0;
  float pointSz = restSize * dispersedScale;

  gl_PointSize = clamp(pointSz * depthScale * uPixelRatio, 1.4, 11.5 * uPixelRatio);

  vSeed = seed;
  vEnergy = react;
  vPassMode = uPassMode;
}
`;

const PARTICLE_FRAG = /* glsl */ `
precision highp float;

varying vec3 vColor;
varying float vAlpha;
varying float vSeed;
varying float vEnergy;
varying float vPassMode;

void main() {
  if (vAlpha < 0.01) discard;

  vec2 uv = gl_PointCoord - 0.5;
  // Slightly irregular natural desert-sand grain shape
  float angle = vSeed * 6.28318;
  float ca = cos(angle), sa = sin(angle);
  vec2 ruv = vec2(uv.x * ca - uv.y * sa, uv.x * sa + uv.y * ca);
  ruv.x *= 0.86 + fract(vSeed * 19.7) * 0.28;
  float d = length(ruv);

  if (vPassMode < 0.5) {
    // Pass 0 (Solid Core): dense depth-buffered overlapping sand grains
    // Tight solid disc with soft matte micro-shading -> zero see-through gaps!
    float mask = smoothstep(0.50, 0.28, d);
    if (mask < 0.35) discard;
    float facet = 0.93 + 0.14 * clamp((ruv.x * 0.7 - ruv.y * 0.7) + 0.35, 0.0, 1.0);
    gl_FragColor = vec4(vColor * facet, clamp(mask * vAlpha, 0.0, 1.0));
  } else {
    // Pass 1 (Crumbling edge flecks & floating dust): crisp fine sand specks
    float a = smoothstep(0.49, 0.16, d) * vAlpha;
    if (a < 0.02) discard;
    float facet = 0.90 + 0.18 * clamp((ruv.x * 0.65 - ruv.y * 0.65) + 0.35, 0.0, 1.0);
    gl_FragColor = vec4(vColor * facet, a);
  }
}
`;

/* -------------------------------------------------------------------------- */
/* Ambient Museum Dust Motes Shader                                           */
/* -------------------------------------------------------------------------- */
const DUST_VERT = /* glsl */ `
attribute float aSeed;
uniform float uTime;
uniform float uPixelRatio;
varying float vAlpha;
varying vec3 vColor;

void main() {
  vec3 p = position;
  p.x += sin(uTime * 0.16 + aSeed * 19.0) * 0.26 + uTime * 0.018 * (aSeed - 0.35);
  p.y += cos(uTime * 0.13 + aSeed * 13.0) * 0.2 + mod(uTime * 0.036 * (0.4 + aSeed) + aSeed * 6.0, 6.0) - 3.0;
  p.x = mod(p.x + 5.5, 11.0) - 5.5;
  p.y = mod(p.y + 3.2, 6.4) - 3.2;

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;

  float upperRight = smoothstep(-1.5, 4.2, p.x * 0.7 + p.y * 0.85);
  vColor = mix(vec3(0.76, 0.65, 0.49), vec3(0.95, 0.82, 0.59), upperRight);
  vAlpha = (0.09 + 0.18 * upperRight) * (0.45 + 0.55 * sin(uTime * 0.75 + aSeed * 31.0));
  gl_PointSize = clamp((1.1 + aSeed * 2.2) * uPixelRatio * (5.2 / max(1.8, -mv.z)), 1.0, 4.2 * uPixelRatio);
}
`;

const DUST_FRAG = /* glsl */ `
precision highp float;
varying float vAlpha;
varying vec3 vColor;

void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.08, d);
  if (a < 0.01) discard;
  gl_FragColor = vec4(vColor, a * vAlpha);
}
`;

/* -------------------------------------------------------------------------- */
/* CPU Fallback Physics (only if GPU float/half-float FBOs unavailable)       */
/* -------------------------------------------------------------------------- */
const CPU_VERT = /* glsl */ `
attribute vec3 aColor;
attribute float aAlpha;
attribute float aSize;
uniform float uPixelRatio;
uniform float uScalePx;
uniform float uReveal;
varying vec3 vColor;
varying float vAlpha;

void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(aSize * (uScalePx / max(1.5, -mv.z)) * uPixelRatio, 1.8, 11.0 * uPixelRatio);
  vColor = aColor;
  vAlpha = aAlpha * uReveal;
}
`;

const CPU_FRAG = /* glsl */ `
precision highp float;
varying vec3 vColor;
varying float vAlpha;

void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.25, d);
  if (a * vAlpha < 0.3) discard;
  gl_FragColor = vec4(vColor, a * vAlpha);
}
`;

interface SandCharacterCanvasProps {
  className?: string;
}

export default function SandCharacterCanvas({
  className = "",
}: SandCharacterCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);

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

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 40);
    camera.position.set(0, 0, 5.5);

    function computeFigureLayout(w: number, h: number) {
      const aspect = w / Math.max(h, 1);
      // Calibrated so head crown hits ~36% from top & torso fills down to 100%
      const scale = aspect < 1.15 ? 0.86 : aspect < 1.45 ? 0.96 : 1.0;
      const yOffset = aspect < 1.15 ? -0.1 : 0.0;
      // Generous grain pixel scale so resting core grains overlap ~4-6x into a thick solid bust!
      // At h=900, scalePx=36 -> 36 / 5.5 = ~6.5 CSS px core grains (tightening to ~3.4px when dispersed!)
      const scalePx = Math.max(24, Math.min(46, (h / 900) * 37.5));
      return { scale, yOffset, scalePx };
    }

    const layout = computeFigureLayout(width, height);

    const gl = renderer.getContext();
    const isWebGL2 = renderer.capabilities.isWebGL2;
    const canFloat =
      isWebGL2 && Boolean(gl.getExtension("EXT_color_buffer_float"));
    const canHalfFloat =
      (isWebGL2 && Boolean(gl.getExtension("EXT_color_buffer_half_float"))) ||
      (!isWebGL2 && Boolean(gl.getExtension("OES_texture_half_float")));

    let rtType: THREE.TextureDataType | null = null;
    if (canFloat) {
      rtType = THREE.FloatType;
    } else if (canHalfFloat) {
      rtType = THREE.HalfFloatType;
    }

    // 320 x 320 = 102,400 real-time GPU particles for ultra-dense solid bust + rich sand clouds!
    const texSize = rtType ? 320 : 180;
    const figData = buildSandFigureData(texSize);
    const { count } = figData;

    const figureGroup = new THREE.Group();
    figureGroup.position.set(0, layout.yOffset, 0);
    figureGroup.scale.setScalar(layout.scale);
    scene.add(figureGroup);

    // Subtle ambient museum dust motes
    const dustCount = 220;
    const dustPos = new Float32Array(dustCount * 3);
    const dustSeeds = new Float32Array(dustCount);
    for (let i = 0; i < dustCount; i++) {
      dustPos[i * 3 + 0] = (Math.random() - 0.5) * 10.5;
      dustPos[i * 3 + 1] = (Math.random() - 0.5) * 6.0;
      dustPos[i * 3 + 2] = (Math.random() - 0.5) * 2.8 + 0.3;
      dustSeeds[i] = Math.random();
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
    dustGeo.setAttribute("aSeed", new THREE.BufferAttribute(dustSeeds, 1));
    const dustMat = new THREE.ShaderMaterial({
      vertexShader: DUST_VERT,
      fragmentShader: DUST_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: dpr },
      },
    });
    scene.add(new THREE.Points(dustGeo, dustMat));

    // Raycast onto front surface of bust (z = 0.25) for exact pointer-to-sand tracking
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2(99, 99);
    const interactPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.25);
    const rawCursorWorld = new THREE.Vector3(99, 99, 0);
    const smoothCursor = new THREE.Vector3(99, 99, 0);
    const prevCursor = new THREE.Vector3(99, 99, 0);
    const cursorVel = new THREE.Vector3(0, 0, 0);
    let cursorActive = 0;
    let lastPointerMoveMs = -10000;
    let hasPointer = false;

    const parallaxTarget = new THREE.Vector2(0, 0);
    const parallaxSmooth = new THREE.Vector2(0, 0);

    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      pointerNdc.set(nx, ny);
      parallaxTarget.set(nx, ny);
      lastPointerMoveMs = performance.now();

      raycaster.setFromCamera(pointerNdc, camera);
      const hit = new THREE.Vector3();
      if (raycaster.ray.intersectPlane(interactPlane, hit)) {
        figureGroup.worldToLocal(hit);
        if (!hasPointer) {
          smoothCursor.copy(hit);
          prevCursor.copy(hit);
          hasPointer = true;
        }
        rawCursorWorld.copy(hit);
      }
    };

    const onPointerLeave = () => {
      hasPointer = false;
      parallaxTarget.set(0, 0);
      lastPointerMoveMs = -10000;
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerleave", onPointerLeave);

    let useGpgpu = false;
    let simScene: THREE.Scene | null = null;
    let simCamera: THREE.OrthographicCamera | null = null;
    let simQuad: THREE.Mesh | null = null;
    let velMat: THREE.ShaderMaterial | null = null;
    let posMat: THREE.ShaderMaterial | null = null;
    let rtPosA: THREE.WebGLRenderTarget | null = null;
    let rtPosB: THREE.WebGLRenderTarget | null = null;
    let rtVelA: THREE.WebGLRenderTarget | null = null;
    let rtVelB: THREE.WebGLRenderTarget | null = null;
    let homeTex: THREE.DataTexture | null = null;
    let normalTex: THREE.DataTexture | null = null;
    let zeroTex: THREE.DataTexture | null = null;
    let particleGeo: THREE.BufferGeometry | null = null;
    let coreMat: THREE.ShaderMaterial | null = null;
    let mistMat: THREE.ShaderMaterial | null = null;

    // CPU fallback buffers
    let cpuPos: Float32Array | null = null;
    let cpuVel: Float32Array | null = null;
    let cpuEnergy: Float32Array | null = null;
    let cpuColor: Float32Array | null = null;
    let cpuAlpha: Float32Array | null = null;

    const initGpgpu = () => {
      if (!rtType) return false;
      try {
        const rtOpts: THREE.RenderTargetOptions = {
          minFilter: THREE.NearestFilter,
          magFilter: THREE.NearestFilter,
          format: THREE.RGBAFormat,
          type: rtType,
          depthBuffer: false,
          stencilBuffer: false,
          wrapS: THREE.ClampToEdgeWrapping,
          wrapT: THREE.ClampToEdgeWrapping,
        };

        rtPosA = new THREE.WebGLRenderTarget(texSize, texSize, rtOpts);
        rtPosB = new THREE.WebGLRenderTarget(texSize, texSize, rtOpts);
        rtVelA = new THREE.WebGLRenderTarget(texSize, texSize, rtOpts);
        rtVelB = new THREE.WebGLRenderTarget(texSize, texSize, rtOpts);

        renderer.setRenderTarget(rtPosA);
        const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
        renderer.setRenderTarget(null);
        if (status !== gl.FRAMEBUFFER_COMPLETE) {
          return false;
        }

        homeTex = new THREE.DataTexture(
          figData.homeData,
          texSize,
          texSize,
          THREE.RGBAFormat,
          THREE.FloatType
        );
        homeTex.minFilter = THREE.NearestFilter;
        homeTex.magFilter = THREE.NearestFilter;
        homeTex.needsUpdate = true;

        normalTex = new THREE.DataTexture(
          figData.normalData,
          texSize,
          texSize,
          THREE.RGBAFormat,
          THREE.FloatType
        );
        normalTex.minFilter = THREE.NearestFilter;
        normalTex.magFilter = THREE.NearestFilter;
        normalTex.needsUpdate = true;

        const zeroData = new Float32Array(count * 4);
        zeroTex = new THREE.DataTexture(
          zeroData,
          texSize,
          texSize,
          THREE.RGBAFormat,
          THREE.FloatType
        );
        zeroTex.minFilter = THREE.NearestFilter;
        zeroTex.magFilter = THREE.NearestFilter;
        zeroTex.needsUpdate = true;

        simScene = new THREE.Scene();
        simCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
        const quadGeo = new THREE.PlaneGeometry(2, 2);

        const seedMat = new THREE.ShaderMaterial({
          vertexShader: SIM_VERT,
          fragmentShader: `
            precision highp float;
            uniform sampler2D uSrc;
            uniform float uZeroW;
            varying vec2 vUv;
            void main() {
              vec4 d = texture2D(uSrc, vUv);
              gl_FragColor = vec4(d.xyz, uZeroW > 0.5 ? 0.0 : d.w);
            }
          `,
          uniforms: {
            uSrc: { value: homeTex },
            uZeroW: { value: 1.0 },
          },
        });
        simQuad = new THREE.Mesh(quadGeo, seedMat);
        simScene.add(simQuad);

        renderer.setRenderTarget(rtPosA);
        renderer.render(simScene, simCamera);
        renderer.setRenderTarget(rtPosB);
        renderer.render(simScene, simCamera);

        seedMat.uniforms.uSrc.value = zeroTex;
        renderer.setRenderTarget(rtVelA);
        renderer.render(simScene, simCamera);
        renderer.setRenderTarget(rtVelB);
        renderer.render(simScene, simCamera);
        renderer.setRenderTarget(null);
        seedMat.dispose();

        velMat = new THREE.ShaderMaterial({
          vertexShader: SIM_VERT,
          fragmentShader: VEL_FRAG,
          uniforms: {
            uPosTex: { value: rtPosA.texture },
            uVelTex: { value: rtVelA.texture },
            uHomeTex: { value: homeTex },
            uNormalTex: { value: normalTex },
            uTime: { value: 0 },
            uDt: { value: 0.016 },
            uCursorPos: { value: new THREE.Vector3(99, 99, 0) },
            uCursorVel: { value: new THREE.Vector3(0, 0, 0) },
            uCursorActive: { value: 0 },
            uCursorSpeed: { value: 0 },
          },
        });

        posMat = new THREE.ShaderMaterial({
          vertexShader: SIM_VERT,
          fragmentShader: POS_FRAG,
          uniforms: {
            uPosTex: { value: rtPosA.texture },
            uVelTex: { value: rtVelB.texture },
            uHomeTex: { value: homeTex },
            uDt: { value: 0.016 },
          },
        });

        const positions = new Float32Array(count * 3);
        const refUvs = new Float32Array(count * 2);
        const kinds = new Float32Array(count);

        for (let i = 0; i < count; i++) {
          const x = i % texSize;
          const y = Math.floor(i / texSize);
          refUvs[i * 2 + 0] = (x + 0.5) / texSize;
          refUvs[i * 2 + 1] = (y + 0.5) / texSize;
          positions[i * 3 + 0] = figData.homeData[i * 4 + 0];
          positions[i * 3 + 1] = figData.homeData[i * 4 + 1];
          positions[i * 3 + 2] = figData.homeData[i * 4 + 2];
          kinds[i] = figData.homeData[i * 4 + 3];
        }

        particleGeo = new THREE.BufferGeometry();
        particleGeo.setAttribute(
          "position",
          new THREE.BufferAttribute(positions, 3)
        );
        particleGeo.setAttribute(
          "aRefUv",
          new THREE.BufferAttribute(refUvs, 2)
        );
        particleGeo.setAttribute(
          "aNormalSeed",
          new THREE.BufferAttribute(figData.normalData, 4)
        );
        particleGeo.setAttribute(
          "aMeta",
          new THREE.BufferAttribute(figData.metaData, 4)
        );
        particleGeo.setAttribute("aKind", new THREE.BufferAttribute(kinds, 1));

        // Pass 0: Thick, solid depth-sorted matte desert sand core
        coreMat = new THREE.ShaderMaterial({
          vertexShader: PARTICLE_VERT,
          fragmentShader: PARTICLE_FRAG,
          transparent: true,
          depthWrite: true,
          depthTest: true,
          blending: THREE.NormalBlending,
          uniforms: {
            uPosTex: { value: rtPosA.texture },
            uVelTex: { value: rtVelA.texture },
            uPixelRatio: { value: dpr },
            uScalePx: { value: layout.scalePx },
            uTime: { value: 0 },
            uReveal: { value: 0 },
            uPassMode: { value: 0.0 },
          },
        });

        // Pass 1: Crumbling porous edge flecks & floating right-edge desert dust
        mistMat = new THREE.ShaderMaterial({
          vertexShader: PARTICLE_VERT,
          fragmentShader: PARTICLE_FRAG,
          transparent: true,
          depthWrite: false,
          depthTest: true,
          blending: THREE.NormalBlending,
          uniforms: {
            uPosTex: { value: rtPosA.texture },
            uVelTex: { value: rtVelA.texture },
            uPixelRatio: { value: dpr },
            uScalePx: { value: layout.scalePx },
            uTime: { value: 0 },
            uReveal: { value: 0 },
            uPassMode: { value: 1.0 },
          },
        });

        const corePoints = new THREE.Points(particleGeo, coreMat);
        corePoints.frustumCulled = false;
        corePoints.renderOrder = 1;
        figureGroup.add(corePoints);

        const mistPoints = new THREE.Points(particleGeo, mistMat);
        mistPoints.frustumCulled = false;
        mistPoints.renderOrder = 2;
        figureGroup.add(mistPoints);

        return true;
      } catch {
        return false;
      }
    };

    const initCpuFallback = () => {
      cpuPos = new Float32Array(count * 3);
      cpuVel = new Float32Array(count * 3);
      cpuEnergy = new Float32Array(count);
      cpuColor = new Float32Array(count * 3);
      cpuAlpha = new Float32Array(count);
      const cpuSizes = new Float32Array(count);

      for (let i = 0; i < count; i++) {
        const i4 = i * 4;
        const i3 = i * 3;
        cpuPos[i3 + 0] = figData.homeData[i4 + 0];
        cpuPos[i3 + 1] = figData.homeData[i4 + 1];
        cpuPos[i3 + 2] = figData.homeData[i4 + 2];
        cpuSizes[i] = figData.metaData[i4 + 2];
        cpuColor[i3 + 0] = 0.7;
        cpuColor[i3 + 1] = 0.6;
        cpuColor[i3 + 2] = 0.45;
        cpuAlpha[i] = 0.96;
      }

      particleGeo = new THREE.BufferGeometry();
      particleGeo.setAttribute(
        "position",
        new THREE.BufferAttribute(cpuPos, 3)
      );
      particleGeo.setAttribute("aColor", new THREE.BufferAttribute(cpuColor, 3));
      particleGeo.setAttribute("aAlpha", new THREE.BufferAttribute(cpuAlpha, 1));
      particleGeo.setAttribute("aSize", new THREE.BufferAttribute(cpuSizes, 1));

      coreMat = new THREE.ShaderMaterial({
        vertexShader: CPU_VERT,
        fragmentShader: CPU_FRAG,
        transparent: true,
        depthWrite: true,
        depthTest: true,
        uniforms: {
          uPixelRatio: { value: dpr },
          uScalePx: { value: layout.scalePx },
          uReveal: { value: 0 },
        },
      });
      const pts = new THREE.Points(particleGeo, coreMat);
      pts.frustumCulled = false;
      figureGroup.add(pts);
    };

    useGpgpu = initGpgpu();
    if (!useGpgpu) {
      initCpuFallback();
    }

    const onResize = () => {
      width = container.clientWidth || window.innerWidth;
      height = container.clientHeight || window.innerHeight;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
      renderer.setPixelRatio(nextDpr);
      renderer.setSize(width, height);
      const nextLayout = computeFigureLayout(width, height);
      figureGroup.scale.setScalar(nextLayout.scale);
      figureGroup.position.y = nextLayout.yOffset;
      if (coreMat) {
        coreMat.uniforms.uPixelRatio.value = nextDpr;
        coreMat.uniforms.uScalePx.value = nextLayout.scalePx;
      }
      if (mistMat) {
        mistMat.uniforms.uPixelRatio.value = nextDpr;
        mistMat.uniforms.uScalePx.value = nextLayout.scalePx;
      }
      dustMat.uniforms.uPixelRatio.value = nextDpr;
    };
    window.addEventListener("resize", onResize);

    let rafId = 0;
    let prevTime = performance.now();
    let elapsed = 0;
    let reveal = 0;

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min((now - prevTime) / 1000, 0.04);
      prevTime = now;
      if (!prefersReducedMotion) {
        elapsed += dt;
      }
      reveal = Math.min(1, reveal + dt * 1.4);

      // Restrained sculptural museum parallax
      parallaxSmooth.lerp(parallaxTarget, Math.min(1, dt * 4.5));
      figureGroup.rotation.y = parallaxSmooth.x * 0.065;
      figureGroup.rotation.x = -parallaxSmooth.y * 0.03;
      figureGroup.position.x = parallaxSmooth.x * 0.045;

      const timeSinceMove = now - lastPointerMoveMs;
      const targetActive = hasPointer && timeSinceMove < 260 ? 1.0 : 0.0;
      cursorActive = THREE.MathUtils.lerp(
        cursorActive,
        targetActive,
        Math.min(1, dt * (targetActive > cursorActive ? 16 : 5.5))
      );

      prevCursor.copy(smoothCursor);
      smoothCursor.lerp(rawCursorWorld, Math.min(1, dt * 22));
      const invDt = dt > 0.0001 ? 1 / dt : 60;
      cursorVel.subVectors(smoothCursor, prevCursor).multiplyScalar(invDt);
      const cSpeed = cursorVel.length();
      if (cSpeed > 8.0) {
        cursorVel.multiplyScalar(8.0 / cSpeed);
      }
      const clampedSpeed = Math.min(cSpeed, 8.0);

      dustMat.uniforms.uTime.value = elapsed;

      if (
        useGpgpu &&
        simScene &&
        simCamera &&
        simQuad &&
        velMat &&
        posMat &&
        rtPosA &&
        rtPosB &&
        rtVelA &&
        rtVelB &&
        coreMat &&
        mistMat
      ) {
        velMat.uniforms.uPosTex.value = rtPosA.texture;
        velMat.uniforms.uVelTex.value = rtVelA.texture;
        velMat.uniforms.uTime.value = elapsed;
        velMat.uniforms.uDt.value = dt;
        velMat.uniforms.uCursorPos.value.copy(smoothCursor);
        velMat.uniforms.uCursorVel.value.copy(cursorVel);
        velMat.uniforms.uCursorActive.value = cursorActive;
        velMat.uniforms.uCursorSpeed.value = clampedSpeed;

        simQuad.material = velMat;
        renderer.setRenderTarget(rtVelB);
        renderer.render(simScene, simCamera);

        posMat.uniforms.uPosTex.value = rtPosA.texture;
        posMat.uniforms.uVelTex.value = rtVelB.texture;
        posMat.uniforms.uDt.value = dt;

        simQuad.material = posMat;
        renderer.setRenderTarget(rtPosB);
        renderer.render(simScene, simCamera);
        renderer.setRenderTarget(null);

        const tmpPos = rtPosA;
        rtPosA = rtPosB;
        rtPosB = tmpPos;
        const tmpVel = rtVelA;
        rtVelA = rtVelB;
        rtVelB = tmpVel;

        coreMat.uniforms.uPosTex.value = rtPosA.texture;
        coreMat.uniforms.uVelTex.value = rtVelA.texture;
        coreMat.uniforms.uTime.value = elapsed;
        coreMat.uniforms.uReveal.value = reveal;

        mistMat.uniforms.uPosTex.value = rtPosA.texture;
        mistMat.uniforms.uVelTex.value = rtVelA.texture;
        mistMat.uniforms.uTime.value = elapsed;
        mistMat.uniforms.uReveal.value = reveal;
      } else if (
        !useGpgpu &&
        cpuPos &&
        cpuVel &&
        cpuEnergy &&
        cpuColor &&
        cpuAlpha &&
        particleGeo &&
        coreMat
      ) {
        const cx = smoothCursor.x;
        const cy = smoothCursor.y;
        const cvx = cursorVel.x;
        const cvy = cursorVel.y;
        const rad = 0.34 + Math.min(clampedSpeed * 0.05, 0.22);
        const radSq = rad * rad;

        for (let i = 0; i < count; i++) {
          const i3 = i * 3;
          const i4 = i * 4;
          const hx = figData.homeData[i4 + 0];
          const hy = figData.homeData[i4 + 1];
          const hz = figData.homeData[i4 + 2];
          const kind = figData.homeData[i4 + 3];
          const nx = figData.normalData[i4 + 0];
          const ny = figData.normalData[i4 + 1];
          const nz = figData.normalData[i4 + 2];
          const seed = figData.normalData[i4 + 3];
          const ao = figData.metaData[i4 + 0];
          const isDark = figData.metaData[i4 + 1];
          const temp = figData.metaData[i4 + 3];

          const px = cpuPos[i3 + 0];
          const py = cpuPos[i3 + 1];
          const pz = cpuPos[i3 + 2];

          let ax = (hx - px) * 10.5;
          let ay = (hy - py) * 10.5;
          let az = (hz - pz) * 10.5;

          if (cursorActive > 0.02) {
            const dx = px - cx;
            const dy = py - cy;
            const d2 = dx * dx + dy * dy;
            if (d2 < radSq) {
              const d = Math.sqrt(d2) + 0.001;
              const f = (1 - d / rad) * (1 - d / rad) * cursorActive;
              ax += ((dx / d) * 3.4 + cvx * 2.4) * f;
              ay += ((dy / d) * 3.4 + cvy * 2.4) * f;
              az += (seed - 0.5) * 1.5 * f;
            }
          }

          const vx = (cpuVel[i3 + 0] + ax * dt) * 0.89;
          const vy = (cpuVel[i3 + 1] + ay * dt) * 0.89;
          const vz = (cpuVel[i3 + 2] + az * dt) * 0.89;
          cpuVel[i3 + 0] = vx;
          cpuVel[i3 + 1] = vy;
          cpuVel[i3 + 2] = vz;
          cpuPos[i3 + 0] = px + vx * dt;
          cpuPos[i3 + 1] = py + vy * dt;
          cpuPos[i3 + 2] = pz + vz * dt;

          const dist = Math.hypot(cpuPos[i3 + 0] - hx, cpuPos[i3 + 1] - hy);
          const te = Math.min(1, dist * 1.5);
          const e =
            cpuEnergy[i] +
            (te - cpuEnergy[i]) * Math.min(1, dt * (te > cpuEnergy[i] ? 14 : 2.6));
          cpuEnergy[i] = e;

          const key = Math.max(
            0,
            Math.min(1, (nx * 0.76 + ny * 0.46 + nz * 0.46 + 0.32) / 1.18)
          );
          const shade = (0.3 + key * 0.62) * (0.72 + ao * 0.3) * (isDark > 0.5 ? 0.44 : 1.0);
          cpuColor[i3 + 0] = Math.min(0.96, shade * (0.98 + temp * 0.06) + e * 0.24);
          cpuColor[i3 + 1] = Math.min(0.9, shade * (0.88 + temp * 0.05) + e * 0.22);
          cpuColor[i3 + 2] = Math.min(0.76, shade * (0.68 + temp * 0.04) + e * 0.18);
          cpuAlpha[i] = kind > 0.85 ? 0.72 : 0.99;
        }

        particleGeo.attributes.position.needsUpdate = true;
        particleGeo.attributes.aColor.needsUpdate = true;
        particleGeo.attributes.aAlpha.needsUpdate = true;
        coreMat.uniforms.uReveal.value = reveal;
      }

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerleave", onPointerLeave);

      rtPosA?.dispose();
      rtPosB?.dispose();
      rtVelA?.dispose();
      rtVelB?.dispose();
      homeTex?.dispose();
      normalTex?.dispose();
      zeroTex?.dispose();
      velMat?.dispose();
      posMat?.dispose();
      particleGeo?.dispose();
      coreMat?.dispose();
      mistMat?.dispose();
      dustGeo.dispose();
      dustMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-label="Interactive desert sand particle sculpture"
      className={`pointer-events-none select-none ${className}`}
    />
  );
}
