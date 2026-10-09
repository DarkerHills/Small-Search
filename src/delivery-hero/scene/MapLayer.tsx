import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import {
  BIKE,
  CANDIDATE_RIDERS,
  DROPOFF,
  NEIGHBORHOODS,
  RIDER_POINT,
  ROAD_ARCS,
  ROAD_SEGMENTS,
  VENDOR,
  buildRidePoints,
  buildRoutePoints,
  generateBuildings,
  type Vec2,
} from '../config/cityLayout'
import { LABEL_HEIGHT, ORDER_LABEL_HEIGHT, RIDER_LABEL_HEIGHT } from '../config/framing'
import { rideProgressAt } from '../config/ride'
import type { ScenePalette } from '../config/theme'
import { CYCLE } from '../config/timeline'
import { easeInOutCubic, easeOutBack, easeOutCubic, envelope, progress } from '../lib/math'
import { type TimelineState, useTimeline } from '../lib/timelineContext'
import { createBuildingFillMaterial, createBuildingLineMaterial } from '../shaders/buildingMaterials'
import type { SharedUniforms } from '../shaders/common'
import { createGroundMaterial } from '../shaders/groundMaterial'
import { type MarkerStyle, createMarkerMaterial } from '../shaders/markerMaterial'
import { createRouteGeometry, createRouteMaterial } from '../shaders/routeMaterial'
import { buildCityGeometry } from './cityGeometry'

interface LayerProps {
  palette: ScenePalette
  shared: SharedUniforms
}

/** Memoised GPU resource that is disposed when its inputs change or on unmount. */
function useDisposable<T extends { dispose(): void }>(factory: () => T, deps: unknown[]) {
  const value = useMemo(factory, deps)
  useEffect(() => () => value.dispose(), [value])
  return value
}

/* ------------------------------------------------------------------------ */

export function Ground({ palette, shared }: LayerProps) {
  const material = useDisposable(
    () => createGroundMaterial(palette, shared, ROAD_SEGMENTS, ROAD_ARCS),
    [palette, shared],
  )
  return (
    <mesh material={material} rotation={[-Math.PI / 2, 0, 0]} renderOrder={-10}>
      <planeGeometry args={[150, 150]} />
    </mesh>
  )
}

export function City({ palette, shared }: LayerProps) {
  const geometry = useMemo(() => buildCityGeometry(generateBuildings()), [])
  useEffect(
    () => () => {
      geometry.fill.dispose()
      geometry.lines.dispose()
    },
    [geometry],
  )
  const fill = useDisposable(() => createBuildingFillMaterial(palette, shared), [palette, shared])
  const lines = useDisposable(() => createBuildingLineMaterial(palette, shared), [palette, shared])
  return (
    <group>
      <mesh geometry={geometry.fill} material={fill} />
      <lineSegments geometry={geometry.lines} material={lines} renderOrder={1} />
    </group>
  )
}

/* ------------------------------------------------------------------------ */
/* Markers                                                                   */
/* ------------------------------------------------------------------------ */

type MarkerMaterial = ReturnType<typeof createMarkerMaterial>

function Marker({
  at,
  material,
  y = 0.012,
  renderOrder = 2,
}: {
  at: Vec2
  material: MarkerMaterial
  y?: number
  renderOrder?: number
}) {
  const size = material.uniforms.uSize.value as number
  return (
    <mesh material={material} position={[at[0], y, at[1]]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={renderOrder}>
      <planeGeometry args={[size, size]} />
    </mesh>
  )
}

function neighborhoodStyle(palette: ScenePalette): MarkerStyle {
  return {
    color: palette.teal,
    stroke: palette.background,
    ringColor: palette.tealBright,
    dotRadius: 0.17,
    strokeWidth: 0.07,
    haloRadius: 0.62,
    haloAlpha: 0.1,
    ringAlpha: 0.5,
    pulseRadius: 1.15,
    pulseAlpha: 0.35,
    size: 2.6,
  }
}

export function NeighborhoodMarkers({ palette, shared }: LayerProps) {
  const timeline = useTimeline()
  const materials = useMemo(
    () => NEIGHBORHOODS.map(() => createMarkerMaterial(neighborhoodStyle(palette), shared)),
    [palette, shared],
  )
  useEffect(() => () => materials.forEach((m) => m.dispose()), [materials])

  useFrame(() => {
    const { total, loop } = timeline.current
    materials.forEach((m, i) => {
      // Pop in during each loop's intro.
      const delay = 0.3 + i * 0.12
      m.uniforms.uScale.value = easeOutBack(progress(loop, delay, 0.7))
      m.uniforms.uOpacity.value = easeOutCubic(progress(loop, delay, 0.35))
      // Slow, staggered "live" pulse.
      const period = 3.6
      m.uniforms.uPulse.value = ((total + i * 0.9) % period) / 2.4
    })
  })

  return (
    <group>
      {NEIGHBORHOODS.map((n, i) => (
        <Marker key={n.name} at={n.position} material={materials[i]} />
      ))}
      <LeaderLines
        points={NEIGHBORHOODS.map((n) => n.position)}
        palette={palette}
        shared={shared}
        opacity={({ loop }) => easeOutCubic(progress(loop, 0.6, 0.6))}
      />
    </group>
  )
}

/** Hairlines rising from each marker to its floating label. */
function LeaderLines({
  points,
  palette,
  shared,
  opacity,
  height = LABEL_HEIGHT,
}: LayerProps & { points: Vec2[]; opacity: (clock: TimelineState) => number; height?: number }) {
  const timeline = useTimeline()
  const geometry = useDisposable(() => {
    const pos: number[] = []
    points.forEach((p) => pos.push(p[0], 0.1, p[1], p[0], height - 0.12, p[1]))
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    return g
  }, [points, height])
  const material = useDisposable(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          ...shared,
          uColor: { value: new THREE.Color(palette.tealBright) },
          uOpacity: { value: 0 },
          uHeight: { value: height },
        },
        vertexShader: /* glsl */ `
          varying float vY;
          void main() {
            vY = position.y;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uColor;
          uniform float uOpacity;
          uniform float uHeight;
          varying float vY;
          void main() {
            float a = mix(0.7, 0.05, vY / uHeight) * uOpacity;
            gl_FragColor = vec4(uColor, a);
            #include <colorspace_fragment>
          }
        `,
        transparent: true,
        depthWrite: false,
      }),
    [palette, shared, height],
  )
  useFrame(() => {
    material.uniforms.uOpacity.value = opacity(timeline.current)
  })
  return <lineSegments geometry={geometry} material={material} renderOrder={3} />
}

/**
 * Vendor pickup point, candidate riders, the assigned rider, the radar sweep,
 * and the drop-off pin for the second half of the story.
 */
export function DispatchMarkers({ palette, shared }: LayerProps) {
  const timeline = useTimeline()

  const vendor = useDisposable(
    () =>
      createMarkerMaterial(
        {
          color: palette.vendor,
          stroke: palette.background,
          ringColor: palette.vendorRing,
          dotRadius: 0.24,
          strokeWidth: 0.08,
          haloRadius: 0.78,
          haloAlpha: 0.08,
          ringAlpha: 0.55,
          pulseRadius: 1.6,
          pulseAlpha: 0.5,
          size: 3.6,
        },
        shared,
      ),
    [palette, shared],
  )
  const radar = useDisposable(
    () =>
      createMarkerMaterial(
        {
          color: palette.tealBright,
          stroke: palette.background,
          ringColor: palette.tealBright,
          dotRadius: 0,
          strokeWidth: 0,
          haloRadius: 0,
          haloAlpha: 0,
          ringAlpha: 0,
          pulseRadius: 11,
          pulseAlpha: 0.75,
          size: 22.5,
        },
        shared,
      ),
    [palette, shared],
  )
  const rider = useDisposable(
    () =>
      createMarkerMaterial(
        {
          color: palette.tealBright,
          stroke: palette.background,
          ringColor: palette.tealBright,
          dotRadius: 0.26,
          strokeWidth: 0.08,
          haloRadius: 0.85,
          haloAlpha: 0.16,
          ringAlpha: 0.7,
          pulseRadius: 1.8,
          pulseAlpha: 0.55,
          size: 4,
        },
        shared,
      ),
    [palette, shared],
  )
  const bikeGlow = useDisposable(
    () =>
      createMarkerMaterial(
        {
          color: palette.teal,
          stroke: palette.background,
          ringColor: palette.tealBright,
          dotRadius: 0,
          strokeWidth: 0,
          haloRadius: 3.4,
          haloAlpha: 0.05,
          ringAlpha: 0.35,
          pulseRadius: 4.6,
          pulseAlpha: 0.5,
          size: 9.6,
        },
        shared,
      ),
    [palette, shared],
  )
  const dropoff = useDisposable(
    () =>
      createMarkerMaterial(
        {
          color: palette.tealBright,
          stroke: palette.background,
          ringColor: palette.tealBright,
          dotRadius: 0.3,
          strokeWidth: 0.09,
          haloRadius: 0.95,
          haloAlpha: 0.14,
          ringAlpha: 0.75,
          pulseRadius: 2.3,
          pulseAlpha: 0.6,
          size: 5,
        },
        shared,
      ),
    [palette, shared],
  )
  const candidates = useMemo(
    () =>
      [...CANDIDATE_RIDERS, RIDER_POINT].map(() =>
        createMarkerMaterial(
          {
            color: palette.candidate,
            stroke: palette.background,
            ringColor: palette.tealBright,
            dotRadius: 0.16,
            strokeWidth: 0.07,
            haloRadius: 0.42,
            haloAlpha: 0.08,
            ringAlpha: 0,
            pulseRadius: 1.1,
            pulseAlpha: 0.8,
            size: 2,
          },
          shared,
        ),
      ),
    [palette, shared],
  )
  useEffect(() => () => candidates.forEach((m) => m.dispose()), [candidates])

  const candidatePositions = useMemo(() => [...CANDIDATE_RIDERS, RIDER_POINT], [])

  useFrame(() => {
    const t = timeline.current.cycle

    // Vendor: pops when the order is created, pulses while it waits for a rider.
    vendor.uniforms.uScale.value = easeOutBack(progress(t, CYCLE.order, 0.6))
    vendor.uniforms.uOpacity.value = envelope(t, CYCLE.order, 0.3, CYCLE.dropoff, 0.7)
    vendor.uniforms.uPulse.value = progress(t, CYCLE.order + 0.1, 1.2)
    vendor.uniforms.uPulse2.value = progress(t, CYCLE.orderCreated, 1.2)

    // Radar sweep from the vendor while searching.
    radar.uniforms.uOpacity.value = t >= CYCLE.searching && t < CYCLE.assigned ? 1 : 0
    radar.uniforms.uPulse.value = progress(t, CYCLE.searching, 1.7)
    radar.uniforms.uPulse2.value = progress(t, CYCLE.searching + 0.6, 1.7)

    // Candidates: fade in as the sweep starts, flash as it passes, fade once matched.
    candidates.forEach((m, i) => {
      const p = candidatePositions[i]
      const isSelected = i === candidates.length - 1
      const dist = Math.hypot(p[0] - VENDOR[0], p[1] - VENDOR[1])
      const hitTime = CYCLE.searching + 1.7 * (dist / 11)
      const appear = easeOutCubic(progress(t, CYCLE.searching - 0.2 + i * 0.08, 0.4))
      const leave = isSelected
        ? progress(t, CYCLE.assigned - 0.1, 0.25)
        : easeInOutCubic(progress(t, CYCLE.assigned + 0.2, 0.6))
      m.uniforms.uOpacity.value = appear * (1 - leave)
      m.uniforms.uScale.value = 0.6 + 0.4 * easeOutBack(progress(t, CYCLE.searching - 0.2 + i * 0.08, 0.5))
      m.uniforms.uPulse.value = progress(t, hitTime, 0.9)
    })

    // Assigned rider marker; it clears as the motorcycle rides over it.
    rider.uniforms.uScale.value = easeOutBack(progress(t, CYCLE.assigned - 0.1, 0.6))
    rider.uniforms.uOpacity.value = envelope(t, CYCLE.assigned - 0.1, 0.25, CYCLE.depart, 0.5)
    const sinceAssigned = t - CYCLE.assigned
    rider.uniforms.uPulse.value = sinceAssigned > 0 && t < CYCLE.dropoff ? (sinceAssigned % 2.2) / 1.5 : 0

    // Halo under the parked motorcycle, until it pulls away.
    bikeGlow.uniforms.uOpacity.value = envelope(t, CYCLE.assigned, 0.5, CYCLE.depart, 0.5)
    bikeGlow.uniforms.uScale.value = 0.9 + 0.1 * easeOutCubic(progress(t, CYCLE.assigned, 0.8))
    bikeGlow.uniforms.uPulse.value = progress(t, CYCLE.assigned + 0.05, 1.4)

    // Drop-off pin: drops in with the scene change, pulses while the rider is
    // on the way, and bursts when the parcel arrives.
    dropoff.uniforms.uScale.value = easeOutBack(progress(t, CYCLE.dropoffPin, 0.6))
    dropoff.uniforms.uOpacity.value = easeOutCubic(progress(t, CYCLE.dropoffPin, 0.3))
    const sincePin = t - CYCLE.dropoffPin
    dropoff.uniforms.uPulse.value = sincePin > 0 ? (sincePin % 1.8) / 1.3 : 0
    dropoff.uniforms.uPulse2.value = progress(t, CYCLE.arrive, 1.5)
  })

  return (
    <group>
      <Marker at={VENDOR} material={radar} y={0.008} renderOrder={2} />
      <Marker at={BIKE.position} material={bikeGlow} y={0.006} renderOrder={2} />
      {candidatePositions.map((p, i) => (
        <Marker key={`${p[0]},${p[1]}`} at={p} material={candidates[i]} renderOrder={3} />
      ))}
      <Marker at={VENDOR} material={vendor} y={0.02} renderOrder={5} />
      <Marker at={RIDER_POINT} material={rider} y={0.02} renderOrder={5} />
      <Marker at={DROPOFF} material={dropoff} y={0.02} renderOrder={5} />
      <LeaderLines
        points={[VENDOR]}
        palette={palette}
        shared={shared}
        height={ORDER_LABEL_HEIGHT}
        opacity={({ cycle }) => envelope(cycle, CYCLE.order + 0.15, 0.4, CYCLE.dropoff, 0.5)}
      />
      <LeaderLines
        points={[RIDER_POINT]}
        palette={palette}
        shared={shared}
        height={RIDER_LABEL_HEIGHT}
        opacity={({ cycle }) => envelope(cycle, CYCLE.assigned + 0.1, 0.4, CYCLE.dropoff, 0.5)}
      />
    </group>
  )
}

/* ------------------------------------------------------------------------ */
/* Route                                                                     */
/* ------------------------------------------------------------------------ */

/** Vendor → rider: drawn when the rider is matched, cleared at the scene change. */
export function Route({ palette, shared }: LayerProps) {
  const timeline = useTimeline()
  const route = useMemo(() => createRouteGeometry(buildRoutePoints()), [])
  useEffect(() => () => route.geometry.dispose(), [route])
  const material = useDisposable(() => createRouteMaterial(palette, shared), [palette, shared])

  useFrame(() => {
    const t = timeline.current.cycle
    const draw = easeInOutCubic(progress(t, CYCLE.routing, CYCLE.routeDuration))
    material.uniforms.uHead.value = draw * route.length
    material.uniforms.uHeadGlow.value = envelope(t, CYCLE.routing, 0.3, CYCLE.routing + CYCLE.routeDuration - 0.1, 0.5)
    material.uniforms.uOpacity.value = envelope(t, CYCLE.routing, 0.15, CYCLE.dropoff, 0.6)
  })

  return <mesh geometry={route.geometry} material={material} position={[0, 0.016, 0]} renderOrder={4} />
}

/** Motorcycle → drop-off: drawn once the address is known, dimming behind the bike as it rides. */
export function DeliveryRoute({ palette, shared }: LayerProps) {
  const timeline = useTimeline()
  const route = useMemo(() => createRouteGeometry(buildRidePoints()), [])
  useEffect(() => () => route.geometry.dispose(), [route])
  const material = useDisposable(() => createRouteMaterial(palette, shared), [palette, shared])

  useFrame(() => {
    const t = timeline.current.cycle
    const draw = easeInOutCubic(progress(t, CYCLE.deliveryRoute, CYCLE.deliveryRouteDuration))
    material.uniforms.uHead.value = draw * route.length
    material.uniforms.uHeadGlow.value = envelope(
      t,
      CYCLE.deliveryRoute,
      0.3,
      CYCLE.deliveryRoute + CYCLE.deliveryRouteDuration - 0.1,
      0.5,
    )
    material.uniforms.uPassed.value = rideProgressAt(t) * route.length
    material.uniforms.uOpacity.value = easeOutCubic(progress(t, CYCLE.deliveryRoute, 0.15))
  })

  return <mesh geometry={route.geometry} material={material} position={[0, 0.017, 0]} renderOrder={4} />
}
