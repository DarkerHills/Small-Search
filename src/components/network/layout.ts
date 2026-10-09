import { CatmullRomCurve3, Vector3 } from 'three'
import { beaconPosition, deliveryPath, nodes, ROAD_Y, routes, type NodeSpec, type RouteSpec } from './data'

// The scene data (data.ts) turned into geometry the scene can use: beacon
// positions, route curves with arc-length lookup tables, and distances along
// the network for the arrival ripple.
export * from './data'

export type BuiltNode = NodeSpec & {
  index: number
  /** Floating light that marks the node; links start and end here. */
  beacon: Vector3
  /** Radius of the ring drawn on the ground around the anchor. */
  ring: number
  /** Halo size of the beacon, in world units. */
  glow: number
  important: boolean
}

export type BuiltRoute = RouteSpec & {
  index: number
  a: number
  b: number
  curve: CatmullRomCurve3
  length: number
  /** Evenly spaced (by arc length) points along the curve, xyz triples. */
  lut: Float32Array
}

export const LUT_SIZE = 96


function curveFor(route: RouteSpec, a: BuiltNode, b: BuiltNode): CatmullRomCurve3 {
  if (route.kind === 'link') {
    const lift = route.lift ?? 1
    const points = [0, 0.18, 0.36, 0.5, 0.64, 0.82, 1].map((s) =>
      new Vector3().lerpVectors(a.beacon, b.beacon, s).setY(
        a.beacon.y + (b.beacon.y - a.beacon.y) * s + lift * 4 * s * (1 - s),
      ),
    )
    return new CatmullRomCurve3(points, false, 'centripetal')
  }
  const points = [
    new Vector3(a.x, ROAD_Y, a.z),
    ...(route.via ?? []).map(([x, z]) => new Vector3(x, ROAD_Y, z)),
    new Vector3(b.x, ROAD_Y, b.z),
  ]
  return new CatmullRomCurve3(points, false, 'centripetal')
}

export function sampleLut(lut: Float32Array, t: number, out: Vector3): Vector3 {
  const f = Math.min(1, Math.max(0, t)) * (LUT_SIZE - 1)
  const i = Math.min(LUT_SIZE - 2, Math.floor(f))
  const k = f - i
  const j = i * 3
  return out.set(
    lut[j] + (lut[j + 3] - lut[j]) * k,
    lut[j + 1] + (lut[j + 4] - lut[j + 1]) * k,
    lut[j + 2] + (lut[j + 5] - lut[j + 2]) * k,
  )
}

export type Layout = ReturnType<typeof buildLayout>

export function buildLayout() {
  const builtNodes: BuiltNode[] = nodes.map((node, index) => {
    const important = node.role === 'vendor' || node.role === 'hub' || node.role === 'customer'
    const primary = node.id === 'V1' || node.id === 'L' || node.id === 'C1'
    return {
      ...node,
      index,
      beacon: new Vector3(...beaconPosition(node)),
      ring: node.role === 'junction' ? 0.17 : node.role === 'hub' ? 0.5 : important ? 0.36 : 0,
      glow: node.role === 'edge' ? 0 : node.role === 'junction' ? 0.42 : primary ? 0.78 : 0.6,
      important,
    }
  })
  const byId = new Map(builtNodes.map((node) => [node.id, node]))
  const node = (id: string) => {
    const found = byId.get(id)
    if (!found) throw new Error(`Unknown network node ${id}`)
    return found
  }

  const builtRoutes: BuiltRoute[] = routes.map((route, index) => {
    const a = node(route.from)
    const b = node(route.to)
    const curve = curveFor(route, a, b)
    const lut = new Float32Array(LUT_SIZE * 3)
    const p = new Vector3()
    for (let i = 0; i < LUT_SIZE; i++) {
      curve.getPointAt(i / (LUT_SIZE - 1), p)
      lut.set([p.x, p.y, p.z], i * 3)
    }
    return { ...route, index, a: a.index, b: b.index, curve, length: curve.getLength(), lut }
  })

  const findRoute = (from: string, to: string, kind?: RouteSpec['kind']) => {
    const a = node(from).index
    const b = node(to).index
    const route = builtRoutes.find(
      (r) => (!kind || r.kind === kind) && ((r.a === a && r.b === b) || (r.a === b && r.b === a)),
    )
    if (!route) throw new Error(`No route between ${from} and ${to}`)
    return { route, reversed: route.a !== a }
  }

  // Shortest distances along the network from the delivery's destination, so
  // the arrival can ripple outwards through the routes in order.
  const destination = node(deliveryPath[deliveryPath.length - 1]).index
  const distance = new Array<number>(builtNodes.length).fill(Infinity)
  distance[destination] = 0
  const done = new Set<number>()
  while (done.size < builtNodes.length) {
    let current = -1
    for (let i = 0; i < distance.length; i++) {
      if (!done.has(i) && (current < 0 || distance[i] < distance[current])) current = i
    }
    if (current < 0 || distance[current] === Infinity) break
    done.add(current)
    for (const r of builtRoutes) {
      const other = r.a === current ? r.b : r.b === current ? r.a : -1
      if (other >= 0) distance[other] = Math.min(distance[other], distance[current] + r.length)
    }
  }

  return { nodes: builtNodes, routes: builtRoutes, node, findRoute, rippleDistance: distance }
}
