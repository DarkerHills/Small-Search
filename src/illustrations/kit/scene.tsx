import { RoundedBox } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { CAMERA, type FocusItem, fitCamera, placeCamera, type ViewAngles } from '../../delivery-hero/config/camera'
import { PALETTES, type ScenePalette } from '../../delivery-hero/config/theme'
import { easeOutCubic, easeInOutCubic, lerp, progress } from '../../delivery-hero/lib/math'
import { type TimelineState, useTimeline } from '../../delivery-hero/lib/timelineContext'
import { buildCityGeometry } from '../../delivery-hero/scene/cityGeometry'
import { createBuildingFillMaterial, createBuildingLineMaterial } from '../../delivery-hero/shaders/buildingMaterials'
import { type SharedUniforms, VIGNETTE_GLSL, WORLD_VERTEX_GLSL } from '../../delivery-hero/shaders/common'
import { createGroundMaterial } from '../../delivery-hero/shaders/groundMaterial'
import { createMarkerMaterial, type MarkerStyle } from '../../delivery-hero/shaders/markerMaterial'
import type { Building, RoadArc, RoadSegment, Vec2 } from './city'
import { headingOf, v3 } from './city'
import { CARD_OVERHANG, type Placement } from './labels'
import { useVehicleMaterials, Vehicle, VEHICLE_SIZE, type VehicleKind } from './Vehicles'
import { createWindowedBuildingMaterial } from './windows'

/*
 * Scene pieces shared by the section illustrations: the clock, camera,
 * lighting, map, markers, pins, parcel, soft shadows and the loop's fade.
 * They reuse the hero's shaders and camera fitting so every animation on the
 * page reads as one product.
 */

/** The hero's map colours, on the page background (#171717), so scenes fade straight into the page. */
export const PALETTE: ScenePalette = PALETTES.dark

/** Frames narrower than this get compact cards and fewer elements (matches the CSS container query). */
export const COMPACT_WIDTH = 640

export function useDisposable<T extends { dispose(): void }>(factory: () => T, deps: unknown[]) {
  const value = useMemo(factory, deps)
  useEffect(() => () => value.dispose(), [value])
  return value
}

/* ------------------------------------------------------------------------ */
/* Clock                                                                     */
/* ------------------------------------------------------------------------ */

/**
 * Advances the shared clock before anything reads it. `loop` is in seconds of
 * the story's schedule; `tempo` stretches the schedule into real time.
 */
export function TimelineDriver({
  clock,
  shared,
  staticTime,
  length,
  tempo,
  reveal,
}: {
  clock: RefObject<TimelineState>
  shared: SharedUniforms
  staticTime?: number
  length: number
  tempo: number
  /** Seconds the map takes to grow out from the centre at the start of each loop. */
  reveal: number
}) {
  useFrame((_, delta) => {
    const c = clock.current
    if (staticTime !== undefined) c.total = staticTime
    // Clamp so a resumed tab never skips the story ahead.
    else c.total += Math.min(delta, 0.1) / tempo
    c.loop = staticTime ?? c.total % length
    c.cycle = c.loop
    const k = easeOutCubic(progress(c.loop, 0, reveal))
    shared.uReveal.value = k
    shared.uVignette.value.x = lerp(0.05, 0.42, k)
    shared.uVignette.value.y = lerp(0.45, 1.05, k)
  }, -1)
  return null
}

/**
 * Discrete story state for the DOM cards: recomputed every frame, but React
 * only re-renders when its key changes.
 */
export function useStage<S>(compute: (t: number) => S, keyOf: (stage: S) => string): S {
  const timeline = useTimeline()
  const [stage, setStage] = useState(() => compute(0))
  const last = useRef(keyOf(stage))
  useFrame(() => {
    const next = compute(timeline.current.loop)
    const key = keyOf(next)
    if (key !== last.current) {
      last.current = key
      setStage(next)
    }
  })
  return stage
}

/* ------------------------------------------------------------------------ */
/* Camera                                                                    */
/* ------------------------------------------------------------------------ */

/** Space kept clear at each edge of the frame, as a fraction of its size. */
const INSETS = { left: 0.05, top: 0.07, right: 0.05, bottom: 0.08 }

export function labelUnitPx(overlay: HTMLElement | null) {
  const px = overlay ? parseFloat(getComputedStyle(overlay).fontSize) : NaN
  return Number.isFinite(px) ? px : 12
}

/** A vehicle-sized box around a ground point, for framing. */
export function vehicleItems(p: Vec2, size: { length: number; height: number }) {
  const r = size.length / 2
  const items: FocusItem[] = []
  for (const [dx, dz] of [
    [r, 0],
    [-r, 0],
    [0, r],
    [0, -r],
  ])
    for (const y of [0, size.height]) items.push({ point: v3([p[0] + dx, p[1] + dz], y), extent: [4, 4, 4, 4] })
  return items
}

/** A DOM card hanging off a 3D point, for framing. `size` is in ems of the label font size. */
export function cardItem(at: Vec2, height: number, size: readonly [number, number], unit: number, placement: Placement = 'above'): FocusItem {
  const [w, h] = size.map((v) => v * unit)
  const gap = unit * 0.6
  const over = CARD_OVERHANG * unit
  const extent: FocusItem['extent'] =
    placement === 'below'
      ? [w / 2, 0, w / 2, h + gap * 2]
      : placement === 'above-left'
        ? [w - over, h + gap, over, 0]
        : placement === 'above-right'
          ? [over, h + gap, w - over, 0]
          : [w / 2, h + gap, w / 2, 0]
  return { point: v3(at, height), extent }
}

interface Shot {
  target: THREE.Vector3
  distance: number
}

/**
 * Fits two shots to the frame (see `fitCamera`) and blends between them over
 * the loop, with a gentle pointer-driven drift on top. The second shot is a
 * pan, never closer than the first. `focus` must be stable between renders.
 */
export function CameraRig({
  parallax,
  overlay,
  focus,
  blend,
  dolly,
}: {
  parallax: boolean
  overlay: RefObject<HTMLDivElement | null>
  /** The items each shot keeps in frame, given the label size and whether the frame is compact. */
  focus: (unit: number, compact: boolean) => [FocusItem[], FocusItem[]]
  /** 0 = first shot, 1 = second, at a story time. */
  blend: (t: number) => number
  /** Optional distance multiplier at a story time (a slow push-in). */
  dolly?: (t: number) => number
}) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const size = useThree((s) => s.size)
  const invalidate = useThree((s) => s.invalidate)
  const timeline = useTimeline()
  const shots = useRef<{ view: ViewAngles; a: Shot; b: Shot }>({
    view: CAMERA.wide,
    a: { target: new THREE.Vector3(), distance: 60 },
    b: { target: new THREE.Vector3(), distance: 60 },
  })
  const pointer = useRef(new THREE.Vector2())
  const smoothed = useRef(new THREE.Vector2())

  useEffect(() => {
    if (!parallax) return
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      pointer.current.set((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1)
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    return () => window.removeEventListener('pointermove', onMove)
  }, [parallax])

  useLayoutEffect(() => {
    const { width, height } = size
    if (width < 2 || height < 2) return
    camera.fov = CAMERA.fov
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    // Squarer frames look down a little more steeply, so the story stacks vertically.
    const t = THREE.MathUtils.smoothstep(width / height, 1.2, 2)
    const view = { azimuth: lerp(52, CAMERA.wide.azimuth, t), elevation: lerp(44, CAMERA.wide.elevation, t) }
    const unit = labelUnitPx(overlay.current)
    const insets = {
      left: width * INSETS.left,
      top: height * INSETS.top,
      right: width * INSETS.right,
      bottom: height * INSETS.bottom,
    }
    const [first, second] = focus(unit, width < COMPACT_WIDTH)
    const a = fitCamera(camera, view, first, width, height, insets)
    const b = fitCamera(camera, view, second, width, height, insets)
    b.distance = Math.max(b.distance, a.distance)
    shots.current = { view, a, b }
    camera.near = Math.max(1, a.distance * 0.4)
    camera.far = b.distance + 160
    camera.updateProjectionMatrix()
    invalidate()
  }, [camera, size, overlay, focus, invalidate])

  const view = useMemo<ViewAngles>(() => ({ azimuth: 0, elevation: 0 }), [])
  const target = useMemo(() => new THREE.Vector3(), [])
  useFrame((_, delta) => {
    smoothed.current.lerp(pointer.current, 1 - Math.exp(-delta * 2.5))
    const { view: base, a, b } = shots.current
    const t = timeline.current.loop
    const k = blend(t)
    target.lerpVectors(a.target, b.target, k)
    view.azimuth = base.azimuth + smoothed.current.x * 1.4
    view.elevation = base.elevation + smoothed.current.y * 0.9
    placeCamera(camera, view, target, lerp(a.distance, b.distance, k) * (dolly?.(t) ?? 1))
  })
  return null
}

/* ------------------------------------------------------------------------ */
/* Lighting                                                                  */
/* ------------------------------------------------------------------------ */

/** Key, rim, a restrained blue ambience, a soft studio environment, and an optional teal accent light. */
export function Lighting({ accent }: { accent?: { position: [number, number, number]; intensity?: number } }) {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl)
    const room = new RoomEnvironment()
    const target = pmrem.fromScene(room, 0.04)
    scene.environment = target.texture
    scene.environmentIntensity = 0.28
    return () => {
      scene.environment = null
      target.dispose()
      pmrem.dispose()
      room.dispose()
    }
  }, [gl, scene])
  return (
    <>
      <ambientLight intensity={0.25} />
      <hemisphereLight args={['#1173ac', '#0a0d0c', 0.55]} />
      {/* Key from the upper left of the frame */}
      <directionalLight position={[-10, 14, 3]} intensity={2.1} color="#fff6ea" />
      {/* Cool rim from the back of the map */}
      <directionalLight position={[-4, 6, -14]} intensity={1.6} color="#cfeee8" />
      {accent && <pointLight position={accent.position} color="#00e0b0" intensity={accent.intensity ?? 14} distance={9} decay={2} />}
    </>
  )
}

/* ------------------------------------------------------------------------ */
/* Map                                                                       */
/* ------------------------------------------------------------------------ */

export function Ground({ shared, segments, arcs }: { shared: SharedUniforms; segments: RoadSegment[]; arcs: RoadArc[] }) {
  const material = useDisposable(() => createGroundMaterial(PALETTE, shared, segments, arcs), [shared, segments, arcs])
  return (
    <mesh material={material} rotation={[-Math.PI / 2, 0, 0]} renderOrder={-10}>
      <planeGeometry args={[160, 160]} />
    </mesh>
  )
}

/** The city in two draw calls; `windows` lights a scatter of facade windows for a night-time look. */
export function City({ shared, buildings, windows = false }: { shared: SharedUniforms; buildings: Building[]; windows?: boolean }) {
  const geometry = useMemo(() => buildCityGeometry(buildings), [buildings])
  useEffect(
    () => () => {
      geometry.fill.dispose()
      geometry.lines.dispose()
    },
    [geometry],
  )
  const fill = useDisposable(
    () => (windows ? createWindowedBuildingMaterial(PALETTE, shared) : createBuildingFillMaterial(PALETTE, shared)),
    [shared, windows],
  )
  const lines = useDisposable(() => createBuildingLineMaterial(PALETTE, shared), [shared])
  return (
    <group>
      <mesh geometry={geometry.fill} material={fill} />
      <lineSegments geometry={geometry.lines} material={lines} renderOrder={1} />
    </group>
  )
}

/** A soft additive pool of colour on the ground, faded by the shared vignette. */
export function GlowDisc({
  at,
  radius,
  color,
  alpha,
  shared,
  y = 0.004,
}: {
  at: Vec2
  radius: number
  color: string
  alpha: number
  shared: SharedUniforms
  y?: number
}) {
  const material = useDisposable(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { ...shared, uColor: { value: new THREE.Color(color) }, uAlpha: { value: alpha } },
        vertexShader: /* glsl */ `
          ${WORLD_VERTEX_GLSL}
          varying vec2 vUv;
          void main() {
            vUv = uv;
            vec4 world = modelMatrix * vec4(position, 1.0);
            vWorld = world.xyz;
            gl_Position = projectionMatrix * viewMatrix * world;
            vClip = gl_Position;
          }
        `,
        fragmentShader: /* glsl */ `
          ${VIGNETTE_GLSL}
          uniform vec3 uColor;
          uniform float uAlpha;
          varying vec2 vUv;
          void main() {
            float d = length(vUv - 0.5) * 2.0;
            float a = exp(-d * d * 3.2) * uAlpha * vignette() * uReveal;
            gl_FragColor = vec4(uColor, a);
            #include <colorspace_fragment>
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [shared, color, alpha],
  )
  return (
    <mesh material={material} position={[at[0], y, at[1]]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
      <planeGeometry args={[radius * 2, radius * 2]} />
    </mesh>
  )
}

export type MarkerMaterial = ReturnType<typeof createMarkerMaterial>

export function Marker({ at, material, y = 0.02, renderOrder = 4 }: { at: Vec2; material: MarkerMaterial; y?: number; renderOrder?: number }) {
  const size = material.uniforms.uSize.value as number
  return (
    <mesh material={material} position={[at[0], y, at[1]]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={renderOrder}>
      <planeGeometry args={[size, size]} />
    </mesh>
  )
}

/** Teal rings for markers; override any part of the style. */
export const ring = (overrides: Partial<MarkerStyle>): MarkerStyle => ({
  color: PALETTE.tealBright,
  stroke: PALETTE.background,
  ringColor: PALETTE.tealBright,
  dotRadius: 0,
  strokeWidth: 0,
  haloRadius: 1,
  haloAlpha: 0.1,
  ringAlpha: 0.5,
  pulseRadius: 3,
  pulseAlpha: 0.5,
  size: 7,
  ...overrides,
})

/** A drop-off style marker: teal dot, halo and ring. */
export const dotRing = (overrides: Partial<MarkerStyle> = {}) =>
  ring({ dotRadius: 0.3, strokeWidth: 0.09, haloRadius: 0.95, haloAlpha: 0.14, ringAlpha: 0.75, pulseRadius: 2.4, pulseAlpha: 0.6, size: 5.2, ...overrides })

/* ------------------------------------------------------------------------ */
/* Pin and parcel                                                            */
/* ------------------------------------------------------------------------ */

const pinMaterials = {
  body: new THREE.MeshStandardMaterial({ color: '#0f7f68', emissive: '#00e0b0', emissiveIntensity: 1.1, roughness: 0.3 }),
  dot: new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.6 }),
}
const pinHead = new THREE.SphereGeometry(0.22, 24, 16)
const pinTip = new THREE.ConeGeometry(0.15, 0.36, 24).rotateX(Math.PI)
const pinDot = new THREE.SphereGeometry(0.08, 16, 12)

/** A small teal location pin, its tip at the group's origin. */
export function PinMesh() {
  return (
    <group position={[0, 0.26, 0]}>
      <mesh geometry={pinHead} material={pinMaterials.body} position={[0, 0.2, 0]} />
      <mesh geometry={pinTip} material={pinMaterials.body} position={[0, -0.08, 0]} />
      <mesh geometry={pinDot} material={pinMaterials.dot} position={[0, 0.2, 0.15]} />
    </group>
  )
}

const parcelMaterials = {
  card: new THREE.MeshStandardMaterial({ color: '#b98a55', roughness: 0.85 }),
  tape: new THREE.MeshStandardMaterial({ color: '#e3cda0', roughness: 0.6 }),
  label: new THREE.MeshStandardMaterial({ color: '#eef3f1', roughness: 0.5 }),
}

/** A cardboard parcel with tape and a shipping label, centred on the group's origin. */
export function ParcelMesh() {
  return (
    <>
      <RoundedBox args={[0.95, 0.72, 0.78]} radius={0.05} smoothness={2} material={parcelMaterials.card} />
      <mesh position={[0, 0.362, 0]} material={parcelMaterials.tape}>
        <boxGeometry args={[0.97, 0.012, 0.16]} />
      </mesh>
      <mesh position={[0, 0.06, 0.392]} material={parcelMaterials.label}>
        <boxGeometry args={[0.34, 0.22, 0.01]} />
      </mesh>
    </>
  )
}

/* ------------------------------------------------------------------------ */
/* Soft shadows and headlight pools                                          */
/* ------------------------------------------------------------------------ */

function radialTexture(inner: string, outer: string) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')!
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, inner)
  g.addColorStop(1, outer)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

export function useSoftMaterials() {
  const shadow = useDisposable(
    () =>
      new THREE.MeshBasicMaterial({
        map: radialTexture('rgba(0,0,0,0.85)', 'rgba(0,0,0,0)'),
        transparent: true,
        depthWrite: false,
      }),
    [],
  )
  const beam = useDisposable(
    () =>
      new THREE.MeshBasicMaterial({
        map: radialTexture('rgba(255,241,214,0.38)', 'rgba(255,241,214,0)'),
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        opacity: 0,
      }),
    [],
  )
  useEffect(
    () => () => {
      shadow.map?.dispose()
      beam.map?.dispose()
    },
    [shadow, beam],
  )
  return { shadow, beam }
}

export type SoftMaterials = ReturnType<typeof useSoftMaterials>

/* ------------------------------------------------------------------------ */
/* Driven vehicle                                                            */
/* ------------------------------------------------------------------------ */

/** Where a vehicle is at a story time: a curve and how far along it (0..1). */
export interface Drive {
  curve: THREE.Curve<THREE.Vector3>
  u: number
  moving: boolean
  visible: boolean
}

const _point = new THREE.Vector3()
const _tangent = new THREE.Vector3()

/**
 * A vehicle that follows `drive(t)` every frame, facing along its path, with
 * a soft shadow and headlights that brighten while it moves. `stripe(t)`
 * sets how brightly its brand stripe glows (0.15 is idle).
 */
export function DrivenVehicle({
  kind,
  soft,
  drive,
  stripe,
  vehicleRef,
}: {
  kind: VehicleKind
  soft: SoftMaterials
  drive: (t: number) => Drive
  stripe?: (t: number) => number
  vehicleRef?: RefObject<THREE.Group | null>
}) {
  const timeline = useTimeline()
  const materials = useVehicleMaterials(kind)
  const own = useRef<THREE.Group>(null)
  const ref = vehicleRef ?? own
  const beam = useMemo(() => soft.beam.clone(), [soft.beam])
  useEffect(() => () => beam.dispose(), [beam])
  const size = VEHICLE_SIZE[kind]

  useFrame(() => {
    const vehicle = ref.current
    if (!vehicle) return
    const t = timeline.current.loop
    const { curve, u, moving, visible } = drive(t)
    curve.getPointAt(u, _point)
    curve.getTangentAt(u, _tangent)
    vehicle.position.copy(_point)
    vehicle.rotation.y = headingOf(_tangent)
    vehicle.visible = visible
    vehicle.updateMatrixWorld()
    materials.headlight.emissiveIntensity = moving ? 2.2 : 0.5
    beam.opacity = lerp(beam.opacity, moving ? 1 : 0.25, 0.12)
    materials.stripe.emissiveIntensity = stripe?.(t) ?? 0.15
  })

  return (
    <group ref={ref} visible={false}>
      <Vehicle kind={kind} materials={materials} />
      {/* Soft contact shadow and the pool of light ahead of the vehicle. */}
      <mesh material={soft.shadow} position={[0.1, 0.008, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
        <planeGeometry args={[size.length + 1.4, size.width + 1.1]} />
      </mesh>
      <mesh material={beam} position={[size.length / 2 + 1.4, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
        <planeGeometry args={[3, 1.9]} />
      </mesh>
    </group>
  )
}

/* ------------------------------------------------------------------------ */
/* Curtain                                                                   */
/* ------------------------------------------------------------------------ */

/** Full-frame fade to the background: closes at the end of each loop so everything resets unseen. */
export function Curtain({ start, duration }: { start: number; duration: number }) {
  const timeline = useTimeline()
  const material = useDisposable(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uColor: { value: new THREE.Color(PALETTE.background) }, uAlpha: { value: 0 } },
        vertexShader: /* glsl */ `void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`,
        fragmentShader: /* glsl */ `
          uniform vec3 uColor;
          uniform float uAlpha;
          void main() {
            gl_FragColor = vec4(uColor, uAlpha);
            #include <colorspace_fragment>
          }
        `,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      }),
    [],
  )
  useFrame(() => {
    const t = timeline.current.loop
    const closing = easeInOutCubic(progress(t, start, duration))
    const opening = 1 - easeOutCubic(progress(t, 0, 0.6))
    material.uniforms.uAlpha.value = Math.max(closing, opening)
  })
  return (
    <mesh material={material} frustumCulled={false} renderOrder={1000}>
      <planeGeometry args={[2, 2]} />
    </mesh>
  )
}

/** Clears to the page background and gives the scene the same background colour. */
export function Backdrop() {
  const gl = useThree((s) => s.gl)
  useLayoutEffect(() => gl.setClearColor(PALETTE.background, 1), [gl])
  return <color attach="background" args={[PALETTE.background]} />
}
