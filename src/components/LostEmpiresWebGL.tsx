"use client";

import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import gsap from "gsap";
import { buildSandFigureData, type SandFigureData } from "@/lib/buildSandFigureData";
import {
  buildAstrolabeData,
  buildPyramidsData,
  buildPersepolisData,
  buildColosseumData,
} from "@/lib/buildMonumentData";
import {
  buildIrregularCrystalGeometry,
  CRYSTAL_VERT,
  CRYSTAL_FRAG,
  CAUSTICS_VERT,
  CAUSTICS_FRAG,
} from "@/lib/buildCrystalMesh";
import {
  buildAncientGatewayRig,
  buildMonumentPlatformRig,
} from "@/lib/buildGatewayAndPlatform";
import type { WorldId } from "@/lib/historicalData";
import { museumAudio } from "@/lib/museumAudio";

export type ExperienceStage =
  | "loading"
  | "hero"
  | "egypt"
  | "persia"
  | "gateway"
  | "monuments";

export interface LostEmpiresWebGLProps {
  stage: ExperienceStage;
  loadProgress: number; // 0..1
  monumentIndex: number; // 0=Giza, 1=Persepolis, 2=Colosseum
  activeDetailWorld: WorldId | null;
  onCrystalClick: (world: WorldId) => void;
  onCrystalHoverChange?: (world: WorldId | null) => void;
  className?: string;
}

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
/* Unified GPGPU Morphing Velocity & Position Shaders                         */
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
uniform sampler2D uHomeTexA;
uniform sampler2D uHomeTexB;
uniform sampler2D uNormalTexB;
uniform float uMorphT;         // 0 = A, 1 = B
uniform float uMorphSwirl;     // mid-morph organic swirl pulse (0..1)
uniform float uDisperse;       // 0 = solid figure, 1 = sweeping atmospheric desert dust
uniform float uVortex;         // 0 = off, 1 = gateway center luminous sand vortex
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
  vec4 homeA = texture2D(uHomeTexA, vUv);
  vec4 homeB = texture2D(uHomeTexB, vUv);
  vec4 normData = texture2D(uNormalTexB, vUv);

  vec3 pos = posData.xyz;
  vec3 vel = velData.xyz;
  float wake = velData.w;

  vec3 nrm = normData.xyz;
  float seed = normData.w;

  // Staggered per-grain morph curve so sand flows in organic waves rather than rigidly!
  float localMorph = smoothstep(seed * 0.28, 0.72 + seed * 0.28, uMorphT);
  vec3 home = mix(homeA.xyz, homeB.xyz, localMorph);
  float kind = mix(homeA.w, homeB.w, localMorph);

  float isRim = smoothstep(0.84, 0.94, kind);
  float isDust = smoothstep(0.93, 0.99, kind);

  // Determine active target based on mode: Solid Morph vs Atmospheric Disperse vs Gateway Vortex
  vec3 target = home;
  float stiffness = mix(10.5, 5.6, isRim);
  stiffness = mix(stiffness, 3.2, isDust);
  stiffness *= (0.76 + seed * 0.48);

  if (uDisperse > 0.01) {
    // Expand gracefully across full viewport as drifting golden desert wind streams
    float a = seed * 6.28318 * 3.0 + uTime * 0.08;
    float r = 1.6 + fract(seed * 17.3) * 3.6;
    vec3 cloudPos = vec3(
      cos(a) * r * 1.45 + sin(uTime * 0.22 + seed * 9.0) * 0.45,
      sin(a * 0.7) * r * 0.72 + cos(uTime * 0.18 + seed * 11.0) * 0.35,
      (fract(seed * 41.7) - 0.5) * 3.2 - 0.6
    );
    target = mix(target, cloudPos, uDisperse);
    stiffness = mix(stiffness, 2.2, uDisperse);
  }

  if (uVortex > 0.01) {
    // Swirling golden sand vortex spiraling inside the heart of the Ancient Gateway
    float va = seed * 6.28318 * 5.0 - uTime * (1.4 + fract(seed * 13.7) * 1.6);
    float vr = 0.04 + pow(fract(seed * 29.1), 1.65) * 1.35;
    vec3 vortexPos = vec3(
      cos(va) * vr,
      sin(va) * vr,
      -0.8 - (1.0 - vr * 0.45) * 2.8 + sin(uTime * 0.9 + seed * 12.0) * 0.35
    );
    target = mix(target, vortexPos, uVortex);
    stiffness = mix(stiffness, 4.8, uVortex);
  }

  // Gentle idle organic motion keeping core solid & edges alive
  float driftScale = mix(0.005, 0.036, isRim);
  driftScale = mix(driftScale, 0.095, isDust);
  vec3 idleCurl = curlNoise(home * 1.55 + vec3(uTime * 0.18, -uTime * 0.14, seed * 2.1));
  vec3 breeze = vec3(0.025, 0.014, 0.006) * (isRim * 0.65 + isDust * 1.4);
  target += idleCurl * driftScale * (1.0 - uDisperse * 0.5) + breeze * (0.5 + 0.5 * sin(uTime * 0.7 + seed * 10.0));

  vec3 acc = (target - pos) * stiffness;

  // Fluid mid-morph turbulence & vortex swirl so transitions travel dramatically through space!
  if (uMorphSwirl > 0.01) {
    vec3 mCurl = curlNoise(pos * 1.45 + vec3(uTime * 0.65, -uTime * 0.4, seed * 1.8));
    vec3 tangential = vec3(-pos.y, pos.x, 0.25 * (seed - 0.5));
    acc += (mCurl * 4.4 + tangential * 2.1) * uMorphSwirl;
    wake = max(wake, uMorphSwirl * 0.85);
  }

  // Swirling turbulence during active dispersion wake
  if (wake > 0.01) {
    vec3 wakeCurl = curlNoise(pos * 2.1 + vec3(uTime * 0.55, -uTime * 0.35, seed * 0.7));
    acc += wakeCurl * wake * 2.25;
  }

  // Lush cursor parting, directional ribbon drag & swirl (active on Hero & Monuments!)
  if (uCursorActive > 0.01 && uDisperse < 0.45 && uVortex < 0.45) {
    vec3 delta = pos - uCursorPos;
    vec3 scaled = vec3(delta.x, delta.y, delta.z * 0.42);
    float dist = length(scaled);

    float radius = 0.34 + min(uCursorSpeed * 0.055, 0.24);
    if (dist < radius) {
      float falloff = 1.0 - smoothstep(0.0, radius, dist);
      float influence = falloff * falloff * uCursorActive;

      float speedNorm = clamp(uCursorSpeed / 3.8, 0.0, 1.0);
      vec3 dirOut = dist > 0.001
        ? normalize(vec3(delta.x, delta.y, delta.z * 0.25 + nrm.z * 0.2))
        : vec3(0.0, 1.0, 0.15);

      vec3 flowDir = uCursorSpeed > 0.1 ? normalize(uCursorVel) : dirOut;
      vec3 perp = vec3(-flowDir.y, flowDir.x, 0.22 * (seed - 0.5));
      float curlSign = sin(dot(pos.xy, vec2(4.5, -3.8)) + uTime * 2.6);

      vec3 radialPart = dirOut * (3.1 + speedNorm * 3.4 + seed * 1.25);
      vec3 velDrag = uCursorVel * (2.6 + seed * 1.15);
      vec3 swirlKick = perp * (1.8 + uCursorSpeed * 1.15) * curlSign;
      vec3 noiseKick = curlNoise(pos * 2.7 + vec3(uTime * 1.0)) * (1.85 + speedNorm * 1.85);

      float weight = 0.85 + isRim * 0.25 + isDust * 0.35 + (seed - 0.5) * 0.32;
      acc += (radialPart + velDrag + swirlKick + noiseKick) * influence * weight;
      wake = min(1.0, wake + influence * (0.62 + speedNorm * 0.55));
    }
  }

  vel += acc * uDt;

  float damp = mix(0.885, 0.914, isDust);
  damp = mix(damp, 0.924, max(wake, uMorphSwirl));
  vel *= pow(damp, uDt * 60.0);

  float spd = length(vel);
  if (spd > 6.2) {
    vel *= 6.2 / spd;
  }

  wake = max(0.0, wake - uDt * 1.55);

  gl_FragColor = vec4(vel, wake);
}
`;

const POS_FRAG = /* glsl */ `
precision highp float;

uniform sampler2D uPosTex;
uniform sampler2D uVelTex;
uniform sampler2D uHomeTexA;
uniform sampler2D uHomeTexB;
uniform float uMorphT;
uniform float uDisperse;
uniform float uVortex;
uniform float uDt;

varying vec2 vUv;

void main() {
  vec4 posData = texture2D(uPosTex, vUv);
  vec4 velData = texture2D(uVelTex, vUv);
  vec4 homeA = texture2D(uHomeTexA, vUv);
  vec4 homeB = texture2D(uHomeTexB, vUv);

  vec3 pos = posData.xyz;
  float energy = posData.w;
  vec3 vel = velData.xyz;
  float wake = velData.w;
  vec3 home = mix(homeA.xyz, homeB.xyz, uMorphT);

  pos += vel * uDt;

  // Guard tether only when in sculpted mode (free to expand during disperse/vortex)
  float dist = length(pos - home);
  if (uDisperse < 0.2 && uVortex < 0.2 && dist > 2.3) {
    pos = home + (pos - home) * (2.3 / dist);
    dist = 2.3;
  }

  float speed = length(vel);
  float targetEnergy = clamp(dist * 1.35 + speed * 0.24 + wake * 0.65, 0.0, 1.0);
  if (uDisperse > 0.3 || uVortex > 0.3) {
    targetEnergy = max(targetEnergy, 0.42);
  }
  float rate = targetEnergy > energy ? 14.0 : 2.6;
  energy = mix(energy, targetEnergy, clamp(uDt * rate, 0.0, 1.0));

  gl_FragColor = vec4(pos, energy);
}
`;

/* -------------------------------------------------------------------------- */
/* Unified Two-Pass Matte Desert Sand Particle Render Shaders                 */
/* -------------------------------------------------------------------------- */
const PARTICLE_VERT = /* glsl */ `
attribute vec2 aRefUv;

uniform sampler2D uPosTex;
uniform sampler2D uVelTex;
uniform sampler2D uHomeTexA;
uniform sampler2D uHomeTexB;
uniform sampler2D uNormTexA;
uniform sampler2D uNormTexB;
uniform sampler2D uMetaTexA;
uniform sampler2D uMetaTexB;
uniform float uMorphT;
uniform float uDisperse;
uniform float uVortex;
uniform float uPixelRatio;
uniform float uScalePx;
uniform float uTime;
uniform float uReveal;
uniform float uPassMode;       // 0.0 = solid core, 1.0 = crumbling edge / floating dust
uniform float uMonumentMode;   // 0.0 = Hero bust, 1.0 = Monument / Astrolabe crispness

varying vec3 vColor;
varying float vAlpha;
varying float vSeed;
varying float vPassMode;

void main() {
  vec4 homeA = texture2D(uHomeTexA, aRefUv);
  vec4 homeB = texture2D(uHomeTexB, aRefUv);
  vec4 normA = texture2D(uNormTexA, aRefUv);
  vec4 normB = texture2D(uNormTexB, aRefUv);
  vec4 metaA = texture2D(uMetaTexA, aRefUv);
  vec4 metaB = texture2D(uMetaTexB, aRefUv);

  float seed = normB.w;
  float localMorph = smoothstep(seed * 0.28, 0.72 + seed * 0.28, uMorphT);
  float kind = mix(homeA.w, homeB.w, localMorph);

  bool isCore = kind < 0.85;
  // During dispersed crystal stages, let only sparse ambient dust remain visible (clean crisp frame!)
  if (uDisperse > 0.55 && isCore && fract(seed * 19.3) > 0.14) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    vAlpha = 0.0;
    return;
  }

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

  vec3 nrm = normalize(mix(normA.xyz, normB.xyz, localMorph) + vec3(0.0001));
  float ao = mix(metaA.x, metaB.x, localMorph);
  float isDarkFleck = mix(metaA.y, metaB.y, localMorph);
  float grainScale = mix(metaA.z, metaB.z, localMorph);
  float colorTemp = mix(metaA.w, metaB.w, localMorph);

  float isDust = smoothstep(0.93, 0.99, kind);

  // Warm upper-right museum spotlight
  vec3 lightDir = normalize(vec3(0.76, 0.48, 0.46));
  float ndotl = dot(nrm, lightDir);
  float keyLight = smoothstep(-0.32, 0.86, ndotl);

  float viewRim = pow(clamp(1.0 - max(nrm.z, 0.0), 0.0, 1.0), 2.0);
  float rightSide = smoothstep(-0.35, 0.65, nrm.x + nrm.y * 0.25);
  float rimLight = viewRim * rightSide * 0.24;

  // Authentic matte desert sand palette
  vec3 shadowSand = mix(vec3(0.26, 0.20, 0.14),  vec3(0.35, 0.27, 0.19), colorTemp);
  vec3 midSand    = mix(vec3(0.59, 0.49, 0.36),  vec3(0.69, 0.58, 0.43), colorTemp);
  vec3 litSand    = mix(vec3(0.87, 0.77, 0.59),  vec3(0.93, 0.84, 0.67), colorTemp);

  vec3 baseCol = mix(shadowSand, midSand, smoothstep(0.0, 0.48, keyLight));
  baseCol = mix(baseCol, litSand, smoothstep(0.34, 1.0, keyLight));
  baseCol *= mix(0.70, 1.04, ao);
  baseCol += vec3(0.92, 0.80, 0.60) * rimLight;

  if (isDarkFleck > 0.5) {
    baseCol *= mix(0.36, 0.54, colorTemp);
  } else {
    baseCol *= 0.90 + seed * 0.20;
  }

  // Slight bottom softening ONLY on Hero bust so "Enter gallery" stays crisp
  if (uMonumentMode < 0.5) {
    float bottomSoft = smoothstep(-1.76, -1.22, pos.y);
    baseCol *= mix(0.78, 1.0, bottomSoft);
  }

  // Warmer golden glow in Gateway vortex or when displaced by cursor
  float react = clamp(energy * 0.95 + speed * 0.07, 0.0, 1.0);
  vec3 dispersedWarm = mix(vec3(0.93, 0.85, 0.68), vec3(0.98, 0.92, 0.79), colorTemp);
  float reactWeight = isDarkFleck > 0.5 ? 0.18 : 0.64;
  vColor = mix(baseCol, dispersedWarm, smoothstep(0.06, 0.86, react) * reactWeight);

  if (uVortex > 0.1) {
    vec3 vortexGold = mix(vec3(0.92, 0.76, 0.46), vec3(1.0, 0.94, 0.80), smoothstep(1.2, 0.0, length(pos.xy)));
    vColor = mix(vColor, vortexGold, uVortex * 0.78);
  }

  // Alpha
  float baseAlpha = isCore
    ? 0.99
    : mix(0.84, 0.62 + 0.18 * sin(uTime * 0.9 + seed * 14.0), isDust);
  // Subtle translucent atmospheric dust when dispersed during crystal scenes
  baseAlpha *= mix(1.0, 0.46, uDisperse);
  vAlpha = baseAlpha * uReveal;

  vec3 finalPos = pos;
  finalPos.y += sin(uTime * 0.65) * mix(0.008, 0.028, uMonumentMode);

  vec4 mvPosition = modelViewMatrix * vec4(finalPos, 1.0);
  gl_Position = projectionMatrix * mvPosition;

  // Dense solid core grains at rest -> crisp fine tumbling sand grains when dispersed/morphing!
  float depthScale = uScalePx / max(1.5, -mvPosition.z);
  float monumentGrainTune = mix(1.0, 0.74, uMonumentMode);
  float restSize = isCore
    ? grainScale * mix(1.0, 0.42, isDarkFleck) * monumentGrainTune
    : grainScale * mix(0.54, 0.42, isDust);
  float dispersedScale = isCore
    ? mix(1.0, 0.52, max(smoothstep(0.05, 0.72, react), max(uDisperse, uVortex)))
    : mix(1.0, 0.75, uDisperse);
  float pointSz = restSize * dispersedScale;

  gl_PointSize = clamp(pointSz * depthScale * uPixelRatio, 1.25, 11.2 * uPixelRatio);

  vSeed = seed;
  vPassMode = uPassMode;
}
`;

const PARTICLE_FRAG = /* glsl */ `
precision highp float;

varying vec3 vColor;
varying float vAlpha;
varying float vSeed;
varying float vPassMode;

void main() {
  if (vAlpha < 0.01) discard;

  vec2 uv = gl_PointCoord - 0.5;
  float angle = vSeed * 6.28318;
  float ca = cos(angle), sa = sin(angle);
  vec2 ruv = vec2(uv.x * ca - uv.y * sa, uv.x * sa + uv.y * ca);
  ruv.x *= 0.86 + fract(vSeed * 19.7) * 0.28;
  float d = length(ruv);

  if (vPassMode < 0.5) {
    float mask = smoothstep(0.50, 0.26, d);
    if (mask < 0.34) discard;
    float facet = 0.92 + 0.16 * clamp((ruv.x * 0.7 - ruv.y * 0.7) + 0.35, 0.0, 1.0);
    gl_FragColor = vec4(vColor * facet, clamp(mask * vAlpha, 0.0, 1.0));
  } else {
    float a = smoothstep(0.49, 0.15, d) * vAlpha;
    if (a < 0.02) discard;
    float facet = 0.90 + 0.18 * clamp((ruv.x * 0.65 - ruv.y * 0.65) + 0.35, 0.0, 1.0);
    gl_FragColor = vec4(vColor * facet, a);
  }
}
`;

/* -------------------------------------------------------------------------- */
/* Ambient Drifting Museum Dust Shader                                        */
/* -------------------------------------------------------------------------- */
const DUST_VERT = /* glsl */ `
attribute float aSeed;
uniform float uTime;
uniform float uPixelRatio;
uniform float uSpeed;
varying float vAlpha;
varying vec3 vColor;

void main() {
  vec3 p = position;
  p.x += sin(uTime * 0.16 + aSeed * 19.0) * 0.28 + uTime * 0.024 * (aSeed - 0.35);
  p.y += cos(uTime * 0.13 + aSeed * 13.0) * 0.22 + mod(uTime * 0.04 * (0.4 + aSeed) + aSeed * 6.0, 6.0) - 3.0;
  p.z += mod(uTime * uSpeed * (0.5 + aSeed), 8.0) - 4.0;
  p.x = mod(p.x + 5.8, 11.6) - 5.8;
  p.y = mod(p.y + 3.4, 6.8) - 3.4;

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;

  float upperRight = smoothstep(-1.5, 4.2, p.x * 0.7 + p.y * 0.85);
  vColor = mix(vec3(0.78, 0.66, 0.48), vec3(0.98, 0.85, 0.60), upperRight);
  vAlpha = (0.10 + 0.24 * upperRight) * (0.45 + 0.55 * sin(uTime * 0.85 + aSeed * 31.0));
  gl_PointSize = clamp((1.1 + aSeed * 2.5) * uPixelRatio * (5.4 / max(1.6, -mv.z)), 1.0, 4.8 * uPixelRatio);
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
/* Helper: Pack SandFigureData into 3 NearestFilter Float32 DataTextures      */
/* -------------------------------------------------------------------------- */
interface ShapeTextures {
  home: THREE.DataTexture;
  norm: THREE.DataTexture;
  meta: THREE.DataTexture;
}

function makeShapeTextures(data: SandFigureData): ShapeTextures {
  const mk = (arr: Float32Array) => {
    const tex = new THREE.DataTexture(
      arr,
      data.texSize,
      data.texSize,
      THREE.RGBAFormat,
      THREE.FloatType
    );
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.needsUpdate = true;
    return tex;
  };
  return {
    home: mk(data.homeData),
    norm: mk(data.normalData),
    meta: mk(data.metaData),
  };
}

export default function LostEmpiresWebGL({
  stage,
  loadProgress,
  monumentIndex,
  activeDetailWorld,
  onCrystalClick,
  onCrystalHoverChange,
  className = "",
}: LostEmpiresWebGLProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  // Refs synced from React props without re-creating WebGL context
  const stageRef = useRef<ExperienceStage>(stage);
  const prevStageRef = useRef<ExperienceStage>(stage);
  const loadProgressRef = useRef<number>(loadProgress);
  const monumentIdxRef = useRef<number>(monumentIndex);
  const detailWorldRef = useRef<WorldId | null>(activeDetailWorld);
  const onCrystalClickRef = useRef(onCrystalClick);
  const onCrystalHoverRef = useRef(onCrystalHoverChange);

  onCrystalClickRef.current = onCrystalClick;
  onCrystalHoverRef.current = onCrystalHoverChange;
  loadProgressRef.current = loadProgress;
  detailWorldRef.current = activeDetailWorld;

  // Imperative bridge so prop changes trigger smooth GSAP choreography inside WebGL!
  const controllerRef = useRef<{
    transitionToStage: (next: ExperienceStage, prev: ExperienceStage) => void;
    morphMonument: (nextIdx: number) => void;
    setDetailZoom: (world: WorldId | null) => void;
  } | null>(null);

  useEffect(() => {
    const prev = prevStageRef.current;
    stageRef.current = stage;
    if (prev !== stage) {
      prevStageRef.current = stage;
      controllerRef.current?.transitionToStage(stage, prev);
    }
  }, [stage]);

  useEffect(() => {
    if (monumentIdxRef.current !== monumentIndex) {
      monumentIdxRef.current = monumentIndex;
      controllerRef.current?.morphMonument(monumentIndex);
    }
  }, [monumentIndex]);

  useEffect(() => {
    controllerRef.current?.setDetailZoom(activeDetailWorld);
  }, [activeDetailWorld]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    let width = container.clientWidth || window.innerWidth;
    let height = container.clientHeight || window.innerHeight;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
      premultipliedAlpha: false,
    });
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 60);
    camera.position.set(0, 0, 5.5);

    // Warm museum lighting rig shared across Crystals, Gateway Bronze Rings & Platform
    const ambientLight = new THREE.AmbientLight("#6b5338", 1.15);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight("#ffe0a6", 2.8);
    keyLight.position.set(6.5, 5.2, 5.5);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight("#c99854", 1.1);
    rimLight.position.set(-5.0, -2.5, 3.0);
    scene.add(rimLight);

    const gatewayPointLight = new THREE.PointLight("#ffcf7a", 3.5, 18, 1.4);
    gatewayPointLight.position.set(0, 0, -9.0);
    scene.add(gatewayPointLight);

    // ------------------------------------------------------------------------
    // 1. UNIFIED 102,400-PARTICLE GPGPU MORPH SYSTEM
    // ------------------------------------------------------------------------
    const gl = renderer.getContext();
    const isWebGL2 = renderer.capabilities.isWebGL2;
    const canFloat =
      isWebGL2 && Boolean(gl.getExtension("EXT_color_buffer_float"));
    const canHalfFloat =
      (isWebGL2 && Boolean(gl.getExtension("EXT_color_buffer_half_float"))) ||
      (!isWebGL2 && Boolean(gl.getExtension("OES_texture_half_float")));
    const rtType = canFloat
      ? THREE.FloatType
      : canHalfFloat
        ? THREE.HalfFloatType
        : THREE.HalfFloatType;

    const texSize = 320; // 320 x 320 = 102,400 particles!
    const count = texSize * texSize;

    // Generate all 5 morph targets deterministically once on boot
    const shapeAstrolabe = makeShapeTextures(buildAstrolabeData(texSize));
    const shapeHero = makeShapeTextures(buildSandFigureData(texSize));
    const shapePyramids = makeShapeTextures(buildPyramidsData(texSize));
    const shapePersepolis = makeShapeTextures(buildPersepolisData(texSize));
    const shapeColosseum = makeShapeTextures(buildColosseumData(texSize));
    const monumentShapes = [shapePyramids, shapePersepolis, shapeColosseum];

    let currentShape: ShapeTextures =
      stageRef.current === "loading" ? shapeAstrolabe : shapeHero;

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

    let rtPosA = new THREE.WebGLRenderTarget(texSize, texSize, rtOpts);
    let rtPosB = new THREE.WebGLRenderTarget(texSize, texSize, rtOpts);
    let rtVelA = new THREE.WebGLRenderTarget(texSize, texSize, rtOpts);
    let rtVelB = new THREE.WebGLRenderTarget(texSize, texSize, rtOpts);

    const zeroData = new Float32Array(count * 4);
    const zeroTex = new THREE.DataTexture(
      zeroData,
      texSize,
      texSize,
      THREE.RGBAFormat,
      THREE.FloatType
    );
    zeroTex.minFilter = THREE.NearestFilter;
    zeroTex.magFilter = THREE.NearestFilter;
    zeroTex.needsUpdate = true;

    const simScene = new THREE.Scene();
    const simCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const simQuadGeo = new THREE.PlaneGeometry(2, 2);

    // Seed initial particle state (slightly dispersed if starting on loading!)
    const seedMat = new THREE.ShaderMaterial({
      vertexShader: SIM_VERT,
      fragmentShader: `
        precision highp float;
        uniform sampler2D uSrc;
        uniform float uSpread;
        varying vec2 vUv;
        void main() {
          vec4 d = texture2D(uSrc, vUv);
          float a = vUv.x * 62.83 + vUv.y * 19.7;
          vec3 jitter = vec3(cos(a), sin(a * 0.7), sin(a * 1.3)) * uSpread;
          gl_FragColor = vec4(d.xyz + jitter, 0.0);
        }
      `,
      uniforms: {
        uSrc: { value: currentShape.home },
        uSpread: { value: stageRef.current === "loading" ? 1.45 : 0.0 },
      },
    });
    const simQuad = new THREE.Mesh(simQuadGeo, seedMat);
    simScene.add(simQuad);

    renderer.setRenderTarget(rtPosA);
    renderer.render(simScene, simCamera);
    renderer.setRenderTarget(rtPosB);
    renderer.render(simScene, simCamera);

    seedMat.uniforms.uSrc.value = zeroTex;
    seedMat.uniforms.uSpread.value = 0.0;
    renderer.setRenderTarget(rtVelA);
    renderer.render(simScene, simCamera);
    renderer.setRenderTarget(rtVelB);
    renderer.render(simScene, simCamera);
    renderer.setRenderTarget(null);
    seedMat.dispose();

    const velMat = new THREE.ShaderMaterial({
      vertexShader: SIM_VERT,
      fragmentShader: VEL_FRAG,
      uniforms: {
        uPosTex: { value: rtPosA.texture },
        uVelTex: { value: rtVelA.texture },
        uHomeTexA: { value: currentShape.home },
        uHomeTexB: { value: currentShape.home },
        uNormalTexB: { value: currentShape.norm },
        uMorphT: { value: 1.0 },
        uMorphSwirl: { value: 0.0 },
        uDisperse: { value: stageRef.current === "loading" ? 0.65 : 0.0 },
        uVortex: { value: 0.0 },
        uTime: { value: 0 },
        uDt: { value: 0.016 },
        uCursorPos: { value: new THREE.Vector3(99, 99, 0) },
        uCursorVel: { value: new THREE.Vector3(0, 0, 0) },
        uCursorActive: { value: 0 },
        uCursorSpeed: { value: 0 },
      },
    });

    const posMat = new THREE.ShaderMaterial({
      vertexShader: SIM_VERT,
      fragmentShader: POS_FRAG,
      uniforms: {
        uPosTex: { value: rtPosA.texture },
        uVelTex: { value: rtVelB.texture },
        uHomeTexA: { value: currentShape.home },
        uHomeTexB: { value: currentShape.home },
        uMorphT: { value: 1.0 },
        uDisperse: { value: stageRef.current === "loading" ? 0.65 : 0.0 },
        uVortex: { value: 0.0 },
        uDt: { value: 0.016 },
      },
    });

    const refUvs = new Float32Array(count * 2);
    const dummyPos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      refUvs[i * 2 + 0] = ((i % texSize) + 0.5) / texSize;
      refUvs[i * 2 + 1] = (Math.floor(i / texSize) + 0.5) / texSize;
    }

    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute("position", new THREE.BufferAttribute(dummyPos, 3));
    particleGeo.setAttribute("aRefUv", new THREE.BufferAttribute(refUvs, 2));

    const computeLayout = (w: number, h: number) => {
      const aspect = w / Math.max(h, 1);
      const isShortLandscape = h < 500 && aspect > 1.25;
      // Preserve desktop (>= 1.15 aspect) 100% unchanged; gracefully fit narrow portrait mobile screens!
      const narrowFit = aspect < 1.15 ? THREE.MathUtils.clamp(aspect / 1.08, 0.56, 0.94) : 1.0;
      const figScale = isShortLandscape
        ? 0.84
        : aspect < 1.15
          ? THREE.MathUtils.clamp(0.68 + aspect * 0.2, 0.76, 0.90)
          : aspect < 1.45
            ? 0.96
            : 1.0;
      const monumentScale = isShortLandscape
        ? 0.82
        : aspect < 1.15
          ? narrowFit * 0.96
          : figScale * 1.06;
      const crystalScale = isShortLandscape ? 0.78 : aspect < 1.15 ? narrowFit * 0.92 : 1.0;
      const gatewayScale = isShortLandscape ? 0.84 : aspect < 1.15 ? narrowFit * 0.94 : 1.0;
      const platformScale = isShortLandscape ? 0.82 : aspect < 1.15 ? narrowFit * 0.96 : 1.0;
      const scalePx = Math.max(20, Math.min(46, (Math.min(h, w * 1.15) / 900) * 37.5));
      return { figScale, monumentScale, crystalScale, gatewayScale, platformScale, scalePx };
    };
    const initLayout = computeLayout(width, height);

    const makeRenderMat = (passMode: number) =>
      new THREE.ShaderMaterial({
        vertexShader: PARTICLE_VERT,
        fragmentShader: PARTICLE_FRAG,
        transparent: true,
        depthWrite: passMode < 0.5,
        depthTest: true,
        blending: THREE.NormalBlending,
        uniforms: {
          uPosTex: { value: rtPosA.texture },
          uVelTex: { value: rtVelA.texture },
          uHomeTexA: { value: currentShape.home },
          uHomeTexB: { value: currentShape.home },
          uNormTexA: { value: currentShape.norm },
          uNormTexB: { value: currentShape.norm },
          uMetaTexA: { value: currentShape.meta },
          uMetaTexB: { value: currentShape.meta },
          uMorphT: { value: 1.0 },
          uDisperse: { value: stageRef.current === "loading" ? 0.65 : 0.0 },
          uVortex: { value: 0.0 },
          uPixelRatio: { value: dpr },
          uScalePx: { value: initLayout.scalePx },
          uTime: { value: 0 },
          uReveal: { value: 1.0 },
          uPassMode: { value: passMode },
          uMonumentMode: { value: stageRef.current === "loading" ? 1.0 : 0.0 },
        },
      });

    const coreMat = makeRenderMat(0.0);
    const mistMat = makeRenderMat(1.0);

    const particleGroup = new THREE.Group();
    particleGroup.scale.setScalar(initLayout.figScale);
    const corePoints = new THREE.Points(particleGeo, coreMat);
    corePoints.frustumCulled = false;
    corePoints.renderOrder = 2;
    const mistPoints = new THREE.Points(particleGeo, mistMat);
    mistPoints.frustumCulled = false;
    mistPoints.renderOrder = 3;
    particleGroup.add(corePoints, mistPoints);
    scene.add(particleGroup);

    // ------------------------------------------------------------------------
    // 2. FLOATING IRREGULAR 3D GLASS CRYSTALS (EGYPT & PERSIA) + CAUSTICS
    // ------------------------------------------------------------------------
    const texLoader = new THREE.TextureLoader();
    const egyptTex = texLoader.load("/assets/world-egypt-sphinx.png");
    egyptTex.colorSpace = THREE.SRGBColorSpace;
    const persiaTex = texLoader.load("/assets/world-persia-gate.png");
    persiaTex.colorSpace = THREE.SRGBColorSpace;

    const egyptCrystalGeo = buildIrregularCrystalGeometry("egypt");
    const egyptCrystalMat = new THREE.ShaderMaterial({
      vertexShader: CRYSTAL_VERT,
      fragmentShader: CRYSTAL_FRAG,
      transparent: true,
      depthWrite: true,
      side: THREE.FrontSide,
      uniforms: {
        uDioramaTex: { value: egyptTex },
        uTime: { value: 0 },
        uOpacity: { value: 0 },
        uParallax: { value: new THREE.Vector2(0, 0) },
        uHoverLocal: { value: new THREE.Vector2(9, 9) },
        uHoverStrength: { value: 0 },
        uTintColor: { value: new THREE.Color("#f0be74") },
        uRimGold: { value: new THREE.Color("#ffdfa0") },
        uTiltUv: { value: 0.0 },
      },
    });
    const egyptCrystalMesh = new THREE.Mesh(egyptCrystalGeo, egyptCrystalMat);
    egyptCrystalMesh.userData.worldId = "egypt";

    const egyptCausticGeo = new THREE.PlaneGeometry(3.4, 1.55);
    egyptCausticGeo.rotateX(-Math.PI * 0.43);
    const egyptCausticMat = new THREE.ShaderMaterial({
      vertexShader: CAUSTICS_VERT,
      fragmentShader: CAUSTICS_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0 },
        uColor: { value: new THREE.Color("#f0bf72") },
      },
    });
    const egyptCausticMesh = new THREE.Mesh(egyptCausticGeo, egyptCausticMat);
    egyptCausticMesh.position.set(0, -1.55, 0.1);

    const egyptGroup = new THREE.Group();
    egyptGroup.add(egyptCrystalMesh, egyptCausticMesh);
    egyptGroup.position.set(0, -4.5, -1.5);
    egyptGroup.scale.setScalar(initLayout.crystalScale);
    egyptGroup.visible = false;
    scene.add(egyptGroup);

    const persiaCrystalGeo = buildIrregularCrystalGeometry("persia");
    const persiaCrystalMat = new THREE.ShaderMaterial({
      vertexShader: CRYSTAL_VERT,
      fragmentShader: CRYSTAL_FRAG,
      transparent: true,
      depthWrite: true,
      side: THREE.FrontSide,
      uniforms: {
        uDioramaTex: { value: persiaTex },
        uTime: { value: 0 },
        uOpacity: { value: 0 },
        uParallax: { value: new THREE.Vector2(0, 0) },
        uHoverLocal: { value: new THREE.Vector2(9, 9) },
        uHoverStrength: { value: 0 },
        uTintColor: { value: new THREE.Color("#c9be7c") },
        uRimGold: { value: new THREE.Color("#f6e09e") },
        uTiltUv: { value: 0.14 },
      },
    });
    const persiaCrystalMesh = new THREE.Mesh(persiaCrystalGeo, persiaCrystalMat);
    persiaCrystalMesh.userData.worldId = "persia";

    const persiaCausticGeo = new THREE.PlaneGeometry(3.4, 1.55);
    persiaCausticGeo.rotateX(-Math.PI * 0.43);
    const persiaCausticMat = new THREE.ShaderMaterial({
      vertexShader: CAUSTICS_VERT,
      fragmentShader: CAUSTICS_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0 },
        uColor: { value: new THREE.Color("#d9c27a") },
      },
    });
    const persiaCausticMesh = new THREE.Mesh(persiaCausticGeo, persiaCausticMat);
    persiaCausticMesh.position.set(0, -1.58, 0.1);

    const persiaGroup = new THREE.Group();
    persiaGroup.add(persiaCrystalMesh, persiaCausticMesh);
    persiaGroup.position.set(0, -4.5, -1.5);
    persiaGroup.scale.setScalar(initLayout.crystalScale);
    persiaGroup.visible = false;
    scene.add(persiaGroup);

    // Golden crystal hover spark emitter (streams glowing sparks off hovered crystal facet!)
    const sparkCount = 90;
    const sparkPos = new Float32Array(sparkCount * 3);
    const sparkVel = new Float32Array(sparkCount * 3);
    const sparkLife = new Float32Array(sparkCount);
    for (let i = 0; i < sparkCount; i++) {
      sparkLife[i] = 0;
      sparkPos[i * 3 + 2] = 99;
    }
    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute("position", new THREE.BufferAttribute(sparkPos, 3));
    sparkGeo.setAttribute("aLife", new THREE.BufferAttribute(sparkLife, 1));
    const sparkMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uPixelRatio: { value: dpr } },
      vertexShader: `
        attribute float aLife;
        uniform float uPixelRatio;
        varying float vLife;
        void main() {
          vLife = aLife;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp((1.5 + aLife * 3.0) * uPixelRatio, 0.0, 6.0 * uPixelRatio);
        }
      `,
      fragmentShader: `
        precision highp float;
        varying float vLife;
        void main() {
          if (vLife <= 0.01) discard;
          float d = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.08, d) * vLife;
          gl_FragColor = vec4(1.0, 0.88, 0.58, a * 0.9);
        }
      `,
    });
    const sparkPoints = new THREE.Points(sparkGeo, sparkMat);
    sparkPoints.frustumCulled = false;
    scene.add(sparkPoints);
    let sparkCursorIdx = 0;

    // ------------------------------------------------------------------------
    // 3. ANCIENT GATEWAY TUNNEL & MONUMENT BRONZE PLATFORM
    // ------------------------------------------------------------------------
    const gatewayRig = buildAncientGatewayRig();
    gatewayRig.group.visible = false;
    gatewayRig.group.position.set(0, 0, -14);
    gatewayRig.group.scale.setScalar(initLayout.gatewayScale);
    scene.add(gatewayRig.group);

    const platformRig = buildMonumentPlatformRig();
    platformRig.group.visible = false;
    platformRig.group.position.set(0, -3.2, -0.15);
    platformRig.group.scale.setScalar(initLayout.platformScale);
    scene.add(platformRig.group);

    // ------------------------------------------------------------------------
    // 4. AMBIENT MUSEUM DUST MOTES
    // ------------------------------------------------------------------------
    const dustCount = 280;
    const dustPos = new Float32Array(dustCount * 3);
    const dustSeeds = new Float32Array(dustCount);
    for (let i = 0; i < dustCount; i++) {
      dustPos[i * 3 + 0] = (Math.random() - 0.5) * 11.4;
      dustPos[i * 3 + 1] = (Math.random() - 0.5) * 6.4;
      dustPos[i * 3 + 2] = (Math.random() - 0.5) * 6.5;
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
        uSpeed: { value: 0.12 },
      },
    });
    scene.add(new THREE.Points(dustGeo, dustMat));

    // ------------------------------------------------------------------------
    // 5. ANIMATED STATE OBJECTS & GSAP CHOREOGRAPHY ENGINE
    // ------------------------------------------------------------------------
    const simState = {
      morphT: 1.0,
      morphSwirl: 0.0,
      disperse: stageRef.current === "loading" ? 0.65 : 0.0,
      vortex: 0.0,
      monumentMode: stageRef.current === "loading" ? 1.0 : 0.0,
      dustSpeed: 0.12,
      camZ: 5.5,
      camY: 0,
      camFov: 34,
      particleScale: initLayout.figScale,
      particleY: 0,
      monumentSpin: 0,
    };

    const triggerShapeMorph = (
      nextShape: ShapeTextures,
      duration = 1.55,
      swirlPeak = 0.85
    ) => {
      const prevShape = currentShape;
      currentShape = nextShape;

      velMat.uniforms.uHomeTexA.value = prevShape.home;
      velMat.uniforms.uHomeTexB.value = nextShape.home;
      velMat.uniforms.uNormalTexB.value = nextShape.norm;
      posMat.uniforms.uHomeTexA.value = prevShape.home;
      posMat.uniforms.uHomeTexB.value = nextShape.home;

      [coreMat, mistMat].forEach((m) => {
        m.uniforms.uHomeTexA.value = prevShape.home;
        m.uniforms.uHomeTexB.value = nextShape.home;
        m.uniforms.uNormTexA.value = prevShape.norm;
        m.uniforms.uNormTexB.value = nextShape.norm;
        m.uniforms.uMetaTexA.value = prevShape.meta;
        m.uniforms.uMetaTexB.value = nextShape.meta;
      });

      gsap.killTweensOf(simState, "morphT,morphSwirl");
      simState.morphT = 0;
      gsap.to(simState, {
        morphT: 1,
        duration,
        ease: "power2.inOut",
      });
      gsap.fromTo(
        simState,
        { morphSwirl: 0 },
        {
          morphSwirl: swirlPeak,
          duration: duration * 0.42,
          ease: "power2.out",
          yoyo: true,
          repeat: 1,
        }
      );
    };

    const activeTl = { current: null as gsap.core.Timeline | null };

    const transitionToStage = (next: ExperienceStage, prev: ExperienceStage) => {
      if (activeTl.current) {
        activeTl.current.kill();
      }
      const tl = gsap.timeline();
      activeTl.current = tl;

      const curLayout = computeLayout(width, height);

      if (next === "hero") {
        // Loading -> Hero OR Egypt -> Hero
        egyptGroup.visible = prev === "egypt";
        if (prev === "egypt") {
          tl.to(egyptGroup.position, { y: -4.2, z: -1.4, duration: 1.0, ease: "power3.in" }, 0);
          tl.to(egyptCrystalMat.uniforms.uOpacity, { value: 0, duration: 0.85 }, 0);
          tl.to(egyptCausticMat.uniforms.uOpacity, { value: 0, duration: 0.7 }, 0);
          tl.call(() => {
            egyptGroup.visible = false;
          }, [], 1.0);
        }
        persiaGroup.visible = false;
        gatewayRig.group.visible = false;
        platformRig.group.visible = false;

        triggerShapeMorph(shapeHero, prev === "loading" ? 1.55 : 1.25, 0.9);
        tl.to(
          simState,
          {
            disperse: 0,
            vortex: 0,
            monumentMode: 0,
            dustSpeed: 0.12,
            camZ: 5.5,
            camY: 0,
            particleScale: curLayout.figScale,
            particleY: 0,
            duration: 1.35,
            ease: "power3.out",
          },
          0
        );
      } else if (next === "egypt") {
        egyptGroup.visible = true;
        platformRig.group.visible = false;
        gatewayRig.group.visible = false;

        if (prev === "hero") {
          // Camera dives into Hero sand bust as particles stream outward!
          tl.to(simState, { camZ: 4.15, disperse: 1.0, duration: 0.65, ease: "power2.in" }, 0);
          tl.to(simState, { camZ: 5.5, duration: 1.05, ease: "power3.out" }, 0.58);
          egyptGroup.position.set(0, -3.9, -1.6);
          egyptGroup.rotation.set(0.32, -0.45, -0.06);
          egyptCrystalMat.uniforms.uOpacity.value = 0;
          egyptCausticMat.uniforms.uOpacity.value = 0;
          tl.to(egyptGroup.position, { y: 0.08, z: 0.15, duration: 1.35, ease: "power3.out" }, 0.35);
          tl.to(egyptGroup.rotation, { x: 0, y: 0, z: 0, duration: 1.4, ease: "power3.out" }, 0.35);
          tl.to(egyptCrystalMat.uniforms.uOpacity, { value: 1, duration: 1.0, ease: "power2.out" }, 0.42);
          tl.to(egyptCausticMat.uniforms.uOpacity, { value: 0.85, duration: 1.1, ease: "power2.out" }, 0.55);
        } else if (prev === "persia") {
          // Reverse scroll: Persia drops down, Egypt glides back down from above!
          tl.to(persiaGroup.position, { y: -4.2, z: -1.4, duration: 1.05, ease: "power3.inOut" }, 0);
          tl.to(persiaGroup.rotation, { x: 0.35, y: 0.45, duration: 1.05, ease: "power2.in" }, 0);
          tl.to(persiaCrystalMat.uniforms.uOpacity, { value: 0, duration: 0.85 }, 0);
          tl.to(persiaCausticMat.uniforms.uOpacity, { value: 0, duration: 0.7 }, 0);
          tl.call(() => { persiaGroup.visible = false; }, [], 1.05);

          egyptGroup.position.set(0, 4.1, -1.2);
          egyptGroup.rotation.set(-0.32, 0.38, 0.05);
          tl.to(egyptGroup.position, { y: 0.08, z: 0.15, duration: 1.25, ease: "power3.out" }, 0.18);
          tl.to(egyptGroup.rotation, { x: 0, y: 0, z: 0, duration: 1.3, ease: "power3.out" }, 0.18);
          tl.to(egyptCrystalMat.uniforms.uOpacity, { value: 1, duration: 0.95 }, 0.22);
          tl.to(egyptCausticMat.uniforms.uOpacity, { value: 0.85, duration: 1.0 }, 0.32);
        } else {
          // Direct jump (e.g. from Menu)
          persiaGroup.visible = false;
          egyptGroup.position.set(0, -3.5, -1.2);
          tl.to(simState, { disperse: 1.0, vortex: 0, camZ: 5.5, duration: 1.0 }, 0);
          tl.to(egyptGroup.position, { y: 0.08, z: 0.15, duration: 1.15, ease: "power3.out" }, 0.1);
          tl.to(egyptCrystalMat.uniforms.uOpacity, { value: 1, duration: 0.9 }, 0.15);
          tl.to(egyptCausticMat.uniforms.uOpacity, { value: 0.85, duration: 1.0 }, 0.25);
        }
        tl.to(simState, { vortex: 0, dustSpeed: 0.22, monumentMode: 0, duration: 0.9 }, 0);
      } else if (next === "persia") {
        persiaGroup.visible = true;
        platformRig.group.visible = false;

        if (prev === "egypt") {
          // Exact video02.mp4 crystal handoff: Egypt lifts upward & rotates out, Persia rises from below!
          tl.to(egyptGroup.position, { y: 4.3, z: -1.4, duration: 1.1, ease: "power3.inOut" }, 0);
          tl.to(egyptGroup.rotation, { x: -0.35, y: 0.55, duration: 1.1, ease: "power2.in" }, 0);
          tl.to(egyptCrystalMat.uniforms.uOpacity, { value: 0, duration: 0.85 }, 0.1);
          tl.to(egyptCausticMat.uniforms.uOpacity, { value: 0, duration: 0.65 }, 0);
          tl.call(() => { egyptGroup.visible = false; }, [], 1.1);

          persiaGroup.position.set(0, -4.1, -1.4);
          persiaGroup.rotation.set(0.32, -0.5, -0.06);
          persiaCrystalMat.uniforms.uOpacity.value = 0;
          persiaCausticMat.uniforms.uOpacity.value = 0;
          tl.to(persiaGroup.position, { y: 0.06, z: 0.15, duration: 1.28, ease: "power3.out" }, 0.18);
          tl.to(persiaGroup.rotation, { x: 0, y: 0, z: 0, duration: 1.32, ease: "power3.out" }, 0.18);
          tl.to(persiaCrystalMat.uniforms.uOpacity, { value: 1, duration: 0.95 }, 0.22);
          tl.to(persiaCausticMat.uniforms.uOpacity, { value: 0.8, duration: 1.0 }, 0.32);
        } else if (prev === "gateway") {
          // Reverse scroll from Gateway back to Persia
          tl.to(gatewayRig.group.position, { z: -16, duration: 1.05, ease: "power3.in" }, 0);
          tl.call(() => { gatewayRig.group.visible = false; }, [], 1.05);
          persiaGroup.position.set(0, 3.8, -1.4);
          persiaGroup.rotation.set(-0.28, 0.4, 0);
          tl.to(persiaGroup.position, { y: 0.06, z: 0.15, duration: 1.2, ease: "power3.out" }, 0.2);
          tl.to(persiaGroup.rotation, { x: 0, y: 0, z: 0, duration: 1.25, ease: "power3.out" }, 0.2);
          tl.to(persiaCrystalMat.uniforms.uOpacity, { value: 1, duration: 0.9 }, 0.24);
          tl.to(persiaCausticMat.uniforms.uOpacity, { value: 0.8, duration: 1.0 }, 0.34);
        } else {
          egyptGroup.visible = false;
          gatewayRig.group.visible = false;
          persiaGroup.position.set(0, -3.6, -1.2);
          tl.to(persiaGroup.position, { y: 0.06, z: 0.15, duration: 1.15, ease: "power3.out" }, 0.1);
          tl.to(persiaCrystalMat.uniforms.uOpacity, { value: 1, duration: 0.9 }, 0.15);
          tl.to(persiaCausticMat.uniforms.uOpacity, { value: 0.8, duration: 1.0 }, 0.25);
        }
        tl.to(simState, { disperse: 1.0, vortex: 0, dustSpeed: 0.24, camZ: 5.5, monumentMode: 0, duration: 0.95 }, 0);
      } else if (next === "gateway") {
        gatewayRig.group.visible = true;
        egyptGroup.visible = false;

        if (prev === "persia") {
          tl.to(persiaGroup.position, { y: 4.3, z: -1.5, duration: 0.95, ease: "power3.in" }, 0);
          tl.to(persiaCrystalMat.uniforms.uOpacity, { value: 0, duration: 0.75 }, 0);
          tl.to(persiaCausticMat.uniforms.uOpacity, { value: 0, duration: 0.6 }, 0);
          tl.call(() => { persiaGroup.visible = false; }, [], 0.95);

          gatewayRig.group.position.set(0, 0, -14.5);
          tl.to(gatewayRig.group.position, { z: 0.0, duration: 1.45, ease: "power3.out" }, 0.12);
        } else if (prev === "monuments") {
          // Reverse flight BACK through the concentric bronze rings!
          tl.to(platformRig.group.position, { y: -3.2, duration: 0.9, ease: "power3.in" }, 0);
          tl.call(() => { platformRig.group.visible = false; }, [], 0.9);
          gatewayRig.group.position.set(0, 0, 17.0);
          tl.to(gatewayRig.group.position, { z: 0.0, duration: 1.5, ease: "power3.out" }, 0.05);
        } else {
          persiaGroup.visible = false;
          platformRig.group.visible = false;
          gatewayRig.group.position.set(0, 0, -14.5);
          tl.to(gatewayRig.group.position, { z: 0.0, duration: 1.35, ease: "power3.out" }, 0.05);
        }
        tl.to(
          simState,
          {
            disperse: 0.0,
            vortex: 1.0,
            dustSpeed: 1.15,
            camZ: 5.5,
            monumentMode: 1.0,
            duration: 1.25,
            ease: "power2.inOut",
          },
          0
        );
      } else if (next === "monuments") {
        egyptGroup.visible = false;
        persiaGroup.visible = false;
        platformRig.group.visible = true;

        const targetMonument = monumentShapes[monumentIdxRef.current] ?? shapePyramids;

        if (prev === "gateway") {
          // Physical camera flight THROUGH every concentric bronze ring!
          tl.to(gatewayRig.group.position, { z: 18.5, duration: 1.35, ease: "power3.inOut" }, 0);
          tl.to(simState, { dustSpeed: 3.4, duration: 0.55, ease: "power2.in" }, 0);
          tl.to(simState, { dustSpeed: 0.18, duration: 0.9, ease: "power2.out" }, 0.55);
          tl.call(() => { gatewayRig.group.visible = false; }, [], 1.35);

          // Swirling vortex particles burst forward and assemble into Monument 01!
          tl.call(() => {
            triggerShapeMorph(targetMonument, 1.55, 0.92);
          }, [], 0.25);
        } else {
          gatewayRig.group.visible = false;
          triggerShapeMorph(targetMonument, 1.35, 0.85);
        }

        platformRig.group.position.set(0, -3.2, -0.15);
        tl.to(platformRig.group.position, { y: -1.04 * curLayout.platformScale, duration: 1.35, ease: "power3.out" }, 0.35);
        tl.to(
          simState,
          {
            disperse: 0,
            vortex: 0,
            monumentMode: 1.0,
            camZ: 5.5,
            particleScale: curLayout.monumentScale,
            particleY: 0.1,
            duration: 1.35,
            ease: "power3.out",
          },
          0.2
        );
      }
    };

    const morphMonument = (nextIdx: number) => {
      const target = monumentShapes[nextIdx] ?? shapePyramids;
      triggerShapeMorph(target, 1.45, 0.95);
    };

    const setDetailZoom = (world: WorldId | null) => {
      if (world === "egypt") {
        gsap.to(egyptGroup.position, { z: 2.35, duration: 0.95, ease: "power3.inOut" });
        gsap.to(egyptCrystalMat.uniforms.uOpacity, { value: 0.22, duration: 0.85 });
      } else if (world === "persia") {
        gsap.to(persiaGroup.position, { z: 2.35, duration: 0.95, ease: "power3.inOut" });
        gsap.to(persiaCrystalMat.uniforms.uOpacity, { value: 0.22, duration: 0.85 });
      } else {
        if (stageRef.current === "egypt") {
          gsap.to(egyptGroup.position, { z: 0.15, duration: 0.9, ease: "power3.out" });
          gsap.to(egyptCrystalMat.uniforms.uOpacity, { value: 1, duration: 0.8 });
        } else if (stageRef.current === "persia") {
          gsap.to(persiaGroup.position, { z: 0.15, duration: 0.9, ease: "power3.out" });
          gsap.to(persiaCrystalMat.uniforms.uOpacity, { value: 1, duration: 0.8 });
        }
      }
    };

    controllerRef.current = { transitionToStage, morphMonument, setDetailZoom };

    // ------------------------------------------------------------------------
    // 6. POINTER TRACKING, RAYCASTING & SPARK EMISSION
    // ------------------------------------------------------------------------
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2(99, 99);
    const interactPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.22);
    const rawCursorWorld = new THREE.Vector3(99, 99, 0);
    const smoothCursor = new THREE.Vector3(99, 99, 0);
    const prevCursor = new THREE.Vector3(99, 99, 0);
    const cursorVel = new THREE.Vector3(0, 0, 0);
    let cursorActive = 0;
    let lastPointerMoveMs = -10000;
    let hasPointer = false;

    const parallaxTarget = new THREE.Vector2(0, 0);
    const parallaxSmooth = new THREE.Vector2(0, 0);
    let hoveredCrystal: WorldId | null = null;
    const hoverLocalTarget = new THREE.Vector2(9, 9);
    const hoverLocalSmooth = new THREE.Vector2(9, 9);
    let hoverStrength = 0;

    const emitCrystalSpark = (worldPt: THREE.Vector3) => {
      for (let k = 0; k < 2; k++) {
        const idx = sparkCursorIdx % sparkCount;
        sparkCursorIdx++;
        sparkPos[idx * 3 + 0] = worldPt.x + (Math.random() - 0.5) * 0.08;
        sparkPos[idx * 3 + 1] = worldPt.y + (Math.random() - 0.5) * 0.08;
        sparkPos[idx * 3 + 2] = worldPt.z + 0.05;
        sparkVel[idx * 3 + 0] = 0.45 + Math.random() * 0.85;
        sparkVel[idx * 3 + 1] = (Math.random() - 0.35) * 0.65;
        sparkVel[idx * 3 + 2] = (Math.random() - 0.5) * 0.4;
        sparkLife[idx] = 0.85 + Math.random() * 0.35;
      }
    };

    const updatePointerFromClient = (clientX: number, clientY: number) => {
      const rect = container.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -((clientY - rect.top) / rect.height) * 2 + 1;
      pointerNdc.set(nx, ny);
      parallaxTarget.set(nx, ny);
      lastPointerMoveMs = performance.now();

      raycaster.setFromCamera(pointerNdc, camera);

      // Interactive particle surface plane (for Hero bust & Sand Monuments)
      const hit = new THREE.Vector3();
      if (raycaster.ray.intersectPlane(interactPlane, hit)) {
        particleGroup.worldToLocal(hit);
        if (!hasPointer) {
          smoothCursor.copy(hit);
          prevCursor.copy(hit);
          hasPointer = true;
        }
        rawCursorWorld.copy(hit);
      }

      // Raycast active floating crystal for liquid ripple, hover cursor & golden sand sparks
      const st = stageRef.current;
      if ((st === "egypt" || st === "persia") && !detailWorldRef.current) {
        const targetMesh = st === "egypt" ? egyptCrystalMesh : persiaCrystalMesh;
        const hits = raycaster.intersectObject(targetMesh, false);
        if (hits.length > 0) {
          const h = hits[0];
          const localPt = targetMesh.worldToLocal(h.point.clone());
          hoverLocalTarget.set(localPt.x, localPt.y);
          emitCrystalSpark(h.point);
          if (hoveredCrystal !== st) {
            hoveredCrystal = st;
            onCrystalHoverRef.current?.(st);
            museumAudio.playCrystalHover(st);
          }
          museumAudio.playCrystalRipple(cursorVel.length());
        } else if (hoveredCrystal !== null) {
          hoveredCrystal = null;
          onCrystalHoverRef.current?.(null);
        }
      } else if (hoveredCrystal !== null) {
        hoveredCrystal = null;
        onCrystalHoverRef.current?.(null);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      updatePointerFromClient(e.clientX, e.clientY);
    };

    const onTouchMove = (e: TouchEvent) => {
      const t = e.touches[0];
      if (t) updatePointerFromClient(t.clientX, t.clientY);
    };

    let downClient: { x: number; y: number } | null = null;
    const onPointerDown = (e: PointerEvent) => {
      if ((e.target as HTMLElement)?.closest("button, a, aside")) {
        downClient = null;
        return;
      }
      downClient = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      const st = stageRef.current;
      if (!downClient || (st !== "egypt" && st !== "persia") || detailWorldRef.current) {
        downClient = null;
        return;
      }
      const moved = Math.hypot(e.clientX - downClient.x, e.clientY - downClient.y);
      downClient = null;
      // Only treat as intentional tap/click if finger did not swipe across screen
      if (moved > 14) return;
      if ((e.target as HTMLElement)?.closest("button, a, aside")) return;
      const rect = container.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(new THREE.Vector2(nx, ny), camera);
      const targetMesh = st === "egypt" ? egyptCrystalMesh : persiaCrystalMesh;
      if (raycaster.intersectObject(targetMesh, false).length > 0) {
        onCrystalClickRef.current(st);
      }
    };

    const onPointerLeave = () => {
      hasPointer = false;
      parallaxTarget.set(0, 0);
      lastPointerMoveMs = -10000;
      if (hoveredCrystal !== null) {
        hoveredCrystal = null;
        onCrystalHoverRef.current?.(null);
      }
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    window.addEventListener("pointerleave", onPointerLeave);
    window.addEventListener("touchend", onPointerLeave, { passive: true });

    const onResize = () => {
      width = container.clientWidth || window.innerWidth;
      height = container.clientHeight || window.innerHeight;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
      renderer.setPixelRatio(nextDpr);
      renderer.setSize(width, height);
      const nextLayout = computeLayout(width, height);
      simState.particleScale =
        stageRef.current === "monuments"
          ? nextLayout.monumentScale
          : nextLayout.figScale;
      egyptGroup.scale.setScalar(nextLayout.crystalScale);
      persiaGroup.scale.setScalar(nextLayout.crystalScale);
      gatewayRig.group.scale.setScalar(nextLayout.gatewayScale);
      platformRig.group.scale.setScalar(nextLayout.platformScale);
      if (stageRef.current === "monuments") {
        platformRig.group.position.y = -1.04 * nextLayout.platformScale;
      }
      coreMat.uniforms.uPixelRatio.value = nextDpr;
      coreMat.uniforms.uScalePx.value = nextLayout.scalePx;
      mistMat.uniforms.uPixelRatio.value = nextDpr;
      mistMat.uniforms.uScalePx.value = nextLayout.scalePx;
      dustMat.uniforms.uPixelRatio.value = nextDpr;
      sparkMat.uniforms.uPixelRatio.value = nextDpr;
    };
    window.addEventListener("resize", onResize);

    // ------------------------------------------------------------------------
    // 7. MAIN 60 FPS RENDER LOOP
    // ------------------------------------------------------------------------
    let rafId = 0;
    let prevTime = performance.now();
    let elapsed = 0;

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min((now - prevTime) / 1000, 0.04);
      prevTime = now;
      if (!prefersReducedMotion) {
        elapsed += dt;
      }

      // Sync camera & loading assembly dispersion
      if (stageRef.current === "loading") {
        // As loadProgress moves 0 -> 1, sand grains assemble cleanly into the circular Astrolabe!
        const targetDisp = Math.max(0, 0.72 * (1.0 - loadProgressRef.current * 1.15));
        simState.disperse = THREE.MathUtils.lerp(simState.disperse, targetDisp, Math.min(1, dt * 4.5));
      }

      camera.position.z = simState.camZ;
      camera.position.y = simState.camY;

      parallaxSmooth.lerp(parallaxTarget, Math.min(1, dt * 4.2));

      // Update particle group transform per stage
      const st = stageRef.current;
      particleGroup.scale.setScalar(simState.particleScale);
      if (st === "loading") {
        particleGroup.position.set(0, 0.04, 0);
        particleGroup.rotation.set(0, 0, elapsed * 0.14);
      } else if (st === "monuments") {
        // Slow ceremonial hover & rotation on Sand Monuments + mouse tilt
        simState.monumentSpin += dt * 0.12;
        particleGroup.position.set(
          parallaxSmooth.x * 0.08,
          simState.particleY + Math.sin(elapsed * 0.9) * 0.035,
          0
        );
        particleGroup.rotation.set(
          -parallaxSmooth.y * 0.09,
          Math.sin(simState.monumentSpin) * 0.22 + parallaxSmooth.x * 0.24,
          0
        );
      } else {
        particleGroup.position.set(parallaxSmooth.x * 0.045, simState.particleY, 0);
        particleGroup.rotation.set(
          -parallaxSmooth.y * 0.03,
          parallaxSmooth.x * 0.065,
          0
        );
      }

      // Update Crystals (floating bob, cursor tilt, liquid glass hover ripple, floor caustics)
      hoverLocalSmooth.lerp(hoverLocalTarget, Math.min(1, dt * 12));
      hoverStrength = THREE.MathUtils.lerp(
        hoverStrength,
        hoveredCrystal ? 1.0 : 0.0,
        Math.min(1, dt * 6.5)
      );

      if (egyptGroup.visible) {
        egyptCrystalMesh.position.y = Math.sin(elapsed * 0.85) * 0.065;
        egyptCrystalMesh.rotation.y =
          Math.sin(elapsed * 0.42) * 0.11 + parallaxSmooth.x * 0.24;
        egyptCrystalMesh.rotation.x = -parallaxSmooth.y * 0.14;
        egyptCrystalMat.uniforms.uTime.value = elapsed;
        egyptCrystalMat.uniforms.uParallax.value.copy(parallaxSmooth);
        egyptCrystalMat.uniforms.uHoverLocal.value.copy(hoverLocalSmooth);
        egyptCrystalMat.uniforms.uHoverStrength.value =
          hoveredCrystal === "egypt" ? hoverStrength : hoverStrength * 0.2;
        egyptCausticMat.uniforms.uTime.value = elapsed;
      }

      if (persiaGroup.visible) {
        persiaCrystalMesh.position.y = Math.sin(elapsed * 0.8 + 1.4) * 0.065;
        persiaCrystalMesh.rotation.y =
          Math.sin(elapsed * 0.38 + 0.8) * 0.11 + parallaxSmooth.x * 0.24;
        persiaCrystalMesh.rotation.x = -parallaxSmooth.y * 0.14;
        persiaCrystalMat.uniforms.uTime.value = elapsed;
        persiaCrystalMat.uniforms.uParallax.value.copy(parallaxSmooth);
        persiaCrystalMat.uniforms.uHoverLocal.value.copy(hoverLocalSmooth);
        persiaCrystalMat.uniforms.uHoverStrength.value =
          hoveredCrystal === "persia" ? hoverStrength : hoverStrength * 0.2;
        persiaCausticMat.uniforms.uTime.value = elapsed;
      }

      // Update golden hover sparks
      let anySparkAlive = false;
      for (let i = 0; i < sparkCount; i++) {
        if (sparkLife[i] > 0) {
          anySparkAlive = true;
          sparkPos[i * 3 + 0] += sparkVel[i * 3 + 0] * dt;
          sparkPos[i * 3 + 1] += sparkVel[i * 3 + 1] * dt;
          sparkPos[i * 3 + 2] += sparkVel[i * 3 + 2] * dt;
          sparkVel[i * 3 + 1] += 0.25 * dt;
          sparkLife[i] = Math.max(0, sparkLife[i] - dt * 1.15);
        }
      }
      if (anySparkAlive) {
        sparkGeo.attributes.position.needsUpdate = true;
        sparkGeo.attributes.aLife.needsUpdate = true;
      }

      // Update Ancient Gateway independent ring rotations & perspective parallax
      if (gatewayRig.group.visible) {
        gatewayRig.group.rotation.y = parallaxSmooth.x * 0.12;
        gatewayRig.group.rotation.x = -parallaxSmooth.y * 0.09;
        for (const ring of gatewayRig.rings) {
          ring.mesh.rotation.z += ring.speed * dt;
        }
        (gatewayRig.coreGlow.material as THREE.ShaderMaterial).uniforms.uTime.value =
          elapsed;
      }

      // Update Monument Bronze Platform subtle hover tilt & breathing shadow
      if (platformRig.group.visible) {
        platformRig.group.rotation.y = parallaxSmooth.x * 0.08;
        platformRig.shadowMesh.scale.setScalar(0.95 + Math.sin(elapsed * 0.9) * 0.05);
      }

      // Update cursor velocity for sand particle interaction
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
      if (cSpeed > 8.0) cursorVel.multiplyScalar(8.0 / cSpeed);
      const clampedSpeed = Math.min(cSpeed, 8.0);

      // Continuous granular sand whisper ONLY when cursor is strictly inside the active figure's silhouette!
      const isCursorInsideSand = (): boolean => {
        if (
          detailWorldRef.current ||
          simState.disperse >= 0.35 ||
          simState.vortex >= 0.35 ||
          !hasPointer
        ) {
          return false;
        }
        const cx = smoothCursor.x;
        const cy = smoothCursor.y;

        if (st === "hero") {
          // 1. Sculpted ovoid head
          const hx = (cx + 0.08) / 0.37;
          const hy = (cy - 0.03) / 0.47;
          if (hx * hx + hy * hy <= 1.0) return true;

          // 2. Neck bridge
          if (cy >= -0.52 && cy <= -0.18 && Math.abs(cx) <= 0.24) return true;

          // 3. Asymmetric draped cloaked torso
          if (cy >= -1.78 && cy <= -0.34) {
            const drop = (-0.34 - cy) / 1.44;
            const centerX = 0.03 + drop * 0.11;
            const leftEdge = centerX - (0.21 + Math.pow(drop, 0.78) * 0.50);
            const rightEdge = centerX + (0.25 + Math.pow(drop, 0.74) * 0.66);
            if (cx >= leftEdge && cx <= rightEdge) return true;
          }
          return false;
        }

        if (st === "monuments") {
          const mIdx = monumentIdxRef.current;
          if (mIdx === 0) {
            // 01 / 03 — Three Pyramids of Giza triangles
            if (cy >= -0.46 && cy <= 0.86 && Math.abs(cx - 0.02) <= (0.86 - cy) * 0.76) return true;
            if (cy >= -0.36 && cy <= 0.64 && Math.abs(cx + 0.78) <= (0.64 - cy) * 0.66) return true;
            if (cy >= -0.28 && cy <= 0.38 && Math.abs(cx - 0.88) <= (0.38 - cy) * 0.62) return true;
            return false;
          }
          if (mIdx === 1) {
            // 02 / 03 — Persepolis Gate of All Nations + Lamassu + Apadana columns
            if (cy >= -0.52 && cy <= 0.86 && cx >= -0.34 && cx <= 0.86) return true;
            if (cy >= -0.52 && cy <= 0.76 && cx >= -1.12 && cx <= -0.22) return true;
            return false;
          }
          // 03 / 03 — The Colosseum elliptical silhouette
          const rx = cx / 1.04;
          const ry = (cy - 0.14) / 0.66;
          return rx * rx + ry * ry <= 1.0;
        }

        return false;
      };

      // Continuous sand whisper strictly on Hero bust & Sand Monuments (Egypt/Persia keep crystal audio only)
      if (st === "hero" || st === "monuments") {
        const sandFoleyIntensity = isCursorInsideSand()
          ? cursorActive * Math.min(1, clampedSpeed / 2.2)
          : 0;
        museumAudio.updateSandMotion(sandFoleyIntensity, clampedSpeed);
      } else {
        museumAudio.updateSandMotion(0, 0);
      }

      // Ambient dust uniform update
      dustMat.uniforms.uTime.value = elapsed;
      dustMat.uniforms.uSpeed.value = simState.dustSpeed;

      // GPGPU Pass 1: Velocity
      velMat.uniforms.uPosTex.value = rtPosA.texture;
      velMat.uniforms.uVelTex.value = rtVelA.texture;
      velMat.uniforms.uMorphT.value = simState.morphT;
      velMat.uniforms.uMorphSwirl.value = simState.morphSwirl;
      velMat.uniforms.uDisperse.value = simState.disperse;
      velMat.uniforms.uVortex.value = simState.vortex;
      velMat.uniforms.uTime.value = elapsed;
      velMat.uniforms.uDt.value = dt;
      velMat.uniforms.uCursorPos.value.copy(smoothCursor);
      velMat.uniforms.uCursorVel.value.copy(cursorVel);
      velMat.uniforms.uCursorActive.value = cursorActive;
      velMat.uniforms.uCursorSpeed.value = clampedSpeed;

      simQuad.material = velMat;
      renderer.setRenderTarget(rtVelB);
      renderer.render(simScene, simCamera);

      // GPGPU Pass 2: Position + Energy
      posMat.uniforms.uPosTex.value = rtPosA.texture;
      posMat.uniforms.uVelTex.value = rtVelB.texture;
      posMat.uniforms.uMorphT.value = simState.morphT;
      posMat.uniforms.uDisperse.value = simState.disperse;
      posMat.uniforms.uVortex.value = simState.vortex;
      posMat.uniforms.uDt.value = dt;

      simQuad.material = posMat;
      renderer.setRenderTarget(rtPosB);
      renderer.render(simScene, simCamera);
      renderer.setRenderTarget(null);

      // Swap ping-pong buffers
      [rtPosA, rtPosB] = [rtPosB, rtPosA];
      [rtVelA, rtVelB] = [rtVelB, rtVelA];

      // Sync render shaders
      for (const m of [coreMat, mistMat]) {
        m.uniforms.uPosTex.value = rtPosA.texture;
        m.uniforms.uVelTex.value = rtVelA.texture;
        m.uniforms.uMorphT.value = simState.morphT;
        m.uniforms.uDisperse.value = simState.disperse;
        m.uniforms.uVortex.value = simState.vortex;
        m.uniforms.uTime.value = elapsed;
        m.uniforms.uMonumentMode.value = simState.monumentMode;
      }

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      activeTl.current?.kill();
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointerleave", onPointerLeave);
      window.removeEventListener("touchend", onPointerLeave);

      rtPosA.dispose();
      rtPosB.dispose();
      rtVelA.dispose();
      rtVelB.dispose();
      zeroTex.dispose();
      [
        shapeAstrolabe,
        shapeHero,
        shapePyramids,
        shapePersepolis,
        shapeColosseum,
      ].forEach((s) => {
        s.home.dispose();
        s.norm.dispose();
        s.meta.dispose();
      });
      velMat.dispose();
      posMat.dispose();
      coreMat.dispose();
      mistMat.dispose();
      particleGeo.dispose();
      egyptCrystalGeo.dispose();
      egyptCrystalMat.dispose();
      egyptCausticGeo.dispose();
      egyptCausticMat.dispose();
      persiaCrystalGeo.dispose();
      persiaCrystalMat.dispose();
      persiaCausticGeo.dispose();
      persiaCausticMat.dispose();
      egyptTex.dispose();
      persiaTex.dispose();
      sparkGeo.dispose();
      sparkMat.dispose();
      dustGeo.dispose();
      dustMat.dispose();
      gatewayRig.dispose();
      platformRig.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-label="Lost Empires interactive 3D museum canvas"
      className={`pointer-events-none select-none ${className}`}
    />
  );
}
