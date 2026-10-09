import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { CAMERA, fitCamera, placeCamera, viewForAspect, type ViewAngles } from '../config/camera'
import { BIKE } from '../config/cityLayout'
import { storyFocus } from '../config/framing'
import { PALETTES, type DeliveryTheme } from '../config/theme'
import { INTRO_DURATION, cycleTimeAt, phaseAt, type Phase } from '../config/timeline'
import { easeOutCubic, lerp, progress } from '../lib/math'
import { TimelineContext, type TimelineState } from '../lib/timelineContext'
import { createSharedUniforms, type SharedUniforms } from '../shaders/common'
import { ContactShadow } from './ContactShadow'
import { Labels, OverlayContext } from './Labels'
import { City, DispatchMarkers, Ground, NeighborhoodMarkers, Route } from './MapLayer'
import { Motorcycle } from './Motorcycle'

export interface DeliverySceneProps {
  theme: DeliveryTheme
  /** Freeze the story at this cycle time (seconds). Used for reduced motion and stills. */
  staticTime?: number
  /** Subtle camera drift that follows the pointer. */
  parallax: boolean
  /** DOM layer for the floating labels. */
  overlay: React.RefObject<HTMLDivElement | null>
}

/** Advances the shared clock before anything else reads it each frame. */
function TimelineDriver({
  clock,
  shared,
  staticTime,
  onPhase,
}: {
  clock: React.RefObject<TimelineState>
  shared: SharedUniforms
  staticTime?: number
  onPhase: (phase: Phase) => void
}) {
  const lastPhase = useRef<Phase | null>(null)
  useFrame((_, delta) => {
    const c = clock.current
    if (staticTime !== undefined) {
      c.total = INTRO_DURATION + 60 + staticTime
      c.cycle = staticTime
    } else {
      // Clamp so a resumed tab or an off-screen pause never skips the story ahead.
      c.total += Math.min(delta, 0.1)
      c.cycle = cycleTimeAt(c.total)
    }
    // Intro: the map grows out from the centre of the frame.
    const reveal = easeOutCubic(progress(c.total, 0, 1.4))
    shared.uReveal.value = reveal
    shared.uVignette.value.x = lerp(0.05, 0.5, reveal)
    shared.uVignette.value.y = lerp(0.45, 1.12, reveal)

    const phase = phaseAt(c.cycle)
    if (phase !== lastPhase.current) {
      lastPhase.current = phase
      onPhase(phase)
    }
  }, -1)
  return null
}

/** Space kept clear at each edge (fraction of the frame), so the story stays out of the vignette. */
const FRAME_INSETS = { left: 0.08, top: 0.07, right: 0.06, bottom: 0.08 }
/** Matches the `@container (max-width: 640px)` compact card styles. */
const COMPACT_WIDTH = 640

/** Label font size in px, as resolved by CSS on the overlay (see `--dn-unit`). */
function labelUnitPx(overlay: HTMLElement | null) {
  const px = overlay ? parseFloat(getComputedStyle(overlay).fontSize) : NaN
  return Number.isFinite(px) ? px : 12
}

/**
 * Frames the story for the current canvas size (see `fitCamera`) and adds a
 * gentle pointer-driven drift around that framing.
 */
function CameraRig({ parallax, overlay }: { parallax: boolean; overlay: React.RefObject<HTMLDivElement | null> }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const size = useThree((s) => s.size)
  const invalidate = useThree((s) => s.invalidate)
  const frame = useRef<{ view: ViewAngles; target: THREE.Vector3; distance: number }>({
    view: CAMERA.wide,
    target: CAMERA.target.clone(),
    distance: CAMERA.distance,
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

    const view = viewForAspect(width / height)
    const items = storyFocus(view, labelUnitPx(overlay.current), width < COMPACT_WIDTH)
    const insets = {
      left: width * FRAME_INSETS.left,
      top: height * FRAME_INSETS.top,
      right: width * FRAME_INSETS.right,
      bottom: height * FRAME_INSETS.bottom,
    }
    const { target, distance } = fitCamera(camera, view, items, width, height, insets)
    frame.current = { view, target, distance }

    camera.near = Math.max(1, distance * 0.4)
    camera.far = distance + 160
    camera.updateProjectionMatrix()
    invalidate()
  }, [camera, size, overlay, invalidate])

  const view = useMemo<ViewAngles>(() => ({ azimuth: 0, elevation: 0 }), [])
  useFrame((_, delta) => {
    smoothed.current.lerp(pointer.current, 1 - Math.exp(-delta * 2.5))
    const f = frame.current
    view.azimuth = f.view.azimuth + smoothed.current.x * 1.6
    view.elevation = f.view.elevation + smoothed.current.y * 1.0
    placeCamera(camera, view, f.target, f.distance)
  })
  return null
}

interface Panel {
  size: [number, number]
  position: [number, number, number]
  rotation?: [number, number, number]
  intensity: number
  color?: string
  ring?: boolean
}

/** Soft studio panels that give the bike's paint and chrome something to reflect. */
const STUDIO_PANELS: Panel[] = [
  { size: [10, 6], position: [0, 6, 0], rotation: [Math.PI / 2, 0, 0], intensity: 2.2 },
  { size: [8, 1.2], position: [-6, 2, 2], rotation: [0, Math.PI / 2, 0], intensity: 1.6 },
  { size: [6, 0.8], position: [5, 1.5, -4], rotation: [0, -Math.PI / 3, 0], intensity: 1.2 },
  { size: [2.5, 2.5], position: [4, 2, 5], intensity: 0.8, color: '#45CCA7', ring: true },
  { size: [10, 2], position: [0, -3, 6], intensity: 0.5, color: '#fff1dc' },
]

/**
 * Environment map baked once from emissive panels with PMREMGenerator. Same
 * idea as drei's <Environment> + <Lightformer>, without bundling HDR/EXR loaders.
 */
function StudioEnvironment({ intensity }: { intensity: number }) {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  useEffect(() => {
    const studio = new THREE.Scene()
    for (const panel of STUDIO_PANELS) {
      const geometry = panel.ring
        ? new THREE.RingGeometry(panel.size[0] * 0.25, panel.size[0] * 0.5, 48)
        : new THREE.PlaneGeometry(...panel.size)
      const material = new THREE.MeshBasicMaterial({
        color: new THREE.Color(panel.color ?? '#ffffff').multiplyScalar(panel.intensity),
        side: THREE.DoubleSide,
        toneMapped: false,
      })
      const mesh = new THREE.Mesh(geometry, material)
      mesh.position.set(...panel.position)
      if (panel.rotation) mesh.rotation.set(...panel.rotation)
      studio.add(mesh)
    }
    const pmrem = new THREE.PMREMGenerator(gl)
    const target = pmrem.fromScene(studio, 0.02)
    scene.environment = target.texture
    scene.environmentIntensity = intensity
    return () => {
      scene.environment = null
      target.dispose()
      pmrem.dispose()
      studio.traverse((o) => {
        const mesh = o as THREE.Mesh
        if (mesh.isMesh) {
          mesh.geometry.dispose()
          ;(mesh.material as THREE.Material).dispose()
        }
      })
    }
  }, [gl, scene, intensity])
  return null
}

function Lighting({ theme }: { theme: DeliveryTheme }) {
  const p = PALETTES[theme]
  const bx = BIKE.position[0]
  const bz = BIKE.position[1]
  return (
    <>
      <ambientLight intensity={p.ambientIntensity} />
      {/* Key from the upper left of the frame */}
      <directionalLight position={[bx - 10, 14, bz + 7]} intensity={p.keyIntensity} color="#fff8ef" />
      {/* Cool rim from behind to separate the dark bike from the background */}
      <directionalLight position={[bx - 4, 7, bz - 12]} intensity={p.rimIntensity} color="#d6eef0" />
      {/* Low fill from the camera side */}
      <directionalLight position={[bx + 8, 3, bz + 8]} intensity={p.keyIntensity * 0.25} color="#e8f1ff" />
      <StudioEnvironment intensity={p.envIntensity} />
    </>
  )
}

export function DeliveryScene({ theme, staticTime, parallax, overlay }: DeliverySceneProps) {
  const palette = PALETTES[theme]
  const gl = useThree((s) => s.gl)
  // The visible background comes from scene.background; a transparent clear keeps
  // offscreen passes (the contact shadow) from starting fully "shadowed".
  useLayoutEffect(() => gl.setClearColor(palette.background, 0), [gl, palette])
  const shared = useMemo(() => createSharedUniforms(palette.background), [palette])
  const clock = useRef<TimelineState>({ total: 0, cycle: -INTRO_DURATION })
  const [phase, setPhase] = useState<Phase>('intro')
  const bikePosition = useMemo<[number, number, number]>(() => [BIKE.position[0], 0, BIKE.position[1]], [])
  const bike = useRef<THREE.Group>(null)

  return (
    <TimelineContext.Provider value={clock}>
      <color attach="background" args={[palette.background]} />
      <TimelineDriver clock={clock} shared={shared} staticTime={staticTime} onPhase={setPhase} />
      <CameraRig parallax={parallax && staticTime === undefined} overlay={overlay} />
      <Lighting theme={theme} />

      <Ground palette={palette} shared={shared} />
      <City palette={palette} shared={shared} />
      <NeighborhoodMarkers palette={palette} shared={shared} />
      <DispatchMarkers palette={palette} shared={shared} />
      <Route palette={palette} shared={shared} />

      <Motorcycle
        ref={bike}
        position={bikePosition}
        heading={BIKE.heading}
        scale={BIKE.scale}
        additiveGlow={palette.additiveGlow}
      />
      <ContactShadow
        caster={bike}
        position={[BIKE.position[0] + 1, 0.01, BIKE.position[1]]}
        width={15}
        depth={10}
        far={6}
        blur={2.5}
        skew={[0.42, 0.12]}
        opacity={palette.shadowOpacity}
        color={palette.shadow}
      />

      <OverlayContext.Provider value={overlay}>
        <Labels phase={phase} />
      </OverlayContext.Provider>
    </TimelineContext.Provider>
  )
}
