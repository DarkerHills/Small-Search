import * as THREE from 'three'

/**
 * Isometric-style camera. A narrow field of view keeps parallel lines nearly
 * parallel (the "linear" illustration look) while still giving the motorcycle
 * real perspective depth.
 *
 * The view adapts to the shape of the frame: wide frames get the classic 45°
 * isometric angle with the street grid on the diagonals; tall frames rotate
 * and tilt so the story runs top to bottom instead of left to right.
 */
export const CAMERA = {
  fov: 20,
  wide: { azimuth: 45, elevation: 38 },
  tall: { azimuth: 70, elevation: 46 },
  /** Frame aspect ratios (width / height) at which the view is fully tall / fully wide. */
  tallAspect: 0.8,
  wideAspect: 1.6,
  /** Starting framing, refined by `fitCamera` once the frame size is known. */
  target: new THREE.Vector3(3, 0, 0),
  distance: 58,
} as const

export interface ViewAngles {
  /** Degrees around the Y axis. */
  azimuth: number
  /** Degrees above the ground plane. */
  elevation: number
}

export function viewForAspect(aspect: number): ViewAngles {
  const t = THREE.MathUtils.smoothstep(aspect, CAMERA.tallAspect, CAMERA.wideAspect)
  return {
    azimuth: THREE.MathUtils.lerp(CAMERA.tall.azimuth, CAMERA.wide.azimuth, t),
    elevation: THREE.MathUtils.lerp(CAMERA.tall.elevation, CAMERA.wide.elevation, t),
  }
}

/** Unit vector from the target towards the camera. */
export function viewDirection(view: ViewAngles, out = new THREE.Vector3()) {
  const az = THREE.MathUtils.degToRad(view.azimuth)
  const el = THREE.MathUtils.degToRad(view.elevation)
  return out.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el))
}

export function placeCamera(
  camera: THREE.PerspectiveCamera,
  view: ViewAngles,
  target: THREE.Vector3,
  distance: number,
) {
  camera.position.copy(viewDirection(view)).multiplyScalar(distance).add(target)
  camera.lookAt(target)
  camera.updateMatrixWorld()
}

/**
 * Cameras at both ends of the view range. The city is laid out so that no
 * building hides the story from either, which covers every framing between.
 */
export function createLayoutCameras() {
  return [
    { view: CAMERA.wide, aspect: 16 / 9 },
    { view: CAMERA.tall, aspect: 0.85 },
  ].map(({ view, aspect }) => {
    const camera = new THREE.PerspectiveCamera(CAMERA.fov, aspect, 1, 400)
    placeCamera(camera, view, CAMERA.target, CAMERA.distance)
    return camera
  })
}

/* ------------------------------------------------------------------------ */
/* Fitting                                                                   */
/* ------------------------------------------------------------------------ */

/**
 * Something that must stay inside the frame: a world point plus how far its
 * on-screen footprint extends around the projected point, in CSS pixels
 * (e.g. a DOM card hanging above its anchor).
 */
export interface FocusItem {
  point: THREE.Vector3
  /** Extents around the projected point: left, top, right, bottom (px). */
  extent: [number, number, number, number]
}

export interface Insets {
  left: number
  top: number
  right: number
  bottom: number
}

const _v = new THREE.Vector3()
const _right = new THREE.Vector3()
const _up = new THREE.Vector3()

function screenBounds(camera: THREE.PerspectiveCamera, items: FocusItem[], width: number, height: number) {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const { point, extent } of items) {
    _v.copy(point).project(camera)
    const x = ((_v.x + 1) / 2) * width
    const y = ((1 - _v.y) / 2) * height
    minX = Math.min(minX, x - extent[0])
    minY = Math.min(minY, y - extent[1])
    maxX = Math.max(maxX, x + extent[2])
    maxY = Math.max(maxY, y + extent[3])
  }
  return { minX, minY, maxX, maxY }
}

/**
 * Finds the closest camera (largest scene) that keeps every focus item inside
 * the frame minus `insets`, centred in the remaining space. `camera` must
 * already have the frame's aspect ratio.
 */
export function fitCamera(
  camera: THREE.PerspectiveCamera,
  view: ViewAngles,
  items: FocusItem[],
  width: number,
  height: number,
  insets: Insets,
) {
  const target = new THREE.Vector3()
  items.forEach((i) => target.add(i.point))
  target.divideScalar(Math.max(items.length, 1))

  const availW = width - insets.left - insets.right
  const availH = height - insets.top - insets.bottom
  const fits = (d: number) => {
    placeCamera(camera, view, target, d)
    const b = screenBounds(camera, items, width, height)
    return b.maxX - b.minX <= availW && b.maxY - b.minY <= availH
  }

  let distance: number = CAMERA.distance
  for (let pass = 0; pass < 3; pass++) {
    // Pixel extents don't shrink with distance, so search rather than solve.
    let lo = 15
    let hi = 400
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2
      if (fits(mid)) hi = mid
      else lo = mid
    }
    distance = hi

    // Re-centre: shift the target so the content box sits in the middle of the safe area.
    placeCamera(camera, view, target, distance)
    const b = screenBounds(camera, items, width, height)
    const dx = (b.minX + b.maxX) / 2 - (insets.left + availW / 2)
    const dy = (b.minY + b.maxY) / 2 - (insets.top + availH / 2)
    const worldPerPx = (2 * distance * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / height
    camera.matrixWorld.extractBasis(_right, _up, _v)
    target.addScaledVector(_right, dx * worldPerPx).addScaledVector(_up, -dy * worldPerPx)
  }
  return { target, distance }
}
