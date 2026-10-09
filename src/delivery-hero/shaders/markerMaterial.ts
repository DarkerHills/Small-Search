import * as THREE from 'three'
import { type SharedUniforms, VIGNETTE_GLSL, WORLD_VERTEX_GLSL } from './common'

export interface MarkerStyle {
  color: string
  /** Thin contrasting outline around the dot (separates it from roads). */
  stroke: string
  ringColor: string
  dotRadius: number
  strokeWidth: number
  haloRadius: number
  haloAlpha: number
  ringAlpha: number
  /** Largest radius an expanding pulse reaches. */
  pulseRadius: number
  pulseAlpha: number
  /** Square plane size the marker is drawn on. */
  size: number
}

export type MarkerUniforms = {
  uOpacity: { value: number }
  uScale: { value: number }
  uPulse: { value: number }
  uPulse2: { value: number }
}

/**
 * A map marker drawn analytically on a ground-aligned quad: solid dot,
 * outline, translucent halo, hairline ring and up to two expanding pulses.
 * Animated through `uOpacity`, `uScale`, `uPulse` and `uPulse2`.
 */
export function createMarkerMaterial(style: MarkerStyle, shared: SharedUniforms) {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      ...shared,
      uColor: { value: new THREE.Color(style.color) },
      uStroke: { value: new THREE.Color(style.stroke) },
      uRingColor: { value: new THREE.Color(style.ringColor) },
      uDotRadius: { value: style.dotRadius },
      uStrokeWidth: { value: style.strokeWidth },
      uHaloRadius: { value: style.haloRadius },
      uHaloAlpha: { value: style.haloAlpha },
      uRingAlpha: { value: style.ringAlpha },
      uPulseRadius: { value: style.pulseRadius },
      uPulseAlpha: { value: style.pulseAlpha },
      uSize: { value: style.size },
      uOpacity: { value: 1 },
      uScale: { value: 1 },
      uPulse: { value: 0 },
      uPulse2: { value: 0 },
    },
    vertexShader: /* glsl */ `
      ${WORLD_VERTEX_GLSL}
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
        vClip = gl_Position;
      }
    `,
    fragmentShader: /* glsl */ `
      ${VIGNETTE_GLSL}
      uniform vec3 uColor;
      uniform vec3 uStroke;
      uniform vec3 uRingColor;
      uniform float uDotRadius;
      uniform float uStrokeWidth;
      uniform float uHaloRadius;
      uniform float uHaloAlpha;
      uniform float uRingAlpha;
      uniform float uPulseRadius;
      uniform float uPulseAlpha;
      uniform float uSize;
      uniform float uOpacity;
      uniform float uScale;
      uniform float uPulse;
      uniform float uPulse2;
      varying vec2 vUv;

      vec4 over(vec4 src, vec4 dst) {
        float a = src.a + dst.a * (1.0 - src.a);
        vec3 c = (src.rgb * src.a + dst.rgb * dst.a * (1.0 - src.a)) / max(a, 1e-4);
        return vec4(c, a);
      }

      float pulseRing(float r, float aa, float t) {
        if (t <= 0.0 || t >= 1.0) return 0.0;
        float pr = mix(uDotRadius, uPulseRadius, t);
        float w = aa * 1.4 + 0.03 * (1.0 - t);
        return (1.0 - smoothstep(0.0, w, abs(r - pr))) * pow(1.0 - t, 1.6) * uPulseAlpha;
      }

      void main() {
        float r = length((vUv - 0.5) * uSize);
        float aa = fwidth(r);
        float rs = r / max(uScale, 1e-3);
        float aas = aa / max(uScale, 1e-3);

        float dotMask = 1.0 - smoothstep(uDotRadius - aas, uDotRadius + aas, rs);
        float strokeMask = 1.0 - smoothstep(uDotRadius + uStrokeWidth - aas, uDotRadius + uStrokeWidth + aas, rs);
        float halo = (1.0 - smoothstep(uHaloRadius - aas, uHaloRadius + aas, rs)) * uHaloAlpha;
        float ring = (1.0 - smoothstep(0.0, aas * 1.3, abs(rs - uHaloRadius))) * uRingAlpha;

        vec4 col = vec4(uRingColor, halo);
        col = over(vec4(uRingColor, ring), col);
        col = over(vec4(uRingColor, pulseRing(r, aa, uPulse)), col);
        col = over(vec4(uRingColor, pulseRing(r, aa, uPulse2)), col);
        col = over(vec4(uStroke, strokeMask * step(0.0001, uStrokeWidth)), col);
        col = over(vec4(uColor, dotMask), col);

        col.a *= uOpacity * vignette();
        if (col.a < 0.002) discard;
        gl_FragColor = col;
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
  })
  return material as THREE.ShaderMaterial & { uniforms: MarkerUniforms }
}
