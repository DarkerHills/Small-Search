import {
  AddEquation,
  Color,
  CustomBlending,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  OneFactor,
  ShaderMaterial,
  Vector2,
  ZeroFactor,
  type Material,
} from 'three'
import { HANDLE, HANDLE_ANGLE, LENS_RADIUS, RIM_TUBE } from './geometry'
import type { CourierPart } from './geometry'
import { palette } from './layout'

/*
 * Materials for the courier discovery scene: physically based surfaces for
 * the icons, small shaders for the light effects. The canvas is transparent,
 * so glows add light without touching alpha (the page shows through), and
 * shadows darken with ordinary alpha blending.
 */

/** Adds colour on top of whatever is behind, leaving the canvas alpha alone. */
const additive = {
  transparent: true,
  depthWrite: false,
  blending: CustomBlending,
  blendEquation: AddEquation,
  blendSrc: OneFactor,
  blendDst: OneFactor,
  blendSrcAlpha: ZeroFactor,
  blendDstAlpha: OneFactor,
} as const

const shadow = { transparent: true, depthWrite: false } as const

const color = (hex: string) => new Color(hex)

/* --- Surfaces ---------------------------------------------------------------- */

export function createCourierMaterials(): Record<CourierPart, MeshStandardMaterial> {
  return {
    frame: new MeshStandardMaterial({ color: '#252c2a', roughness: 0.5, metalness: 0.2 }),
    rider: new MeshStandardMaterial({ color: '#3a4441', roughness: 0.72, metalness: 0 }),
    black: new MeshStandardMaterial({ color: '#121615', roughness: 0.48, metalness: 0.1 }),
    accent: new MeshPhysicalMaterial({
      color: palette.teal,
      roughness: 0.34,
      metalness: 0.05,
      clearcoat: 0.5,
      clearcoatRoughness: 0.3,
      emissive: palette.teal,
      emissiveIntensity: 0,
    }),
    box: new MeshPhysicalMaterial({
      color: palette.tealDeep,
      roughness: 0.4,
      metalness: 0,
      clearcoat: 0.6,
      clearcoatRoughness: 0.35,
      emissive: palette.teal,
      emissiveIntensity: 0,
    }),
    helmet: new MeshPhysicalMaterial({
      color: palette.mint,
      roughness: 0.3,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.2,
      emissive: palette.mint,
      emissiveIntensity: 0,
    }),
    metal: new MeshStandardMaterial({ color: '#8b9d97', roughness: 0.3, metalness: 0.75 }),
    lamp: new MeshStandardMaterial({ color: '#e4f7f1', emissive: '#a6f0da', emissiveIntensity: 0.55, roughness: 0.2 }),
  }
}

export function createSearchMaterials() {
  return {
    disc: new MeshPhysicalMaterial({ color: '#1a201e', roughness: 0.62, specularIntensity: 0.35, envMapIntensity: 0.35 }),
    rim: new MeshPhysicalMaterial({
      color: palette.teal,
      roughness: 0.26,
      metalness: 0.35,
      clearcoat: 1,
      clearcoatRoughness: 0.18,
      emissive: palette.teal,
      emissiveIntensity: 0,
    }),
    collar: new MeshPhysicalMaterial({ color: palette.tealDeep, roughness: 0.32, metalness: 0.3, clearcoat: 0.8 }),
    grip: new MeshStandardMaterial({ color: '#262d2b', roughness: 0.45, metalness: 0.15 }),
  }
}

export function createBadgeMaterials() {
  return {
    coin: new MeshPhysicalMaterial({
      color: palette.teal,
      roughness: 0.3,
      metalness: 0.05,
      clearcoat: 0.8,
      clearcoatRoughness: 0.25,
      emissive: palette.teal,
      emissiveIntensity: 0.12,
    }),
    border: new MeshStandardMaterial({ color: '#141615', roughness: 0.6 }),
    check: new MeshStandardMaterial({ color: palette.ink, roughness: 0.5 }),
  }
}

export const disposeAll = (materials: Record<string, Material>) => Object.values(materials).forEach((m) => m.dispose())

/* --- Effects ----------------------------------------------------------------- */

const header = /* glsl */ `
  varying vec2 vUv;
`
const planeVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

/** Soft teal light around the disc. Plane of size 2 × extent, centred on the disc. */
export function createHaloMaterial(extent: number) {
  return new ShaderMaterial({
    ...additive,
    uniforms: { uColor: { value: color(palette.teal) }, uIntensity: { value: 0 }, uExtent: { value: extent } },
    vertexShader: planeVertex,
    fragmentShader: /* glsl */ `
      ${header}
      uniform vec3 uColor;
      uniform float uIntensity;
      uniform float uExtent;
      void main() {
        float r = length(vUv - 0.5) * 2.0 * uExtent;
        float a = smoothstep(2.1, 1.0, r);
        a *= a * uIntensity;
        // Convert the colour first, so the strength stays linear on screen.
        gl_FragColor = vec4(uColor, 1.0);
        #include <colorspace_fragment>
        gl_FragColor = vec4(gl_FragColor.rgb * a, 0.0);
      }
    `,
  })
}

/** A thin ring rippling out from the disc. */
export function createPulseMaterial(extent: number) {
  return new ShaderMaterial({
    ...additive,
    uniforms: {
      uColor: { value: color(palette.teal) },
      uRadius: { value: 1 },
      uOpacity: { value: 0 },
      uExtent: { value: extent },
    },
    vertexShader: planeVertex,
    fragmentShader: /* glsl */ `
      ${header}
      uniform vec3 uColor;
      uniform float uRadius;
      uniform float uOpacity;
      uniform float uExtent;
      void main() {
        float r = length(vUv - 0.5) * 2.0 * uExtent;
        float d = abs(r - uRadius);
        float aa = fwidth(r);
        float line = 1.0 - smoothstep(0.012 - aa, 0.012 + aa, d);
        float glow = exp(-pow(d / 0.07, 2.0)) * 0.35;
        gl_FragColor = vec4(uColor, 1.0);
        #include <colorspace_fragment>
        gl_FragColor = vec4(gl_FragColor.rgb * (line + glow) * uOpacity, 0.0);
      }
    `,
  })
}

/** Tinted glass in the lens: a fresnel rim, a fixed highlight, the sweep and the soft glow. */
export function createLensMaterial() {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTint: { value: color('#0d2620') },
      uMint: { value: color(palette.mint) },
      uTeal: { value: color(palette.teal) },
      uSweep: { value: -1.3 },
      uSweepAmount: { value: 0 },
      uGlow: { value: 0 },
    },
    vertexShader: planeVertex,
    fragmentShader: /* glsl */ `
      ${header}
      uniform vec3 uTint;
      uniform vec3 uMint;
      uniform vec3 uTeal;
      uniform float uSweep;
      uniform float uSweepAmount;
      uniform float uGlow;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float rim = smoothstep(0.5, 1.0, r);
        vec3 col = uTint + uTeal * rim * 0.12;
        float alpha = 0.5 + 0.3 * rim;
        // A soft reflection in the upper left.
        float spec = smoothstep(0.34, 0.0, length((p - vec2(-0.36, 0.4)) * vec2(1.0, 1.6)));
        col += uMint * spec * 0.3;
        alpha += spec * 0.2;
        // The sweep: a band crossing from top left to bottom right.
        float s = dot(p, vec2(0.7071, -0.7071));
        float band = exp(-pow((s - uSweep) / 0.15, 2.0)) * uSweepAmount;
        col += uMint * band * 0.55;
        alpha += band * 0.25;
        // Glow from within once the couriers are verified.
        float glow = (1.0 - r * 0.6) * uGlow;
        col += uTeal * glow * 0.22;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
        #include <colorspace_fragment>
      }
    `,
  })
}

/**
 * The glass's soft shadow on the disc, drawn from the same shapes: a ring for
 * the rim and a capsule for the handle, blurred. Plane covers the disc face.
 */
export function createGlassShadowMaterial(extent: number) {
  const d = [Math.cos(HANDLE_ANGLE), Math.sin(HANDLE_ANGLE)]
  return new ShaderMaterial({
    ...shadow,
    uniforms: {
      uExtent: { value: extent },
      uCentre: { value: new Vector2() },
      uScale: { value: 1 },
      uOpacity: { value: 1 },
    },
    vertexShader: planeVertex,
    fragmentShader: /* glsl */ `
      ${header}
      uniform float uExtent;
      uniform vec2 uCentre;
      uniform float uScale;
      uniform float uOpacity;
      float segment(vec2 p, vec2 a, vec2 b) {
        vec2 pa = p - a, ba = b - a;
        float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
        return length(pa - ba * h);
      }
      void main() {
        vec2 world = (vUv - 0.5) * 2.0 * uExtent;
        vec2 q = (world - uCentre) / uScale;
        vec2 dir = vec2(${d[0].toFixed(5)}, ${d[1].toFixed(5)});
        float ring = abs(length(q) - ${LENS_RADIUS.toFixed(3)}) - ${RIM_TUBE.toFixed(3)};
        float handle = segment(q, dir * ${HANDLE.collarFrom.toFixed(3)}, dir * ${HANDLE.gripTo.toFixed(3)}) - ${HANDLE.collarRadius.toFixed(3)};
        float dist = min(ring, handle);
        float a = (1.0 - smoothstep(-0.04, 0.16, dist)) * 0.5;
        // The tinted lens lets most light through.
        a = max(a, (1.0 - smoothstep(${LENS_RADIUS.toFixed(3)} - 0.05, ${LENS_RADIUS.toFixed(3)} + 0.05, length(q))) * 0.12);
        // Stay on the disc.
        a *= 1.0 - smoothstep(0.96, 1.02, length(world));
        gl_FragColor = vec4(0.0, 0.0, 0.0, a * uOpacity);
      }
    `,
  })
}

/** Soft shadow under a courier's wheels, on the ground it floats over. Plane size 1.7 × 0.8. */
export function createCourierShadowMaterial(rear: number, front: number) {
  return new ShaderMaterial({
    ...shadow,
    uniforms: { uOpacity: { value: 1 } },
    vertexShader: planeVertex,
    fragmentShader: /* glsl */ `
      ${header}
      uniform float uOpacity;
      void main() {
        vec2 p = (vUv - 0.5) * vec2(1.7, 0.8);
        float body = exp(-(pow(p.x / 0.62, 2.0) + pow(p.y / 0.2, 2.0)) * 2.2) * 0.4;
        float wheels = exp(-(pow((p.x - ${rear.toFixed(3)}) / 0.13, 2.0) + pow(p.y / 0.07, 2.0)))
                     + exp(-(pow((p.x - ${front.toFixed(3)}) / 0.13, 2.0) + pow(p.y / 0.07, 2.0)));
        gl_FragColor = vec4(0.0, 0.0, 0.0, (body + wheels * 0.3) * uOpacity);
      }
    `,
  })
}

/**
 * A connecting line from the disc to a courier, in a plane `width` across.
 * Draws out to `uDraw`, with a bright tip while drawing and a pulse at `uSignal`.
 */
export function createLineMaterial(width: number) {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uColor: { value: color(palette.teal) },
      uMint: { value: color(palette.mint) },
      uLength: { value: 1 },
      uWidth: { value: width },
      uDraw: { value: 0 },
      uHead: { value: 0 },
      uSignal: { value: 0 },
      uSignalAmount: { value: 0 },
    },
    vertexShader: planeVertex,
    fragmentShader: /* glsl */ `
      ${header}
      uniform vec3 uColor;
      uniform vec3 uMint;
      uniform float uLength;
      uniform float uWidth;
      uniform float uDraw;
      uniform float uHead;
      uniform float uSignal;
      uniform float uSignalAmount;
      void main() {
        float x = vUv.x * uLength;
        float y = (vUv.y - 0.5) * uWidth;
        float drawn = uDraw * uLength;
        float aa = fwidth(y);
        float core = 1.0 - smoothstep(0.01 - aa, 0.01 + aa, abs(y));
        // Soft ends, and nothing past the drawn length.
        float ends = smoothstep(0.0, 0.25, x) * smoothstep(0.0, 0.18, uLength - x);
        float visible = 1.0 - smoothstep(drawn - 0.02, drawn, x);
        float across = exp(-pow(y / 0.03, 2.0));
        float head = exp(-pow((x - drawn) / 0.12, 2.0)) * uHead;
        float pulse = exp(-pow((x - uSignal * uLength) / 0.16, 2.0)) * uSignalAmount;
        float a = (core * 0.5 + (head + pulse) * (core * 0.6 + across * 0.5)) * ends * visible;
        vec3 col = mix(uColor, uMint, clamp((head + pulse) * 0.6, 0.0, 1.0));
        gl_FragColor = vec4(col, clamp(a, 0.0, 1.0));
        #include <colorspace_fragment>
      }
    `,
  })
}
