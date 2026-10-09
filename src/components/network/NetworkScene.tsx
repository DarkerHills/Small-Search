import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import {
  AdditiveBlending,
  Color,
  InstancedBufferAttribute,
  InstancedMesh,
  LinearSRGBColorSpace,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  Vector2,
  Vector3,
  type BufferGeometry,
  type Material,
} from 'three'
import {
  buildBlocks,
  buildDecals,
  buildParcel,
  buildRider,
  buildRouteGeometry,
  buildSprites,
  buildStructures,
  tones,
  type Quality,
} from './geometry'
import { buildLayout, palette, TEMPO, type Layout } from './layout'
import { decalShader, groundShader, routeShader, solidShader, spriteShader } from './shaders'
import { createTimeline } from './timeline'

/*
 * The WebGL half of SmallSearchNetworkAnimation, loaded on demand. One
 * timeline sample per frame (NetworkTimeline) drives everything else: the
 * shared uniform arrays the shaders read, the rider, the camera and the
 * labels. No React state changes per frame.
 */

type Timeline = ReturnType<typeof createTimeline>
type Shared = ReturnType<typeof createShared>
type Parallax = { x: number; y: number }
export type LabelRefs = {
  vendor: RefObject<HTMLDivElement | null>
  logistics: RefObject<HTMLDivElement | null>
  customer: RefObject<HTMLDivElement | null>
  delivered: RefObject<HTMLSpanElement | null>
}

/** Radii of the ellipse beyond which the city dissolves into the dark. */
const FADE: [number, number] = [9.2, 5.9]
/** The frame shown when motion is reduced, in seconds of playback: the network connected, the rider nearly there. */
const STILL_TIME = 7.8 * TEMPO

/**
 * Development aid: `#networkTime=13` in the URL freezes the loop at that
 * second; edit the number to scrub without reloading. Stripped from builds.
 */
function readPinnedTime() {
  if (!import.meta.env.DEV) return NaN
  const match = /networkTime=([\d.]+)/.exec(window.location.hash)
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
const FOV = 32
const BASE_AZIMUTH = 0.16
const BASE_ELEVATION = 0.6
/** The closest the timeline brings the camera, relative to its resting distance. */
const CLOSEST = 0.9

const rgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16)
  return new Vector3(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255)
}

function createShared(timeline: Timeline) {
  const s = timeline.state
  return {
    uBg: { value: rgb(palette.background) },
    uFadeRadius: { value: new Vector2(...FADE) },
    uTeal: { value: rgb(palette.teal) },
    uMint: { value: rgb(palette.mint) },
    uWarm: { value: rgb('#F3E9D2') },
    uTones: { value: tones.map(rgb) },
    uEnv: { value: 1 },
    uNodeState: { value: s.nodeState },
    uNodeLight: { value: s.nodeLight },
    uMarkerLight: { value: s.markerLight },
  }
}

/** Creates objects once and disposes their geometries and materials on unmount. */
function useDisposable<T>(create: () => { value: T; dispose: (BufferGeometry | Material)[] }, deps: unknown[]) {
  const built = useMemo(create, deps)
  useEffect(() => () => built.dispose.forEach((item) => item.dispose()), [built])
  return built.value
}

const glow = { transparent: true, depthWrite: false, blending: AdditiveBlending } as const

/* --- Timeline -------------------------------------------------------------- */

/** Samples the timeline once per frame; `fixedTime` holds it on one moment (rendered on demand). */
function NetworkTimeline({
  timeline,
  shared,
  fixedTime,
  onReady,
}: {
  timeline: Timeline
  shared: Shared
  fixedTime: number | null
  onReady: () => void
}) {
  const time = useRef(0)
  const ready = useRef(false)
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => invalidate(), [fixedTime, invalidate])
  useFrame((_, delta) => {
    // Clamp the step so a paused or throttled tab resumes where it left off.
    if (fixedTime === null) time.current += Math.min(delta, 0.05)
    const state = timeline.sample(fixedTime ?? time.current)
    shared.uEnv.value = state.env
    if (!ready.current) {
      ready.current = true
      onReady()
    }
  }, -1)
  return null
}

/* --- Environment: ground and city blocks ----------------------------------- */

function NetworkEnvironment({ layout, shared, quality, defines }: SceneProps) {
  const objects = useDisposable(() => {
    const groundGeometry = new PlaneGeometry(90, 90).rotateX(-Math.PI / 2)
    const groundMaterial = new ShaderMaterial({
      defines,
      uniforms: { ...shared, uGround: { value: rgb('#121616') } },
      vertexShader: groundShader.vertex,
      fragmentShader: groundShader.fragment,
    })
    const ground = new Mesh(groundGeometry, groundMaterial)

    const blocks = buildBlocks(layout, quality, FADE)
    blocks.geometry.setAttribute('aTone', new InstancedBufferAttribute(blocks.tones, 1))
    const blockMaterial = new ShaderMaterial({
      defines: { ...defines, IS_BLOCK: '' },
      uniforms: { ...shared },
      vertexShader: solidShader.vertex,
      fragmentShader: solidShader.fragment,
    })
    const city = new InstancedMesh(blocks.geometry, blockMaterial, blocks.matrices.length)
    blocks.matrices.forEach((m, i) => city.setMatrixAt(i, m))
    city.instanceMatrix.needsUpdate = true
    city.computeBoundingSphere()
    return { value: { ground, city }, dispose: [groundGeometry, groundMaterial, blocks.geometry, blockMaterial] }
  }, [layout, quality])

  return (
    <>
      <primitive object={objects.ground} />
      <primitive object={objects.city} />
    </>
  )
}

/* --- Nodes: participant buildings and ground rings ------------------------- */

function NetworkNodes({ layout, shared, defines }: SceneProps) {
  const objects = useDisposable(() => {
    const structureGeometry = buildStructures(layout)
    const structureMaterial = new ShaderMaterial({
      defines,
      uniforms: { ...shared, uSelf: { value: new Vector2() } },
      vertexShader: solidShader.vertex,
      fragmentShader: solidShader.fragment,
    })
    const structures = new Mesh(structureGeometry, structureMaterial)

    const decals = buildDecals(layout)
    const decalGeometry = new PlaneGeometry(2, 2)
    decalGeometry.setAttribute('aNode', new InstancedBufferAttribute(decals.nodeIndex, 1))
    decalGeometry.setAttribute('aRing', new InstancedBufferAttribute(decals.ring, 1))
    const decalMaterial = new ShaderMaterial({
      ...glow,
      defines,
      uniforms: { ...shared },
      vertexShader: decalShader.vertex,
      fragmentShader: decalShader.fragment,
    })
    const rings = new InstancedMesh(decalGeometry, decalMaterial, decals.count)
    decals.matrices.forEach((m, i) => rings.setMatrixAt(i, m))
    rings.frustumCulled = false
    rings.renderOrder = 1
    return { value: { structures, rings }, dispose: [structureGeometry, structureMaterial, decalGeometry, decalMaterial] }
  }, [layout])

  return (
    <>
      <primitive object={objects.structures} />
      <primitive object={objects.rings} />
    </>
  )
}

/* --- Routes ---------------------------------------------------------------- */

function NetworkRoutes({ layout, shared, defines, timeline }: SceneProps) {
  const gl = useThree((s) => s.gl)
  const objects = useDisposable(() => {
    const geometry = buildRouteGeometry(layout)
    const material = new ShaderMaterial({
      ...glow,
      defines,
      uniforms: {
        ...shared,
        uRouteState: { value: timeline.state.routeState },
        uRouteSig: { value: timeline.state.routeSig },
        uResolution: { value: new Vector2(1, 1) },
        uPixelRatio: { value: 1 },
        uGhost: { value: 1 },
        uGhostColor: { value: rgb(palette.offWhite) },
      },
      vertexShader: routeShader.vertex,
      fragmentShader: routeShader.fragment,
    })
    const mesh = new Mesh(geometry, material)
    mesh.frustumCulled = false
    mesh.renderOrder = 2
    return { value: { mesh, material }, dispose: [geometry, material] }
  }, [layout, timeline])

  useFrame(() => {
    const u = objects.material.uniforms
    gl.getDrawingBufferSize(u.uResolution.value)
    u.uPixelRatio.value = gl.getPixelRatio()
    u.uGhost.value = timeline.state.env
  })

  return <primitive object={objects.mesh} />
}

/* --- Signals: beacons, drawing heads, information pulses ------------------- */

function RouteSignals({ shared, defines, timeline }: SceneProps) {
  const gl = useThree((s) => s.gl)
  const objects = useDisposable(() => {
    const geometry = buildSprites(timeline.SPRITES, timeline.state.sprites)
    const material = new ShaderMaterial({
      ...glow,
      defines,
      uniforms: { ...shared, uScale: { value: 1 }, uMaxSize: { value: 256 } },
      vertexShader: spriteShader.vertex,
      fragmentShader: spriteShader.fragment,
    })
    const points = new Points(geometry, material)
    points.frustumCulled = false
    points.renderOrder = 3
    const range = gl.getContext().getParameter(gl.getContext().ALIASED_POINT_SIZE_RANGE) as Float32Array | null
    if (range) material.uniforms.uMaxSize.value = range[1]
    return { value: { points, geometry, material }, dispose: [geometry, material] }
  }, [timeline])

  const size = new Vector2()
  useFrame(({ camera }) => {
    for (const name of ['position', 'aSize', 'aAlpha', 'aTint']) {
      const attribute = objects.geometry.getAttribute(name)
      attribute.needsUpdate = true
    }
    gl.getDrawingBufferSize(size)
    const fov = (camera as PerspectiveCamera).fov ?? FOV
    objects.material.uniforms.uScale.value = size.y / (2 * Math.tan((fov * Math.PI) / 360))
  })

  return <primitive object={objects.points} />
}

/* --- The delivery: rider and parcel ---------------------------------------- */

function DeliveryMarker({ shared, defines, timeline }: SceneProps) {
  const objects = useDisposable(() => {
    const solid = (self: Vector2) =>
      new ShaderMaterial({
        defines,
        uniforms: { ...shared, uSelf: { value: self } },
        vertexShader: solidShader.vertex,
        fragmentShader: solidShader.fragment,
      })
    const riderGeometry = buildRider()
    const parcelGeometry = buildParcel()
    const riderSelf = new Vector2()
    const parcelSelf = new Vector2()
    const riderMaterial = solid(riderSelf)
    const parcelMaterial = solid(parcelSelf)
    const rider = new Mesh(riderGeometry, riderMaterial)
    const parcel = new Mesh(parcelGeometry, parcelMaterial)
    return {
      value: { rider, parcel, riderSelf, parcelSelf },
      dispose: [riderGeometry, parcelGeometry, riderMaterial, parcelMaterial],
    }
  }, [timeline])

  useFrame(() => {
    const { marker, parcel } = timeline.state
    const { rider, parcel: box, riderSelf, parcelSelf } = objects
    rider.visible = marker.scale > 0.001
    rider.position.copy(marker.position)
    rider.position.y = 0.002 + marker.moving * Math.abs(Math.sin(timeline.state.time * 22)) * 0.006
    rider.rotation.y = marker.yaw
    rider.scale.setScalar(Math.max(0.001, marker.scale))
    riderSelf.set(0.35 + 0.65 * marker.moving, 0)

    box.visible = parcel.scale > 0.001
    box.position.copy(parcel.position)
    box.rotation.y = parcel.yaw
    box.scale.setScalar(Math.max(0.001, parcel.scale))
    parcelSelf.set(0, parcel.glow)
  })

  return (
    <>
      <primitive object={objects.rider} />
      <primitive object={objects.parcel} />
    </>
  )
}

/* --- Camera and labels ----------------------------------------------------- */

const scratchCamera = new PerspectiveCamera()
const projected = new Vector3()

/** Whether every point projects inside the frame (with room at the edges) from the camera. */
function fits(points: Vector3[]) {
  return points.every((p) => {
    projected.copy(p).project(scratchCamera)
    return Math.abs(projected.x) <= 0.9 && Math.abs(projected.y) <= 0.86
  })
}

/**
 * For this aspect ratio, the closest camera distance at which every point
 * fits the frame, with the target moved so the points sit centred vertically.
 */
function fitCamera(aspect: number, direction: Vector3, target: Vector3, points: Vector3[]) {
  scratchCamera.fov = FOV
  scratchCamera.aspect = aspect
  scratchCamera.near = 0.1
  scratchCamera.far = 200
  scratchCamera.updateProjectionMatrix()
  const place = (d: number) => {
    scratchCamera.position.copy(direction).multiplyScalar(d).add(target)
    scratchCamera.lookAt(target)
    scratchCamera.updateMatrixWorld()
  }
  let distance = 14
  for (let pass = 0; pass < 3; pass++) {
    let lo = 3
    let hi = 80
    for (let i = 0; i < 24; i++) {
      const d = (lo + hi) / 2
      place(d)
      if (fits(points)) hi = d
      else lo = d
    }
    distance = hi
    place(distance)
    let top = -Infinity
    let bottom = Infinity
    for (const p of points) {
      projected.copy(p).project(scratchCamera)
      top = Math.max(top, projected.y)
      bottom = Math.min(bottom, projected.y)
    }
    // Moving the target along the ground shifts the picture by sin(elevation) of the move.
    const centre = (top + bottom) / 2
    target.z -= (centre * distance * Math.tan((FOV * Math.PI) / 360)) / Math.sin(BASE_ELEVATION)
  }
  return distance
}

function NetworkCamera({ layout, timeline, parallax, still }: SceneProps & { parallax: RefObject<Parallax>; still: boolean }) {
  const target = useMemo(() => new Vector3(0.15, 0, 0.1), [])
  const baseTarget = useMemo(() => target.clone(), [target])
  // The participants and their labels must always be in frame.
  const essentials = useMemo(
    () =>
      ['V1', 'L', 'C1', 'V3', 'C3', 'C4'].flatMap((id) => {
        const node = layout.node(id)
        const x = node.building ? node.x + node.building.dx : node.x
        const z = node.building ? node.z + node.building.dz : node.z
        return [new Vector3(x, 0, z), node.beacon.clone().setY(node.beacon.y + 0.6)]
      }),
    [layout],
  )
  const fit = useRef({ aspect: 0, distance: 14 })
  const smooth = useRef<Parallax>({ x: 0, y: 0 })
  const direction = new Vector3()

  useFrame(({ camera, size }, delta) => {
    const cam = camera as PerspectiveCamera
    const aspect = size.width / Math.max(1, size.height)
    if (Math.abs(fit.current.aspect - aspect) > 1e-3) {
      direction.set(
        Math.sin(BASE_AZIMUTH) * Math.cos(BASE_ELEVATION),
        Math.sin(BASE_ELEVATION),
        Math.cos(BASE_AZIMUTH) * Math.cos(BASE_ELEVATION),
      )
      target.copy(baseTarget)
      fit.current = { aspect, distance: fitCamera(aspect, direction, target, essentials) / CLOSEST }
      if (cam.fov !== FOV) {
        cam.fov = FOV
        cam.updateProjectionMatrix()
      }
    }

    const goal = still ? { x: 0, y: 0 } : parallax.current
    const k = 1 - Math.exp(-Math.min(delta, 0.05) * 2.5)
    smooth.current.x += (goal.x - smooth.current.x) * k
    smooth.current.y += (goal.y - smooth.current.y) * k

    const { distance, azimuth, elevation } = timeline.state.camera
    const az = BASE_AZIMUTH + azimuth + smooth.current.x * 0.05
    const el = BASE_ELEVATION + elevation - smooth.current.y * 0.025
    const d = fit.current.distance * distance
    cam.position.set(Math.sin(az) * Math.cos(el) * d, Math.sin(el) * d, Math.cos(az) * Math.cos(el) * d).add(target)
    cam.lookAt(target)
    // Labels project through this camera before the render would update it.
    cam.updateMatrixWorld()
  })
  return null
}

function NetworkLabels({ layout, timeline, labels }: SceneProps & { labels: LabelRefs }) {
  const anchors = useMemo(
    () => ({
      vendor: layout.node('V1').beacon.clone().setY(layout.node('V1').beacon.y + 0.2),
      logistics: layout.node('L').beacon.clone().setY(layout.node('L').beacon.y + 0.22),
      customer: layout.node('C1').beacon.clone().setY(layout.node('C1').beacon.y + 0.2),
    }),
    [layout],
  )
  const v = new Vector3()
  // Label widths, measured when the canvas size changes, keep labels inside the frame.
  const widths = useRef({ width: 0, vendor: 0, logistics: 0, customer: 0 })
  useFrame(({ camera, size }) => {
    const values = timeline.state.labels
    const measured = widths.current
    if (measured.width !== size.width) {
      measured.width = size.width
      for (const key of ['vendor', 'logistics', 'customer'] as const) {
        measured[key] = (labels[key].current?.firstElementChild as HTMLElement | null)?.offsetWidth ?? 0
      }
    }
    for (const key of ['vendor', 'logistics', 'customer'] as const) {
      const el = labels[key].current
      if (!el) continue
      v.copy(anchors[key]).project(camera)
      const half = measured[key] / 2 + 8
      const x = Math.min(Math.max(((v.x + 1) / 2) * size.width, half), size.width - half)
      const y = ((1 - v.y) / 2) * size.height
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`
      el.style.opacity = values[key].toFixed(3)
    }
    const delivered = labels.delivered.current
    if (delivered) {
      delivered.style.opacity = values.delivered.toFixed(3)
      delivered.style.translate = `0 ${((1 - values.delivered) * 4).toFixed(2)}px`
    }
  })
  return null
}

/* --- The scene ------------------------------------------------------------- */

type SceneProps = {
  layout: Layout
  timeline: Timeline
  shared: Shared
  quality: Quality
  defines: Record<string, number | string>
}

// Written as-is to the screen (the canvas runs in `linear`), so the clear matches the page exactly.
const clearColor = new Color().setRGB(...rgb(palette.background).toArray(), LinearSRGBColorSpace)

export default function NetworkScene({
  still,
  quality,
  onFail,
}: {
  still: boolean
  quality: Quality
  onFail: () => void
}) {
  const root = useRef<HTMLDivElement>(null)
  const parallax = useRef<Parallax>({ x: 0, y: 0 })
  const [visible, setVisible] = useState(true)
  const pinned = usePinnedTime()
  const fixedTime = Number.isFinite(pinned) ? pinned : still ? STILL_TIME : null
  const [ready, setReady] = useState(false)
  const labels: LabelRefs = {
    vendor: useRef<HTMLDivElement>(null),
    logistics: useRef<HTMLDivElement>(null),
    customer: useRef<HTMLDivElement>(null),
    delivered: useRef<HTMLSpanElement>(null),
  }

  const scene = useMemo(() => {
    const layout = buildLayout()
    const timeline = createTimeline(layout)
    const shared = createShared(timeline)
    const defines = { NODES: layout.nodes.length, ROUTES: layout.routes.length }
    return { layout, timeline, shared, defines, quality }
  }, [quality])

  // Only render while the section is on screen.
  useEffect(() => {
    const el = root.current
    if (!el || !('IntersectionObserver' in window)) return
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { rootMargin: '120px 0px' })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // Desktop only: the camera leans gently toward the pointer.
  useEffect(() => {
    const el = root.current?.parentElement
    if (!el || still || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return
    const move = (event: PointerEvent) => {
      const box = el.getBoundingClientRect()
      parallax.current.x = ((event.clientX - box.left) / box.width - 0.5) * 2
      parallax.current.y = ((event.clientY - box.top) / box.height - 0.5) * 2
    }
    const leave = () => {
      parallax.current.x = 0
      parallax.current.y = 0
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerleave', leave)
    return () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerleave', leave)
    }
  }, [still])

  return (
    <div ref={root} className="network-scene absolute inset-0" data-ready={ready || undefined}>
      <Canvas
        linear
        flat
        dpr={quality === 'high' ? [1, 1.75] : [1, 1.5]}
        gl={{ antialias: quality === 'high', alpha: false, stencil: false, powerPreference: 'default' }}
        camera={{ fov: FOV, near: 0.1, far: 80, position: [0, 8, 14] }}
        frameloop={fixedTime !== null ? 'demand' : visible ? 'always' : 'never'}
        onCreated={({ gl }) => {
          gl.setClearColor(clearColor, 1)
          gl.domElement.addEventListener('webglcontextlost', (event) => {
            event.preventDefault()
            onFail()
          })
        }}
        className="network-canvas"
        style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
      >
        <NetworkTimeline timeline={scene.timeline} shared={scene.shared} fixedTime={fixedTime} onReady={() => setReady(true)} />
        <NetworkCamera {...scene} parallax={parallax} still={still} />
        <NetworkEnvironment {...scene} />
        <NetworkNodes {...scene} />
        <NetworkRoutes {...scene} />
        <RouteSignals {...scene} />
        <DeliveryMarker {...scene} />
        <NetworkLabels {...scene} labels={labels} />
      </Canvas>

      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div ref={labels.vendor} className="network-label" style={{ opacity: 0 }}>
          <div className="network-label-body">Vendor</div>
        </div>
        <div ref={labels.logistics} className="network-label" style={{ opacity: 0 }}>
          <div className="network-label-body">Logistics partner</div>
        </div>
        <div ref={labels.customer} className="network-label" style={{ opacity: 0 }}>
          <div className="network-label-body">
            <span ref={labels.delivered} className="network-label-status" style={{ opacity: 0 }}>
              <svg viewBox="0 0 12 12" className="size-3" fill="none" stroke="currentColor" strokeWidth="1.6">
                <path d="m2.5 6.2 2.3 2.3 4.7-5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Delivered
            </span>
            Customer
          </div>
        </div>
      </div>
    </div>
  )
}
