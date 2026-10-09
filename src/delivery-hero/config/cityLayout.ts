import * as THREE from 'three'
import { createRandom } from '../lib/math'
import { createLayoutCameras } from './camera'

/**
 * The abstract city: a street grid standing in for central Port Harcourt, with one
 * curved boulevard that the delivery route follows. World units are arbitrary;
 * the map lies on the XZ plane (Y is up).
 */

export type Vec2 = readonly [number, number]

export interface RoadSegment {
  a: Vec2
  b: Vec2
  halfWidth: number
  major: boolean
}

export interface RoadArc {
  center: Vec2
  radius: number
  /** Angles (radians, atan2(z, x)) the arc spans, start < end. */
  start: number
  end: number
  halfWidth: number
  major: boolean
}

const MAJOR = 0.95
const MINOR = 0.55
const FAR = 60

/** The boulevard bends from the vendor's street into the rider's street with this radius. */
const BEND_RADIUS = 3.6
const BEND_CORNER: Vec2 = [-7, -2]
const BEND_CENTER: Vec2 = [BEND_CORNER[0] + BEND_RADIUS, BEND_CORNER[1] + BEND_RADIUS]

/** The street the motorcycle takes north to the drop-off. */
const DELIVERY_STREET_X = 7.5

/** Constant-z streets (run along X) and constant-x streets (run along Z). */
const STREETS_Z = [-22, -14.5, -9, -2, 4, 10, 16.5, 23]
const STREETS_X = [-21, -14, -7, -1, 7.5, 21]

export const ROAD_SEGMENTS: RoadSegment[] = [
  // Boulevard: vendor street (x = -7) south of the bend, rider street (z = -2) east of it.
  { a: [-7, FAR], b: [-7, BEND_CENTER[1]], halfWidth: MAJOR, major: true },
  { a: [BEND_CENTER[0], -2], b: [FAR, -2], halfWidth: MAJOR, major: true },
  // Minor continuations through the bend so the grid still reads.
  { a: [-7, -FAR], b: [-7, BEND_CENTER[1]], halfWidth: MINOR, major: false },
  { a: [-FAR, -2], b: [BEND_CENTER[0], -2], halfWidth: MINOR, major: false },
  ...STREETS_Z.filter((z) => z !== -2).map<RoadSegment>((z) => ({
    a: [-FAR, z],
    b: [FAR, z],
    halfWidth: MINOR,
    major: false,
  })),
  ...STREETS_X.filter((x) => x !== -7).map<RoadSegment>((x) => ({
    a: [x, -FAR],
    b: [x, FAR],
    // The delivery street is as wide as the boulevard so the motorcycle fits.
    halfWidth: x === DELIVERY_STREET_X ? MAJOR : MINOR,
    major: x === DELIVERY_STREET_X,
  })),
]

export const ROAD_ARCS: RoadArc[] = [
  { center: BEND_CENTER, radius: BEND_RADIUS, start: Math.PI, end: Math.PI * 1.5, halfWidth: MAJOR, major: true },
]

/* ------------------------------------------------------------------------ */
/* Story points                                                              */
/* ------------------------------------------------------------------------ */

export const VENDOR: Vec2 = [-7, 4]
export const RIDER_POINT: Vec2 = [7.5, -2]
/** Motorcycle position (centre between the wheels) and heading (radians around Y). */
export const BIKE = { position: [13.6, -2.2] as Vec2, heading: Math.PI + 0.12, scale: 3.6 }

export interface Neighborhood {
  name: string
  position: Vec2
}

/** Where the motorcycle stops, on the delivery street in GRA. */
export const DROPOFF_STOP: Vec2 = [DELIVERY_STREET_X, -10.5]
/** The drop-off pin: the customer's door, beside the road so the parked bike never covers it. */
export const DROPOFF: Vec2 = [10.3, -10.5]

export const NEIGHBORHOODS: Neighborhood[] = [
  { name: 'Rumuola', position: [-1, 10] },
  { name: 'GRA', position: [-1, -14.5] },
  { name: 'Diobu', position: [-1, 4] },
  { name: 'Trans-Amadi', position: [7.5, 10] },
]

/** Idle riders that light up while the network searches; the last one is selected. */
export const CANDIDATE_RIDERS: Vec2[] = [
  [-1, -5.5],
  [-4.5, 10],
  [9.5, 4],
  [-12, -2],
]

/* ------------------------------------------------------------------------ */
/* Route                                                                     */
/* ------------------------------------------------------------------------ */

/** Midpoint of the boulevard bend, the route's turning point. */
export function routeBendPoint() {
  const a = Math.PI * 1.25
  return new THREE.Vector3(BEND_CENTER[0] + Math.cos(a) * BEND_RADIUS, 0, BEND_CENTER[1] + Math.sin(a) * BEND_RADIUS)
}

/** Smooth route polyline from vendor to rider, sampled along the boulevard bend. */
export function buildRoutePoints(): THREE.Vector3[] {
  const pts: THREE.Vector3[] = []
  const y = 0
  pts.push(new THREE.Vector3(VENDOR[0], y, VENDOR[1]))
  const steps = 40
  for (let i = 0; i <= steps; i++) {
    const a = Math.PI + (i / steps) * (Math.PI / 2)
    pts.push(
      new THREE.Vector3(BEND_CENTER[0] + Math.cos(a) * BEND_RADIUS, y, BEND_CENTER[1] + Math.sin(a) * BEND_RADIUS),
    )
  }
  pts.push(new THREE.Vector3(RIDER_POINT[0], y, RIDER_POINT[1]))
  return pts
}

/** The motorcycle turns from the boulevard onto the delivery street with this radius. */
const RIDE_TURN_RADIUS = 2.6

/**
 * The motorcycle's ride from where it is parked to the drop-off: west along
 * the boulevard, a right turn, then north. Returned as dense points for a
 * smooth arc-length curve.
 */
export function buildRidePoints(): THREE.Vector3[] {
  const r = RIDE_TURN_RADIUS
  const x0 = DELIVERY_STREET_X
  const z0 = -2
  const pts: THREE.Vector3[] = [new THREE.Vector3(BIKE.position[0], 0, BIKE.position[1])]
  // Ease from the parking spot onto the centre of the boulevard.
  pts.push(new THREE.Vector3(BIKE.position[0] - 1.2, 0, z0 - 0.06))
  for (let x = BIKE.position[0] - 2.4; x > x0 + r; x -= 0.5) pts.push(new THREE.Vector3(x, 0, z0))
  const cx = x0 + r
  const cz = z0 - r
  for (let i = 0; i <= 24; i++) {
    const a = Math.PI / 2 + (i / 24) * (Math.PI / 2)
    pts.push(new THREE.Vector3(cx + Math.cos(a) * r, 0, cz + Math.sin(a) * r))
  }
  for (let z = cz - 0.5; z > DROPOFF_STOP[1]; z -= 0.5) pts.push(new THREE.Vector3(x0, 0, z))
  pts.push(new THREE.Vector3(DROPOFF_STOP[0], 0, DROPOFF_STOP[1]))
  return pts
}

/* ------------------------------------------------------------------------ */
/* Buildings                                                                 */
/* ------------------------------------------------------------------------ */

export type BuildingKind = 'box' | 'roof' | 'tower' | 'stepped' | 'round'

export interface Building {
  kind: BuildingKind
  /** Footprint centre and half-extents on the ground. */
  x: number
  z: number
  hx: number
  hz: number
  height: number
}

function distToSegment(px: number, pz: number, a: Vec2, b: Vec2) {
  const bax = b[0] - a[0]
  const baz = b[1] - a[1]
  const h = Math.max(0, Math.min(1, ((px - a[0]) * bax + (pz - a[1]) * baz) / (bax * bax + baz * baz)))
  return Math.hypot(px - a[0] - bax * h, pz - a[1] - baz * h)
}

function distToArc(px: number, pz: number, arc: RoadArc) {
  const dx = px - arc.center[0]
  const dz = pz - arc.center[1]
  let ang = Math.atan2(dz, dx)
  if (ang < arc.start) ang += Math.PI * 2
  if (ang >= arc.start && ang <= arc.end) return Math.abs(Math.hypot(dx, dz) - arc.radius)
  const ax = arc.center[0] + Math.cos(arc.start) * arc.radius
  const az = arc.center[1] + Math.sin(arc.start) * arc.radius
  const bx = arc.center[0] + Math.cos(arc.end) * arc.radius
  const bz = arc.center[1] + Math.sin(arc.end) * arc.radius
  return Math.min(Math.hypot(px - ax, pz - az), Math.hypot(px - bx, pz - bz))
}

/** Signed clearance between a point and the nearest road edge (negative = on a road). */
function roadClearance(px: number, pz: number) {
  let d = Infinity
  for (const s of ROAD_SEGMENTS) d = Math.min(d, distToSegment(px, pz, s.a, s.b) - s.halfWidth)
  for (const a of ROAD_ARCS) d = Math.min(d, distToArc(px, pz, a) - a.halfWidth)
  return d
}

function footprintClear(b: Pick<Building, 'x' | 'z' | 'hx' | 'hz'>, margin: number) {
  // Sample the footprint perimeter and centre against the road field.
  for (let i = -1; i <= 1; i += 0.5) {
    for (let j = -1; j <= 1; j += 0.5) {
      if (roadClearance(b.x + b.hx * i, b.z + b.hz * j) < margin) return false
    }
  }
  return true
}

interface Keepout {
  x: number
  z: number
  r: number
}

const KEEPOUTS: Keepout[] = [
  { x: VENDOR[0], z: VENDOR[1], r: 2.4 },
  { x: DROPOFF[0], z: DROPOFF[1], r: 1.9 },
  { x: RIDER_POINT[0], z: RIDER_POINT[1], r: 2.4 },
  { x: BIKE.position[0], z: BIKE.position[1], r: 5.8 },
  ...NEIGHBORHOODS.map((n) => ({ x: n.position[0], z: n.position[1], r: 1.6 })),
  ...CANDIDATE_RIDERS.map((c) => ({ x: c[0], z: c[1], r: 1.2 })),
]

/**
 * Points that must stay visible from the camera: the route, every marker and
 * its floating label, and a cloud of points covering the motorcycle.
 */
function visibilityProbes(): THREE.Vector3[] {
  const probes: THREE.Vector3[] = []
  const route = buildRoutePoints()
  const curve = new THREE.CatmullRomCurve3(route)
  for (let i = 0; i <= 60; i++) probes.push(curve.getPointAt(i / 60).setY(0.05))
  const marker = (p: Vec2, labelHeight: number) => {
    for (let y = 0; y <= labelHeight; y += 0.4) probes.push(new THREE.Vector3(p[0], y, p[1]))
  }
  marker(VENDOR, 2.4)
  marker(RIDER_POINT, 2.4)
  marker(DROPOFF, 2.4)
  // The motorcycle along its ride (centre line, up to the top of the box).
  for (const p of buildRidePoints()) {
    for (const y of [0, 1.8, 3.6, 5]) probes.push(new THREE.Vector3(p.x, y, p.z))
  }
  NEIGHBORHOODS.forEach((n) => marker(n.position, 1.6))
  CANDIDATE_RIDERS.forEach((c) => marker(c, 0.2))
  // Motorcycle: a box roughly 2.1 × 1.45 × 0.8 m scaled into the scene.
  const s = BIKE.scale
  const cos = Math.cos(BIKE.heading)
  const sin = Math.sin(BIKE.heading)
  for (let lx = -1.1; lx <= 1.1; lx += 0.275) {
    for (let ly = 0; ly <= 1.45; ly += 0.29) {
      for (const lz of [-0.4, 0.4]) {
        const wx = (lx * cos + lz * sin) * s
        const wz = (-lx * sin + lz * cos) * s
        probes.push(new THREE.Vector3(BIKE.position[0] + wx, ly * s, BIKE.position[1] + wz))
      }
    }
  }
  return probes
}

interface LayoutView {
  camera: THREE.Camera
  /** Probes projected by this camera. */
  projected: THREE.Vector3[]
}

/** True if a box building would hide any probe from any of the layout cameras. */
function occludesProbe(b: Building, height: number, views: LayoutView[]) {
  return views.some(({ camera, projected }) => occludesFrom(b, height, camera, projected))
}

function occludesFrom(b: Building, height: number, camera: THREE.Camera, projected: THREE.Vector3[]) {
  const corners: THREE.Vector3[] = []
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      for (const y of [0, height]) {
        corners.push(new THREE.Vector3(b.x + sx * b.hx, y, b.z + sz * b.hz).project(camera))
      }
  let minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity,
    nearest = Infinity
  for (const c of corners) {
    minX = Math.min(minX, c.x)
    maxX = Math.max(maxX, c.x)
    minY = Math.min(minY, c.y)
    maxY = Math.max(maxY, c.y)
    nearest = Math.min(nearest, c.z)
  }
  const pad = 0.012
  for (let i = 0; i < projected.length; i++) {
    const p = projected[i]
    if (p.x > minX - pad && p.x < maxX + pad && p.y > minY - pad && p.y < maxY + pad && p.z > nearest) return true
  }
  return false
}

/** Half-width of the strip kept free of buildings along the ride (the bike is ≈2.9 wide). */
const RIDE_CORRIDOR = 2.1

/** Generates the procedural city: blocks between streets subdivided into lots. */
export function generateBuildings(seed = 7): Building[] {
  const rand = createRandom(seed)
  const ride = buildRidePoints()
  const probes = visibilityProbes()
  const views: LayoutView[] = createLayoutCameras().map((camera) => ({
    camera,
    projected: probes.map((p) => p.clone().project(camera)),
  }))

  const xs = [...STREETS_X].sort((a, b) => a - b)
  const zs = [...STREETS_Z].sort((a, b) => a - b)
  const buildings: Building[] = []

  const subdivide = (x0: number, x1: number, z0: number, z1: number, depth: number) => {
    const w = x1 - x0
    const d = z1 - z0
    if ((w > 3.2 || d > 3.2) && depth < 6) {
      const splitX = w > d
      const t = 0.35 + rand() * 0.3
      if (splitX) {
        const m = x0 + w * t
        subdivide(x0, m, z0, z1, depth + 1)
        subdivide(m, x1, z0, z1, depth + 1)
      } else {
        const m = z0 + d * t
        subdivide(x0, x1, z0, m, depth + 1)
        subdivide(x0, x1, m, z1, depth + 1)
      }
      return
    }
    if (rand() < 0.14) return // open lot / plaza

    const gap = 0.18
    const b: Building = {
      kind: 'box',
      x: (x0 + x1) / 2,
      z: (z0 + z1) / 2,
      hx: Math.max(0.25, w / 2 - gap),
      hz: Math.max(0.25, d / 2 - gap),
      height: 0,
    }
    if (!footprintClear(b, 0.28)) return
    const clearance = (x: number, z: number) =>
      Math.hypot(Math.max(Math.abs(b.x - x) - b.hx, 0), Math.max(Math.abs(b.z - z) - b.hz, 0))
    if (KEEPOUTS.some((k) => clearance(k.x, k.z) < k.r)) return
    if (ride.some((p) => clearance(p.x, p.z) < RIDE_CORRIDOR)) return

    // Taller towards the far side of the map, like a skyline behind the action.
    const depthBias = THREE.MathUtils.clamp((-(b.x + b.z) + 10) / 34, 0, 1)
    const roll = rand()
    let height = 0.5 + rand() * 1.6 + depthBias * 2.2
    let kind: BuildingKind = 'box'
    if (roll < 0.16 && b.hx > 0.6 && b.hz > 0.6) {
      kind = 'tower'
      height += 2.5 + rand() * 3 * (0.4 + depthBias)
    } else if (roll < 0.26 && Math.abs(b.hx - b.hz) < 0.5 && b.hx > 0.55) {
      kind = 'round'
      height += 1.2 + rand() * 2
    } else if (roll < 0.42) {
      kind = 'stepped'
      height += 0.6
    } else if (roll < 0.7) {
      kind = 'roof'
    }

    // Shrink until nothing important is hidden behind the building.
    while (height > 0.32 && occludesProbe(b, height, views)) height *= 0.85
    if (height <= 0.32) {
      if (occludesProbe(b, 0.22, views)) return
      height = 0.22
      kind = 'box'
    }
    if (kind === 'tower' && height < 2.4) kind = 'roof'
    if (kind === 'round' && height < 1.4) kind = 'box'
    buildings.push({ ...b, kind, height })
  }

  for (let i = 0; i < xs.length - 1; i++) {
    for (let j = 0; j < zs.length - 1; j++) {
      const inset = MINOR + 0.35
      subdivide(xs[i] + inset, xs[i + 1] - inset, zs[j] + inset, zs[j + 1] - inset, 0)
    }
  }
  return buildings
}
