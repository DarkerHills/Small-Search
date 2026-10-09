import * as THREE from 'three'
import { type FocusItem, type ViewAngles, viewDirection } from './camera'
import { BIKE, DROPOFF, RIDER_POINT, VENDOR, buildRidePoints, routeBendPoint } from './cityLayout'

/** Heights at which floating labels sit above their markers (world units). */
export const LABEL_HEIGHT = 1.35
export const ORDER_LABEL_HEIGHT = LABEL_HEIGHT + 0.6
/** The rider card floats higher so it clears the incoming route. */
export const RIDER_LABEL_HEIGHT = LABEL_HEIGHT + 1
/** The drop-off card hangs below this point at the customer's door (on the ground). */
export const DROPOFF_LABEL_HEIGHT = 0
/** The tracking chip rides just above the delivery box (world units above the ground). */
export const CHIP_HEIGHT = 6.1

/**
 * Approximate card sizes in ems of the label font size. Compact cards (small
 * frames) hide their secondary lines; see deliveryHero.css.
 */
const CARDS = {
  order: { full: [19.5, 6.6], compact: [15.5, 4] },
  rider: { full: [18.5, 6.4], compact: [11, 4] },
  dropoff: { full: [17, 6.6], compact: [12.5, 4] },
  chip: { full: [11, 2.7], compact: [9, 2.5] },
} as const
/** Cards anchored above-right hang this far left of their anchor (matches `.dn-anchor--above-right`). */
const RIDER_CARD_OFFSET = 1.6

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

/**
 * Everything that must be visible for the story to read: the vendor and its
 * order card, the route bend, the rider and its card, and the motorcycle.
 */
export function storyFocus(view: ViewAngles, unitPx: number, compact: boolean): FocusItem[] {
  const order = CARDS.order[compact ? 'compact' : 'full']
  const rider = CARDS.rider[compact ? 'compact' : 'full']
  const gap = unitPx * 0.6
  const items: FocusItem[] = [
    { point: v3(VENDOR[0], 0, VENDOR[1]), extent: [16, 16, 16, 16] },
    {
      point: v3(VENDOR[0], ORDER_LABEL_HEIGHT, VENDOR[1]),
      extent: [(order[0] * unitPx) / 2, order[1] * unitPx + gap, (order[0] * unitPx) / 2, 0],
    },
    { point: routeBendPoint(), extent: [8, 8, 8, 8] },
    { point: v3(RIDER_POINT[0], 0, RIDER_POINT[1]), extent: [18, 18, 18, 18] },
    {
      point: v3(RIDER_POINT[0], RIDER_LABEL_HEIGHT, RIDER_POINT[1]),
      extent: [RIDER_CARD_OFFSET * unitPx, rider[1] * unitPx + gap, (rider[0] - RIDER_CARD_OFFSET) * unitPx, 0],
    },
  ]

  // The motorcycle: a box around the bike (≈2.2 × 1.45 × 0.8 m) and its shadow.
  const s = BIKE.scale
  const cos = Math.cos(BIKE.heading)
  const sin = Math.sin(BIKE.heading)
  for (const lx of [-1.15, 1.1]) {
    for (const lz of [-0.45, 0.45]) {
      for (const ly of [0, 1.45]) {
        const wx = BIKE.position[0] + (lx * cos + lz * sin) * s
        const wz = BIKE.position[1] + (-lx * sin + lz * cos) * s
        items.push({ point: v3(wx, ly * s, wz), extent: [6, 6, 6, 6] })
      }
    }
  }

  // Keep a little ground visible behind the bike, in the direction of the camera.
  const toward = viewDirection(view).setY(0).normalize()
  items.push({
    point: v3(BIKE.position[0], 0, BIKE.position[1]).addScaledVector(toward, 2.4 * s * 0.5),
    extent: [0, 0, 0, 0],
  })
  return items
}

/**
 * The second half of the story: the motorcycle's whole ride (at its size, at
 * every point along the way), the drop-off pin with its card, and the
 * tracking chip above the bike.
 */
export function deliveryFocus(_view: ViewAngles, unitPx: number, compact: boolean): FocusItem[] {
  const dropoff = CARDS.dropoff[compact ? 'compact' : 'full']
  const chip = CARDS.chip[compact ? 'compact' : 'full']
  const gap = unitPx * 0.6
  const items: FocusItem[] = [
    { point: v3(DROPOFF[0], 0, DROPOFF[1]), extent: [20, 20, 20, 20] },
    {
      // Hangs below-right of the pin (`.dn-anchor--below-right`).
      point: v3(DROPOFF[0], DROPOFF_LABEL_HEIGHT, DROPOFF[1]),
      extent: [RIDER_CARD_OFFSET * unitPx, 0, (dropoff[0] - RIDER_CARD_OFFSET) * unitPx, (dropoff[1] + 1.2) * unitPx],
    },
  ]
  const ride = buildRidePoints()
  const reach = 0.5 * 2.2 * BIKE.scale
  ride.forEach((p, i) => {
    if (i % 4 !== 0 && i !== ride.length - 1) return
    for (const [dx, dz] of [
      [reach, 0],
      [-reach, 0],
      [0, reach],
      [0, -reach],
    ]) {
      items.push({ point: v3(p.x + dx, 0, p.z + dz), extent: [6, 6, 6, 6] })
    }
    items.push({ point: v3(p.x, 1.45 * BIKE.scale, p.z), extent: [6, 6, 6, 6] })
  })
  for (const p of [ride[0], ride[ride.length - 1]]) {
    items.push({
      point: v3(p.x, CHIP_HEIGHT, p.z),
      extent: [(chip[0] * unitPx) / 2, chip[1] * unitPx + gap, (chip[0] * unitPx) / 2, 0],
    })
  }
  return items
}
