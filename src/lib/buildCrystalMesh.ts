/**
 * Procedurally sculpts two distinct, physically faceted irregular 3D rock-crystal
 * geometries (Egypt vertical spearhead quartz & Persia diagonal tilted crystal)
 * plus custom GLSL physical refraction, chromatic dispersion, internal depth-parallax
 * diorama, localized liquid cursor ripple, and floor caustic shaders.
 */

import * as THREE from "three";

function createRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Builds an irregular chiseled crystal slab/shard mesh with sharp beveled flanks
 * and a clear optically readable central window — flat-faceted around the rim
 * while keeping crisp front/back curvature for authentic glass refraction.
 */
export function buildIrregularCrystalGeometry(
  variant: "egypt" | "persia"
): THREE.BufferGeometry {
  // Start from an icosahedron with moderate subdivision so facets feel naturally chiseled
  const base = new THREE.IcosahedronGeometry(1.0, 3);
  const pos = base.attributes.position;
  const rand = createRng(variant === "egypt" ? 771199 : 448822);

  // Generate 14 crystalline cleavage planes to subtly carve organic irregular flat facets
  const planes: Array<{ n: THREE.Vector3; d: number; strength: number }> = [];
  for (let i = 0; i < 14; i++) {
    const theta = rand() * Math.PI * 2;
    const phi = Math.acos(2 * rand() - 1);
    const n = new THREE.Vector3(
      Math.sin(phi) * Math.cos(theta),
      Math.cos(phi) * 0.72,
      Math.sin(phi) * Math.sin(theta) * 0.65
    ).normalize();
    planes.push({
      n,
      d: 0.78 + rand() * 0.28,
      strength: 0.35 + rand() * 0.35,
    });
  }

  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);

    if (variant === "egypt") {
      // Tall irregular vertical rock-crystal spearhead matching Egypt reference:
      // Broad faceted shoulders upper-mid, slightly recessed left/right ledges, sharp tapered bottom point
      const y = v.y;
      let widthProfile = 1.0;
      if (y < 0) {
        // Taper sharply toward dramatic crystalline point at bottom
        widthProfile = Math.pow(Math.max(0.04, 1.0 + y * 0.92), 0.74);
      } else {
        // Asymmetric chiseled crown peaking slightly right-of-center
        widthProfile = Math.pow(Math.max(0.1, 1.0 - y * 0.72), 0.56);
      }

      v.x *= 0.92 * widthProfile;
      v.y *= 1.56;
      v.z *= 0.44 * (0.65 + 0.35 * widthProfile);

      // Subtle asymmetric silhouette sculpting
      v.x += Math.sin(v.y * 1.9 + 0.4) * 0.085;
      if (v.y > 0.6) v.x += (v.y - 0.6) * 0.14;
    } else {
      // Wider diagonal tilted rectangular-prism quartz slab matching Persia reference:
      // Leaning ~19° top-right to bottom-left, jagged upper-right/top-left notch, beveled lower point
      const y = v.y;
      let widthProfile = 1.0;
      if (y < -0.15) {
        widthProfile = Math.pow(Math.max(0.08, 1.0 + (y + 0.15) * 0.92), 0.68);
      } else {
        widthProfile = 0.94 + 0.14 * Math.sin(y * 2.4);
      }

      v.x *= 1.02 * widthProfile;
      v.y *= 1.48;
      v.z *= 0.42 * (0.68 + 0.32 * widthProfile);

      // Characteristic top valley notch & organic diagonal lean
      if (v.y > 0.75) {
        v.y -= Math.exp(-Math.pow(v.x - 0.08, 2) * 5.2) * 0.24;
      }
      // Tilt prism diagonally (+X at top, -X at bottom)
      v.x += v.y * 0.27;
    }

    // Apply crystalline cleavage facets & micro-chisel ridges around perimeter
    const radial = Math.hypot(v.x * 0.9, v.y * 0.62);
    const edgeFactor = THREE.MathUtils.smoothstep(radial, 0.38, 1.05);
    for (const pl of planes) {
      const proj = v.dot(pl.n);
      if (proj > pl.d) {
        const excess = proj - pl.d;
        v.addScaledVector(pl.n, -excess * pl.strength * (0.4 + 0.6 * edgeFactor));
      }
    }

    // Crisp faceted rock-edge chisel modulation
    const ridge =
      Math.sin(v.x * 6.5 + v.y * 4.2) *
      Math.cos(v.y * 5.4 - v.z * 7.1) *
      0.068 *
      edgeFactor;
    v.x += ridge * 0.9;
    v.y += ridge * 0.55;
    v.z += ridge * 0.7;

    pos.setXYZ(i, v.x, v.y, v.z);
  }

  // Convert to non-indexed with subtle hybrid faceted normals (crisp jewel bevels!)
  const faceted = base.toNonIndexed();
  base.dispose();
  faceted.computeVertexNormals();

  // Store planar normalized UV coordinates across the crystal face for internal diorama mapping
  const fPos = faceted.attributes.position;
  const uvs = new Float32Array(fPos.count * 2);
  for (let i = 0; i < fPos.count; i++) {
    const px = fPos.getX(i);
    const py = fPos.getY(i);
    uvs[i * 2 + 0] = px / 2.25 + 0.5;
    uvs[i * 2 + 1] = py / 3.15 + 0.5;
  }
  faceted.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));

  return faceted;
}

/* -------------------------------------------------------------------------- */
/* Custom Physical Crystal Refraction + Internal Depth Diorama Shader         */
/* -------------------------------------------------------------------------- */
export const CRYSTAL_VERT = /* glsl */ `
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec3 vViewDir;
varying vec3 vLocalPos;
varying vec2 vFaceUv;

void main() {
  vLocalPos = position;
  vFaceUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  vViewDir = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const CRYSTAL_FRAG = /* glsl */ `
precision highp float;

uniform sampler2D uDioramaTex;
uniform float uTime;
uniform float uOpacity;
uniform vec2 uParallax;
uniform vec2 uHoverLocal;      // local XY of cursor hit on crystal
uniform float uHoverStrength;  // 0..1 smooth hover intensity
uniform vec3 uTintColor;       // warm amber (Egypt) or olive-gold (Persia)
uniform vec3 uRimGold;         // highlight color
uniform float uTiltUv;         // counter-rotate UV slightly for tilted Persia crystal

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec3 vViewDir;
varying vec3 vLocalPos;
varying vec2 vFaceUv;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  if (uOpacity < 0.01) discard;

  vec3 N = normalize(vWorldNormal);
  vec3 V = normalize(vViewDir);
  float ndotv = clamp(dot(N, V), 0.0, 1.0);

  // Fresnel rim: crisp clear center window, thick refractive prismatic crystal flanks!
  float fresnel = pow(1.0 - ndotv, 2.15);
  float bevelMask = smoothstep(0.32, 0.92, 1.0 - ndotv);

  // Localized concentric liquid-glass cursor distortion ripple (signature detail from references!)
  vec2 toHover = vLocalPos.xy - uHoverLocal;
  float hDist = length(toHover);
  float rippleWave = sin(hDist * 28.0 - uTime * 7.2) * exp(-hDist * 3.4) * uHoverStrength;
  float rippleRing = exp(-pow(hDist - 0.24, 2.0) * 32.0) * uHoverStrength;
  vec2 rippleOffset = (hDist > 0.001 ? normalize(toHover) : vec2(0.0)) * rippleWave * 0.036;
  // Subtle optical magnification right under cursor
  vec2 magnifyOffset = -toHover * exp(-hDist * 2.8) * 0.095 * uHoverStrength;

  // Perturb normal slightly with liquid ripple & subtle ancient crystal micro-imperfections
  float microGrain = (hash21(floor(vFaceUv * 240.0)) - 0.5) * 0.018;
  vec3 Nrip = normalize(N + vec3(rippleOffset * 6.5, 0.0) + vec3(microGrain));

  // Internal diorama coordinates with genuine independent depth parallax!
  vec2 centeredUv = vFaceUv - 0.5;
  // Counter-rotate slightly so landscape inside tilted crystal stays naturally level
  float c = cos(uTiltUv), s = sin(uTiltUv);
  vec2 levelUv = vec2(centeredUv.x * c - centeredUv.y * s, centeredUv.x * s + centeredUv.y * c);

  // Scale interior slightly zoomed so edges refract naturally without clamping artifacts
  vec2 baseUv = levelUv * 0.84 + 0.5;
  // Independent depth parallax (interior world shifts deeper inside glass when rotating/hovering)
  vec2 parallaxShift = -uParallax * 0.095 - Nrip.xy * 0.065;
  vec2 refractBase = baseUv + parallaxShift + rippleOffset + magnifyOffset;

  // Authentic physical chromatic dispersion (RGB prism split strongest along beveled crystal facets!)
  float dispStrength = (0.006 + bevelMask * 0.036 + abs(rippleWave) * 0.018);
  vec2 dispDir = Nrip.xy * dispStrength;

  vec2 uvR = clamp(refractBase + dispDir * 1.25, 0.02, 0.98);
  vec2 uvG = clamp(refractBase, 0.02, 0.98);
  vec2 uvB = clamp(refractBase - dispDir * 1.35, 0.02, 0.98);

  float r = texture2D(uDioramaTex, uvR).r;
  float g = texture2D(uDioramaTex, uvG).g;
  float b = texture2D(uDioramaTex, uvB).b;
  vec3 interiorCol = vec3(r, g, b);

  // Subtle internal glass absorption & golden museum depth tint along thicker edges
  vec3 glassCol = mix(interiorCol, interiorCol * uTintColor * 1.22, bevelMask * 0.52);

  // Prismatic rainbow caustics catching chiseled bevel facets (exact subtle jewel edge glints!)
  float prismPhase = dot(Nrip, normalize(vec3(0.72, 0.54, 0.44))) * 14.0 + vLocalPos.y * 4.5 + uTime * 0.35;
  vec3 prismSpectrum = 0.5 + 0.5 * cos(prismPhase + vec3(0.0, 2.094, 4.188));
  float facetSparkle = pow(clamp(dot(reflect(-V, Nrip), normalize(vec3(0.75, 0.58, 0.42))), 0.0, 1.0), 18.0);
  float edgePrism = pow(bevelMask, 1.6) * (0.28 + 0.72 * abs(sin(vLocalPos.x * 9.0 + vLocalPos.y * 7.0)));
  glassCol += prismSpectrum * edgePrism * 0.24;

  // Upper-right museum key light specular & warm rim reflection
  vec3 lightDir = normalize(vec3(0.76, 0.56, 0.45));
  vec3 halfVec = normalize(lightDir + V);
  float specSharp = pow(max(dot(Nrip, halfVec), 0.0), 72.0);
  float specBroad = pow(max(dot(Nrip, halfVec), 0.0), 14.0);

  // Secondary subtle cool-warm counter-rim on bottom-left edge
  vec3 backLight = normalize(vec3(-0.7, -0.4, 0.55));
  float backSpec = pow(max(dot(Nrip, normalize(backLight + V)), 0.0), 26.0);

  glassCol += uRimGold * (specSharp * 1.35 + specBroad * 0.26 + facetSparkle * 0.65);
  glassCol += vec3(0.95, 0.86, 0.68) * fresnel * 0.46;
  glassCol += vec3(0.82, 0.74, 0.58) * backSpec * 0.28;

  // Concentric glossy highlight on hovered liquid glass ripple
  float rippleHighlight = (abs(rippleWave) * 0.85 + rippleRing * 0.42) * uHoverStrength;
  glassCol += vec3(1.0, 0.93, 0.78) * rippleHighlight * 0.55;

  // Subtle internal trapped sand flecks shimmering near lower crystal point
  float fleckNoise = hash21(floor(vFaceUv * 95.0 + vec2(0.0, floor(uTime * 0.5) * 0.0)));
  float lowerZone = smoothstep(0.35, -1.25, vLocalPos.y);
  if (fleckNoise > 0.986 && lowerZone > 0.15) {
    glassCol += vec3(0.98, 0.86, 0.62) * lowerZone * 0.65;
  }

  // Slight glassy translucency: clear & rich inside, dense luminous crystal rim
  float alpha = clamp((0.91 + fresnel * 0.09) * uOpacity, 0.0, 1.0);
  gl_FragColor = vec4(glassCol, alpha);
}
`;

/* -------------------------------------------------------------------------- */
/* Animated Floor Glass Caustics Shader (beneath floating crystals)           */
/* -------------------------------------------------------------------------- */
export const CAUSTICS_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const CAUSTICS_FRAG = /* glsl */ `
precision highp float;

uniform float uTime;
uniform float uOpacity;
uniform vec3 uColor;
varying vec2 vUv;

float causticLayer(vec2 p, float t) {
  vec2 i = p;
  float c = 0.0;
  float inten = 0.06;
  for (int n = 0; n < 4; n++) {
    float fn = float(n + 1);
    float time = t * (0.45 - 0.08 * fn);
    i = p + vec2(
      cos(time - i.x * 1.4) + sin(time + i.y * 1.3),
      sin(time - i.y * 1.5) + cos(time + i.x * 1.2)
    );
    c += 1.0 / max(0.06, length(vec2(p.x / (sin(i.x + time) / inten), p.y / (cos(i.y + time) / inten))));
  }
  c /= 4.0;
  c = 1.18 - pow(c, 1.35);
  return pow(clamp(c, 0.0, 1.0), 7.5);
}

void main() {
  vec2 centered = (vUv - 0.5) * 2.0;
  float radial = length(centered * vec2(1.0, 1.45));
  float mask = smoothstep(1.0, 0.12, radial);
  if (mask < 0.01 || uOpacity < 0.01) discard;

  vec2 p = centered * 2.35;
  float c1 = causticLayer(p, uTime * 0.72);
  float c2 = causticLayer(p * 1.35 + vec2(1.7, -0.9), -uTime * 0.55);
  float glow = (c1 * 0.75 + c2 * 0.55) * mask;
  float softPool = exp(-radial * radial * 2.8) * 0.22;

  vec3 col = uColor * (glow * 1.65 + softPool);
  float alpha = clamp((glow * 0.92 + softPool) * uOpacity, 0.0, 1.0);
  gl_FragColor = vec4(col, alpha);
}
`;
