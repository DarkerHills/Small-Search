/*
 * The miniature city the network animation is set in. Everything here is
 * plain data in world units: the ground is the XZ plane, +z faces the camera.
 *
 * The story: a vendor (V1) links up with a logistics partner (L), the roads
 * between participants light up, a rider carries a parcel from V1 to a
 * customer (C1), and the whole network answers when it arrives.
 */

/** Length of one loop of the story, in story seconds: every time below is on this clock. */
export const PERIOD = 12
/** How much slower than story time the animation plays: 1.5 makes one loop last 18 s. */
export const TEMPO = 1.5

export const palette = {
  /** The page colour (--color-page), so the scene melts into the section around it. */
  background: '#171717',
  teal: '#0C9F83',
  mint: '#75DCC3',
  charcoal: '#1A2021',
  slate: '#252C2D',
  offWhite: '#F3F4F1',
}

/** Height of the road ribbons above the ground. */
export const ROAD_Y = 0.025

export type Role = 'vendor' | 'hub' | 'customer' | 'junction' | 'edge'
export type BuildingKind = 'store' | 'depot' | 'depot-small' | 'house'

export type NodeSpec = {
  id: string
  role: Role
  /** Where roads meet the node. */
  x: number
  z: number
  /** When the node first lights up on its own, before anything connects (phase 1). */
  appear?: number
  /** The participant's building, offset from the anchor and turned to face `rot` (radians about Y). */
  building?: { kind: BuildingKind; dx: number; dz: number; rot: number }
}

export type RouteSpec = {
  from: string
  to: string
  /** Roads run along the ground; links are the information layer, arcing between beacons. */
  kind: 'road' | 'link'
  /** 0 = part of the story, 1 = the wider ecosystem, 2 = runs off into the dark. */
  tier: 0 | 1 | 2
  /** A line between the vendor, its logistics partner and the customer: drawn thicker and brighter than the rest. */
  key?: boolean
  /** Draw-on start and duration in seconds. */
  draw: [number, number]
  /** Waypoints (x, z) for roads. */
  via?: [number, number][]
  /** Peak height above the beacons for links. */
  lift?: number
}

export const nodes: NodeSpec[] = [
  { id: 'V1', role: 'vendor', x: -4.6, z: 0.7, appear: 0.45, building: { kind: 'store', dx: -0.52, dz: -0.05, rot: Math.PI / 2 } },
  { id: 'L', role: 'hub', x: -0.8, z: -1.5, appear: 0.2, building: { kind: 'depot', dx: 0, dz: -0.62, rot: 0 } },
  { id: 'C1', role: 'customer', x: 4.5, z: 1.1, appear: 0.75, building: { kind: 'house', dx: 0.46, dz: -0.42, rot: 0 } },
  { id: 'J1', role: 'junction', x: -2.4, z: 1.85 },
  { id: 'J2', role: 'junction', x: 1.2, z: 1.55 },
  { id: 'R3', role: 'junction', x: 0.15, z: -0.05 },
  { id: 'R1', role: 'junction', x: 2.9, z: -0.85 },
  { id: 'R2', role: 'junction', x: -3.2, z: -0.75 },
  { id: 'V2', role: 'vendor', x: -5.5, z: -2.4, appear: 1.25, building: { kind: 'store', dx: -0.36, dz: -0.36, rot: Math.PI / 4 } },
  { id: 'V3', role: 'vendor', x: 2.0, z: -2.95, appear: 0.95, building: { kind: 'store', dx: 0, dz: -0.46, rot: 0 } },
  { id: 'C2', role: 'customer', x: 5.7, z: -1.4, appear: 1.55, building: { kind: 'house', dx: 0.46, dz: -0.15, rot: -Math.PI / 2 } },
  { id: 'C3', role: 'customer', x: -1.2, z: 3.3, appear: 1.1, building: { kind: 'house', dx: -0.46, dz: 0.05, rot: Math.PI / 2 } },
  { id: 'C4', role: 'customer', x: 3.3, z: 3.2, appear: 1.4, building: { kind: 'house', dx: 0.46, dz: 0.05, rot: -Math.PI / 2 } },
  { id: 'L2', role: 'hub', x: 4.9, z: -3.5, appear: 1.7, building: { kind: 'depot-small', dx: 0, dz: -0.5, rot: 0 } },
  { id: 'E1', role: 'edge', x: 8.8, z: 0.4 },
  { id: 'E2', role: 'edge', x: -9.0, z: -1.3 },
  { id: 'E3', role: 'edge', x: 0.8, z: -6.8 },
  { id: 'E4', role: 'edge', x: -4.4, z: 5.8 },
  { id: 'E5', role: 'edge', x: 7.0, z: 5.6 },
]

export const routes: RouteSpec[] = [
  // The first connection: the vendor reaches its logistics partner.
  { from: 'V1', to: 'L', kind: 'link', tier: 0, key: true, draw: [2.1, 0.75], lift: 0.85 },
  // The partner's roads branch out.
  { from: 'L', to: 'R2', kind: 'road', tier: 1, draw: [2.95, 0.45], via: [[-2.0, -1.35]] },
  { from: 'L', to: 'R3', kind: 'road', tier: 1, draw: [2.95, 0.4], via: [[-0.3, -0.75]] },
  { from: 'L', to: 'V3', kind: 'road', tier: 1, draw: [3.1, 0.6], via: [[0.6, -2.5]] },
  // The delivery route: V1 → J1 → J2 → C1.
  { from: 'V1', to: 'J1', kind: 'road', tier: 0, key: true, draw: [3.05, 0.55], via: [[-3.6, 1.55]] },
  { from: 'R2', to: 'V1', kind: 'road', tier: 1, draw: [3.4, 0.45], via: [[-4.1, -0.1]] },
  { from: 'R3', to: 'J2', kind: 'road', tier: 1, draw: [3.35, 0.45], via: [[0.8, 0.7]] },
  { from: 'R3', to: 'R1', kind: 'road', tier: 1, draw: [3.45, 0.5], via: [[1.6, -0.6]] },
  { from: 'R2', to: 'V2', kind: 'road', tier: 1, draw: [3.5, 0.55], via: [[-4.5, -1.7]] },
  { from: 'J1', to: 'J2', kind: 'road', tier: 0, key: true, draw: [3.6, 0.6], via: [[-0.6, 2.25]] },
  { from: 'R1', to: 'C2', kind: 'road', tier: 1, draw: [3.95, 0.55], via: [[4.3, -1.3]] },
  { from: 'J1', to: 'C3', kind: 'road', tier: 1, draw: [3.75, 0.5], via: [[-1.9, 2.7]] },
  { from: 'R1', to: 'L2', kind: 'road', tier: 1, draw: [4.0, 0.55], via: [[4.0, -2.4]] },
  { from: 'J2', to: 'C1', kind: 'road', tier: 0, key: true, draw: [4.15, 0.6], via: [[2.9, 1.95]] },
  { from: 'J2', to: 'C4', kind: 'road', tier: 1, draw: [4.25, 0.5], via: [[2.3, 2.6]] },
  // The customer is kept in the loop, and a second partner serves another vendor.
  { from: 'L', to: 'C1', kind: 'link', tier: 0, key: true, draw: [4.3, 0.7], lift: 0.95 },
  { from: 'L2', to: 'V3', kind: 'link', tier: 1, draw: [4.6, 0.7], lift: 0.6 },
  // Roads that carry on past the edge of the scene: the network is bigger than what we see.
  { from: 'V3', to: 'E3', kind: 'road', tier: 2, draw: [3.85, 0.8], via: [[1.6, -4.7]] },
  { from: 'V2', to: 'E2', kind: 'road', tier: 2, draw: [4.1, 0.8], via: [[-7.2, -2.0]] },
  { from: 'C3', to: 'E4', kind: 'road', tier: 2, draw: [4.3, 0.8], via: [[-2.6, 4.5]] },
  { from: 'C1', to: 'E1', kind: 'road', tier: 2, draw: [4.8, 0.8], via: [[6.3, 1.65]] },
  { from: 'C4', to: 'E5', kind: 'road', tier: 2, draw: [4.8, 0.8], via: [[5.0, 4.2]] },
]

/** The parcel's journey, as a chain of node ids joined by roads. */
export const deliveryPath = ['V1', 'J1', 'J2', 'C1']

/** Signals carried by the information links, beyond the rider itself. */
export type SignalSpec = { from: string; to: string; start: number; dur: number; strength: number }

export const signals: SignalSpec[] = [
  // Phase 3: pickup confirmed to the partner, then the customer is told it is on the way.
  { from: 'V1', to: 'L', start: 5.15, dur: 0.8, strength: 1 },
  { from: 'L', to: 'C1', start: 6.0, dur: 0.9, strength: 1 },
  // Phase 4: delivery confirmed back to the partner and on to the vendor.
  { from: 'C1', to: 'L', start: 8.7, dur: 0.8, strength: 0.9 },
  { from: 'L', to: 'V1', start: 9.55, dur: 0.75, strength: 0.8 },
  // Phase 5: the rest of the network keeps moving quietly.
  { from: 'R1', to: 'C2', start: 9.9, dur: 1.1, strength: 0.55 },
  { from: 'V2', to: 'R2', start: 10.15, dur: 0.95, strength: 0.5 },
]

export const delivery = {
  appear: 4.6,
  depart: 5.0,
  arrive: 8.5,
  /** The parcel hops from the rider to the doorstep. */
  drop: [8.55, 0.4] as [number, number],
}

/** The rider and parcel are modelled at this scale (see geometry.ts). */
export const MARKER_SCALE = 1.55
/** Where the parcel rides on the rider's rack, in the rider's local frame. */
export const RACK = { y: 0.166 * MARKER_SCALE, z: -0.15 * MARKER_SCALE }

/** When the network winds down so the loop can start again from quiet. */
export const retract = { start: 10.85, spread: 0.22, dur: 0.45 }

const buildingSize: Record<BuildingKind, { w: number; d: number; h: number }> = {
  store: { w: 0.56, d: 0.44, h: 0.36 },
  depot: { w: 1.24, d: 0.72, h: 0.42 },
  'depot-small': { w: 0.86, d: 0.56, h: 0.34 },
  house: { w: 0.42, d: 0.42, h: 0.5 },
}

export function buildingDims(kind: BuildingKind) {
  return buildingSize[kind]
}

/** The floating light that marks a node: above its building, or just above the road. */
export function beaconPosition(node: NodeSpec): [number, number, number] {
  if (node.building) {
    return [node.x + node.building.dx, buildingDims(node.building.kind).h + 0.32, node.z + node.building.dz]
  }
  return [node.x, node.role === 'edge' ? ROAD_Y : 0.14, node.z]
}

