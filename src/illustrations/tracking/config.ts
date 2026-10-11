import * as THREE from 'three'
import { CAMERA } from '../../delivery-hero/config/camera'
import type { RoadSegment } from '../../delivery-hero/config/cityLayout'
import { type Building, curveOf, generateCity, roundedPath, streetGrid, v3, type Vec2 } from '../kit/city'

/*
 * "Track your delivery at every point": one shipment, from a shop to a house
 * across the river. The route runs left to right across the frame: along the
 * shop's street, north over the bridge, east, then up the customer's street.
 */

const STREETS_X = [-20, -12, -4, 8, 18]
const STREETS_Z = [-12, -2, 10, 18]

export const ROAD_SEGMENTS = streetGrid({ xs: STREETS_X, zs: STREETS_Z, majorXs: [-4, 8], majorZs: [-2, 10] })

/** A soft bend on the far side of the map; it also keeps the ground shader's arc list non-empty. */
export const ROAD_ARCS = [
  { center: [18 - 2.4, -12 + 2.4] as Vec2, radius: 2.4, start: -Math.PI / 2, end: 0, halfWidth: 0.6, major: false },
]

/** The river runs east–west across the map between these two banks (z). */
export const RIVER = { near: 5.5, far: 2.5 }
/** The bridge carries the route's avenue (x = -4) over the river. */
export const BRIDGE = { x: -4, halfWidth: 1.45, from: RIVER.far - 0.6, to: RIVER.near + 0.6 }

/*
 * The camera sees buildings' east and south faces, so the shop stands north of
 * its street (front facing south) and the house west of its street (front
 * facing east), each with the van stopping right outside.
 */

/** The shop the parcel leaves from, and where the van stops for it. */
export const SHOP = { center: [-9.5, 7.3] as Vec2, half: [1.4, 0.85] as Vec2, height: 1.35 }
export const PICKUP_STOP: Vec2 = [-9.5, 9.7]
/** Where the parcel waits: on the pavement at the corner of the shop, clear of its awning. */
export const PARCEL_SPOT: Vec2 = [-7.55, 8.3]

/** The customer's house, and where the van stops outside it. */
export const HOUSE = { center: [5.2, -7.2] as Vec2, half: [1.15, 1.1] as Vec2, height: 1.3 }
export const DROPOFF_STOP: Vec2 = [7.7, -7.2]
/** The customer's door, where the delivery is confirmed. */
export const DESTINATION: Vec2 = [6.55, -7.2]

/** The van comes up the side street from the south and turns onto the shop's street. */
export const vanInPoints = () => roundedPath([[-12.3, 24], [-12.3, 9.7], PICKUP_STOP], 1.2)

/** The delivery: east to the avenue, north over the bridge, east, then north to the house. */
export const routePoints = () =>
  roundedPath([PICKUP_STOP, [-3.7, 9.7], [-3.7, -1.7], [7.7, -1.7], DROPOFF_STOP], 1.8)

export const curves = {
  in: () => curveOf(vanInPoints()),
  route: () => curveOf(routePoints()),
}

/** Points along the route where progress updates light up (fractions of its length). */
export const WAYPOINTS = [0.5, 0.75]

/* ------------------------------------------------------------------------ */
/* Street furniture                                                          */
/* ------------------------------------------------------------------------ */

/** Everything decorative stays within this distance of the story, so nothing floats in the faded edges. */
const PROPS_RADIUS = 17
const PROPS_CENTER: Vec2 = [-0.5, 2]

const near = (p: Vec2, q: Vec2, r: number) => Math.hypot(p[0] - q[0], p[1] - q[1]) < r
const inRiver = (z: number, margin = 0.6) => z > RIVER.far - margin && z < RIVER.near + margin
const nearCrossing = (along: number, crossings: number[]) => crossings.some((c) => Math.abs(along - c) < 2.6)

/**
 * Trees on the pavements, on one side of each street, skipping crossings,
 * the river, the shop, the house and the edges of the frame.
 */
export function treePositions(sparse = false): Vec2[] {
  const trees: Vec2[] = []
  const step = sparse ? 4.2 : 2.8
  const keep = (p: Vec2) =>
    near(p, PROPS_CENTER, PROPS_RADIUS) &&
    !inRiver(p[1]) &&
    !near(p, SHOP.center, 2.6) &&
    !near(p, HOUSE.center, 2.4) &&
    !near(p, DESTINATION, 1.6) &&
    !near(p, PICKUP_STOP, 2.4) &&
    !near(p, DROPOFF_STOP, 2.2)
  for (const s of ROAD_SEGMENTS) {
    const offset = s.halfWidth + 0.45
    const alongX = s.a[1] === s.b[1]
    const crossings = alongX ? STREETS_X : STREETS_Z
    for (let d = -30; d <= 30; d += step) {
      if (nearCrossing(d, crossings)) continue
      const p: Vec2 = alongX ? [d, s.a[1] + offset] : [s.a[0] - offset, d]
      if (keep(p)) trees.push(p)
    }
  }
  return trees
}

/** Streetlights along the route, on the side of the street opposite the trees. */
export function lightPositions(): Vec2[] {
  const lights: Vec2[] = []
  const curve = curves.route()
  const t = new THREE.Vector3()
  for (let i = 1; i < 10; i++) {
    const u = i / 10
    const p = curve.getPointAt(u)
    curve.getTangentAt(u, t)
    // North of streets running east, east of streets running north.
    const side: Vec2 = [p.x - t.z * 1.85, p.z - t.x * 1.85]
    const clear =
      !inRiver(side[1], 0.2) &&
      !near(side, SHOP.center, 2.4) &&
      !near(side, HOUSE.center, 2.2) &&
      !near(side, PICKUP_STOP, 1.6) &&
      !near(side, DROPOFF_STOP, 1.6)
    if (clear) lights.push(side)
  }
  return lights
}

/* ------------------------------------------------------------------------ */
/* Buildings                                                                 */
/* ------------------------------------------------------------------------ */

/** The river counts as a very wide road when placing buildings, so nothing is built in it. */
const RIVER_CLEARANCE: RoadSegment = {
  a: [-70, (RIVER.far + RIVER.near) / 2],
  b: [70, (RIVER.far + RIVER.near) / 2],
  halfWidth: (RIVER.near - RIVER.far) / 2 + 0.6,
  major: false,
}

function visibilityProbes() {
  const probes: THREE.Vector3[] = []
  for (const p of routePoints()) for (const y of [0.1, 1, 1.8, 2.6]) probes.push(p.clone().setY(y))
  for (const p of vanInPoints()) if (p.z < 16) for (const y of [0.1, 1]) probes.push(p.clone().setY(y))
  for (let y = 0; y <= 3.2; y += 0.4) {
    probes.push(v3(SHOP.center, y), v3(DESTINATION, y), v3(HOUSE.center, y))
  }
  return probes
}

export function generateBuildings(sparse = false): Building[] {
  return generateCity({
    segments: [...ROAD_SEGMENTS, RIVER_CLEARANCE],
    arcs: ROAD_ARCS,
    xs: [...STREETS_X, -34, 32],
    zs: [...STREETS_Z, -26, 30],
    keepouts: [
      { x: SHOP.center[0], z: SHOP.center[1], r: 2.4 },
      { x: HOUSE.center[0], z: HOUSE.center[1], r: 2.2 },
    ],
    probes: visibilityProbes(),
    cameras: [
      { view: CAMERA.wide, aspect: 2.1 },
      { view: { azimuth: 52, elevation: 42 }, aspect: 1.33 },
    ],
    target: [-0.5, 2],
    sparse,
    seed: 31,
  })
}
