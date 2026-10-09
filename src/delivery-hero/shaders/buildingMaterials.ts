import * as THREE from 'three'
import type { ScenePalette } from '../config/theme'
import { type SharedUniforms, VIGNETTE_GLSL, WORLD_VERTEX_GLSL } from './common'

/** Fixed illustration light: from the upper left of the frame, like the reference render. */
const LIGHT_DIR = new THREE.Vector3(-0.3, 1, 0.65).normalize()

/**
 * Building faces: flat two-tone shading close to the background with a soft
 * contact darkening at the base. Pushed back with polygon offset so the
 * hairline edges drawn on top never z-fight.
 */
export function createBuildingFillMaterial(palette: ScenePalette, shared: SharedUniforms) {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...shared,
      uLit: { value: new THREE.Color(palette.buildingLit) },
      uShadow: { value: new THREE.Color(palette.buildingShadow) },
      uLightDir: { value: LIGHT_DIR },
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
      varying vec3 vWorld;
      varying vec3 vNormalW;
      void main() {
        vec3 n = normalize(vNormalW);
        float light = clamp(dot(n, uLightDir) * 0.5 + 0.5, 0.0, 1.0);
        vec3 col = mix(uShadow, uLit, light * light);
        // Contact occlusion where the facade meets the street.
        col *= mix(0.72, 1.0, smoothstep(0.0, 0.8, vWorld.y));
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

/**
 * Hairline edges. Brightness rises with height so skylines catch the light
 * and street level recedes; everything fades with the shared vignette.
 */
export function createBuildingLineMaterial(palette: ScenePalette, shared: SharedUniforms) {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...shared,
      uColor: { value: new THREE.Color(palette.buildingLine) },
      uAlpha: { value: palette.buildingLineAlpha },
    },
    vertexShader: /* glsl */ `
      ${WORLD_VERTEX_GLSL}
      attribute float aAlpha;
      varying float vAlpha;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        vAlpha = aAlpha;
        gl_Position = projectionMatrix * viewMatrix * world;
        vClip = gl_Position;
      }
    `,
    fragmentShader: /* glsl */ `
      ${VIGNETTE_GLSL}
      uniform vec3 uColor;
      uniform float uAlpha;
      varying vec3 vWorld;
      varying float vAlpha;
      void main() {
        float a = uAlpha * vAlpha * mix(0.5, 1.0, smoothstep(0.0, 3.0, vWorld.y));
        a *= vignette() * uReveal;
        gl_FragColor = vec4(uColor, a);
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
  })
}
