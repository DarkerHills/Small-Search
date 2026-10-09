import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import type { BufferGeometry, Group, Material } from 'three'
import { ELEVATION } from './layout'
import type { CourierState } from './timeline'

export interface BadgeParts {
  geometry: { coin: BufferGeometry; border: BufferGeometry; check: BufferGeometry }
  materials: { coin: Material; border: Material; check: Material }
}

/** A teal coin with a check mark that flips in to show a courier is verified. */
export function VerificationBadge3D({
  courier,
  position,
  parts,
}: {
  courier: CourierState
  position: [number, number, number]
  parts: BadgeParts
}) {
  const ref = useRef<Group>(null)
  useFrame(() => {
    const g = ref.current
    if (!g) return
    const c = courier
    g.visible = c.badge > 0.001
    g.scale.setScalar(Math.max(c.badge, 0.001))
    g.rotation.set(-ELEVATION, c.badgeTurn, 0)
  })
  const { geometry, materials } = parts
  return (
    <group ref={ref} position={position} visible={false}>
      <mesh geometry={geometry.border} material={materials.border} />
      <mesh geometry={geometry.coin} material={materials.coin} />
      <mesh geometry={geometry.check} material={materials.check} />
    </group>
  )
}
