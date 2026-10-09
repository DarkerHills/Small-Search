import * as THREE from 'three'

/**
 * Uniforms shared by every map material so the whole illustration fades into
 * the background with one elliptical screen-space vignette.
 */
export interface SharedUniforms {
  uBg: { value: THREE.Color }
  /** x: inner radius, y: outer radius, z/w: NDC stretch on x/y. */
  uVignette: { value: THREE.Vector4 }
  /** Vignette centre in NDC. */
  uVignetteCenter: { value: THREE.Vector2 }
  /** Global intro fade for the map layer, 0..1. */
  uReveal: { value: number }
}

export function createSharedUniforms(background: string): SharedUniforms {
  return {
    uBg: { value: new THREE.Color(background) },
    uVignette: { value: new THREE.Vector4(0.5, 1.12, 0.92, 1.18) },
    uVignetteCenter: { value: new THREE.Vector2(0.06, -0.02) },
    uReveal: { value: 1 },
  }
}

/** Declarations + helpers available to map fragment shaders. */
export const VIGNETTE_GLSL = /* glsl */ `
  uniform vec3 uBg;
  uniform vec4 uVignette;
  uniform vec2 uVignetteCenter;
  uniform float uReveal;
  varying vec4 vClip;

  float vignette() {
    vec2 ndc = vClip.xy / vClip.w - uVignetteCenter;
    float d = length(ndc * uVignette.zw);
    return 1.0 - smoothstep(uVignette.x, uVignette.y, d);
  }
`

/** Vertex helper: writes world position + clip position varyings. */
export const WORLD_VERTEX_GLSL = /* glsl */ `
  varying vec3 vWorld;
  varying vec4 vClip;
`
