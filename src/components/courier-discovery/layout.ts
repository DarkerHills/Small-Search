/*
 * Colours, placement and framing for the courier discovery scene.
 *
 * Everything is laid out in the plane facing the camera: the search disc at
 * the origin, four couriers around it. The ring of couriers stretches with
 * the card (wider on phones, taller in the narrow tablet column) and the
 * camera backs off until the whole composition fits inside a safe area.
 */

export const palette = {
  teal: '#45D0AE',
  tealDeep: '#0C9F83',
  surface: '#202624',
  mint: '#CBEBE1',
  ink: '#0B1A16',
} as const

export const FOV = 28
/** Camera height above the disc's plane, radians. */
export const ELEVATION = 0.17

/** The search disc's radius in its own model, and the scale it is drawn at. */
export const DISC_RADIUS = 1.05
export const SEARCH_SCALE = 0.92
export const SEARCH_RADIUS = DISC_RADIUS * SEARCH_SCALE
/** Couriers are drawn this much larger than their model. */
export const COURIER_SCALE = 1.18
/** Couriers and their lines sit this far behind the disc, so they can hide behind it. */
export const COURIER_Z = -0.55
/** A courier's half extents around its centre, badge included. */
const COURIER_EXTENT = { left: 0.7, right: 0.78, bottom: 0.62, top: 0.78 }

export type Facing = 'left' | 'right'

interface Spot {
  x: number
  y: number
  facing: Facing
  /** How far the courier turns from a side-on view towards the camera, radians. */
  turn: number
}

/**
 * Couriers clockwise from the top left, the order they appear in. Balanced but
 * not mirrored: each sits at its own distance and height, and the riders face
 * out from the search.
 */
const SPOTS: Spot[] = [
  { x: -2.2, y: 1.04, facing: 'left', turn: 0.5 },
  { x: 2.05, y: 1.22, facing: 'right', turn: 0.42 },
  { x: 2.32, y: -0.96, facing: 'right', turn: 0.58 },
  { x: -1.98, y: -1.16, facing: 'left', turn: 0.46 },
]

export interface Layout {
  spots: Spot[]
  distance: number
  target: [number, number]
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** Fraction of the frame the composition may fill, across and down. */
const SAFE = { x: 0.9, y: 0.84 }

export function buildLayout(aspect: number): Layout {
  const t = clamp01((aspect - 0.9) / 1.0)
  const k = t * t * (3 - 2 * t)
  const sx = lerp(0.84, 1.3, k)
  const sy = lerp(1.14, 0.8, k)
  const spots = SPOTS.map((s) => ({ ...s, x: s.x * sx, y: s.y * sy }))

  let [minX, maxX, minY, maxY] = [-SEARCH_RADIUS, SEARCH_RADIUS, -SEARCH_RADIUS, SEARCH_RADIUS]
  const e = COURIER_SCALE
  for (const s of spots) {
    minX = Math.min(minX, s.x - COURIER_EXTENT.left * e)
    maxX = Math.max(maxX, s.x + COURIER_EXTENT.right * e)
    minY = Math.min(minY, s.y - COURIER_EXTENT.bottom * e)
    maxY = Math.max(maxY, s.y + COURIER_EXTENT.top * e)
  }
  const tan = Math.tan(((FOV / 2) * Math.PI) / 180)
  const halfW = (maxX - minX) / 2
  const halfH = (maxY - minY) / 2
  const distance = Math.max(halfH / (tan * SAFE.y), halfW / (tan * aspect * SAFE.x))
  return { spots, distance, target: [(minX + maxX) / 2, (minY + maxY) / 2] }
}
