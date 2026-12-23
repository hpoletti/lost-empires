/**
 * Constructs the 3D architectural geometry for:
 *  1. Section 06 — The Ancient Gateway: Concentric weathered bronze/stone segmented rings
 *     with Persian lotus rosette & cuneiform relief engravings + warm golden inner glow rim.
 *  2. Section 07 — Interactive Sand Monuments Pedestal: Weathered circular dark antique bronze
 *     dais with three raised metallic golden-bronze concentric rings and soft ground shadow.
 */

import * as THREE from "three";
import { createGatewayBronzeTextures } from "./proceduralTextures";

export interface GatewayRig {
  group: THREE.Group;
  rings: Array<{ mesh: THREE.Group; speed: number; baseZ: number }>;
  coreGlow: THREE.Mesh;
  dispose: () => void;
}

/**
 * Builds an extruded curved beveled architectural arc segment in the XY plane.
 */
function createArcSegmentGeometry(
  innerR: number,
  outerR: number,
  startAngle: number,
  endAngle: number,
  depth: number,
  curveSegments = 36
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, outerR, startAngle, endAngle, false);
  shape.absarc(0, 0, innerR, endAngle, startAngle, true);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize: Math.min(0.035, (outerR - innerR) * 0.14),
    bevelThickness: Math.min(0.04, depth * 0.2),
    curveSegments,
  });
  geo.translate(0, 0, -depth * 0.5);

  // Remap UVs cylindrically around the arc so cuneiform & Persian rosettes curve cleanly!
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const span = Math.max(0.01, endAngle - startAngle);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const r = Math.hypot(x, y);
    let a = Math.atan2(y, x);
    if (a < startAngle - 0.1) a += Math.PI * 2;
    const u = ((a - startAngle) / span) * (span / (Math.PI * 0.5));
    const v = THREE.MathUtils.clamp((r - innerR) / Math.max(0.001, outerR - innerR), 0, 1);
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

export function buildAncientGatewayRig(): GatewayRig {
  const group = new THREE.Group();
  const { map, bumpMap, roughnessMap } = createGatewayBronzeTextures();

  const stoneBronzeMat = new THREE.MeshStandardMaterial({
    map,
    bumpMap,
    bumpScale: 0.055,
    roughnessMap,
    roughness: 0.68,
    metalness: 0.42,
    color: new THREE.Color("#d8b982"),
  });

  const rimGlowMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color("#ffe4a8"),
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const softHaloMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color("#f0be6a") },
      uOpacity: { value: 0.55 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      precision highp float;
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        float d = length(vUv - 0.5) * 2.0;
        float ring = exp(-pow(d - 0.72, 2.0) * 18.0);
        float core = exp(-d * d * 5.2) * 0.35;
        float a = (ring * 0.85 + core) * uOpacity * smoothstep(1.0, 0.72, d);
        if (a < 0.005) discard;
        gl_FragColor = vec4(uColor, a);
      }
    `,
  });

  const geometries: THREE.BufferGeometry[] = [];
  const rings: Array<{ mesh: THREE.Group; speed: number; baseZ: number }> = [];

  // Ring 0: Monumental FULL outer carved portal framing the viewport with golden inner halo
  const outerRingGroup = new THREE.Group();
  const fullGeo = createArcSegmentGeometry(1.78, 2.48, 0, Math.PI * 2 - 0.001, 0.52, 72);
  geometries.push(fullGeo);
  const fullMesh = new THREE.Mesh(fullGeo, stoneBronzeMat);
  outerRingGroup.add(fullMesh);

  // Crisp luminous golden inner aperture rim on Ring 0 (matching gateway reference image!)
  const rimTorus = new THREE.TorusGeometry(1.775, 0.022, 16, 96);
  geometries.push(rimTorus);
  const rimMesh = new THREE.Mesh(rimTorus, rimGlowMat);
  rimMesh.position.z = 0.06;
  outerRingGroup.add(rimMesh);

  const haloGeo = new THREE.PlaneGeometry(4.95, 4.95);
  geometries.push(haloGeo);
  const haloMesh = new THREE.Mesh(haloGeo, softHaloMat);
  haloMesh.position.z = -0.1;
  outerRingGroup.add(haloMesh);

  outerRingGroup.position.z = 1.65;
  group.add(outerRingGroup);
  rings.push({ mesh: outerRingGroup, speed: 0.045, baseZ: 1.65 });

  // Rings 1..5: Receding concentric 4-segment architectural rings traveling deep into the tunnel
  const tunnelConfigs = [
    { innerR: 1.18, outerR: 1.68, depth: 0.44, z: -0.65, speed: -0.11, phase: 0.05 },
    { innerR: 0.94, outerR: 1.38, depth: 0.42, z: -3.2, speed: 0.16, phase: 0.42 },
    { innerR: 0.78, outerR: 1.16, depth: 0.38, z: -5.85, speed: -0.21, phase: 0.18 },
    { innerR: 0.66, outerR: 0.98, depth: 0.34, z: -8.5, speed: 0.27, phase: 0.65 },
    { innerR: 0.55, outerR: 0.84, depth: 0.30, z: -11.2, speed: -0.34, phase: 0.3 },
  ];

  const gap = 0.21; // clean shadow gap between the 4 monumental segments
  for (const cfg of tunnelConfigs) {
    const ringGroup = new THREE.Group();
    const segSpan = Math.PI * 0.5 - gap;
    const segGeo = createArcSegmentGeometry(
      cfg.innerR,
      cfg.outerR,
      -segSpan * 0.5,
      segSpan * 0.5,
      cfg.depth,
      28
    );
    geometries.push(segGeo);

    for (let s = 0; s < 4; s++) {
      const m = new THREE.Mesh(segGeo, stoneBronzeMat);
      m.rotation.z = s * (Math.PI * 0.5);
      ringGroup.add(m);
    }

    // Subtle warm inner golden edge ring inside each recessed tunnel layer
    const innerEdge = new THREE.TorusGeometry(cfg.innerR - 0.008, 0.011, 10, 64);
    geometries.push(innerEdge);
    const edgeMat = rimGlowMat.clone();
    edgeMat.opacity = 0.32;
    const edgeMesh = new THREE.Mesh(innerEdge, edgeMat);
    ringGroup.add(edgeMesh);

    ringGroup.rotation.z = cfg.phase;
    ringGroup.position.z = cfg.z;
    group.add(ringGroup);
    rings.push({ mesh: ringGroup, speed: cfg.speed, baseZ: cfg.z });
  }

  // Luminous swirling golden core vortex at the vanishing heart of the tunnel
  const coreGeo = new THREE.PlaneGeometry(2.6, 2.6);
  geometries.push(coreGeo);
  const coreMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 1.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      precision highp float;
      uniform float uTime;
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        float a = atan(p.y, p.x);
        float spiral1 = 0.5 + 0.5 * sin(a * 5.0 - r * 11.0 + uTime * 2.6);
        float spiral2 = 0.5 + 0.5 * cos(a * 3.0 - r * 7.5 + uTime * 1.9);
        float core = exp(-r * r * 6.8);
        float wisps = exp(-r * 2.9) * (spiral1 * 0.6 + spiral2 * 0.4);
        float intensity = (core * 1.35 + wisps * 0.95) * smoothstep(1.0, 0.15, r);
        vec3 col = mix(vec3(0.84, 0.62, 0.32), vec3(1.0, 0.94, 0.80), clamp(intensity, 0.0, 1.0));
        float alpha = clamp(intensity * uOpacity, 0.0, 1.0);
        if (alpha < 0.005) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const coreGlow = new THREE.Mesh(coreGeo, coreMat);
  coreGlow.position.z = -12.6;
  group.add(coreGlow);

  return {
    group,
    rings,
    coreGlow,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      stoneBronzeMat.dispose();
      rimGlowMat.dispose();
      softHaloMat.dispose();
      coreMat.dispose();
      map.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/* ========================================================================== */
/* Section 07 — Concentric Bronze Monument Pedestal Platform                  */
/* ========================================================================== */
export interface MonumentPlatformRig {
  group: THREE.Group;
  shadowMesh: THREE.Mesh;
  dispose: () => void;
}

export function buildMonumentPlatformRig(): MonumentPlatformRig {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  // Brushed dark antique bronze circular dais texture
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d")!;
  const rg = ctx.createRadialGradient(256, 256, 18, 256, 256, 256);
  rg.addColorStop(0, "#4e3c26");
  rg.addColorStop(0.42, "#392b1b");
  rg.addColorStop(0.78, "#291e12");
  rg.addColorStop(1, "#181009");
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4200; i++) {
    const a = Math.random() * Math.PI * 2;
    const rad = Math.random() * 252;
    ctx.fillStyle = Math.random() < 0.5 ? "rgba(220,180,115,0.06)" : "rgba(10,6,3,0.16)";
    ctx.fillRect(256 + Math.cos(a) * rad, 256 + Math.sin(a) * rad, 2, 2);
  }
  const discTex = new THREE.CanvasTexture(c);
  discTex.colorSpace = THREE.SRGBColorSpace;

  const discGeo = new THREE.CylinderGeometry(2.85, 2.95, 0.14, 96);
  geometries.push(discGeo);
  const discMat = new THREE.MeshStandardMaterial({
    map: discTex,
    roughness: 0.56,
    metalness: 0.62,
    color: new THREE.Color("#c8aa79"),
  });
  materials.push(discMat);
  const disc = new THREE.Mesh(discGeo, discMat);
  disc.position.y = -0.07;
  group.add(disc);

  // Three raised antique gilded bronze concentric rim rings catching warm upper-right highlight
  const ringMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#d9b474"),
    roughness: 0.34,
    metalness: 0.84,
    emissive: new THREE.Color("#422b10"),
    emissiveIntensity: 0.35,
  });
  materials.push(ringMat);

  const ringSpecs = [
    { r: 1.18, tube: 0.015 },
    { r: 1.88, tube: 0.017 },
    { r: 2.76, tube: 0.044 },
  ];
  for (const spec of ringSpecs) {
    const tGeo = new THREE.TorusGeometry(spec.r, spec.tube, 16, 128);
    tGeo.rotateX(Math.PI * 0.5);
    geometries.push(tGeo);
    const tMesh = new THREE.Mesh(tGeo, ringMat);
    tMesh.position.y = 0.012;
    group.add(tMesh);
  }

  // Soft radial drop shadow beneath the floating sand monument
  const shGeo = new THREE.PlaneGeometry(2.5, 2.5);
  shGeo.rotateX(-Math.PI * 0.5);
  geometries.push(shGeo);
  const shMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uOpacity: { value: 0.62 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      precision highp float;
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        float d = length((vUv - 0.5) * 2.0);
        float a = exp(-d * d * 3.8) * uOpacity * smoothstep(1.0, 0.2, d);
        gl_FragColor = vec4(0.04, 0.025, 0.012, a);
      }
    `,
  });
  materials.push(shMat);
  const shadowMesh = new THREE.Mesh(shGeo, shMat);
  shadowMesh.position.y = 0.025;
  group.add(shadowMesh);

  // Position platform beneath the floating sand monument
  group.position.set(0, -1.04, -0.15);
  group.rotation.x = 0.24;

  return {
    group,
    shadowMesh,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      discTex.dispose();
    },
  };
}
