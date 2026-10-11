import * as THREE from 'three'
import type { ScenePalette } from '../../delivery-hero/config/theme'
import { type SharedUniforms, VIGNETTE_GLSL, WORLD_VERTEX_GLSL } from '../../delivery-hero/shaders/common'

/** Fixed illustration light, the same as the hero's buildings. */
const LIGHT_DIR = new THREE.Vector3(-0.3, 1, 0.65).normalize()

/**
 * The hero's two-tone building faces with a night-time scatter of lit
 * windows: a grid of panes on every facade, a few of them warm and glowing,
 * the rest dark glass. Resolved per pixel, so it costs no extra geometry.
 */
export function createWindowedBuildingMaterial(palette: ScenePalette, shared: SharedUniforms) {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...shared,
      uLit: { value: new THREE.Color(palette.buildingLit) },
      uShadow: { value: new THREE.Color(palette.buildingShadow) },
      uLightDir: { value: LIGHT_DIR },
      uWarm: { value: new THREE.Color('#f3cf98') },
      uGlass: { value: new THREE.Color('#0c0f0f') },
    },
    vertexShader: /* glsl */ `
      ${WORLD_VERTEX_GLSL}
      varying vec3 vNormalW;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * world;
        vClip = gl_Position;
      }
    `,
    fragmentShader: /* glsl */ `
      ${VIGNETTE_GLSL}
      uniform vec3 uLit;
      uniform vec3 uShadow;
      uniform vec3 uLightDir;
      uniform vec3 uWarm;
      uniform vec3 uGlass;
      varying vec3 vWorld;
      varying vec3 vNormalW;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }

      float box(vec2 f, vec2 lo, vec2 hi) {
        vec2 w = fwidth(f) * 0.75;
        vec2 a = smoothstep(lo - w, lo + w, f) * (1.0 - smoothstep(hi - w, hi + w, f));
        return a.x * a.y;
      }

      void main() {
        vec3 n = normalize(vNormalW);
        float light = clamp(dot(n, uLightDir) * 0.5 + 0.5, 0.0, 1.0);
        vec3 col = mix(uShadow, uLit, light * light);
        col *= mix(0.72, 1.0, smoothstep(0.0, 0.8, vWorld.y));

        // Facade windows on vertical faces, above street level.
        float facade = 1.0 - step(0.5, abs(n.y));
        float along = abs(n.z) > abs(n.x) ? vWorld.x : vWorld.z;
        vec2 cell = vec2(along / 0.46, (vWorld.y - 0.3) / 0.42);
        vec2 id = floor(cell);
        float pane = box(fract(cell), vec2(0.24, 0.22), vec2(0.76, 0.72)) * facade * step(0.3, vWorld.y);
        float lit = step(0.88, hash(id + floor(n.xz * 3.0) * 13.0));
        vec3 window = mix(uGlass, uWarm, lit);
        col = mix(col, window, pane * mix(0.5, 0.8, lit));

        col = mix(uBg, col, vignette() * uReveal);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  })
}
