import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import type { BufferGeometry, Group, PlaneGeometry } from 'three'
import { COURIER_GROUND, COURIER_PARTS, WHEELS, type CourierPart } from './geometry'
import { COURIER_SCALE, COURIER_Z, type Layout } from './layout'
import { createCourierMaterials, createCourierShadowMaterial, disposeAll } from './materials'
import type { CourierState } from './timeline'
import { VerificationBadge3D, type BadgeParts } from './VerificationBadge3D'

/** Tips each courier's top towards the camera so the box lid and helmet catch the light. */
const PITCH = 0.16
/** Where the badge sits: above the courier, on the side away from the search. */
const BADGE_OFFSET = { x: 0.5, y: 0.5, z: 0.5 }

/**
 * One courier: a delivery motorcycle and rider that slides out from behind
 * the search disc, settles and floats, with its verification badge.
 */
export function CourierIcon3D({
  courier,
  spot,
  geometry,
  shadowGeometry,
  badge,
}: {
  courier: CourierState
  spot: Layout['spots'][number]
  geometry: Record<CourierPart, BufferGeometry>
  shadowGeometry: PlaneGeometry
  badge: BadgeParts
}) {
  const outer = useRef<Group>(null)
  const floating = useRef<Group>(null)
  // Each courier has its own materials so it can light up on its own.
  const materials = useMemo(createCourierMaterials, [])
  // The model is centred, so the wheels sit a little ahead of the origin.
  const shadow = useMemo(() => createCourierShadowMaterial(WHEELS.rear + 0.025, WHEELS.front + 0.025), [])
  useEffect(() => () => disposeAll(materials), [materials])
  useEffect(() => () => shadow.dispose(), [shadow])

  const side = Math.sign(spot.x) || 1
  // Side on, turned a little towards the camera, facing out from the search.
  const yaw = spot.facing === 'right' ? -spot.turn : -(Math.PI - spot.turn)

  useFrame(() => {
    const g = outer.current
    if (!g) return
    const c = courier
    g.visible = c.travel > 0.001
    if (!g.visible) return
    g.position.set(spot.x * c.travel, spot.y * c.travel, COURIER_Z)
    g.scale.setScalar(c.scale * COURIER_SCALE)
    // Lean back against the direction of travel, and settle upright.
    g.rotation.z = c.tilt * side
    if (floating.current) floating.current.position.y = c.float
    materials.accent.emissiveIntensity = 0.3 * c.lit
    materials.box.emissiveIntensity = 0.24 * c.lit
    materials.helmet.emissiveIntensity = 0.1 * c.lit
    shadow.uniforms.uOpacity.value = 1 - c.float * 5
  })

  return (
    <group ref={outer} visible={false}>
      <group rotation-x={PITCH}>
        <group rotation-y={yaw}>
          <mesh
            geometry={shadowGeometry}
            material={shadow}
            rotation-x={-Math.PI / 2}
            position-y={COURIER_GROUND + 0.004}
            renderOrder={-1}
          />
        </group>
      </group>
      <group ref={floating}>
        <group rotation-x={PITCH}>
          <group rotation-y={yaw}>
            {COURIER_PARTS.map((part) => (
              <mesh key={part} geometry={geometry[part]} material={materials[part]} />
            ))}
          </group>
        </group>
        <VerificationBadge3D
          courier={courier}
          position={[BADGE_OFFSET.x * side, BADGE_OFFSET.y, BADGE_OFFSET.z]}
          parts={badge}
        />
      </group>
    </group>
  )
}
