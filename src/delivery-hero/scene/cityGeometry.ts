import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { CAMERA } from '../config/camera'
import type { Building } from '../config/cityLayout'
import { createRandom } from '../lib/math'

/** Accumulates line segments with a per-vertex alpha. */
class LineBuilder {
  positions: number[] = []
  alphas: number[] = []

  segment(ax: number, ay: number, az: number, bx: number, by: number, bz: number, alpha = 1) {
    this.positions.push(ax, ay, az, bx, by, bz)
    this.alphas.push(alpha, alpha)
  }

  /** Axis-aligned rectangle on a horizontal plane. */
  rect(x: number, y: number, z: number, hx: number, hz: number, alpha = 1) {
    const x0 = x - hx,
      x1 = x + hx,
      z0 = z - hz,
      z1 = z + hz
    this.segment(x0, y, z0, x1, y, z0, alpha)
    this.segment(x1, y, z0, x1, y, z1, alpha)
    this.segment(x1, y, z1, x0, y, z1, alpha)
    this.segment(x0, y, z1, x0, y, z0, alpha)
  }

  /** The twelve edges of an axis-aligned box standing on y0. */
  box(x: number, y0: number, z: number, hx: number, hz: number, h: number, alpha = 1) {
    this.rect(x, y0, z, hx, hz, alpha)
    this.rect(x, y0 + h, z, hx, hz, alpha)
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        this.segment(x + sx * hx, y0, z + sz * hz, x + sx * hx, y0 + h, z + sz * hz, alpha)
      }
  }

  circle(x: number, y: number, z: number, r: number, alpha = 1, segments = 48) {
    for (let i = 0; i < segments; i++) {
      const a0 = (i / segments) * Math.PI * 2
      const a1 = ((i + 1) / segments) * Math.PI * 2
      this.segment(x + Math.cos(a0) * r, y, z + Math.sin(a0) * r, x + Math.cos(a1) * r, y, z + Math.sin(a1) * r, alpha)
    }
  }

  build() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3))
    g.setAttribute('aAlpha', new THREE.Float32BufferAttribute(this.alphas, 1))
    return g
  }
}

function boxFill(x: number, y0: number, z: number, hx: number, hz: number, h: number) {
  const g = new THREE.BoxGeometry(hx * 2, h, hz * 2)
  g.translate(x, y0 + h / 2, z)
  return g
}

/**
 * Turns the building list into one merged fill mesh and one line-segment
 * geometry: two draw calls for the whole city.
 */
export function buildCityGeometry(buildings: Building[]) {
  const fills: THREE.BufferGeometry[] = []
  const lines = new LineBuilder()
  const rand = createRandom(99)
  // Outward nudge for facade lines so they sit just proud of the faces.
  const e = 0.004

  // Cylinder silhouettes for both ends of the camera's view range; at other
  // angles the extra pair reads as facade mullions.
  const sides = [CAMERA.wide.azimuth, CAMERA.tall.azimuth].map((deg) => {
    const az = THREE.MathUtils.degToRad(deg)
    return [Math.cos(az), -Math.sin(az)] as const
  })

  for (const b of buildings) {
    const { x, z, hx, hz, height: h } = b
    switch (b.kind) {
      case 'round': {
        const r = Math.min(hx, hz)
        const g = new THREE.CylinderGeometry(r, r, h, 48, 1)
        g.translate(x, h / 2, z)
        fills.push(g)
        lines.circle(x, 0, z, r)
        lines.circle(x, h, z, r)
        lines.circle(x, h, z, r * 0.72, 0.6)
        for (let y = 0.36; y < h - 0.15; y += 0.36) lines.circle(x, y, z, r + e, 0.4)
        for (const [sideX, sideZ] of sides) {
          for (const s of [-1, 1]) {
            const px = x + sideX * r * s
            const pz = z + sideZ * r * s
            lines.segment(px, 0, pz, px, h, pz)
          }
        }
        break
      }
      case 'stepped': {
        const lower = h * 0.58
        const ihx = hx * (0.55 + rand() * 0.2)
        const ihz = hz * (0.55 + rand() * 0.2)
        fills.push(boxFill(x, 0, z, hx, hz, lower), boxFill(x, lower, z, ihx, ihz, h - lower))
        lines.box(x, 0, z, hx, hz, lower)
        lines.box(x, lower, z, ihx, ihz, h - lower)
        break
      }
      case 'tower': {
        fills.push(boxFill(x, 0, z, hx, hz, h))
        lines.box(x, 0, z, hx, hz, h)
        // Floor plates, very faint, like the banded tower in the reference.
        for (let y = 0.42; y < h - 0.2; y += 0.3) lines.rect(x, y, z, hx + e, hz + e, 0.32)
        lines.rect(x, h, z, hx - 0.14, hz - 0.14, 0.7)
        break
      }
      case 'roof': {
        fills.push(boxFill(x, 0, z, hx, hz, h))
        lines.box(x, 0, z, hx, hz, h)
        lines.rect(x, h + 0.002, z, hx - 0.12, hz - 0.12, 0.6)
        if (hx > 0.55 && hz > 0.55 && rand() < 0.7) {
          // Rooftop plant room.
          const ux = x + (rand() - 0.5) * hx * 0.6
          const uz = z + (rand() - 0.5) * hz * 0.6
          const uhx = hx * (0.18 + rand() * 0.12)
          const uhz = hz * (0.18 + rand() * 0.12)
          const uh = 0.14 + rand() * 0.18
          fills.push(boxFill(ux, h, uz, uhx, uhz, uh))
          lines.box(ux, h, uz, uhx, uhz, uh, 0.8)
        }
        break
      }
      default: {
        fills.push(boxFill(x, 0, z, hx, hz, h))
        lines.box(x, 0, z, hx, hz, h)
      }
    }
  }

  // Every source geometry is indexed with position/normal/uv, so they merge cleanly.
  const fill = mergeGeometries(fills, false)
  fills.forEach((g) => g.dispose())
  return { fill, lines: lines.build() }
}
