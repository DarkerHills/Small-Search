import { RoundedBox } from '@react-three/drei'
import { forwardRef, useEffect, useMemo } from 'react'
import * as THREE from 'three'

/*
 * Delivery vehicles with distinct silhouettes, built from rounded primitives:
 * a box van (cab + tall cargo box), a panel van (one long body), a short city
 * van, and a motorbike courier with a delivery box. Local axes: +X forward,
 * +Y up, +Z to the right.
 *
 * `materials.stripe` and `materials.headlight` are animated from the scenes:
 * the stripe lights up to highlight a vehicle, the headlights while it drives.
 */

export type VehicleKind = 'box' | 'panel' | 'city' | 'scooter'

/** Size in world units, for framing, shadows and keep-outs. */
export const VEHICLE_SIZE: Record<VehicleKind, { length: number; width: number; height: number }> = {
  box: { length: 2.5, width: 1.14, height: 1.72 },
  panel: { length: 2.55, width: 1.08, height: 1.55 },
  city: { length: 2.05, width: 1.0, height: 1.5 },
  scooter: { length: 1.95, width: 0.8, height: 2.0 },
}

export interface VehicleMaterials {
  body: THREE.MeshStandardMaterial
  cargo: THREE.MeshStandardMaterial
  chassis: THREE.MeshStandardMaterial
  glass: THREE.MeshStandardMaterial
  stripe: THREE.MeshStandardMaterial
  headlight: THREE.MeshStandardMaterial
  taillight: THREE.MeshStandardMaterial
  tyre: THREE.MeshStandardMaterial
  hub: THREE.MeshStandardMaterial
}

const BODY_COLORS: Record<VehicleKind, { body: string; cargo: string }> = {
  // Soft white cargo box on a charcoal cab: the van that wins.
  box: { body: '#2b3433', cargo: '#d9e2de' },
  panel: { body: '#4b5755', cargo: '#4b5755' },
  city: { body: '#34403e', cargo: '#34403e' },
  // Dark bike and rider with a light delivery box, so the courier reads at a glance.
  scooter: { body: '#1d2423', cargo: '#d9e2de' },
}

export function useVehicleMaterials(kind: VehicleKind): VehicleMaterials {
  const materials = useMemo<VehicleMaterials>(() => {
    const colors = BODY_COLORS[kind]
    return {
      body: new THREE.MeshStandardMaterial({ color: colors.body, roughness: 0.45, metalness: 0.25 }),
      cargo: new THREE.MeshStandardMaterial({ color: colors.cargo, roughness: 0.55, metalness: 0.1 }),
      chassis: new THREE.MeshStandardMaterial({ color: '#161b1b', roughness: 0.75, metalness: 0.2 }),
      glass: new THREE.MeshStandardMaterial({ color: '#0a100f', roughness: 0.12, metalness: 0.7 }),
      stripe: new THREE.MeshStandardMaterial({
        color: '#1f6f5d',
        roughness: 0.4,
        emissive: '#00e0b0',
        emissiveIntensity: 0.15,
      }),
      headlight: new THREE.MeshStandardMaterial({
        color: '#e9eef0',
        roughness: 0.1,
        emissive: '#fff1d6',
        emissiveIntensity: 0.4,
      }),
      taillight: new THREE.MeshStandardMaterial({
        color: '#4a0d0f',
        roughness: 0.3,
        emissive: '#ff3b30',
        emissiveIntensity: 0.6,
      }),
      tyre: new THREE.MeshStandardMaterial({ color: '#0e1212', roughness: 0.9 }),
      hub: new THREE.MeshStandardMaterial({ color: '#8e9997', roughness: 0.35, metalness: 0.8 }),
    }
  }, [kind])
  useEffect(() => () => Object.values(materials).forEach((m) => m.dispose()), [materials])
  return materials
}

const wheelGeometry = new THREE.CylinderGeometry(0.24, 0.24, 0.18, 24).rotateX(Math.PI / 2)
const hubGeometry = new THREE.CylinderGeometry(0.11, 0.11, 0.19, 16).rotateX(Math.PI / 2)

function Wheels({ x, track, m }: { x: [number, number]; track: number; m: VehicleMaterials }) {
  return (
    <>
      {x.map((wx) =>
        [-track, track].map((wz) => (
          <group key={`${wx},${wz}`} position={[wx, 0.24, wz]}>
            <mesh geometry={wheelGeometry} material={m.tyre} />
            <mesh geometry={hubGeometry} material={m.hub} />
          </group>
        )),
      )}
    </>
  )
}

/** Head- and taillights for a vehicle whose nose is at `front` and tail at `back`. */
function Lights({ front, back, y, spread, m }: { front: number; back: number; y: number; spread: number; m: VehicleMaterials }) {
  return (
    <>
      {[-spread, spread].map((z) => (
        <mesh key={`h${z}`} position={[front, y, z]} material={m.headlight}>
          <boxGeometry args={[0.03, 0.11, 0.2]} />
        </mesh>
      ))}
      {[-spread - 0.04, spread + 0.04].map((z) => (
        <mesh key={`t${z}`} position={[back, y + 0.06, z]} material={m.taillight}>
          <boxGeometry args={[0.03, 0.16, 0.1]} />
        </mesh>
      ))}
    </>
  )
}

/** A dark glass pane on each side of the cab. */
function SideWindows({ x, y, z, w, h, m }: { x: number; y: number; z: number; w: number; h: number; m: VehicleMaterials }) {
  return (
    <>
      {[-z, z].map((wz) => (
        <mesh key={wz} position={[x, y, wz]} material={m.glass}>
          <boxGeometry args={[w, h, 0.012]} />
        </mesh>
      ))}
    </>
  )
}

function BoxVan({ m }: { m: VehicleMaterials }) {
  return (
    <>
      <RoundedBox args={[2.5, 0.32, 1.06]} radius={0.08} smoothness={2} position={[0, 0.4, 0]} material={m.chassis} />
      {/* Cargo box */}
      <RoundedBox args={[1.62, 1.2, 1.14]} radius={0.06} smoothness={2} position={[-0.43, 1.1, 0]} material={m.cargo} />
      {[-0.576, 0.576].map((z) => (
        <mesh key={z} position={[-0.43, 0.92, z]} material={m.stripe}>
          <boxGeometry args={[1.5, 0.1, 0.012]} />
        </mesh>
      ))}
      {/* Cab */}
      <RoundedBox args={[0.86, 0.84, 1.06]} radius={0.13} smoothness={3} position={[0.8, 0.96, 0]} material={m.body} />
      <mesh position={[1.2, 1.1, 0]} rotation={[0, 0, -0.32]} material={m.glass}>
        <boxGeometry args={[0.04, 0.4, 0.88]} />
      </mesh>
      <SideWindows x={0.88} y={1.12} z={0.534} w={0.46} h={0.28} m={m} />
      <Lights front={1.235} back={-1.255} y={0.62} spread={0.36} m={m} />
      <Wheels x={[0.78, -0.8]} track={0.5} m={m} />
    </>
  )
}

function PanelVan({ m }: { m: VehicleMaterials }) {
  return (
    <>
      <RoundedBox args={[2.55, 0.3, 1.04]} radius={0.08} smoothness={2} position={[0, 0.39, 0]} material={m.chassis} />
      <RoundedBox args={[2.0, 1.08, 1.08]} radius={0.16} smoothness={3} position={[-0.25, 1.0, 0]} material={m.body} />
      {/* Bonnet */}
      <RoundedBox args={[0.7, 0.46, 1.04]} radius={0.14} smoothness={3} position={[0.9, 0.66, 0]} material={m.body} />
      <mesh position={[0.82, 1.12, 0]} rotation={[0, 0, -0.62]} material={m.glass}>
        <boxGeometry args={[0.04, 0.5, 0.9]} />
      </mesh>
      <SideWindows x={0.5} y={1.18} z={0.544} w={0.38} h={0.3} m={m} />
      {[-0.546, 0.546].map((z) => (
        <mesh key={z} position={[-0.42, 0.7, z]} material={m.stripe}>
          <boxGeometry args={[1.5, 0.07, 0.012]} />
        </mesh>
      ))}
      <Lights front={1.255} back={-1.26} y={0.66} spread={0.34} m={m} />
      <Wheels x={[0.8, -0.82]} track={0.48} m={m} />
    </>
  )
}

function CityVan({ m }: { m: VehicleMaterials }) {
  return (
    <>
      <RoundedBox args={[2.05, 0.3, 0.98]} radius={0.08} smoothness={2} position={[0, 0.39, 0]} material={m.chassis} />
      <RoundedBox args={[1.6, 1.02, 1.0]} radius={0.22} smoothness={3} position={[-0.18, 0.98, 0]} material={m.body} />
      <RoundedBox args={[0.5, 0.42, 0.96]} radius={0.14} smoothness={3} position={[0.76, 0.64, 0]} material={m.body} />
      <mesh position={[0.66, 1.1, 0]} rotation={[0, 0, -0.55]} material={m.glass}>
        <boxGeometry args={[0.04, 0.46, 0.84]} />
      </mesh>
      <SideWindows x={0.3} y={1.16} z={0.504} w={0.42} h={0.28} m={m} />
      {/* Roof rack in the brand colour */}
      <mesh position={[-0.2, 1.51, 0]} material={m.stripe}>
        <boxGeometry args={[1.1, 0.04, 0.8]} />
      </mesh>
      <Lights front={1.015} back={-1.0} y={0.64} spread={0.32} m={m} />
      <Wheels x={[0.64, -0.62]} track={0.46} m={m} />
    </>
  )
}

const scooterWheel = new THREE.CylinderGeometry(0.21, 0.21, 0.12, 24).rotateX(Math.PI / 2)

/** Drawn a little larger than life so the courier reads next to the vans. */
function Scooter({ m }: { m: VehicleMaterials }) {
  return (
    <group scale={1.3}>
      {[0.5, -0.5].map((x) => (
        <group key={x} position={[x, 0.21, 0]}>
          <mesh geometry={scooterWheel} material={m.tyre} />
          <mesh geometry={hubGeometry} material={m.hub} scale={[0.8, 0.7, 0.8]} />
        </group>
      ))}
      {/* Frame, seat and front fairing */}
      <RoundedBox args={[1.0, 0.22, 0.3]} radius={0.08} smoothness={2} position={[0, 0.42, 0]} material={m.body} />
      <RoundedBox args={[0.3, 0.55, 0.32]} radius={0.1} smoothness={2} position={[0.52, 0.62, 0]} rotation={[0, 0, -0.35]} material={m.body} />
      <mesh position={[0.62, 0.95, 0]} material={m.chassis}>
        <boxGeometry args={[0.05, 0.05, 0.6]} />
      </mesh>
      <mesh position={[0.72, 0.68, 0]} material={m.headlight}>
        <boxGeometry args={[0.04, 0.1, 0.14]} />
      </mesh>
      {/* Delivery box with the brand stripe */}
      <RoundedBox args={[0.5, 0.46, 0.5]} radius={0.05} smoothness={2} position={[-0.48, 0.82, 0]} material={m.cargo} />
      <mesh position={[-0.48, 0.82, 0.252]} material={m.stripe}>
        <boxGeometry args={[0.42, 0.07, 0.01]} />
      </mesh>
      <mesh position={[-0.735, 0.62, 0]} material={m.taillight}>
        <boxGeometry args={[0.02, 0.06, 0.16]} />
      </mesh>
      {/* Rider: a simple silhouette, torso leaning into the bars, helmet */}
      <RoundedBox args={[0.3, 0.5, 0.34]} radius={0.12} smoothness={3} position={[0.02, 0.86, 0]} rotation={[0, 0, -0.25]} material={m.chassis} />
      <mesh position={[0.12, 1.22, 0]} material={m.glass}>
        <sphereGeometry args={[0.15, 20, 14]} />
      </mesh>
    </group>
  )
}

export const Vehicle = forwardRef<THREE.Group, { kind: VehicleKind; materials: VehicleMaterials }>(function Vehicle(
  { kind, materials },
  ref,
) {
  return (
    <group ref={ref}>
      {kind === 'box' ? (
        <BoxVan m={materials} />
      ) : kind === 'panel' ? (
        <PanelVan m={materials} />
      ) : kind === 'city' ? (
        <CityVan m={materials} />
      ) : (
        <Scooter m={materials} />
      )}
    </group>
  )
})
