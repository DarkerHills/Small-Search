import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { MeshBasicMaterial, PlaneGeometry, RingGeometry, type Group } from 'three'
import { buildGlass, coinGeometry, LENS_OFFSET, type Detail } from './geometry'
import { DISC_RADIUS, ELEVATION, SEARCH_SCALE } from './layout'
import {
  createGlassShadowMaterial,
  createHaloMaterial,
  createLensMaterial,
  createPulseMaterial,
  createSearchMaterials,
  disposeAll,
} from './materials'
import type { DiscoveryState } from './timeline'

const DISC_THICKNESS = 0.14
const FACE_Z = DISC_THICKNESS / 2
/** The glass floats this far in front of the disc's face. */
const GLASS_Z = 0.26
/** Light from the upper left drops the glass's shadow down and to the right. */
const SHADOW_SHIFT: [number, number] = [0.07, -0.09]
const HALO_EXTENT = 2.4
const PULSE_EXTENT = 1.8

/**
 * The search icon: a dark disc with a thin border and a gentle teal halo, and
 * a magnifying glass floating in front of it.
 */
export function SearchIcon3D({ state, detail }: { state: DiscoveryState; detail: Detail }) {
  const glass = useRef<Group>(null)

  const geometry = useMemo(
    () => ({
      disc: coinGeometry(DISC_RADIUS, DISC_THICKNESS, 0.05, detail),
      border: new RingGeometry(DISC_RADIUS - 0.072, DISC_RADIUS - 0.058, detail === 'high' ? 160 : 96),
      halo: new PlaneGeometry(HALO_EXTENT * 2, HALO_EXTENT * 2),
      pulse: new PlaneGeometry(PULSE_EXTENT * 2, PULSE_EXTENT * 2),
      shadow: new PlaneGeometry(DISC_RADIUS * 2, DISC_RADIUS * 2),
      ...buildGlass(detail),
    }),
    [detail],
  )
  const materials = useMemo(
    () => ({
      ...createSearchMaterials(),
      border: new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.08, depthWrite: false }),
      lens: createLensMaterial(),
      halo: createHaloMaterial(HALO_EXTENT),
      pulse: createPulseMaterial(PULSE_EXTENT),
      shadow: createGlassShadowMaterial(DISC_RADIUS),
    }),
    [],
  )
  useEffect(() => () => Object.values(geometry).forEach((g) => g.dispose()), [geometry])
  useEffect(() => () => disposeAll(materials), [materials])

  useFrame(() => {
    const s = state
    const g = glass.current
    if (g) {
      g.scale.setScalar(s.glassScale)
      g.rotation.set(0.1, -0.2 + s.glassSway, 0)
    }
    materials.halo.uniforms.uIntensity.value = 0.14 * s.discGlow + 0.12 * s.glow
    materials.border.opacity = 0.06 + 0.08 * s.discGlow + 0.06 * s.glow
    materials.pulse.uniforms.uRadius.value = s.pulseRadius
    materials.pulse.uniforms.uOpacity.value = s.pulseOpacity
    materials.lens.uniforms.uSweep.value = s.sweep
    materials.lens.uniforms.uSweepAmount.value = s.sweepAmount
    materials.lens.uniforms.uGlow.value = s.glow
    materials.rim.emissiveIntensity = 0.05 + 0.2 * s.glow
    const shadow = materials.shadow.uniforms
    shadow.uScale.value = s.glassScale
    shadow.uCentre.value.set(
      LENS_OFFSET[0] * s.glassScale + SHADOW_SHIFT[0],
      LENS_OFFSET[1] * s.glassScale + SHADOW_SHIFT[1],
    )
  })

  return (
    // Turned to face the camera, so the disc reads as a true circle.
    <group rotation-x={-ELEVATION} scale={SEARCH_SCALE}>
      <mesh geometry={geometry.halo} material={materials.halo} position-z={-0.35} renderOrder={-1} />
      <mesh geometry={geometry.pulse} material={materials.pulse} position-z={0} renderOrder={1} />
      <mesh geometry={geometry.disc} material={materials.disc} />
      <mesh geometry={geometry.border} material={materials.border} position-z={FACE_Z + 0.001} renderOrder={1} />
      <mesh geometry={geometry.shadow} material={materials.shadow} position-z={FACE_Z + 0.002} renderOrder={2} />
      <group ref={glass} position-z={GLASS_Z}>
        <group position={[LENS_OFFSET[0], LENS_OFFSET[1], 0]}>
          <mesh geometry={geometry.rim} material={materials.rim} />
          <mesh geometry={geometry.collar} material={materials.collar} />
          <mesh geometry={geometry.grip} material={materials.grip} />
          <mesh geometry={geometry.lens} material={materials.lens} renderOrder={3} />
        </group>
      </group>
    </group>
  )
}
