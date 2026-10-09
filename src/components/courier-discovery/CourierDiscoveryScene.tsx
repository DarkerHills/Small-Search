import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { NeutralToneMapping, PerspectiveCamera, PlaneGeometry, PMREMGenerator, type Mesh } from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { CourierIcon3D } from './CourierIcon3D'
import { buildBadge, buildCourier, type Detail } from './geometry'
import { buildLayout, COURIER_SCALE, COURIER_Z, ELEVATION, FOV, palette, SEARCH_RADIUS, type Layout } from './layout'
import { createBadgeMaterials, createLineMaterial, disposeAll } from './materials'
import { SearchIcon3D } from './SearchIcon3D'
import { createDiscoveryState, sampleDiscovery, STILL_TIME, type CourierState, type DiscoveryState } from './timeline'

/*
 * The WebGL half of CourierDiscoveryAnimation, loaded on demand. One timeline
 * sample per frame drives everything; components read it in their own frame
 * callbacks and write straight to three.js objects, so React never re-renders
 * while it plays.
 */

/**
 * Development aid: `#courierTime=3.5` in the URL holds the loop at that second;
 * edit the number to scrub without reloading. Stripped from builds.
 */
function readPinnedTime() {
  if (!import.meta.env.DEV) return NaN
  const match = /courierTime=([\d.]+)/.exec(window.location.hash)
  return match ? parseFloat(match[1]) : NaN
}

function usePinnedTime() {
  const [pinned, setPinned] = useState(readPinnedTime)
  useEffect(() => {
    if (!import.meta.env.DEV) return
    const update = () => setPinned(readPinnedTime())
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])
  return pinned
}

/** Samples the timeline once per frame, before anything reads it. */
function TimelineDriver({
  state,
  running,
  fixedTime,
  onReady,
}: {
  state: DiscoveryState
  running: boolean
  fixedTime: number | null
  onReady: () => void
}) {
  const time = useRef(0)
  const ready = useRef(false)
  const invalidate = useThree((s) => s.invalidate)
  // Every time the card comes back into view the story starts from the top.
  useEffect(() => {
    if (running) time.current = 0
  }, [running])
  useEffect(() => invalidate(), [fixedTime, invalidate])
  useFrame((_, delta) => {
    // Clamp the step so a throttled tab picks up where it left off.
    if (fixedTime === null) time.current += Math.min(delta, 1 / 20)
    sampleDiscovery(fixedTime ?? time.current, state)
    if (!ready.current) {
      ready.current = true
      onReady()
    }
  }, -1)
  return null
}

/** Fixed camera, slightly above the disc, backed off until the composition fits. */
function CameraRig({ layout }: { layout: Layout }) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera
  useLayoutEffect(() => {
    const [x, y] = layout.target
    camera.fov = FOV
    camera.position.set(x, y + Math.sin(ELEVATION) * layout.distance, Math.cos(ELEVATION) * layout.distance)
    camera.lookAt(x, y, 0)
    camera.updateProjectionMatrix()
  }, [camera, layout])
  return null
}

/** Soft studio light: a room reflected in the glossy parts, a warm key, a cool fill and a teal rim. */
function Lighting() {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  useEffect(() => {
    const pmrem = new PMREMGenerator(gl)
    const room = new RoomEnvironment()
    const target = pmrem.fromScene(room, 0.04)
    scene.environment = target.texture
    scene.environmentIntensity = 0.42
    return () => {
      scene.environment = null
      target.dispose()
      pmrem.dispose()
      room.dispose()
    }
  }, [gl, scene])
  return (
    <>
      <hemisphereLight args={['#e3f2ed', '#0b100e', 0.55]} />
      <directionalLight position={[-4, 6, 7]} intensity={2.1} color="#fff6ec" />
      <directionalLight position={[5, 1.5, 4]} intensity={0.45} color="#d6eee7" />
      <directionalLight position={[2.5, 4, -6]} intensity={1.5} color={palette.teal} />
    </>
  )
}

const LINE_WIDTH = 0.12

/** A thin line from the disc out to a courier, drawn in the couriers' plane. */
function Connector({ courier, spot, plane }: { courier: CourierState; spot: Layout['spots'][number]; plane: PlaneGeometry }) {
  const ref = useRef<Mesh>(null)
  const material = useMemo(() => createLineMaterial(LINE_WIDTH), [])
  useEffect(() => () => material.dispose(), [material])
  const line = useMemo(() => {
    const length = Math.hypot(spot.x, spot.y)
    const [dx, dy] = [spot.x / length, spot.y / length]
    const from = SEARCH_RADIUS + 0.16
    const to = length - 0.74 * COURIER_SCALE
    return {
      position: [dx * (from + to) * 0.5, dy * (from + to) * 0.5, COURIER_Z] as [number, number, number],
      angle: Math.atan2(dy, dx),
      length: to - from,
    }
  }, [spot])
  useFrame(() => {
    const mesh = ref.current
    if (!mesh) return
    mesh.visible = courier.line > 0.001
    const u = material.uniforms
    u.uLength.value = line.length
    u.uDraw.value = courier.line
    u.uHead.value = courier.lineHead
    u.uSignal.value = courier.signal
    u.uSignalAmount.value = courier.signalAmount
  })
  return (
    <mesh
      ref={ref}
      geometry={plane}
      material={material}
      position={line.position}
      rotation-z={line.angle}
      scale={[line.length, LINE_WIDTH, 1]}
      visible={false}
    />
  )
}

function Composition({
  detail,
  running,
  fixedTime,
  onReady,
}: {
  detail: Detail
  running: boolean
  fixedTime: number | null
  onReady: () => void
}) {
  const size = useThree((s) => s.size)
  const aspect = size.width / Math.max(1, size.height)
  const layout = useMemo(() => buildLayout(aspect), [aspect])
  const state = useMemo(createDiscoveryState, [])

  // Built once and shared by all four couriers.
  const shared = useMemo(
    () => ({
      courier: buildCourier(detail),
      badge: buildBadge(detail),
      shadow: new PlaneGeometry(1.7, 0.8),
      line: new PlaneGeometry(1, 1),
    }),
    [detail],
  )
  const badgeMaterials = useMemo(createBadgeMaterials, [])
  useEffect(
    () => () => {
      Object.values(shared.courier).forEach((g) => g.dispose())
      Object.values(shared.badge).forEach((g) => g.dispose())
      shared.shadow.dispose()
      shared.line.dispose()
    },
    [shared],
  )
  useEffect(() => () => disposeAll(badgeMaterials), [badgeMaterials])
  const badge = useMemo(() => ({ geometry: shared.badge, materials: badgeMaterials }), [shared, badgeMaterials])

  return (
    <>
      <TimelineDriver state={state} running={running} fixedTime={fixedTime} onReady={onReady} />
      <CameraRig layout={layout} />
      <Lighting />
      <SearchIcon3D state={state} detail={detail} />
      {layout.spots.map((spot, i) => (
        <group key={i}>
          <Connector courier={state.couriers[i]} spot={spot} plane={shared.line} />
          <CourierIcon3D
            courier={state.couriers[i]}
            spot={spot}
            geometry={shared.courier}
            shadowGeometry={shared.shadow}
            badge={badge}
          />
        </group>
      ))}
    </>
  )
}

export default function CourierDiscoveryScene({
  detail,
  running,
  still,
  onReady,
  onFail,
}: {
  detail: Detail
  /** Playing and on screen; the loop restarts each time this turns on. */
  running: boolean
  /** Reduced motion: one still frame of the verified couriers. */
  still: boolean
  onReady: () => void
  onFail: () => void
}) {
  const pinned = usePinnedTime()
  const fixedTime = Number.isFinite(pinned) ? pinned : still ? STILL_TIME : null
  return (
    <Canvas
      dpr={detail === 'high' ? [1, 2] : [1, 1.5]}
      gl={{ alpha: true, antialias: true, stencil: false, powerPreference: 'default', toneMapping: NeutralToneMapping }}
      camera={{ fov: FOV, near: 0.1, far: 100, position: [0, 0, 14] }}
      frameloop={fixedTime !== null ? 'demand' : running ? 'always' : 'never'}
      onCreated={({ gl }) => {
        gl.setClearColor(0x000000, 0)
        gl.domElement.addEventListener('webglcontextlost', (event) => {
          event.preventDefault()
          onFail()
        })
      }}
      aria-hidden="true"
      style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
    >
      <Composition detail={detail} running={running} fixedTime={fixedTime} onReady={onReady} />
    </Canvas>
  )
}
