import * as THREE from 'three'
import { CAMERA, placeCamera, type ViewAngles } from '../../delivery-hero/config/camera'
import type { Building, BuildingKind, RoadArc, RoadSegment, Vec2 } from '../../delivery-hero/config/cityLayout'
import { createRandom } from '../../delivery-hero/lib/math'

/*
 * Map helpers shared by the section illustrations: street grids, paths along
 * them, and a procedural city that keeps out of the story's way. The map lies
 * on the XZ plane (Y is up) and the camera looks from +X/+Z, so +X runs to the
 * lower right of the frame and +Z to the lower left.
 */

export type { Building, RoadArc, RoadSegment, Vec2 }

export const v3 = (p: Vec2, y = 0) => new THREE.Vector3(p[0], y, p[1])

/** Straight run between two points, sampled so a curve through them stays straight. */
export function straight(a: Vec2, b: Vec2, steps = 8) {
  const pts: THREE.Vector3[] = []
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    pts.push(new THREE.Vector3(a[0] + (b[0] - a[0]) * t, 0, a[1] + (b[1] - a[1]) * t))
  }
  return pts
}

/** A polyline through `corners` with every interior corner rounded off over `radius`. */
export function roundedPath(corners: Vec2[], radius = 2.2) {
  const pts: THREE.Vector3[] = [v3(corners[0])]
  const at = (p: Vec2, q: Vec2, d: number): Vec2 => {
    const len = Math.hypot(q[0] - p[0], q[1] - p[1])
    return [p[0] + ((q[0] - p[0]) / len) * d, p[1] + ((q[1] - p[1]) / len) * d]
  }
  let from = corners[0]
  for (let i = 1; i < corners.length - 1; i++) {
    const [prev, corner, next] = [corners[i - 1], corners[i], corners[i + 1]]
    const r = Math.min(radius, Math.hypot(corner[0] - prev[0], corner[1] - prev[1]) / 2, Math.hypot(next[0] - corner[0], next[1] - corner[1]) / 2)
    const enter = at(corner, prev, r)
    const exit = at(corner, next, r)
    pts.push(...straight(from, enter, 6).slice(1))
    // Quadratic curve with the corner as its control point.
    for (let s = 1; s <= 12; s++) {
      const t = s / 12
      const a = (1 - t) * (1 - t)
      const b = 2 * (1 - t) * t
      const c = t * t
      pts.push(new THREE.Vector3(a * enter[0] + b * corner[0] + c * exit[0], 0, a * enter[1] + b * corner[1] + c * exit[1]))
    }
    from = exit
  }
  pts.push(...straight(from, corners[corners.length - 1], 8).slice(1))
  return pts
}

export const curveOf = (pts: THREE.Vector3[]) => new THREE.CatmullRomCurve3(pts, false, 'centripetal')

/** Heading (rotation around Y) that points a vehicle's +X along a tangent. */
export const headingOf = (t: THREE.Vector3) => Math.atan2(-t.z, t.x)

/** Streets on constant-x and constant-z lines, running off the edge of the map. */
export function streetGrid({
  xs,
  zs,
  majorXs = [],
  majorZs = [],
  major = 1.3,
  minor = 0.6,
  far = 70,
}: {
  xs: number[]
  zs: number[]
  majorXs?: number[]
  majorZs?: number[]
  major?: number
  minor?: number
  far?: number
}): RoadSegment[] {
  return [
    ...zs.map<RoadSegment>((z) => ({
      a: [-far, z],
      b: [far, z],
      halfWidth: majorZs.includes(z) ? major : minor,
      major: majorZs.includes(z),
    })),
    ...xs.map<RoadSegment>((x) => ({
      a: [x, -far],
      b: [x, far],
      halfWidth: majorXs.includes(x) ? major : minor,
      major: majorXs.includes(x),
    })),
  ]
}

function distToSegment(px: number, pz: number, a: Vec2, b: Vec2) {
  const bax = b[0] - a[0]
  const baz = b[1] - a[1]
  const h = Math.max(0, Math.min(1, ((px - a[0]) * bax + (pz - a[1]) * baz) / (bax * bax + baz * baz)))
  return Math.hypot(px - a[0] - bax * h, pz - a[1] - baz * h)
}

function roadClearance(px: number, pz: number, segments: RoadSegment[], arcs: RoadArc[]) {
  let d = Infinity
  for (const s of segments) d = Math.min(d, distToSegment(px, pz, s.a, s.b) - s.halfWidth)
  for (const a of arcs) {
    const ang = Math.atan2(pz - a.center[1], px - a.center[0])
    if (ang >= a.start && ang <= a.end) {
      d = Math.min(d, Math.abs(Math.hypot(px - a.center[0], pz - a.center[1]) - a.radius) - a.halfWidth)
    }
  }
  return d
}

export interface Keepout {
  x: number
  z: number
  r: number
}

export interface LayoutCamera {
  view: ViewAngles
  aspect: number
}

export interface CitySpec {
  segments: RoadSegment[]
  arcs: RoadArc[]
  /** Block edges: the streets plus an outer edge on each side. */
  xs: number[]
  zs: number[]
  /** Kept clear of buildings (story points, the hub, parked vehicles). */
  keepouts: Keepout[]
  /** Points that must stay visible from every layout camera. */
  probes: THREE.Vector3[]
  /** Framings the scene is shown at; buildings are lowered until nothing important hides behind them. */
  cameras: LayoutCamera[]
  /** Where the cameras look, roughly the middle of the story. */
  target: Vec2
  /** Drops most of the outer lots, for small frames. */
  sparse?: boolean
  seed?: number
}

function occludes(b: Building, height: number, camera: THREE.Camera, projected: THREE.Vector3[]) {
  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  let nearest = Infinity
  const c = new THREE.Vector3()
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      for (const y of [0, height]) {
        c.set(b.x + sx * b.hx, y, b.z + sz * b.hz).project(camera)
        minX = Math.min(minX, c.x)
        maxX = Math.max(maxX, c.x)
        minY = Math.min(minY, c.y)
        maxY = Math.max(maxY, c.y)
        nearest = Math.min(nearest, c.z)
      }
  const pad = 0.015
  return projected.some((p) => p.x > minX - pad && p.x < maxX + pad && p.y > minY - pad && p.y < maxY + pad && p.z > nearest)
}

/**
 * A procedural city: blocks between streets split into lots, taller towards
 * the back of the map, and lowered wherever they would hide the story.
 */
export function generateCity(spec: CitySpec): Building[] {
  const rand = createRandom(spec.seed ?? 11)
  const target = v3(spec.target)
  const views = spec.cameras.map(({ view, aspect }) => {
    const camera = new THREE.PerspectiveCamera(CAMERA.fov, aspect, 1, 400)
    placeCamera(camera, view, target, 62)
    return { camera, projected: spec.probes.map((p) => p.clone().project(camera)) }
  })
  const buildings: Building[] = []
  const xs = [...spec.xs].sort((a, b) => a - b)
  const zs = [...spec.zs].sort((a, b) => a - b)

  const lot = (x0: number, x1: number, z0: number, z1: number, depth: number) => {
    const w = x1 - x0
    const d = z1 - z0
    if ((w > 4 || d > 4) && depth < 6) {
      const m = 0.35 + rand() * 0.3
      if (w > d) {
        lot(x0, x0 + w * m, z0, z1, depth + 1)
        lot(x0 + w * m, x1, z0, z1, depth + 1)
      } else {
        lot(x0, x1, z0, z0 + d * m, depth + 1)
        lot(x0, x1, z0 + d * m, z1, depth + 1)
      }
      return
    }
    if (rand() < 0.18) return
    const b: Building = { kind: 'box', x: (x0 + x1) / 2, z: (z0 + z1) / 2, hx: w / 2 - 0.22, hz: d / 2 - 0.22, height: 0 }
    if (b.hx < 0.3 || b.hz < 0.3) return
    const farOut = Math.max(Math.abs(b.x - spec.target[0]), Math.abs(b.z - spec.target[1]))
    if (spec.sparse && farOut > 16 && rand() < 0.75) return
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) if (roadClearance(b.x + b.hx * i, b.z + b.hz * j, spec.segments, spec.arcs) < 0.3) return
    const clearance = (x: number, z: number) =>
      Math.hypot(Math.max(Math.abs(b.x - x) - b.hx, 0), Math.max(Math.abs(b.z - z) - b.hz, 0))
    if (spec.keepouts.some((k) => clearance(k.x, k.z) < k.r)) return

    // Taller towards the back of the map (lower x + z), like a skyline behind the action.
    const back = THREE.MathUtils.clamp((-(b.x - spec.target[0]) - (b.z - spec.target[1]) + 5) / 30, 0, 1)
    const roll = rand()
    let height = 0.4 + rand() * 1.2 + back * 2.4
    let kind: BuildingKind = 'box'
    if (roll < 0.14 && b.hx > 0.8 && b.hz > 0.8) {
      kind = 'tower'
      height += 2 + rand() * 2.5 * (0.4 + back)
    } else if (roll < 0.36) {
      kind = 'stepped'
      height += 0.5
    } else if (roll < 0.68) {
      kind = 'roof'
    }
    while (height > 0.3 && views.some((v) => occludes(b, height, v.camera, v.projected))) height *= 0.85
    if (height <= 0.3) {
      if (views.some((v) => occludes(b, 0.2, v.camera, v.projected))) return
      height = 0.2
      kind = 'box'
    }
    if (kind === 'tower' && height < 2.2) kind = 'roof'
    buildings.push({ ...b, kind, height })
  }

  const inset = 1.7
  for (let i = 0; i < xs.length - 1; i++)
    for (let j = 0; j < zs.length - 1; j++) lot(xs[i] + inset, xs[i + 1] - inset, zs[j] + inset, zs[j + 1] - inset, 0)
  return buildings
}
