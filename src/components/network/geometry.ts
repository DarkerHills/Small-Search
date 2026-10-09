import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Matrix4,
  Object3D,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { buildingDims, LUT_SIZE, MARKER_SCALE, type BuildingKind, type Layout } from './layout'

/** Surface colors, by index (aTone). */
export const tones = ['#1A2021', '#252C2D', '#313A3B', '#101415', '#D9D6CC', '#2A3233', '#3A4547']
const T = { charcoal: 0, slate: 1, lightSlate: 2, dark: 3, parcel: 4, roof: 5, body: 6 }
/** Lit details (aEmit): teal accent, warm window, headlight, parcel tape. */
const E = { none: 0, accent: 1, window: 2, headlight: 3, tape: 4 }

export type Quality = 'high' | 'low'

/* --- Routes ---------------------------------------------------------------- */

export function buildRouteGeometry(layout: Layout) {
  const position: number[] = []
  const dir: number[] = []
  const side: number[] = []
  const prog: number[] = []
  const routeIndex: number[] = []
  const width: number[] = []
  const kind: number[] = []
  const key: number[] = []
  const lengths: number[] = []
  const index: number[] = []
  const p = new Vector3()
  const t = new Vector3()

  for (const route of layout.routes) {
    const steps = Math.max(24, Math.ceil(route.length / 0.04))
    // Line widths in CSS pixels: the vendor-partner-customer lines lead.
    const w = route.key ? (route.kind === 'link' ? 2.3 : 2.7) : route.kind === 'link' ? 0.95 : route.tier === 1 ? 1.3 : 1.1
    for (let i = 0; i <= steps; i++) {
      const u = i / steps
      route.curve.getPointAt(u, p)
      route.curve.getTangentAt(u, t)
      for (const s of [-1, 1]) {
        position.push(p.x, p.y, p.z)
        dir.push(t.x, t.y, t.z)
        side.push(s)
        prog.push(u)
        routeIndex.push(route.index)
        width.push(w)
        kind.push(route.kind === 'link' ? 1 : 0)
        key.push(route.key ? 1 : 0)
        lengths.push(route.length)
      }
      if (i < steps) {
        const a = position.length / 3 - 2
        // Counter-clockwise on screen: side -1 is the right of the direction of travel.
        index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
      }
    }
  }

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3))
  geometry.setAttribute('aDir', new Float32BufferAttribute(dir, 3))
  geometry.setAttribute('aSide', new Float32BufferAttribute(side, 1))
  geometry.setAttribute('aProg', new Float32BufferAttribute(prog, 1))
  geometry.setAttribute('aRoute', new Float32BufferAttribute(routeIndex, 1))
  geometry.setAttribute('aWidth', new Float32BufferAttribute(width, 1))
  geometry.setAttribute('aKind', new Float32BufferAttribute(kind, 1))
  geometry.setAttribute('aKey', new Float32BufferAttribute(key, 1))
  geometry.setAttribute('aLen', new Float32BufferAttribute(lengths, 1))
  geometry.setIndex(index)
  // The ribbon is widened in the vertex shader, so give culling a generous box.
  geometry.computeBoundingSphere()
  if (geometry.boundingSphere) geometry.boundingSphere.radius += 2
  return geometry
}

/* --- Solid parts ----------------------------------------------------------- */

type PartOptions = { tone: number; emit?: number; node?: number }

const object = new Object3D()

/** Bakes a transform and the per-vertex tone/emit/node attributes into a non-indexed copy. */
function part(
  geometry: BufferGeometry,
  { tone, emit = E.none, node = -1 }: PartOptions,
  [x, y, z]: [number, number, number],
  [rx, ry, rz]: [number, number, number] = [0, 0, 0],
) {
  object.position.set(x, y, z)
  object.rotation.set(rx, ry, rz)
  object.updateMatrix()
  const g = (geometry.index ? geometry.toNonIndexed() : geometry.clone()).applyMatrix4(object.matrix)
  g.deleteAttribute('uv')
  g.computeVertexNormals()
  const count = g.getAttribute('position').count
  g.setAttribute('aTone', new Float32BufferAttribute(new Array(count).fill(tone), 1))
  g.setAttribute('aEmit', new Float32BufferAttribute(new Array(count).fill(emit), 1))
  g.setAttribute('aNode', new Float32BufferAttribute(new Array(count).fill(node), 1))
  return g
}

const box = (w: number, h: number, d: number) => new BoxGeometry(w, h, d)

/** A triangular prism lying along Z with its ridge on top, base on y = 0. */
function prism(w: number, h: number, d: number) {
  const x = w / 2
  const z = d / 2
  const v = [
    // Gable ends.
    [-x, 0, z], [x, 0, z], [0, h, z],
    [x, 0, -z], [-x, 0, -z], [0, h, -z],
    // Roof slopes.
    [-x, 0, -z], [-x, 0, z], [0, h, z], [-x, 0, -z], [0, h, z], [0, h, -z],
    [x, 0, z], [x, 0, -z], [0, h, -z], [x, 0, z], [0, h, -z], [0, h, z],
  ].flat()
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(v, 3))
  return g
}

function building(kind: BuildingKind, node: number): BufferGeometry[] {
  const accent = { tone: T.slate, emit: E.accent, node }
  const glass = { tone: T.dark, emit: E.window, node }
  switch (kind) {
    case 'store': {
      const { w, d } = buildingDims(kind)
      return [
        part(box(w, 0.3, d), { tone: T.slate, node }, [0, 0.15, 0]),
        part(box(w + 0.04, 0.04, d + 0.04), { tone: T.lightSlate, node }, [0, 0.32, 0]),
        // Awning over the shop front, and the window under it.
        part(box(w - 0.06, 0.022, 0.15), accent, [0, 0.235, d / 2 + 0.065], [0.38, 0, 0]),
        part(box(w - 0.14, 0.11, 0.012), glass, [0, 0.12, d / 2 + 0.002]),
        part(box(0.22, 0.07, 0.02), accent, [0, 0.38, 0.05]),
      ]
    }
    case 'depot':
    case 'depot-small': {
      const small = kind === 'depot-small'
      const { w, d } = buildingDims(kind)
      const h = small ? 0.28 : 0.36
      const doors = small ? [-0.2, 0.06] : [-0.42, -0.16, 0.1]
      return [
        part(box(w, h, d), { tone: T.slate, node }, [0, h / 2, 0]),
        part(box(w + 0.04, 0.05, d + 0.04), { tone: T.lightSlate, node }, [0, h + 0.025, 0]),
        part(box(0.36, 0.22, 0.24), { tone: T.lightSlate, node }, [w / 2 - 0.22, 0.11, d / 2 + 0.12]),
        part(box(0.26, 0.05, 0.012), glass, [w / 2 - 0.22, 0.15, d / 2 + 0.242]),
        ...doors.map((x) => part(box(0.19, 0.19, 0.012), accent, [x, 0.095, d / 2 + 0.002])),
        part(box(0.16, 0.07, 0.12), { tone: T.lightSlate, node }, [-w / 4, h + 0.08, -0.08]),
      ]
    }
    case 'house':
      return [
        part(box(0.4, 0.28, 0.4), { tone: T.slate, node }, [0, 0.14, 0]),
        part(prism(0.48, 0.2, 0.46), { tone: T.roof, node }, [0, 0.28, 0]),
        part(box(0.08, 0.13, 0.012), accent, [-0.08, 0.065, 0.202]),
        part(box(0.09, 0.07, 0.012), glass, [0.09, 0.16, 0.202]),
      ]
  }
}

/** Every participant building in one geometry, positioned in the world. */
export function buildStructures(layout: Layout) {
  const parts: BufferGeometry[] = []
  const m = new Matrix4()
  for (const node of layout.nodes) {
    if (!node.building) continue
    const { kind, dx, dz, rot } = node.building
    m.makeRotationY(rot).setPosition(node.x + dx, 0, node.z + dz)
    for (const g of building(kind, node.index)) parts.push(g.applyMatrix4(m))
  }
  return mergeAndDispose(parts)
}

function mergeAndDispose(parts: BufferGeometry[]) {
  const merged = mergeGeometries(parts)
  for (const g of parts) g.dispose()
  if (!merged) throw new Error('Could not merge network geometry')
  return merged
}

/* --- City blocks ----------------------------------------------------------- */

function random(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Low blocks filling the city between the routes, on a slightly turned grid.
 * Cells too close to a road, an anchor or a building are left open, so the
 * routes read as streets and each participant sits in a small clearing.
 */
export function buildBlocks(layout: Layout, quality: Quality, fadeRadius: [number, number]) {
  const rand = random(7)
  const cell = quality === 'high' ? 0.8 : 1
  const angle = 0.21
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)

  const roadPoints: number[] = []
  for (const route of layout.routes) {
    if (route.kind !== 'road') continue
    for (let i = 0; i < LUT_SIZE; i++) roadPoints.push(route.lut[i * 3], route.lut[i * 3 + 2])
  }
  const keepOut: [number, number, number][] = []
  for (const node of layout.nodes) {
    if (node.role === 'edge') continue
    keepOut.push([node.x, node.z, 0.62])
    if (node.building) {
      const { w, d } = buildingDims(node.building.kind)
      keepOut.push([node.x + node.building.dx, node.z + node.building.dz, Math.max(w, d) * 0.6 + 0.35])
    }
  }

  const clear = (x: number, z: number, r: number) => {
    for (let i = 0; i < roadPoints.length; i += 2) {
      const dx = x - roadPoints[i]
      const dz = z - roadPoints[i + 1]
      if (dx * dx + dz * dz < (r + 0.13) ** 2) return false
    }
    for (const [kx, kz, kr] of keepOut) {
      if ((x - kx) ** 2 + (z - kz) ** 2 < (r + kr) ** 2) return false
    }
    return true
  }

  const matrices: Matrix4[] = []
  const blockTones: number[] = []
  const q = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), angle)
  const extent = Math.ceil((fadeRadius[0] * 1.1) / cell)

  for (let i = -extent; i <= extent; i++) {
    for (let j = -extent; j <= extent; j++) {
      const lx = i * cell
      const lz = j * cell
      const cx = lx * cos + lz * sin
      const cz = -lx * sin + lz * cos
      if (Math.hypot(cx / fadeRadius[0], cz / fadeRadius[1]) > 1.06) continue
      if (rand() < 0.16) continue
      // Some cells hold two smaller blocks.
      const split = rand() < 0.35
      const pieces = split ? 2 : 1
      for (let k = 0; k < pieces; k++) {
        const sx = split ? cell * (0.3 + rand() * 0.08) : cell * (0.6 + rand() * 0.18)
        const sz = cell * (0.56 + rand() * 0.2)
        const ox = split ? (k === 0 ? -1 : 1) * cell * 0.2 : (rand() - 0.5) * 0.08
        const px = cx + ox * cos
        const pz = cz - ox * sin
        if (!clear(px, pz, Math.max(sx, sz) * 0.62)) continue
        const radial = Math.hypot(px / fadeRadius[0], pz / fadeRadius[1])
        let h = 0.04 + rand() ** 2.4 * 0.3
        if (rand() < 0.08 && radial > 0.45) h = 0.45 + rand() * 0.35
        // Keep the foreground low so nothing stands between the camera and the network.
        if (pz > 2) h = Math.min(h, 0.16 + Math.max(0, 3.6 - pz) * 0.05)
        matrices.push(new Matrix4().compose(new Vector3(px, 0, pz), q, new Vector3(sx, h, sz)))
        const r = rand()
        blockTones.push(r < 0.6 ? T.charcoal : r < 0.9 ? T.dark : T.slate)
      }
    }
  }

  const geometry = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0)
  return { geometry, matrices, tones: new Float32Array(blockTones) }
}

/* --- The rider and the parcel ----------------------------------------------- */

/* Built at MARKER_SCALE × the base dimensions below, facing +z, standing on y = 0. */

export function buildRider() {
  const self = { node: -1 }
  const wheel = new CylinderGeometry(0.052, 0.052, 0.035, 14)
  const parts = [
    part(wheel, { tone: T.dark, ...self }, [0, 0.052, -0.11], [0, 0, Math.PI / 2]),
    part(wheel, { tone: T.dark, ...self }, [0, 0.052, 0.13], [0, 0, Math.PI / 2]),
    part(box(0.075, 0.045, 0.21), { tone: T.body, ...self }, [0, 0.085, 0.005]),
    part(box(0.08, 0.06, 0.1), { tone: T.body, ...self }, [0, 0.13, -0.07]),
    part(box(0.035, 0.16, 0.035), { tone: T.body, ...self }, [0, 0.16, 0.115], [-0.25, 0, 0]),
    part(box(0.13, 0.018, 0.022), { tone: T.dark, ...self }, [0, 0.238, 0.096]),
    part(box(0.04, 0.026, 0.012), { tone: T.dark, emit: E.headlight, ...self }, [0, 0.19, 0.142]),
    part(box(0.11, 0.012, 0.1), { tone: T.dark, ...self }, [0, 0.16, -0.15]),
    // The rider: legs, torso leaning into the ride, teal helmet.
    part(box(0.075, 0.04, 0.09), { tone: T.slate, ...self }, [0, 0.168, 0.0]),
    part(box(0.085, 0.12, 0.065), { tone: T.lightSlate, ...self }, [0, 0.235, -0.02], [0.28, 0, 0]),
    part(new SphereGeometry(0.038, 14, 10), { tone: T.slate, emit: E.accent, ...self }, [0, 0.318, 0.004]),
  ]
  wheel.dispose()
  const merged = mergeAndDispose(parts)
  merged.scale(MARKER_SCALE, MARKER_SCALE, MARKER_SCALE)
  return merged
}

export function buildParcel() {
  const self = { node: -1 }
  const merged = mergeAndDispose([
    part(box(0.12, 0.1, 0.12), { tone: T.parcel, ...self }, [0, 0.05, 0]),
    part(box(0.124, 0.102, 0.024), { tone: T.parcel, emit: E.tape, ...self }, [0, 0.05, 0]),
  ])
  merged.scale(MARKER_SCALE, MARKER_SCALE, MARKER_SCALE)
  return merged
}

/* --- Ground decals and sprites --------------------------------------------- */

export function buildDecals(layout: Layout) {
  const ringed = layout.nodes.filter((n) => n.ring > 0)
  const nodeIndex = new Float32Array(ringed.map((n) => n.index))
  const ring = new Float32Array(ringed.map((n) => n.ring))
  const matrices = ringed.map((n) => new Matrix4().makeTranslation(n.x, 0.012, n.z))
  return { count: ringed.length, nodeIndex, ring, matrices }
}

export function buildSprites(count: number, sprites: { position: Float32Array; size: Float32Array; alpha: Float32Array; tint: Float32Array; ring: Float32Array }) {
  const geometry = new BufferGeometry()
  const dynamic = (array: Float32Array, size: number) => {
    const attribute = new BufferAttribute(array, size)
    attribute.setUsage(DynamicDrawUsage)
    return attribute
  }
  geometry.setAttribute('position', dynamic(sprites.position, 3))
  geometry.setAttribute('aSize', dynamic(sprites.size, 1))
  geometry.setAttribute('aAlpha', dynamic(sprites.alpha, 1))
  geometry.setAttribute('aTint', dynamic(sprites.tint, 1))
  geometry.setAttribute('aRing', new BufferAttribute(sprites.ring, 1))
  geometry.setDrawRange(0, count)
  geometry.boundingSphere = null
  return geometry
}
