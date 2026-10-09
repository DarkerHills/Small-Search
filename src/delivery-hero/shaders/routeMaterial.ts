import * as THREE from 'three'
import type { ScenePalette } from '../config/theme'
import { type SharedUniforms, VIGNETTE_GLSL, WORLD_VERTEX_GLSL } from './common'

/** Half-width of the ribbon geometry; the visible core is much thinner. */
export const ROUTE_RIBBON_HALF_WIDTH = 0.7

/**
 * Builds a flat ribbon along `points` (on the XZ plane) with arc-length and
 * side attributes, so the shader can draw a crisp core, a soft halo, a
 * rounded leading cap and a glowing head at any point along the route.
 */
export function createRouteGeometry(points: THREE.Vector3[], samples = 240) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal')
  const length = curve.getLength()
  const positions: number[] = []
  const dist: number[] = []
  const side: number[] = []
  const indices: number[] = []
  const tangent = new THREE.Vector3()
  const p = new THREE.Vector3()

  for (let i = 0; i <= samples; i++) {
    const u = i / samples
    curve.getPointAt(u, p)
    curve.getTangentAt(u, tangent)
    const nx = -tangent.z
    const nz = tangent.x
    for (const s of [-1, 1]) {
      positions.push(p.x + nx * ROUTE_RIBBON_HALF_WIDTH * s, p.y, p.z + nz * ROUTE_RIBBON_HALF_WIDTH * s)
      dist.push(u * length)
      side.push(s)
    }
    if (i < samples) {
      const a = i * 2
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('aDist', new THREE.Float32BufferAttribute(dist, 1))
  geometry.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 1))
  geometry.setIndex(indices)
  return { geometry, curve, length }
}

export function createRouteMaterial(palette: ScenePalette, shared: SharedUniforms) {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...shared,
      uColor: { value: new THREE.Color(palette.route) },
      uGlow: { value: new THREE.Color(palette.routeGlow) },
      uGlowAlpha: { value: palette.routeGlowAlpha },
      uHalfWidth: { value: ROUTE_RIBBON_HALF_WIDTH },
      uCore: { value: 0.06 },
      /** Arc length of the leading edge. */
      uHead: { value: 0 },
      /** Brightness of the travelling head highlight, 0..1. */
      uHeadGlow: { value: 0 },
      /** Arc length already travelled; that part of the route dims. */
      uPassed: { value: 0 },
      uOpacity: { value: 1 },
    },
    vertexShader: /* glsl */ `
      ${WORLD_VERTEX_GLSL}
      attribute float aDist;
      attribute float aSide;
      varying float vDist;
      varying float vSide;
      void main() {
        vDist = aDist;
        vSide = aSide;
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
        vClip = gl_Position;
      }
    `,
    fragmentShader: /* glsl */ `
      ${VIGNETTE_GLSL}
      uniform vec3 uColor;
      uniform vec3 uGlow;
      uniform float uGlowAlpha;
      uniform float uHalfWidth;
      uniform float uCore;
      uniform float uHead;
      uniform float uHeadGlow;
      uniform float uPassed;
      uniform float uOpacity;
      varying float vDist;
      varying float vSide;

      void main() {
        float across = abs(vSide) * uHalfWidth;
        // Distance to the drawn centre line, with a round cap at the head.
        float along = max(vDist - uHead, 0.0);
        float d = length(vec2(along, across));
        float aa = fwidth(across) * 1.2;

        float core = 1.0 - smoothstep(uCore - aa, uCore + aa, d);
        float halo = exp(-(d * d) / 0.045) * uGlowAlpha;
        // Halo trails off behind the head so the newest part of the line glows most.
        float trail = mix(0.45, 1.0, exp(-max(uHead - vDist, 0.0) / 3.0));
        halo *= trail;

        // Travelling head: a bright bead with a wider bloom.
        float hd = length(vec2(vDist - uHead, across));
        float bead = (1.0 - smoothstep(0.13 - aa, 0.13 + aa, hd)) * uHeadGlow;
        float bloom = exp(-(hd * hd) / 0.22) * 0.55 * uHeadGlow;

        vec3 col = mix(uGlow, uColor, core);
        float a = max(core, halo + bloom);
        col = mix(col, vec3(1.0), bead * 0.85);
        a = max(a, bead);

        // Travelled road fades back so the remaining route reads clearly.
        a *= mix(0.28, 1.0, smoothstep(uPassed - 0.6, uPassed, vDist));
        a *= uOpacity * vignette();
        if (a < 0.002) discard;
        gl_FragColor = vec4(col, a);
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
  })
}
