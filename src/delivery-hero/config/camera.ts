import * as THREE from 'three'

/**
 * Isometric-style camera. A narrow field of view keeps parallel lines nearly
 * parallel (the "linear" illustration look) while still giving the motorcycle
 * real perspective depth.
 */
export const CAMERA = {
  fov: 20,
  /** Degrees around the Y axis; 45° puts the street grid on the screen diagonals. */
  azimuth: 45,
  /** Degrees above the ground plane. */
  elevation: 38,
  distance: 58,
  target: new THREE.Vector3(3, 0, 0),
  aspect: 16 / 9,
} as const

export function cameraPosition(
  azimuthDeg: number = CAMERA.azimuth,
  elevationDeg: number = CAMERA.elevation,
  out = new THREE.Vector3(),
) {
  const az = THREE.MathUtils.degToRad(azimuthDeg)
  const el = THREE.MathUtils.degToRad(elevationDeg)
  return out
    .set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el))
    .multiplyScalar(CAMERA.distance)
    .add(CAMERA.target)
}

/** A camera matching the rendered one, used to lay out the city without occluding key elements. */
export function createLayoutCamera() {
  const camera = new THREE.PerspectiveCamera(CAMERA.fov, CAMERA.aspect, 1, 400)
  camera.position.copy(cameraPosition())
  camera.lookAt(CAMERA.target)
  camera.updateMatrixWorld()
  return camera
}
