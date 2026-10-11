import * as THREE from 'three'
import { CAMERA } from '../../delivery-hero/config/camera'
import { type Building, curveOf, generateCity, roundedPath, straight, streetGrid, v3, type Vec2 } from '../kit/city'

/*
 * "More delivery opportunities. Better control of your operations.": the
 * provider's side. Requests from businesses appear around a hub; the provider
 * bids on one, wins it and sends a van, while other deliveries run in parallel.
 */

const STREETS_X = [-14, -6, 2, 10, 18]
const STREETS_Z = [-12, -4, 4, 12]

export const ROAD_SEGMENTS = streetGrid({ xs: STREETS_X, zs: STREETS_Z, majorXs: [2, 10], majorZs: [-4, 4] })
/** The bend the courier takes from the west street into the south one (angles are atan2(z, x)). */
export const ROAD_ARCS = [
  { center: [-6 + 2.4, 12 - 2.4] as Vec2, radius: 2.4, start: Math.PI / 2, end: Math.PI, halfWidth: 0.6, major: false },
]

/** The provider's hub: a warehouse in the middle block, two loading bays facing the avenue. */
export const HUB = { center: [-2.8, 0] as Vec2, half: [1.8, 1.9] as Vec2, height: 1.6 }
export const BAY_A: Vec2 = [-0.1, -1.1]
export const BAY_B: Vec2 = [-0.1, 1.1]

export type Category = 'restaurant' | 'pharmacy' | 'supermarket' | 'bakery'

export interface Request {
  category: Category
  name: string
  payout: string
  distance: string
  /** The pin, on the kerb in front of the business. */
  pin: Vec2
  /** Where a vehicle stops to collect. */
  stop: Vec2
  /** Left out of small frames. */
  optional?: boolean
}

/** Sample requests; the illustration says so on screen. */
export const REQUESTS: Request[] = [
  { category: 'restaurant', name: 'Restaurant', payout: 'N2,800', distance: '2.4 km', pin: [6, -5.7], stop: [6, -4] },
  { category: 'pharmacy', name: 'Pharmacy', payout: 'N4,200', distance: '5.1 km', pin: [11.7, 8], stop: [10, 8] },
  { category: 'supermarket', name: 'Supermarket', payout: 'N3,100', distance: '1.8 km', pin: [-10, 5.7], stop: [-10, 4], optional: true },
]

/** A new request that arrives late in the loop: more work keeps coming in. */
export const NEW_REQUEST: Request = {
  category: 'bakery',
  name: 'Bakery',
  payout: 'N1,900',
  distance: '3.2 km',
  pin: [-7.7, -8],
  stop: [-6, -8],
  optional: true,
}

export const [RESTAURANT, PHARMACY, SUPERMARKET] = REQUESTS

/** The courier finishing an electronics delivery, and the customer's door. */
export const ELECTRONICS_DROP: Vec2 = [-4, 13.7]
const ELECTRONICS_STOP: Vec2 = [-4, 12]

/** Where the "Active deliveries" panel hangs from: open ground to the lower right of the map. */
export const PANEL_ANCHOR: Vec2 = [16.5, 4.5]

/* ------------------------------------------------------------------------ */
/* Paths                                                                     */
/* ------------------------------------------------------------------------ */

/** Van A: out of bay A, north on the avenue, east to the restaurant. */
export const routeAPoints = () => roundedPath([BAY_A, [2, BAY_A[1]], [2, -4], RESTAURANT.stop], 1.1)
/** Van A after loading: on east, then north out of the frame. */
export const routeAOnPoints = () => roundedPath([RESTAURANT.stop, [10, -4], [10, -16]], 1.6)
/** Van B: out of bay B, south on the avenue, east, then down to the pharmacy. */
export const routeBPoints = () => roundedPath([BAY_B, [2, BAY_B[1]], [2, 4], [10, 4], PHARMACY.stop], 1.1)
/** The courier: down the west street from the top of the map, round the bend, to the electronics customer. */
export const riderPoints = () => roundedPath([[-6, -14], [-6, 12], ELECTRONICS_STOP], 2.4)

export const curves = {
  a: () => curveOf(routeAPoints()),
  aOn: () => curveOf(routeAOnPoints()),
  b: () => curveOf(routeBPoints()),
  rider: () => curveOf(riderPoints()),
  /** Parked in the bays, facing the avenue. */
  parkedA: () => curveOf(straight([BAY_A[0] - 0.4, BAY_A[1]], BAY_A, 2)),
  parkedB: () => curveOf(straight([BAY_B[0] - 0.4, BAY_B[1]], BAY_B, 2)),
}

/* ------------------------------------------------------------------------ */
/* Buildings                                                                 */
/* ------------------------------------------------------------------------ */

function visibilityProbes() {
  const probes: THREE.Vector3[] = []
  const column = (p: Vec2, top: number) => {
    for (let y = 0; y <= top; y += 0.4) probes.push(v3(p, y))
  }
  for (const r of [...REQUESTS, NEW_REQUEST]) column(r.pin, 3)
  column(ELECTRONICS_DROP, 2)
  column(PANEL_ANCHOR, 4)
  for (const pts of [routeAPoints(), routeAOnPoints(), routeBPoints(), riderPoints()])
    for (const p of pts) for (const y of [0.1, 1, 1.6]) probes.push(p.clone().setY(y))
  return probes
}

export function generateBuildings(sparse = false): Building[] {
  return generateCity({
    segments: ROAD_SEGMENTS,
    arcs: ROAD_ARCS,
    xs: [...STREETS_X, -30, 34],
    zs: [...STREETS_Z, -28, 28],
    keepouts: [
      { x: HUB.center[0], z: HUB.center[1], r: 3.4 },
      ...[...REQUESTS, NEW_REQUEST].map((r) => ({ x: r.pin[0], z: r.pin[1], r: 1.6 })),
      { x: ELECTRONICS_DROP[0], z: ELECTRONICS_DROP[1], r: 1.6 },
      { x: PANEL_ANCHOR[0], z: PANEL_ANCHOR[1], r: 2.5 },
    ],
    probes: visibilityProbes(),
    cameras: [
      { view: CAMERA.wide, aspect: 2.1 },
      { view: { azimuth: 52, elevation: 42 }, aspect: 1.33 },
    ],
    target: [2, 1],
    sparse,
    seed: 23,
  })
}
