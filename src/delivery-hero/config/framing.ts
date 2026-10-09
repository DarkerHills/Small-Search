import * as THREE from 'three'
import { type FocusItem, type ViewAngles, viewDirection } from './camera'
import { BIKE, RIDER_POINT, VENDOR, routeBendPoint } from './cityLayout'

/** Heights at which floating labels sit above their markers (world units). */
export const LABEL_HEIGHT = 1.35
export const ORDER_LABEL_HEIGHT = LABEL_HEIGHT + 0.6
/** The rider card floats higher so it clears the incoming route. */
export const RIDER_LABEL_HEIGHT = LABEL_HEIGHT + 1

/**
 * Approximate card sizes in ems of the label font size. Compact cards (small
 * frames) hide their secondary lines; see deliveryHero.css.
 */
const CARDS = {
  order: { full: [19.5, 6.6], compact: [15.5, 4] },
  rider: { full: [18.5, 6.4], compact: [11, 4] },
} as const
/** The rider card hangs this far left of its anchor (matches `.dn-anchor--above-right`). */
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
