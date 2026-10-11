import { RoundedBox } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useTimeline } from '../../delivery-hero/lib/timelineContext'
import { type SharedUniforms, VIGNETTE_GLSL, WORLD_VERTEX_GLSL } from '../../delivery-hero/shaders/common'
import type { Vec2 } from '../kit/city'
import { PALETTE, useDisposable } from '../kit/scene'
import { BRIDGE, HOUSE, RIVER, SHOP } from './config'

/*
 * The scenery for the tracking story: the river and its bridge, trees,
 * streetlights with warm pools of light, the shop the parcel leaves from and
 * the customer's house.
 */

/* ------------------------------------------------------------------------ */
/* River and bridge                                                          */
/* ------------------------------------------------------------------------ */

/** Dark water with slow ripples and a faint sheen, faded by the shared vignette. */
export function River({ shared }: { shared: SharedUniforms }) {
  const timeline = useTimeline()
  const material = useDisposable(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          ...shared,
          uTime: { value: 0 },
          uDeep: { value: new THREE.Color('#0b151b') },
          uSheen: { value: new THREE.Color('#1173ac') },
          uBank: { value: new THREE.Color(PALETTE.roadEdge) },
          uNear: { value: RIVER.near },
          uFar: { value: RIVER.far },
        },
        vertexShader: /* glsl */ `
          ${WORLD_VERTEX_GLSL}
          void main() {
            vec4 world = modelMatrix * vec4(position, 1.0);
            vWorld = world.xyz;
            gl_Position = projectionMatrix * viewMatrix * world;
            vClip = gl_Position;
          }
        `,
        fragmentShader: /* glsl */ `
          ${VIGNETTE_GLSL}
          uniform float uTime;
          uniform vec3 uDeep;
          uniform vec3 uSheen;
          uniform vec3 uBank;
          uniform float uNear;
          uniform float uFar;
          varying vec3 vWorld;
          void main() {
            vec2 p = vWorld.xz;
            // Long, slow streaks drifting along the river, brighter towards the banks.
            float across = (p.y - uFar) / (uNear - uFar);
            float bank = pow(abs(across - 0.5) * 2.0, 3.0);
            float streak = sin(p.y * 9.0 + sin(p.x * 0.45 + uTime * 0.25) * 2.0) * sin(p.x * 0.8 - uTime * 0.5 + p.y * 2.0);
            float sheen = smoothstep(0.82, 1.0, streak) * 0.1 + bank * 0.08;
            vec3 col = mix(uDeep, uSheen, sheen);
            // Hairline banks.
            float edge = min(abs(p.y - uNear), abs(p.y - uFar));
            col = mix(col, uBank, (1.0 - smoothstep(0.0, fwidth(edge) * 1.5, edge)) * 0.12);
            col = mix(uBg, col, vignette() * uReveal);
            gl_FragColor = vec4(col, 1.0);
            #include <colorspace_fragment>
          }
        `,
        depthWrite: false,
      }),
    [shared],
  )
  useFrame(() => {
    material.uniforms.uTime.value = timeline.current.total
  })
  const width = RIVER.near - RIVER.far
  return (
    <mesh material={material} position={[0, 0.006, (RIVER.near + RIVER.far) / 2]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={-5}>
      <planeGeometry args={[160, width]} />
    </mesh>
  )
}

/** A low road bridge with railings and a row of small lamps along each side. */
export function Bridge() {
  const materials = useMemo(
    () => ({
      deck: new THREE.MeshStandardMaterial({ color: PALETTE.road, roughness: 0.85 }),
      side: new THREE.MeshStandardMaterial({ color: '#2a3130', roughness: 0.7 }),
      lamp: new THREE.MeshStandardMaterial({ color: '#3a2c18', emissive: '#ffc979', emissiveIntensity: 1.4 }),
    }),
    [],
  )
  useEffect(() => () => Object.values(materials).forEach((m) => m.dispose()), [materials])
  const length = BRIDGE.to - BRIDGE.from
  const z = (BRIDGE.from + BRIDGE.to) / 2
  return (
    <group position={[BRIDGE.x, 0, z]}>
      {/* Kept below the route ribbon (y 0.05) so the route reads across it. */}
      <mesh position={[0, 0.02, 0]} material={materials.deck}>
        <boxGeometry args={[BRIDGE.halfWidth * 2, 0.04, length]} />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s} position={[s * BRIDGE.halfWidth, 0, 0]}>
          <mesh position={[0, 0.17, 0]} material={materials.side}>
            <boxGeometry args={[0.12, 0.26, length]} />
          </mesh>
          {[-1, 0, 1].map((k) => (
            <mesh key={k} position={[0, 0.34, (k * length) / 3]} material={materials.lamp}>
              <boxGeometry args={[0.1, 0.06, 0.1]} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  )
}

/* ------------------------------------------------------------------------ */
/* Trees and streetlights                                                    */
/* ------------------------------------------------------------------------ */

const trunkGeometry = new THREE.CylinderGeometry(0.05, 0.07, 0.42, 6).translate(0, 0.21, 0)
const canopyGeometry = new THREE.IcosahedronGeometry(0.36, 1).translate(0, 0.72, 0)

/** Small round trees, instanced: two draw calls however many there are. */
export function Trees({ positions }: { positions: Vec2[] }) {
  const trunks = useRef<THREE.InstancedMesh>(null)
  const canopies = useRef<THREE.InstancedMesh>(null)
  const materials = useMemo(
    () => ({
      trunk: new THREE.MeshStandardMaterial({ color: '#2b241b', roughness: 0.9 }),
      canopy: new THREE.MeshStandardMaterial({ color: '#1c3a2f', roughness: 0.75, flatShading: true }),
    }),
    [],
  )
  useEffect(() => () => Object.values(materials).forEach((m) => m.dispose()), [materials])
  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const s = new THREE.Vector3()
    positions.forEach(([x, z], i) => {
      // A little variety in size and rotation.
      const k = 0.85 + ((i * 37) % 10) / 30
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), i * 1.7)
      m.compose(new THREE.Vector3(x, 0, z), q, s.set(k, k, k))
      trunks.current?.setMatrixAt(i, m)
      canopies.current?.setMatrixAt(i, m)
    })
    if (trunks.current) trunks.current.instanceMatrix.needsUpdate = true
    if (canopies.current) canopies.current.instanceMatrix.needsUpdate = true
  }, [positions])
  return (
    <>
      <instancedMesh ref={trunks} args={[trunkGeometry, materials.trunk, positions.length]} />
      <instancedMesh ref={canopies} args={[canopyGeometry, materials.canopy, positions.length]} />
    </>
  )
}

const poleGeometry = new THREE.CylinderGeometry(0.03, 0.04, 1.1, 6).translate(0, 0.55, 0)
const headGeometry = new THREE.BoxGeometry(0.16, 0.06, 0.16).translate(0, 1.12, 0)

function poolTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const ctx = canvas.getContext('2d')!
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  g.addColorStop(0, 'rgba(255, 214, 150, 0.32)')
  g.addColorStop(1, 'rgba(255, 214, 150, 0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 64, 64)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

/** Streetlights with warm heads and a soft pool of light on the ground beneath each. */
export function Streetlights({ positions }: { positions: Vec2[] }) {
  const poles = useRef<THREE.InstancedMesh>(null)
  const heads = useRef<THREE.InstancedMesh>(null)
  const pools = useRef<THREE.InstancedMesh>(null)
  const materials = useMemo(() => {
    const map = poolTexture()
    return {
      pole: new THREE.MeshStandardMaterial({ color: '#2c3332', roughness: 0.6, metalness: 0.4 }),
      head: new THREE.MeshStandardMaterial({ color: '#3a2c18', emissive: '#ffd08a', emissiveIntensity: 2 }),
      pool: new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    }
  }, [])
  useEffect(
    () => () => {
      materials.pool.map?.dispose()
      Object.values(materials).forEach((m) => m.dispose())
    },
    [materials],
  )
  const poolGeometry = useMemo(() => new THREE.PlaneGeometry(2.6, 2.6).rotateX(-Math.PI / 2).translate(0, 0.008, 0), [])
  useEffect(() => () => poolGeometry.dispose(), [poolGeometry])
  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    positions.forEach(([x, z], i) => {
      m.makeTranslation(x, 0, z)
      poles.current?.setMatrixAt(i, m)
      heads.current?.setMatrixAt(i, m)
      pools.current?.setMatrixAt(i, m)
    })
    for (const mesh of [poles.current, heads.current, pools.current]) if (mesh) mesh.instanceMatrix.needsUpdate = true
  }, [positions])
  return (
    <>
      <instancedMesh ref={poles} args={[poleGeometry, materials.pole, positions.length]} />
      <instancedMesh ref={heads} args={[headGeometry, materials.head, positions.length]} />
      <instancedMesh ref={pools} args={[poolGeometry, materials.pool, positions.length]} renderOrder={2} />
    </>
  )
}

/* ------------------------------------------------------------------------ */
/* Shop and house                                                            */
/* ------------------------------------------------------------------------ */

function useBuildingMaterials() {
  const materials = useMemo(
    () => ({
      wall: new THREE.MeshStandardMaterial({ color: '#232a29', roughness: 0.8 }),
      roof: new THREE.MeshStandardMaterial({ color: '#2b3332', roughness: 0.75 }),
      window: new THREE.MeshStandardMaterial({ color: '#3a2c18', emissive: '#f3cf98', emissiveIntensity: 1.25 }),
      door: new THREE.MeshStandardMaterial({ color: '#2a1f14', emissive: '#ffb45e', emissiveIntensity: 0.7 }),
      awningA: new THREE.MeshStandardMaterial({ color: '#b5463f', roughness: 0.6 }),
      awningB: new THREE.MeshStandardMaterial({ color: '#e8e2d6', roughness: 0.6 }),
    }),
    [],
  )
  useEffect(() => () => Object.values(materials).forEach((m) => m.dispose()), [materials])
  return materials
}

/** The shop: two storeys, a striped awning over a lit front facing the street. */
export function Shop() {
  const m = useBuildingMaterials()
  const [cx, cz] = SHOP.center
  const [hx, hz] = SHOP.half
  const h = SHOP.height
  const front = cz + hz
  const stripes = 7
  return (
    <group>
      <RoundedBox args={[hx * 2, h, hz * 2]} radius={0.05} smoothness={2} position={[cx, h / 2, cz]} material={m.wall} />
      <mesh position={[cx, h + 0.03, cz]} material={m.roof}>
        <boxGeometry args={[hx * 2 - 0.08, 0.06, hz * 2 - 0.08]} />
      </mesh>
      {/* Shop window and door on the front */}
      <mesh position={[cx - 0.35, 0.36, front + 0.005]} material={m.window}>
        <boxGeometry args={[1.5, 0.42, 0.01]} />
      </mesh>
      <mesh position={[cx + 0.85, 0.33, front + 0.005]} material={m.door}>
        <boxGeometry args={[0.36, 0.6, 0.01]} />
      </mesh>
      {/* Upstairs windows */}
      {[-0.8, -0.1, 0.6].map((x) => (
        <mesh key={x} position={[cx + x, 1.0, front + 0.005]} material={m.window}>
          <boxGeometry args={[0.38, 0.24, 0.01]} />
        </mesh>
      ))}
      {/* A lit side window, facing the parcel on the corner */}
      {[0.36, 1.0].map((y) => (
        <mesh key={y} position={[cx + hx + 0.005, y, cz - 0.1]} material={m.window}>
          <boxGeometry args={[0.01, y < 0.5 ? 0.36 : 0.24, 0.7]} />
        </mesh>
      ))}
      {/* Striped awning, tilted out over the pavement */}
      <group position={[cx, 0.76, front + 0.2]} rotation={[0.45, 0, 0]}>
        {Array.from({ length: stripes }, (_, i) => (
          <mesh key={i} position={[-hx + 0.1 + ((hx * 2 - 0.2) / stripes) * (i + 0.5), 0, 0]} material={i % 2 ? m.awningB : m.awningA}>
            <boxGeometry args={[(hx * 2 - 0.2) / stripes, 0.03, 0.44]} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

/** The customer's house: a pitched roof, warm windows and a lit door facing the street. */
export function House() {
  const m = useBuildingMaterials()
  const [cx, cz] = HOUSE.center
  const [hx, hz] = HOUSE.half
  const h = HOUSE.height
  const front = cx + hx
  const roof = useMemo(() => {
    // A prism: ridge running east–west, so the gable faces the street.
    const shape = new THREE.Shape()
    shape.moveTo(-hz - 0.12, 0)
    shape.lineTo(hz + 0.12, 0)
    shape.lineTo(0, 0.7)
    shape.closePath()
    const g = new THREE.ExtrudeGeometry(shape, { depth: hx * 2 + 0.2, bevelEnabled: false })
    g.translate(0, 0, -(hx * 2 + 0.2) / 2)
    g.rotateY(Math.PI / 2)
    return g
  }, [hx, hz])
  useEffect(() => () => roof.dispose(), [roof])
  return (
    <group>
      <RoundedBox args={[hx * 2, h, hz * 2]} radius={0.04} smoothness={2} position={[cx, h / 2, cz]} material={m.wall} />
      <mesh geometry={roof} position={[cx, h, cz]} material={m.roof} />
      <mesh position={[front + 0.005, 0.34, cz]} material={m.door}>
        <boxGeometry args={[0.01, 0.6, 0.38]} />
      </mesh>
      {[-0.62, 0.62].map((z) => (
        <mesh key={z} position={[front + 0.005, 0.72, cz + z]} material={m.window}>
          <boxGeometry args={[0.01, 0.34, 0.36]} />
        </mesh>
      ))}
      {[-0.55, 0.15].map((x) => (
        <mesh key={x} position={[cx + x, 0.72, cz + hz + 0.005]} material={m.window}>
          <boxGeometry args={[0.38, 0.34, 0.01]} />
        </mesh>
      ))}
    </group>
  )
}
