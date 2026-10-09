import { RoundedBox } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { forwardRef, memo, useEffect, useMemo, useRef, type RefObject } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { PARKED_STEER, TURN_END_TIME, bikePoseAt, createBikePose } from '../config/ride'
import { CYCLE } from '../config/timeline'
import { envelope } from '../lib/math'
import { useTimeline } from '../lib/timelineContext'
import { createBrandTexture, createMarkTexture } from './brandTexture'

/*
 * A commuter delivery motorcycle built from primitives, modelled in metres
 * with real proportions (≈1.30 m wheelbase, 0.62 m wheels, 24° rake).
 *
 * Local axes: +X forward, +Y up, +Z to the rider's right. Parked, the bike
 * leans left onto its side stand with the bars turned left; while riding,
 * the pose comes from `bikePoseAt` (see config/ride.ts).
 *
 * Parts that move on their own (steering, wheels, side stand) are separate
 * merge roots, so they can still turn after the static parts are merged.
 */

type V3 = [number, number, number]

const RAKE = THREE.MathUtils.degToRad(24)
/** How far the side stand swings back and up when tucked away (radians). */
const STAND_TUCK = 1.5
const REAR_AXLE: V3 = [-0.64, 0.31, 0]
const HEAD: V3 = [0.365, 0.9, 0]
/** Front axle in the steering frame (Y along the steering axis). */
const FORK_AXLE: V3 = [0.03, -0.66, 0]

function useMaterials() {
  return useMemo(() => {
    const paint = new THREE.MeshPhysicalMaterial({
      color: '#15181c',
      metalness: 0.35,
      roughness: 0.32,
      clearcoat: 1,
      clearcoatRoughness: 0.12,
    })
    const paintGrey = new THREE.MeshPhysicalMaterial({
      color: '#2a2f35',
      metalness: 0.3,
      roughness: 0.4,
      clearcoat: 0.6,
      clearcoatRoughness: 0.2,
    })
    const matte = new THREE.MeshStandardMaterial({ color: '#111315', roughness: 0.72, metalness: 0.2 })
    const rubber = new THREE.MeshStandardMaterial({ color: '#141516', roughness: 0.92, metalness: 0 })
    const metalDark = new THREE.MeshStandardMaterial({ color: '#3c4148', roughness: 0.42, metalness: 0.75 })
    const aluminium = new THREE.MeshStandardMaterial({ color: '#b4bac2', roughness: 0.3, metalness: 0.95 })
    const chrome = new THREE.MeshStandardMaterial({ color: '#e4e8ec', roughness: 0.12, metalness: 1 })
    const teal = new THREE.MeshPhysicalMaterial({
      color: '#37A386',
      roughness: 0.32,
      metalness: 0.2,
      clearcoat: 0.8,
      emissive: '#45CCA7',
      emissiveIntensity: 0.12,
    })
    const seat = new THREE.MeshPhysicalMaterial({
      color: '#121314',
      roughness: 0.68,
      sheen: 0.4,
      sheenRoughness: 0.6,
      sheenColor: new THREE.Color('#3a3f44'),
    })
    const boxShell = new THREE.MeshPhysicalMaterial({
      color: '#1a1d21',
      roughness: 0.45,
      metalness: 0.1,
      clearcoat: 0.5,
      clearcoatRoughness: 0.3,
    })
    const reflector = new THREE.MeshStandardMaterial({ color: '#c3c8cd', roughness: 0.25, metalness: 0.6 })
    const plate = new THREE.MeshStandardMaterial({ color: '#8d949b', roughness: 0.55, metalness: 0.2 })
    const headlight = new THREE.MeshStandardMaterial({
      color: '#dfe6ea',
      roughness: 0.1,
      metalness: 0.2,
      emissive: '#fff6e0',
      emissiveIntensity: 0.05,
    })
    const taillight = new THREE.MeshStandardMaterial({
      color: '#5a0f12',
      roughness: 0.25,
      emissive: '#ff2a2a',
      emissiveIntensity: 0.15,
    })
    const indicator = () =>
      new THREE.MeshStandardMaterial({
        color: '#6b4416',
        roughness: 0.3,
        emissive: '#ff9a1f',
        emissiveIntensity: 0,
      })
    const indicatorLeft = indicator()
    const indicatorRight = indicator()
    const gauge = new THREE.MeshStandardMaterial({
      color: '#0b0d0e',
      roughness: 0.2,
      emissive: '#45CCA7',
      emissiveIntensity: 0,
    })
    return {
      paint,
      paintGrey,
      matte,
      rubber,
      metalDark,
      aluminium,
      chrome,
      teal,
      seat,
      boxShell,
      reflector,
      plate,
      headlight,
      taillight,
      indicatorLeft,
      indicatorRight,
      gauge,
    }
  }, [])
}

type Materials = ReturnType<typeof useMaterials>

/* ------------------------------------------------------------------------ */
/* Geometry helpers                                                          */
/* ------------------------------------------------------------------------ */

function useTube(points: V3[], radius: number, segments = 48, radial = 12) {
  // Points are literals, so key the memo on their values rather than identity.
  const key = points.flat().join()
  const geometry = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3(
      points.map((p) => new THREE.Vector3(...p)),
      false,
      'centripetal',
    )
    return new THREE.TubeGeometry(curve, segments, radius, radial, false)
  }, [key, radius, segments, radial]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => geometry.dispose(), [geometry])
  return geometry
}

function Tube({
  points,
  radius,
  material,
  segments,
  radial,
}: {
  points: V3[]
  radius: number
  material: THREE.Material
  segments?: number
  radial?: number
}) {
  const geometry = useTube(points, radius, segments, radial)
  return <mesh geometry={geometry} material={material} />
}

/** A cylinder spanning two points. */
function Rod({
  from,
  to,
  radius,
  material,
  radiusTop,
}: {
  from: V3
  to: V3
  radius: number
  radiusTop?: number
  material: THREE.Material
}) {
  const { position, quaternion, length } = useMemo(() => {
    const a = new THREE.Vector3(...from)
    const b = new THREE.Vector3(...to)
    const dir = b.clone().sub(a)
    const length = dir.length()
    const quaternion = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize())
    return { position: a.add(b).multiplyScalar(0.5), quaternion, length }
  }, [from.join(), to.join()]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <mesh position={position} quaternion={quaternion} material={material}>
      <cylinderGeometry args={[radiusTop ?? radius, radius, length, 16]} />
    </mesh>
  )
}

/** Coil spring along +Y, length `length`. */
function Spring({
  length,
  radius,
  wire,
  turns,
  material,
}: {
  length: number
  radius: number
  wire: number
  turns: number
  material: THREE.Material
}) {
  const geometry = useMemo(() => {
    const pts: THREE.Vector3[] = []
    const steps = turns * 24
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const a = t * turns * Math.PI * 2
      pts.push(new THREE.Vector3(Math.cos(a) * radius, t * length, Math.sin(a) * radius))
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), steps, wire, 6, false)
  }, [length, radius, wire, turns])
  return <mesh geometry={geometry} material={material} />
}

/** Teardrop tank: a unit sphere tapered at the rear, flattened on top, with knee recesses. */
const TANK_SCALE = new THREE.Vector3(0.28, 0.13, 0.16)
function tankShape(v: THREE.Vector3) {
  const rear = Math.max(0, -v.x)
  v.z *= 1 - 0.3 * rear
  v.y *= 1 - 0.22 * rear
  if (v.y > 0) v.y *= 0.84
  v.z *= 1 - 0.1 * Math.exp(-((v.x + 0.3) ** 2) / 0.06) * (1 - Math.abs(v.y))
  return v.multiply(TANK_SCALE)
}

function useTankGeometry() {
  return useMemo(() => {
    const g = new THREE.SphereGeometry(1, 64, 40)
    const pos = g.attributes.position
    const v = new THREE.Vector3()
    for (let i = 0; i < pos.count; i++) {
      tankShape(v.fromBufferAttribute(pos, i))
      pos.setXYZ(i, v.x, v.y, v.z)
    }
    g.computeVertexNormals()
    return g
  }, [])
}

/* ------------------------------------------------------------------------ */
/* Parts                                                                     */
/* ------------------------------------------------------------------------ */

function Wheel({ m, front }: { m: Materials; front?: boolean }) {
  const spokes = useMemo(() => Array.from({ length: 5 }, (_, i) => (i / 5) * Math.PI * 2 + 0.3), [])
  return (
    <group>
      {/* Tyre */}
      <mesh material={m.rubber}>
        <torusGeometry args={[0.252, 0.058, 24, 72]} />
      </mesh>
      {/* Rim band + polished lips */}
      <mesh material={m.metalDark} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.2, 0.2, 0.07, 64, 1, true]} />
      </mesh>
      {[-0.036, 0.036].map((z) => (
        <mesh key={z} material={m.aluminium} position={[0, 0, z]}>
          <torusGeometry args={[0.203, 0.0075, 10, 64]} />
        </mesh>
      ))}
      {/* Teal pinstripe on the rim */}
      {[-0.03, 0.03].map((z) => (
        <mesh key={`p${z}`} material={m.teal} position={[0, 0, z]}>
          <torusGeometry args={[0.188, 0.0035, 6, 64]} />
        </mesh>
      ))}
      {/* Cast twin spokes */}
      {spokes.map((a) => (
        <group key={a} rotation={[0, 0, a]}>
          {[-0.06, 0.06].map((da) => (
            <mesh key={da} material={m.metalDark} position={[0.125, 0, 0]} rotation={[0, 0, da]}>
              <boxGeometry args={[0.15, 0.016, 0.022]} />
            </mesh>
          ))}
        </group>
      ))}
      {/* Hub */}
      <mesh material={m.aluminium} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.052, 0.052, 0.13, 24]} />
      </mesh>
      {front ? (
        <>
          {/* Brake disc on the left (its caliper sits on the fork) */}
          <mesh material={m.chrome} position={[0, 0, -0.058]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.122, 0.122, 0.005, 48]} />
          </mesh>
          <mesh material={m.metalDark} position={[0, 0, -0.06]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.065, 0.065, 0.008, 24]} />
          </mesh>
        </>
      ) : (
        <>
          {/* Drum brake plate and sprocket on the left */}
          <mesh material={m.aluminium} position={[0, 0, -0.07]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.085, 0.085, 0.03, 32]} />
          </mesh>
          <mesh material={m.metalDark} position={[0, 0, 0.07]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.1, 0.1, 0.008, 32]} />
          </mesh>
        </>
      )}
    </group>
  )
}

/** Open band used for mudguards, following a wheel between two angles. */
function Fender({
  radius,
  width,
  from,
  to,
  material,
}: {
  radius: number
  width: number
  from: number
  to: number
  material: THREE.Material
}) {
  // CylinderGeometry measures theta from +Z towards +X; rotated about X it wraps the wheel.
  return (
    <mesh material={material} rotation={[Math.PI / 2, 0, 0]}>
      <cylinderGeometry args={[radius, radius, width, 48, 1, true, from, to - from]} />
    </mesh>
  )
}

function FrontEnd({
  m,
  steerRef,
  spinRef,
}: {
  m: Materials
  steerRef: RefObject<THREE.Group | null>
  spinRef: RefObject<THREE.Group | null>
}) {
  const barPoints: V3[] = [
    [-0.06, 0.13, -0.36],
    [-0.01, 0.15, -0.24],
    [0.02, 0.15, 0],
    [-0.01, 0.15, 0.24],
    [-0.06, 0.13, 0.36],
  ]
  return (
    <group position={HEAD} rotation={[0, 0, RAKE]}>
      {/* Turns around the steering axis */}
      <group ref={steerRef} rotation={[0, PARKED_STEER, 0]} userData={{ mergeRoot: true }}>
        {/* Head tube */}
        <mesh material={m.paint} position={[0, -0.04, 0]}>
          <cylinderGeometry args={[0.036, 0.036, 0.2, 20]} />
        </mesh>
        {/* Fork legs: dark sliders, chrome stanchions */}
        {[-0.085, 0.085].map((z) => (
          <group key={z}>
            <Rod
              from={[FORK_AXLE[0], FORK_AXLE[1] + 0.02, z]}
              to={[FORK_AXLE[0], -0.3, z]}
              radius={0.027}
              material={m.metalDark}
            />
            <Rod from={[FORK_AXLE[0], -0.3, z]} to={[FORK_AXLE[0], 0.07, z]} radius={0.019} material={m.chrome} />
          </group>
        ))}
        {/* Triple clamps */}
        <RoundedBox
          args={[0.09, 0.035, 0.25]}
          radius={0.012}
          smoothness={3}
          material={m.metalDark}
          position={[0.015, -0.03, 0]}
        />
        <RoundedBox
          args={[0.1, 0.028, 0.23]}
          radius={0.01}
          smoothness={3}
          material={m.aluminium}
          position={[0.02, 0.075, 0]}
        />

        {/* Front wheel (spins), fender and teal brake caliper (fixed to the fork) */}
        <group position={FORK_AXLE} rotation={[0, 0, -RAKE]}>
          <group ref={spinRef} userData={{ mergeRoot: true }}>
            <Wheel m={m} front />
          </group>
          <Fender radius={0.33} width={0.12} from={Math.PI - 0.85} to={Math.PI + 0.75} material={m.paint} />
          <RoundedBox
            args={[0.1, 0.055, 0.04]}
            radius={0.015}
            smoothness={3}
            material={m.teal}
            position={[-0.075, 0.075, -0.07]}
            rotation={[0, 0, 0.7]}
          />
        </group>

        {/* Headlight: shell, chrome bezel, lens */}
        <group position={[0.11, 0.1, 0]} rotation={[0, 0, -RAKE]}>
          <mesh material={m.paint} scale={[0.85, 1, 1]}>
            <sphereGeometry args={[0.088, 40, 24]} />
          </mesh>
          <mesh material={m.chrome} position={[0.056, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
            <torusGeometry args={[0.072, 0.0075, 12, 48]} />
          </mesh>
          <mesh material={m.headlight} position={[0.057, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
            <cylinderGeometry args={[0.068, 0.068, 0.01, 40]} />
          </mesh>
          {/* Indicators */}
          {[-0.15, 0.15].map((z) => (
            <group key={z}>
              <Rod
                from={[-0.02, -0.04, Math.sign(z) * 0.09]}
                to={[-0.02, -0.04, z]}
                radius={0.007}
                material={m.matte}
              />
              <mesh
                material={z < 0 ? m.indicatorLeft : m.indicatorRight}
                position={[0.0, -0.04, z]}
                rotation={[0, 0, Math.PI / 2]}
              >
                <capsuleGeometry args={[0.02, 0.035, 6, 12]} />
              </mesh>
            </group>
          ))}
        </group>

        {/* Gauge */}
        <group position={[-0.01, 0.2, 0]} rotation={[0, 0, 0.75 - RAKE]}>
          <mesh material={m.matte}>
            <cylinderGeometry args={[0.062, 0.058, 0.045, 32]} />
          </mesh>
          <mesh material={m.gauge} position={[0, 0.024, 0]}>
            <cylinderGeometry args={[0.052, 0.052, 0.004, 32]} />
          </mesh>
        </group>

        {/* Handlebar, grips, levers, mirrors */}
        <group position={[0, 0.02, 0]} rotation={[0, 0, -RAKE * 0.6]}>
          <Tube points={barPoints} radius={0.012} material={m.chrome} segments={40} radial={10} />
          {[-1, 1].map((s) => (
            <group key={s}>
              <Rod from={[-0.055, 0.132, s * 0.27]} to={[-0.075, 0.125, s * 0.4]} radius={0.019} material={m.rubber} />
              <Rod from={[0.02, 0.15, s * 0.2]} to={[0.05, 0.13, s * 0.34]} radius={0.006} material={m.aluminium} />
              <Rod from={[-0.005, 0.155, s * 0.2]} to={[-0.06, 0.42, s * 0.27]} radius={0.0065} material={m.chrome} />
              <mesh material={m.paint} position={[-0.065, 0.45, s * 0.28]} scale={[0.025, 0.045, 0.07]}>
                <sphereGeometry args={[1, 24, 16]} />
              </mesh>
            </group>
          ))}
          <RoundedBox args={[0.04, 0.035, 0.05]} radius={0.008} material={m.matte} position={[0.0, 0.17, 0.2]} />
        </group>
      </group>
    </group>
  )
}

function Frame({ m }: { m: Materials }) {
  return (
    <group>
      {/* Backbone + down tube */}
      <Tube
        points={[
          [0.36, 0.86, 0],
          [0.18, 0.74, 0],
          [-0.02, 0.66, 0],
          [-0.1, 0.52, 0],
          [-0.08, 0.4, 0],
        ]}
        radius={0.026}
        material={m.matte}
      />
      <Tube
        points={[
          [0.38, 0.84, 0],
          [0.4, 0.66, 0],
          [0.33, 0.48, 0],
          [0.24, 0.36, 0],
        ]}
        radius={0.024}
        material={m.matte}
      />
      {/* Subframe rails */}
      {[-0.1, 0.1].map((z) => (
        <Tube
          key={z}
          points={[
            [-0.06, 0.64, z],
            [-0.38, 0.76, z],
            [-0.78, 0.86, z * 0.85],
          ]}
          radius={0.015}
          material={m.matte}
        />
      ))}
      {/* Swing arm */}
      {[-0.1, 0.1].map((z) => (
        <Rod
          key={z}
          from={[-0.08, 0.39, z]}
          to={[REAR_AXLE[0], REAR_AXLE[1], z]}
          radius={0.022}
          radiusTop={0.018}
          material={m.matte}
        />
      ))}
      {/* Chain guard (left) */}
      <group position={[-0.36, 0.38, -0.125]} rotation={[0, 0, 0.13]}>
        <RoundedBox args={[0.6, 0.07, 0.02]} radius={0.009} smoothness={3} material={m.paint} />
      </group>
      {/* Rear shocks: chrome damper, teal spring */}
      {[-0.118, 0.118].map((z) => (
        <group key={z} position={[-0.585, 0.35, z]} rotation={[0, 0, -0.17]}>
          <Rod from={[0, 0, 0]} to={[0, 0.46, 0]} radius={0.013} material={m.chrome} />
          <mesh material={m.matte} position={[0, 0.43, 0]}>
            <cylinderGeometry args={[0.028, 0.028, 0.07, 16]} />
          </mesh>
          <group position={[0, 0.06, 0]}>
            <Spring length={0.32} radius={0.028} wire={0.0055} turns={8} material={m.teal} />
          </group>
          <mesh material={m.metalDark} position={[0, 0.03, 0]}>
            <cylinderGeometry args={[0.024, 0.024, 0.05, 16]} />
          </mesh>
        </group>
      ))}
      {/* Foot pegs + gear lever */}
      {[-1, 1].map((s) => (
        <Rod key={s} from={[-0.04, 0.3, s * 0.12]} to={[-0.04, 0.3, s * 0.25]} radius={0.017} material={m.rubber} />
      ))}
      <Rod from={[0.02, 0.32, -0.15]} to={[0.17, 0.28, -0.16]} radius={0.008} material={m.chrome} />
    </group>
  )
}

/** Side stand on the left, pivoting at the frame; tucks back and up while riding. */
function SideStand({ m, standRef }: { m: Materials; standRef: RefObject<THREE.Group | null> }) {
  return (
    <group ref={standRef} position={[-0.05, 0.3, -0.1]} userData={{ mergeRoot: true }}>
      <Rod from={[0, 0, 0]} to={[-0.25, -0.264, -0.17]} radius={0.014} material={m.matte} />
      <RoundedBox args={[0.07, 0.012, 0.045]} radius={0.004} material={m.matte} position={[-0.25, -0.268, -0.17]} />
    </group>
  )
}

function Engine({ m }: { m: Materials }) {
  return (
    <group>
      <RoundedBox
        args={[0.38, 0.25, 0.2]}
        radius={0.05}
        smoothness={4}
        material={m.metalDark}
        position={[0.02, 0.37, 0]}
      />
      {/* Polished side covers */}
      <mesh material={m.aluminium} position={[-0.02, 0.37, -0.105]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.1, 0.1, 0.03, 40]} />
      </mesh>
      <mesh material={m.metalDark} position={[-0.02, 0.37, -0.122]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.045, 0.045, 0.006, 24]} />
      </mesh>
      <mesh material={m.aluminium} position={[0.06, 0.36, 0.105]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.11, 0.11, 0.03, 40]} />
      </mesh>
      {/* Finned cylinder, inclined forward */}
      <group position={[0.15, 0.48, 0]} rotation={[0, 0, -0.32]}>
        <mesh material={m.metalDark} position={[0, 0.1, 0]}>
          <boxGeometry args={[0.1, 0.2, 0.12]} />
        </mesh>
        {Array.from({ length: 6 }, (_, i) => (
          <mesh key={i} material={m.aluminium} position={[0, 0.02 + i * 0.03, 0]}>
            <boxGeometry args={[0.165, 0.011, 0.185]} />
          </mesh>
        ))}
        <RoundedBox
          args={[0.15, 0.06, 0.17]}
          radius={0.015}
          smoothness={3}
          material={m.metalDark}
          position={[0, 0.215, 0]}
        />
      </group>
      {/* Carburettor / airbox */}
      <RoundedBox
        args={[0.12, 0.09, 0.12]}
        radius={0.02}
        smoothness={3}
        material={m.matte}
        position={[-0.02, 0.56, 0.04]}
      />
      {/* Exhaust (right side) */}
      <Tube
        points={[
          [0.22, 0.5, 0.03],
          [0.3, 0.36, 0.08],
          [0.24, 0.22, 0.12],
          [0.0, 0.2, 0.15],
          [-0.26, 0.28, 0.16],
        ]}
        radius={0.022}
        material={m.chrome}
      />
      <group position={[-0.5, 0.36, 0.165]} rotation={[0, 0, 0.2]}>
        <mesh material={m.chrome} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.05, 0.045, 0.5, 28]} />
        </mesh>
        <mesh material={m.matte} position={[0, 0.015, 0.025]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.04, 0.04, 0.3, 20, 1, true, 0, Math.PI]} />
        </mesh>
      </group>
    </group>
  )
}

function Body({ m }: { m: Materials }) {
  const tank = useTankGeometry()
  // Teal pinstripe that follows the tank surface, just proud of the paint.
  const stripe = (side: 1 | -1): V3[] => {
    const pts: V3[] = []
    const beta = -0.1
    for (let i = 0; i <= 16; i++) {
      const a = -1.05 + (i / 16) * 2.1
      const v = tankShape(
        new THREE.Vector3(Math.sin(a) * Math.cos(beta), Math.sin(beta), Math.cos(a) * Math.cos(beta) * side),
      )
      v.multiplyScalar(1.012)
      pts.push([v.x, v.y, v.z])
    }
    return pts
  }
  return (
    <group>
      {/* Fuel tank */}
      <group position={[0.13, 0.875, 0]} rotation={[0, 0, 0.12]}>
        <mesh material={m.paint} geometry={tank} />
        <Tube points={stripe(1)} radius={0.0065} material={m.teal} segments={48} radial={8} />
        <Tube points={stripe(-1)} radius={0.0065} material={m.teal} segments={48} radial={8} />
        <mesh material={m.chrome} position={[0.05, 0.108, 0]}>
          <cylinderGeometry args={[0.03, 0.032, 0.012, 24]} />
        </mesh>
      </group>
      {/* Side covers with a small teal badge on the left */}
      <RoundedBox
        args={[0.32, 0.16, 0.25]}
        radius={0.04}
        smoothness={4}
        material={m.paintGrey}
        position={[-0.2, 0.66, 0]}
      />
      <RoundedBox args={[0.09, 0.03, 0.006]} radius={0.003} material={m.teal} position={[-0.2, 0.67, -0.126]} />
      {/* Seat with teal piping */}
      <group position={[-0.26, 0.835, 0]} rotation={[0, 0, -0.035]}>
        <RoundedBox args={[0.66, 0.085, 0.27]} radius={0.038} smoothness={5} material={m.seat} />
        {[-1, 1].map((s) => (
          <Tube
            key={s}
            points={[
              [-0.3, 0.012, s * 0.134],
              [0, 0.016, s * 0.136],
              [0.3, 0.012, s * 0.134],
            ]}
            radius={0.0045}
            material={m.teal}
            segments={12}
            radial={6}
          />
        ))}
      </group>
      {/* Tail section + light */}
      <group position={[-0.63, 0.77, 0]} rotation={[0, 0, -0.14]}>
        <RoundedBox args={[0.34, 0.1, 0.19]} radius={0.035} smoothness={4} material={m.paint} />
        <RoundedBox
          args={[0.04, 0.05, 0.13]}
          radius={0.015}
          smoothness={3}
          material={m.taillight}
          position={[-0.17, 0.0, 0]}
        />
      </group>
      {/* Rear mudguard and number plate */}
      <group position={REAR_AXLE}>
        <Fender radius={0.33} width={0.11} from={Math.PI - 0.25} to={Math.PI + 1.05} material={m.paint} />
      </group>
      <group position={[-0.95, 0.56, 0]} rotation={[0, 0, 0.12]}>
        <mesh material={m.plate}>
          <boxGeometry args={[0.006, 0.1, 0.19]} />
        </mesh>
      </group>
    </group>
  )
}

function DeliveryBox({ m }: { m: Materials }) {
  const { badge, mark } = useMemo(() => ({ badge: createBrandTexture(), mark: createMarkTexture() }), [])
  useEffect(
    () => () => {
      badge.dispose()
      mark.dispose()
    },
    [badge, mark],
  )
  const decal = (map: THREE.Texture) =>
    new THREE.MeshStandardMaterial({
      map,
      transparent: true,
      roughness: 0.4,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      depthWrite: false,
    })
  const badgeMat = useMemo(() => decal(badge), [badge])
  const markMat = useMemo(() => decal(mark), [mark])

  const L = 0.5
  const H = 0.42
  const W = 0.46
  return (
    <group position={[-0.68, 0.965, 0]}>
      {/* Rack */}
      {[-0.17, 0.17].map((z) => (
        <Rod key={z} from={[0.26, -0.01, z]} to={[-0.24, -0.01, z]} radius={0.011} material={m.matte} />
      ))}
      <Rod from={[0.2, -0.13, 0.1]} to={[0.12, -0.01, 0.17]} radius={0.01} material={m.matte} />
      <Rod from={[0.2, -0.13, -0.1]} to={[0.12, -0.01, -0.17]} radius={0.01} material={m.matte} />

      <group position={[0, H / 2, 0]}>
        <RoundedBox args={[L, H, W]} radius={0.04} smoothness={5} material={m.boxShell} />
        {/* Lid: a slightly larger cap with a seam below it */}
        <RoundedBox
          args={[L + 0.014, 0.06, W + 0.014]}
          radius={0.028}
          smoothness={4}
          material={m.boxShell}
          position={[0, H / 2 - 0.028, 0]}
        />
        <RoundedBox
          args={[L + 0.004, 0.006, W + 0.004]}
          radius={0.003}
          smoothness={2}
          material={m.matte}
          position={[0, H / 2 - 0.062, 0]}
        />
        {/* Teal band */}
        <RoundedBox
          args={[L + 0.008, 0.045, W + 0.008]}
          radius={0.02}
          smoothness={3}
          material={m.teal}
          position={[0, -H / 2 + 0.07, 0]}
        />
        {/* Wordmark on both sides */}
        <mesh material={badgeMat} position={[0.0, 0.03, -W / 2 - 0.0015]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[0.4, 0.1]} />
        </mesh>
        <mesh material={badgeMat} position={[0.0, 0.03, W / 2 + 0.0015]}>
          <planeGeometry args={[0.4, 0.1]} />
        </mesh>
        {/* Mark on the lid and rear */}
        <mesh material={markMat} position={[0.02, H / 2 + 0.0035, 0]} rotation={[-Math.PI / 2, 0, -Math.PI / 2]}>
          <planeGeometry args={[0.15, 0.15]} />
        </mesh>
        <mesh material={markMat} position={[-L / 2 - 0.0015, 0.04, 0]} rotation={[0, -Math.PI / 2, 0]}>
          <planeGeometry args={[0.12, 0.12]} />
        </mesh>
        {/* Rear reflective strip + latch */}
        <mesh material={m.reflector} position={[-L / 2 - 0.002, -0.08, 0]}>
          <boxGeometry args={[0.004, 0.022, 0.34]} />
        </mesh>
        <RoundedBox
          args={[0.02, 0.04, 0.07]}
          radius={0.006}
          material={m.chrome}
          position={[-L / 2 - 0.008, H / 2 - 0.09, 0]}
        />
      </group>
    </group>
  )
}

/**
 * Soft cone of light on the ground ahead of the bike, faded in when the rider
 * is assigned. Its group pivots at the front axle and follows the steering.
 */
function HeadlightBeam({
  additive,
  materialRef,
  groupRef,
}: {
  additive: boolean
  materialRef: RefObject<THREE.ShaderMaterial | null>
  groupRef: RefObject<THREE.Group | null>
}) {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uIntensity: { value: 0 }, uColor: { value: new THREE.Color('#fff4dc') } },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
        `,
        fragmentShader: /* glsl */ `
          uniform float uIntensity;
          uniform vec3 uColor;
          varying vec2 vUv;
          void main() {
            float u = vUv.x;               // 0 at the lamp, 1 at the far end
            float v = (vUv.y - 0.5) * 2.0; // -1..1 across
            float spread = 0.18 + 0.82 * u;
            float cone = 1.0 - smoothstep(0.35, 1.0, abs(v) / spread);
            float fall = pow(1.0 - u, 1.6) * smoothstep(0.0, 0.08, u);
            float a = cone * fall * uIntensity * 0.3;
            gl_FragColor = vec4(uColor, a);
            #include <colorspace_fragment>
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      }),
    [additive],
  )
  useEffect(() => () => material.dispose(), [material])
  return (
    <group ref={groupRef} position={[0.66, 0, 0]}>
      <mesh
        material={material}
        ref={(mesh) => {
          materialRef.current = mesh ? material : null
        }}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0.89, 0.004, 0]}
        userData={{ noShadow: true }}
      >
        <planeGeometry args={[1.9, 1.3]} />
      </mesh>
    </group>
  )
}

/** Meshes under `node` that belong to it, stopping at nested merge roots. */
function collectMeshes(node: THREE.Object3D, out: THREE.Mesh[]) {
  for (const child of node.children) {
    if (child.userData.mergeRoot) continue
    const mesh = child as THREE.Mesh
    if (mesh.isMesh && mesh.visible && !mesh.userData.noMerge && !Array.isArray(mesh.material)) out.push(mesh)
    collectMeshes(child, out)
  }
}

/** Collapses the meshes that belong to `root` into one mesh per material, in root space. */
function mergeByMaterial(root: THREE.Object3D) {
  const toRoot = root.matrixWorld.clone().invert()
  const buckets = new Map<THREE.Material, THREE.BufferGeometry[]>()
  const sources: THREE.Mesh[] = []
  const meshes: THREE.Mesh[] = []
  collectMeshes(root, meshes)

  for (const mesh of meshes) {
    const src = mesh.geometry
    const attributes = (['position', 'normal', 'uv'] as const).map((name) => src.getAttribute(name))
    if (attributes.some((a) => !a)) continue // unusual geometry stays its own draw call
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', attributes[0]!.clone())
    g.setAttribute('normal', attributes[1]!.clone())
    g.setAttribute('uv', attributes[2]!.clone())
    g.setIndex(src.index ? src.index.clone() : [...Array(src.getAttribute('position').count).keys()])
    g.applyMatrix4(toRoot.clone().multiply(mesh.matrixWorld))
    const list = buckets.get(mesh.material as THREE.Material) ?? []
    list.push(g)
    buckets.set(mesh.material as THREE.Material, list)
    sources.push(mesh)
  }

  const merged: THREE.Mesh[] = []
  buckets.forEach((geometries, material) => {
    const geometry = mergeGeometries(geometries, false)
    geometries.forEach((g) => g.dispose())
    if (!geometry) return
    const mesh = new THREE.Mesh(geometry, material)
    mesh.userData.noMerge = true
    root.add(mesh)
    merged.push(mesh)
  })
  sources.forEach((m) => (m.visible = false))

  return () => {
    merged.forEach((m) => {
      root.remove(m)
      m.geometry.dispose()
    })
    sources.forEach((m) => (m.visible = true))
  }
}

/**
 * Merges the static parts of the bike and, separately, each part that moves
 * on its own (marked `userData.mergeRoot`): ~130 draw calls become ~35.
 * Source meshes are hidden, not removed, so React keeps ownership of them.
 */
function mergeParts(root: THREE.Object3D) {
  root.updateWorldMatrix(true, true)
  const roots: THREE.Object3D[] = [root]
  root.traverse((o) => {
    if (o !== root && o.userData.mergeRoot) roots.push(o)
  })
  const undo = roots.map(mergeByMaterial)
  return () => undo.forEach((u) => u())
}

export interface MotorcycleProps {
  scale: number
  additiveGlow: boolean
}

/**
 * The motorcycle wakes when a rider is assigned (headlight, tail light and
 * gauge glow up, hazards blink twice, a soft beam falls on the street), then
 * rides to the drop-off: it signals right, pulls away, leans through the turn,
 * stops at the customer's door and drops its side stand.
 */
export const Motorcycle = memo(
  forwardRef<THREE.Group, MotorcycleProps>(function Motorcycle({ scale, additiveGlow }, ref) {
    const m = useMaterials()
    const timeline = useTimeline()
    const root = useRef<THREE.Group | null>(null)
    const lean = useRef<THREE.Group>(null)
    const body = useRef<THREE.Group>(null)
    const steer = useRef<THREE.Group | null>(null)
    const frontSpin = useRef<THREE.Group | null>(null)
    const rearSpin = useRef<THREE.Group>(null)
    const stand = useRef<THREE.Group | null>(null)
    const beamGroup = useRef<THREE.Group | null>(null)
    const beam = useRef<THREE.ShaderMaterial | null>(null)
    const pose = useMemo(createBikePose, [])
    const lastSignature = useRef(NaN)

    useEffect(
      () => () => {
        Object.values(m).forEach((mat) => mat.dispose())
      },
      [m],
    )

    // Merge on the first frame, once React has attached every part.
    const unmerge = useRef<(() => void) | null>(null)
    useFrame(() => {
      if (!unmerge.current && body.current) unmerge.current = mergeParts(body.current)
    }, -2)
    useEffect(
      () => () => {
        unmerge.current?.()
        unmerge.current = null
      },
      [],
    )

    // Pose: runs after the timeline and before the contact shadow bakes.
    useFrame(() => {
      const r = root.current
      if (!r) return
      const t = timeline.current.cycle
      bikePoseAt(t, pose)
      r.position.set(pose.x, 0, pose.z)
      r.rotation.y = pose.heading
      if (lean.current) lean.current.rotation.x = pose.lean
      if (steer.current) steer.current.rotation.y = pose.steer
      if (frontSpin.current) frontSpin.current.rotation.z = -pose.wheel
      if (rearSpin.current) rearSpin.current.rotation.z = -pose.wheel
      if (stand.current) stand.current.rotation.z = -STAND_TUCK * (1 - pose.stand)
      if (beamGroup.current) beamGroup.current.rotation.y = pose.steer * 0.9

      // Tell the contact shadow when the silhouette changed.
      const signature =
        pose.x + pose.z * 1.7 + pose.heading * 3.1 + pose.lean * 5.3 + pose.steer * 7.9 + pose.stand * 2.3
      if (Math.abs(signature - lastSignature.current) > 1e-5 || Number.isNaN(lastSignature.current)) {
        lastSignature.current = signature
        r.userData.poseVersion = ((r.userData.poseVersion as number | undefined) ?? 0) + 1
      }

      // Lights: on from assignment until the engine is switched off at the door.
      const on = envelope(t, CYCLE.assigned, 0.6, CYCLE.arrive + 1.2, 0.8)
      m.headlight.emissiveIntensity = 0.05 + on * 3.2
      m.taillight.emissiveIntensity = 0.15 + on * 2.4
      m.gauge.emissiveIntensity = on * 0.9
      if (beam.current) beam.current.uniforms.uIntensity.value = on

      // Hazards blink twice on assignment; the right indicator signals the turn.
      const blinkAt = (since: number) => (Math.sin(since * Math.PI * 3.3) > 0 ? 1 : 0)
      const sinceAssigned = t - CYCLE.assigned
      const hazard = sinceAssigned > 0 && sinceAssigned < 1.2 ? blinkAt(sinceAssigned) : 0
      const sinceSignal = t - (CYCLE.depart - 0.4)
      const signal = sinceSignal > 0 && t < TURN_END_TIME ? blinkAt(sinceSignal) : 0
      m.indicatorLeft.emissiveIntensity = hazard * 2.2
      m.indicatorRight.emissiveIntensity = Math.max(hazard, signal) * 2.2

      // Barely-there idle vibration while the engine is running.
      if (body.current) body.current.position.y = on > 0.01 ? Math.sin(timeline.current.total * 70) * 0.0012 * on : 0
    }, -0.8)

    return (
      <group
        ref={(g) => {
          root.current = g
          if (typeof ref === 'function') ref(g)
          else if (ref) ref.current = g
        }}
        scale={scale}
      >
        <HeadlightBeam additive={additiveGlow} materialRef={beam} groupRef={beamGroup} />
        <group ref={lean}>
          <group ref={body}>
            <group position={REAR_AXLE}>
              <group ref={rearSpin} userData={{ mergeRoot: true }}>
                <Wheel m={m} />
              </group>
            </group>
            <FrontEnd m={m} steerRef={steer} spinRef={frontSpin} />
            <Frame m={m} />
            <SideStand m={m} standRef={stand} />
            <Engine m={m} />
            <Body m={m} />
            <DeliveryBox m={m} />
          </group>
        </group>
      </group>
    )
  }),
)
