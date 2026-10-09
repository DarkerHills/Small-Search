import * as THREE from 'three'
import type { RoadArc, RoadSegment } from '../config/cityLayout'
import type { ScenePalette } from '../config/theme'
import { type SharedUniforms, VIGNETTE_GLSL, WORLD_VERTEX_GLSL } from './common'

/**
 * Ground plane: background, dotted grid, roads with filleted intersections,
 * hairline curbs and faint lane dashes — all resolved analytically per pixel,
 * so the map stays crisp at any size or pixel ratio with a single draw call.
 */
export function createGroundMaterial(
  palette: ScenePalette,
  shared: SharedUniforms,
  segments: RoadSegment[],
  arcs: RoadArc[],
) {
  const segData = segments.map((s) => new THREE.Vector4(s.a[0], s.a[1], s.b[0], s.b[1]))
  const segInfo = segments.map((s) => new THREE.Vector2(s.halfWidth, s.major ? 1 : 0))
  const arcData = arcs.map((a) => new THREE.Vector4(a.center[0], a.center[1], a.radius, a.halfWidth))
  const arcAngles = arcs.map((a) => new THREE.Vector2(a.start, a.end))

  return new THREE.ShaderMaterial({
    defines: { SEG_COUNT: segments.length, ARC_COUNT: arcs.length },
    uniforms: {
      ...shared,
      uDot: { value: new THREE.Color(palette.dot) },
      uDotAlpha: { value: palette.dotAlpha },
      uRoad: { value: new THREE.Color(palette.road) },
      uRoadEdge: { value: new THREE.Color(palette.roadEdge) },
      uRoadEdgeAlpha: { value: palette.roadEdgeAlpha },
      uLane: { value: new THREE.Color(palette.lane) },
      uLaneAlpha: { value: palette.laneAlpha },
      uSegs: { value: segData },
      uSegInfo: { value: segInfo },
      uArcs: { value: arcData },
      uArcAngles: { value: arcAngles },
    },
    vertexShader: /* glsl */ `
      ${WORLD_VERTEX_GLSL}
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
        vClip = gl_Position;
      }
    `,
    fragmentShader: /* glsl */ `
      ${VIGNETTE_GLSL}
      uniform vec3 uDot;
      uniform float uDotAlpha;
      uniform vec3 uRoad;
      uniform vec3 uRoadEdge;
      uniform float uRoadEdgeAlpha;
      uniform vec3 uLane;
      uniform float uLaneAlpha;
      uniform vec4 uSegs[SEG_COUNT];
      uniform vec2 uSegInfo[SEG_COUNT];
      uniform vec4 uArcs[ARC_COUNT];
      uniform vec2 uArcAngles[ARC_COUNT];
      varying vec3 vWorld;

      const float PI = 3.14159265;

      // Polynomial smooth minimum: rounds the inside corners where roads meet.
      float smin(float a, float b, float k) {
        float h = max(k - abs(a - b), 0.0) / k;
        return min(a, b) - h * h * k * 0.25;
      }

      void main() {
        vec2 p = vWorld.xz;

        // ---- Roads ------------------------------------------------------
        float road = 1e5;
        float lane = 0.0;
        for (int i = 0; i < SEG_COUNT; i++) {
          vec2 a = uSegs[i].xy;
          vec2 b = uSegs[i].zw;
          vec2 pa = p - a;
          vec2 ba = b - a;
          float len = length(ba);
          float h = clamp(dot(pa, ba) / (len * len), 0.0, 1.0);
          float d = length(pa - ba * h);
          road = smin(road, d - uSegInfo[i].x, 0.7);
          if (uSegInfo[i].y > 0.5) {
            // Centre-line dashes on the boulevard.
            float along = dot(pa, ba / len);
            float dash = step(fract(along / 1.1), 0.45);
            float w = fwidth(d);
            lane = max(lane, dash * (1.0 - smoothstep(0.035, 0.035 + w, d)));
          }
        }
        for (int i = 0; i < ARC_COUNT; i++) {
          vec2 c = uArcs[i].xy;
          float r = uArcs[i].z;
          vec2 dp = p - c;
          float ang = atan(dp.y, dp.x);
          if (ang < uArcAngles[i].x) ang += 2.0 * PI;
          float d;
          if (ang >= uArcAngles[i].x && ang <= uArcAngles[i].y) {
            d = abs(length(dp) - r);
          } else {
            vec2 e0 = c + r * vec2(cos(uArcAngles[i].x), sin(uArcAngles[i].x));
            vec2 e1 = c + r * vec2(cos(uArcAngles[i].y), sin(uArcAngles[i].y));
            d = min(length(p - e0), length(p - e1));
          }
          road = smin(road, d - uArcs[i].w, 0.7);
          float along = clamp(ang - uArcAngles[i].x, 0.0, 2.0 * PI) * r;
          float dash = step(fract(along / 1.1), 0.45);
          float w = fwidth(d);
          lane = max(lane, dash * (1.0 - smoothstep(0.035, 0.035 + w, d)));
        }

        float aaRoad = fwidth(road);
        float onRoad = 1.0 - smoothstep(-aaRoad, aaRoad, road);
        float curb = 1.0 - smoothstep(0.0, aaRoad * 1.15, abs(road));

        // ---- Dotted grid ----------------------------------------------
        float spacing = 0.7;
        vec2 cell = (fract(p / spacing) - 0.5) * spacing;
        float dd = length(cell) - 0.042;
        float aaDot = fwidth(dd);
        float dotMask = 1.0 - smoothstep(-aaDot, aaDot, dd);
        // Fade dots out where they would shimmer (far away, sub-pixel spacing).
        dotMask *= 1.0 - smoothstep(0.12, 0.3, fwidth(p.x) / spacing);

        // ---- Compose ----------------------------------------------------
        vec3 col = uBg;
        col = mix(col, uDot, dotMask * uDotAlpha * (1.0 - onRoad));
        col = mix(col, uRoad, onRoad);
        col = mix(col, uLane, lane * uLaneAlpha * onRoad);
        col = mix(col, uRoadEdge, curb * uRoadEdgeAlpha);

        col = mix(uBg, col, vignette() * uReveal);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
    depthWrite: false,
  })
}
