import * as THREE from 'three'
import { CAMERA } from '../../delivery-hero/config/camera'
import { type Building, curveOf, generateCity, type RoadArc, straight, streetGrid, v3, type Vec2 } from '../kit/city'
import type { Placement } from '../kit/labels'
import type { VehicleKind } from '../kit/Vehicles'

/*
 * "Your delivery. Your budget. More choice.": one delivery request, competing
 * offers, one choice. The parcel waits at the crossing of two main streets;
 * three providers pull up with offers; the chosen van loads the parcel and
 * drives it to the customer.
 */

/** Vehicles keep to the right-hand lane, this far from the centre line. */
export const LANE = 0.5

/** The parcel floats above the crossing of the two main streets, clear of the vans' roofs. */
export const PARCEL: Vec2 = [0, 0]
export const PARCEL_HEIGHT = 1.95

/** The street the chosen van takes north to the drop-off, and its turn into it. */
const DELIVERY_X = 12
const TURN_RADIUS = 3
const TURN_CENTER: Vec2 = [DELIVERY_X - TURN_RADIUS, -TURN_RADIUS]

/** The customer's door, beside the delivery street, and where the van stops for it. */
export const DESTINATION: Vec2 = [DELIVERY_X + 2.5, -8.5]
const DESTINATION_STOP: Vec2 = [DELIVERY_X + LANE, -8.5]

const STREETS_X = [-26, -13, 0, DELIVERY_X, 25]
const STREETS_Z = [-24, -12, 0, 12, 24]

export const ROAD_SEGMENTS = streetGrid({ xs: STREETS_X, zs: STREETS_Z, majorXs: [0, DELIVERY_X], majorZs: [0] })

/** The sweep from the main street into the delivery street (angles are atan2(z, x)). */
export const ROAD_ARCS: RoadArc[] = [
  { center: TURN_CENTER, radius: TURN_RADIUS, start: 0, end: Math.PI / 2, halfWidth: 1.3, major: true },
]

/* ------------------------------------------------------------------------ */
/* Providers                                                                 */
/* ------------------------------------------------------------------------ */

export interface Provider {
  name: string
  initials: string
  price: string
  eta: string
  withinBudget: boolean
  vehicle: VehicleKind
  /** Where the vehicle enters the map and where it waits with its offer. */
  from: Vec2
  stop: Vec2
  /** Where the offer card sits relative to the vehicle. */
  card: Exclude<Placement, 'above'>
  /** The offer the customer chooses. */
  chosen?: boolean
  /** Left out of small frames, which show two offers. */
  optional?: boolean
}

/** Sample offers. The illustration says so on screen; none of these is a real bid. */
export const BUDGET = 'N3,500'

export const PROVIDERS: Provider[] = [
  {
    name: 'Dan Logistics',
    initials: 'DL',
    price: 'N3,300',
    eta: '35 min',
    withinBudget: true,
    vehicle: 'box',
    from: [-26, LANE],
    stop: [-6.6, LANE],
    card: 'above-left',
    chosen: true,
  },
  {
    name: 'Kelly Logistics',
    initials: 'KL',
    price: 'N3,900',
    eta: '25 min',
    withinBudget: false,
    vehicle: 'panel',
    from: [-LANE, -26],
    stop: [-LANE, -6.6],
    card: 'above-right',
  },
  {
    name: 'Levi Logistics',
    initials: 'LL',
    price: 'N4,100',
    eta: '20 min',
    withinBudget: false,
    vehicle: 'city',
    from: [LANE, 26],
    stop: [LANE, 6.6],
    card: 'below',
    optional: true,
  },
]

export const CHOSEN = PROVIDERS.find((p) => p.chosen)!

/* ------------------------------------------------------------------------ */
/* Paths                                                                     */
/* ------------------------------------------------------------------------ */

/** A provider's drive in from the edge of the map to where it waits. */
export const arrivalPath = (p: Provider) => curveOf(straight(p.from, p.stop))

/** The glowing line from a waiting provider to the parcel. */
export const offerRoutePoints = (p: Provider) => [...straight(p.stop, [p.stop[0] * 0.18, p.stop[1] * 0.18], 6), v3(PARCEL)]

/**
 * The chosen van stops with its cargo box under the parcel: the box sits
 * behind the van's centre, so the van stops a little past the parcel.
 */
export const PICKUP_STOP: Vec2 = [PARCEL[0] + 0.42, LANE]

export const pickupPath = () => curveOf(straight(CHOSEN.stop, PICKUP_STOP, 10))

/** Pickup → east along the main street → left turn → north to the customer. */
export function deliveryPoints(start: Vec2 = PICKUP_STOP): THREE.Vector3[] {
  const r = TURN_RADIUS + LANE
  const pts = straight(start, [TURN_CENTER[0], LANE], 12)
  for (let i = 1; i <= 24; i++) {
    const a = Math.PI / 2 - (i / 24) * (Math.PI / 2)
    pts.push(new THREE.Vector3(TURN_CENTER[0] + Math.cos(a) * r, 0, TURN_CENTER[1] + Math.sin(a) * r))
  }
  pts.push(...straight([DELIVERY_X + LANE, TURN_CENTER[1]], DESTINATION_STOP, 10).slice(1))
  return pts
}

export const deliveryPath = () => curveOf(deliveryPoints())

/** The delivery route as drawn on the map, from the parcel itself. */
export const deliveryRoutePoints = () => [v3(PARCEL), ...deliveryPoints([PARCEL[0] + 0.9, LANE])]

/* ------------------------------------------------------------------------ */
/* Buildings                                                                 */
/* ------------------------------------------------------------------------ */

/** Points that must stay in view: the parcel and its card, every vehicle and card, the delivery. */
function visibilityProbes() {
  const probes: THREE.Vector3[] = []
  for (let y = 0; y <= PARCEL_HEIGHT + 2.6; y += 0.4) probes.push(v3(PARCEL, y))
  for (const p of PROVIDERS) {
    for (const pt of straight(p.stop, PARCEL, 6)) probes.push(pt.setY(0.1))
    for (let y = 0; y <= 3.2; y += 0.4) probes.push(v3(p.stop, y))
  }
  for (const pt of deliveryPoints()) for (const y of [0.1, 1, 1.8]) probes.push(pt.clone().setY(y))
  for (let y = 0; y <= 2; y += 0.4) probes.push(v3(DESTINATION, y))
  return probes
}

export function generateBuildings(sparse = false): Building[] {
  return generateCity({
    segments: ROAD_SEGMENTS,
    arcs: ROAD_ARCS,
    xs: [...STREETS_X, -40, 40],
    zs: [...STREETS_Z, -40, 40],
    keepouts: [
      { x: PARCEL[0], z: PARCEL[1], r: 3.2 },
      { x: DESTINATION[0], z: DESTINATION[1], r: 2.2 },
      ...PROVIDERS.map((p) => ({ x: p.stop[0], z: p.stop[1], r: 2.4 })),
    ],
    probes: visibilityProbes(),
    cameras: [
      { view: CAMERA.wide, aspect: 2.1 },
      { view: { azimuth: 52, elevation: 42 }, aspect: 1.33 },
    ],
    target: [2.5, -1.5],
    sparse,
  })
}
