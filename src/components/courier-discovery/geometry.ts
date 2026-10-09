import {
  BufferGeometry,
  CapsuleGeometry,
  CircleGeometry,
  CylinderGeometry,
  Euler,
  LatheGeometry,
  Matrix4,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/*
 * Geometry for the courier discovery scene, built from rounded primitives and
 * merged per material so each courier is a handful of draw calls. Phones and
 * low-end devices get fewer segments.
 */

export type Detail = 'high' | 'low'
type Vec3 = [number, number, number]

const segmentsFor = (detail: Detail) =>
  detail === 'high'
    ? { radial: 20, cap: 6, tube: 14, ring: 40, sphere: 28, lathe: 96, box: 3 }
    : { radial: 12, cap: 4, tube: 9, ring: 24, sphere: 18, lathe: 64, box: 2 }
type Segments = ReturnType<typeof segmentsFor>

const UP = new Vector3(0, 1, 0)

function place<T extends BufferGeometry>(geometry: T, position: Vec3, rotation: Vec3 = [0, 0, 0], scale: Vec3 = [1, 1, 1]) {
  return geometry.applyMatrix4(
    new Matrix4().compose(
      new Vector3(...position),
      new Quaternion().setFromEuler(new Euler(...rotation)),
      new Vector3(...scale),
    ),
  )
}

/** A capsule running from `a` to `b`. */
function capsule(a: Vec3, b: Vec3, radius: number, seg: Segments) {
  const from = new Vector3(...a)
  const to = new Vector3(...b)
  const direction = to.clone().sub(from)
  const geometry = new CapsuleGeometry(radius, direction.length(), seg.cap, seg.radial)
  return geometry.applyMatrix4(
    new Matrix4().compose(
      from.add(to).multiplyScalar(0.5),
      new Quaternion().setFromUnitVectors(UP, direction.normalize()),
      new Vector3(1, 1, 1),
    ),
  )
}

/** Rounded boxes come without an index; give them one so they merge with the other parts. */
const roundedBox = (size: Vec3, radius: number, seg: Segments) =>
  mergeVertices(new RoundedBoxGeometry(size[0], size[1], size[2], seg.box, radius))

/** A wheel-like cylinder whose axis runs along Z. */
const axle = (radius: number, depth: number, seg: Segments) =>
  new CylinderGeometry(radius, radius, depth, seg.radial * 2).rotateX(Math.PI / 2)

/**
 * A coin facing +Z with softly rounded edges: the search disc and the badges.
 * The profile runs bottom to top so the lathe's faces point outwards.
 */
export function coinGeometry(radius: number, thickness: number, bevel: number, detail: Detail) {
  const seg = segmentsFor(detail)
  const h = thickness / 2
  const points = [new Vector2(0, -h), new Vector2(radius - bevel, -h)]
  const steps = 6
  for (let i = 1; i <= steps; i++) {
    const a = (i / steps) * (Math.PI / 2)
    points.push(new Vector2(radius - bevel + Math.sin(a) * bevel, -h + bevel - Math.cos(a) * bevel))
  }
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * (Math.PI / 2)
    points.push(new Vector2(radius - bevel + Math.cos(a) * bevel, h - bevel + Math.sin(a) * bevel))
  }
  points.push(new Vector2(0, h))
  return new LatheGeometry(points, seg.lathe).rotateX(Math.PI / 2)
}

/* --- Magnifying glass ------------------------------------------------------ */

export const LENS_RADIUS = 0.4
export const RIM_TUBE = 0.075
/** The handle points down and to the right. */
export const HANDLE_ANGLE = -Math.PI / 4
export const HANDLE = { collarFrom: 0.46, collarTo: 0.59, gripTo: 1.02, collarRadius: 0.088, gripRadius: 0.082 }
/** Where the lens sits relative to the disc centre, so lens and handle together are centred. */
export const LENS_OFFSET: [number, number] = [-0.2, 0.2]

export function buildGlass(detail: Detail) {
  const seg = segmentsFor(detail)
  const d = [Math.cos(HANDLE_ANGLE), Math.sin(HANDLE_ANGLE)]
  const along = (r: number): Vec3 => [d[0] * r, d[1] * r, 0]
  const rim = new TorusGeometry(LENS_RADIUS, RIM_TUBE, seg.tube, seg.ring * 2)
  const collar = place(
    new CylinderGeometry(HANDLE.collarRadius, HANDLE.collarRadius, HANDLE.collarTo - HANDLE.collarFrom, seg.radial * 2),
    along((HANDLE.collarFrom + HANDLE.collarTo) / 2),
    [0, 0, HANDLE_ANGLE - Math.PI / 2],
  )
  const grip = capsule(along(HANDLE.collarTo), along(HANDLE.gripTo), HANDLE.gripRadius, seg)
  const lens = new CircleGeometry(LENS_RADIUS, seg.lathe)
  return { rim, collar, grip, lens }
}

/* --- Courier ---------------------------------------------------------------- */

export type CourierPart = 'frame' | 'rider' | 'black' | 'accent' | 'box' | 'helmet' | 'metal' | 'lamp'
export const COURIER_PARTS: CourierPart[] = ['frame', 'rider', 'black', 'accent', 'box', 'helmet', 'metal', 'lamp']

/** The model's visual centre, moved to the origin so it scales and floats about its middle. */
const COURIER_CENTRE: Vec3 = [-0.025, 0.64, 0]
/** Height of the ground under the wheels once centred. */
export const COURIER_GROUND = -COURIER_CENTRE[1]
export const WHEELS = { rear: -0.4, front: 0.43, radius: 0.212 }

/**
 * A stylised delivery motorcycle with its rider and a top box, side on and
 * facing +X (its right side towards +Z), wheels on the ground at y = 0.
 */
export function buildCourier(detail: Detail): Record<CourierPart, BufferGeometry> {
  const seg = segmentsFor(detail)
  const parts = Object.fromEntries(COURIER_PARTS.map((p) => [p, [] as BufferGeometry[]])) as Record<
    CourierPart,
    BufferGeometry[]
  >
  const add = (part: CourierPart, ...geometries: BufferGeometry[]) => parts[part].push(...geometries)
  const both = (z: number, make: (z: number) => BufferGeometry) => [make(z), make(-z)]
  const wy = 0.21

  // Wheels: tyre, rim and hub.
  for (const x of [WHEELS.rear, WHEELS.front]) {
    add('black', place(new TorusGeometry(0.15, 0.062, seg.tube, seg.ring), [x, wy, 0]))
    add('metal', place(axle(0.1, 0.07, seg), [x, wy, 0]))
    add('accent', place(axle(0.036, 0.1, seg), [x, wy, 0]))
  }
  // Mudguards over both wheels.
  add('frame', place(new TorusGeometry(0.212, 0.024, 8, seg.ring, 1.55), [WHEELS.rear, wy, 0], [0, 0, 0.8]))
  add('accent', place(new TorusGeometry(0.21, 0.024, 8, seg.ring, 1.4), [WHEELS.front, wy, 0], [0, 0, 0.38]))

  // Frame, engine and exhaust.
  add('frame', ...both(0.075, (z) => capsule([WHEELS.rear, wy, z], [-0.04, 0.31, z], 0.026, seg)))
  add('frame', capsule([0.3, 0.6, 0], [0.11, 0.3, 0], 0.035, seg))
  add('frame', place(roundedBox([0.3, 0.2, 0.19], 0.05, seg), [0.04, 0.31, 0]))
  add('frame', place(roundedBox([0.36, 0.13, 0.2], 0.05, seg), [-0.2, 0.46, 0]))
  add('metal', capsule([0.02, 0.2, 0.115], [-0.44, 0.27, 0.115], 0.032, seg))

  // Fuel tank, seat and the rack the box sits on.
  add('accent', place(roundedBox([0.36, 0.17, 0.24], 0.07, seg), [0.13, 0.55, 0], [0, 0, 0.12]))
  add('black', place(roundedBox([0.42, 0.075, 0.22], 0.035, seg), [-0.13, 0.6, 0], [0, 0, 0.04]))
  add('metal', place(roundedBox([0.34, 0.03, 0.27], 0.012, seg), [-0.45, 0.645, 0]))
  add('frame', ...both(0.09, (z) => capsule([-0.28, 0.47, z], [-0.5, 0.64, z], 0.018, seg)))

  // Delivery box with a lighter lid and a latch on each side.
  add('box', place(roundedBox([0.44, 0.36, 0.42], 0.05, seg), [-0.47, 0.84, 0]))
  add('accent', place(roundedBox([0.46, 0.07, 0.44], 0.03, seg), [-0.47, 1.04, 0]))
  add('black', ...both(0.212, (z) => place(roundedBox([0.14, 0.045, 0.02], 0.008, seg), [-0.47, 0.9, z])))

  // Front end: forks, headlight and handlebar.
  add('metal', ...both(0.065, (z) => capsule([WHEELS.front, wy, z], [0.31, 0.64, z], 0.026, seg)))
  add('frame', capsule([0.31, 0.62, 0], [0.29, 0.75, 0], 0.03, seg))
  add('frame', place(new CylinderGeometry(0.065, 0.078, 0.09, seg.radial * 2), [0.37, 0.66, 0], [0, 0, -Math.PI / 2]))
  add('lamp', place(new SphereGeometry(0.062, seg.sphere, seg.sphere / 2), [0.415, 0.66, 0], [0, 0, 0], [0.45, 1, 1]))
  add('black', capsule([0.29, 0.75, -0.21], [0.29, 0.75, 0.21], 0.021, seg))

  // Rider: jacket, helmet with visor, gloves on the bars, boots on the pegs.
  add('rider', capsule([-0.13, 0.7, 0], [-0.03, 0.97, 0], 0.125, seg))
  add('helmet', place(new SphereGeometry(0.13, seg.sphere, seg.sphere), [0.02, 1.15, 0]))
  add(
    'black',
    place(new SphereGeometry(0.134, seg.sphere, seg.sphere / 2, Math.PI - 0.8, 1.6, 1.12, 0.62), [0.02, 1.15, 0]),
  )
  add('rider', ...both(0.15, (z) => capsule([-0.04, 0.93, z], [0.13, 0.81, z * 1.13], 0.046, seg)))
  add('rider', ...both(0.17, (z) => capsule([0.13, 0.81, z], [0.28, 0.75, z * 1.06], 0.04, seg)))
  add('black', ...both(0.18, (z) => place(new SphereGeometry(0.045, seg.sphere / 2, seg.sphere / 3), [0.29, 0.75, z])))
  add('black', ...both(0.1, (z) => capsule([-0.1, 0.66, z], [0.15, 0.62, z * 1.5], 0.062, seg)))
  add('black', ...both(0.15, (z) => capsule([0.15, 0.62, z], [0.1, 0.36, z * 1.07], 0.052, seg)))
  add('black', ...both(0.16, (z) => place(roundedBox([0.15, 0.07, 0.075], 0.025, seg), [0.13, 0.33, z])))

  const merged = {} as Record<CourierPart, BufferGeometry>
  for (const part of COURIER_PARTS) {
    merged[part] = mergeGeometries(parts[part], false)
    merged[part].translate(-COURIER_CENTRE[0], -COURIER_CENTRE[1], -COURIER_CENTRE[2])
    parts[part].forEach((g) => g.dispose())
  }
  return merged
}

/* --- Verification badge ----------------------------------------------------- */

export const BADGE_RADIUS = 0.15

export function buildBadge(detail: Detail) {
  const seg = segmentsFor(detail)
  const coin = coinGeometry(BADGE_RADIUS, 0.056, 0.02, detail)
  // A ring in the page colour behind the coin keeps it apart from the courier.
  const border = place(coinGeometry(BADGE_RADIUS + 0.032, 0.04, 0.016, detail), [0, 0, -0.012])
  const z = 0.03
  const check = mergeGeometries(
    [
      capsule([-0.066, 0.004, z], [-0.02, -0.043, z], 0.021, seg),
      capsule([-0.02, -0.043, z], [0.068, 0.052, z], 0.021, seg),
    ],
    false,
  )
  return { coin, border, check }
}
