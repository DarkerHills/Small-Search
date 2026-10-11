import { useFrame, useThree } from '@react-three/fiber'
import { useCallback, useEffect, useMemo, useRef, type RefObject } from 'react'
import * as THREE from 'three'
import type { FocusItem } from '../../delivery-hero/config/camera'
import { easeInOutCubic, easeOutBack, easeOutCubic, envelope, lerp, progress } from '../../delivery-hero/lib/math'
import { TimelineContext, type TimelineState, useTimeline } from '../../delivery-hero/lib/timelineContext'
import { createSharedUniforms, type SharedUniforms } from '../../delivery-hero/shaders/common'
import { createMarkerMaterial } from '../../delivery-hero/shaders/markerMaterial'
import { createRouteGeometry, createRouteMaterial } from '../../delivery-hero/shaders/routeMaterial'
import { v3 } from '../kit/city'
import { OverlayContext } from '../kit/labels'
import {
  Backdrop,
  CameraRig,
  cardItem,
  City,
  COMPACT_WIDTH,
  Curtain,
  dotRing,
  type Drive,
  DrivenVehicle,
  GlowDisc,
  Ground,
  Lighting,
  Marker,
  PALETTE,
  ParcelMesh,
  PinMesh,
  ring,
  TimelineDriver,
  useDisposable,
  useSoftMaterials,
} from '../kit/scene'
import {
  curves,
  ELECTRONICS_DROP,
  generateBuildings,
  HUB,
  NEW_REQUEST,
  PANEL_ANCHOR,
  PHARMACY,
  type Request,
  REQUESTS,
  RESTAURANT,
  riderPoints,
  ROAD_ARCS,
  ROAD_SEGMENTS,
  routeAOnPoints,
  routeAPoints,
  routeBPoints,
} from './config'
import { Hub } from './Hub'
import { CARDS, Labels, PILL_HEIGHT } from './Labels'
import { T, TEMPO } from './timeline'

type Shared = { shared: SharedUniforms }

/* ------------------------------------------------------------------------ */
/* Framing: one composition with every request, the hub and the panel       */
/* ------------------------------------------------------------------------ */

function focus(unit: number, compact: boolean): FocusItem[] {
  const size = compact ? 'compact' : 'full'
  const requests = compact ? REQUESTS.filter((r) => !r.optional) : [...REQUESTS, NEW_REQUEST]
  const items: FocusItem[] = [
    { point: v3(HUB.center), extent: [40, 40, 40, 40] },
    { point: v3(HUB.center, HUB.height), extent: [40, 40, 40, 40] },
    { point: v3(ELECTRONICS_DROP), extent: [30, 30, 30, 30] },
    cardItem(PANEL_ANCHOR, 0, CARDS.panel[size], unit),
    cardItem(RESTAURANT.pin, PILL_HEIGHT, CARDS.request[size], unit),
  ]
  for (const r of requests) {
    items.push({ point: v3(r.pin), extent: [24, 24, 24, 24] })
    items.push(cardItem(r.pin, PILL_HEIGHT, CARDS.pill[size], unit))
  }
  return items
}

/* ------------------------------------------------------------------------ */
/* Requests                                                                  */
/* ------------------------------------------------------------------------ */

/**
 * A business with a delivery waiting: pulsing rings on the kerb, a parcel and
 * a teal pin above it. `collect` is when a vehicle picks the parcel up.
 */
function RequestMarker({
  request,
  appear,
  collect,
  vehicle,
  shared,
}: Shared & { request: Request; appear: number; collect?: number; vehicle?: RefObject<THREE.Group | null> }) {
  const timeline = useTimeline()
  const rings = useDisposable(() => createMarkerMaterial(ring({ haloRadius: 0.9, pulseRadius: 2.2, size: 5 }), shared), [shared])
  const parcel = useRef<THREE.Group>(null)
  const pin = useRef<THREE.Group>(null)
  const cargo = useMemo(() => new THREE.Vector3(), [])

  useFrame(() => {
    const { total, loop: t } = timeline.current
    const p = parcel.current
    const q = pin.current
    if (!p || !q) return
    const pop = easeOutBack(progress(t, appear, 0.6))
    const load = collect === undefined ? 0 : easeInOutCubic(progress(t, collect, T.loadDuration))
    const bob = Math.sin(total * 1.7 + appear * 3) * 0.05

    p.visible = t >= appear && load < 1
    p.position.set(request.pin[0], 0.26, request.pin[1])
    p.rotation.y = 0.4
    // Collected: the parcel moves into the van and shrinks away.
    const van = vehicle?.current
    if (van && load > 0) {
      cargo.set(-0.3, 0.9, 0).applyMatrix4(van.matrixWorld)
      p.position.lerp(cargo, load)
    }
    p.scale.setScalar(Math.max(0.0001, 0.55 * pop * (1 - load)))

    q.visible = t >= appear && load < 1
    q.position.set(request.pin[0], 0.75 + bob, request.pin[1])
    q.scale.setScalar(Math.max(0.0001, pop * (1 - load)))

    rings.uniforms.uOpacity.value = envelope(t, appear, 0.4, collect ?? T.curtain, 0.4)
    rings.uniforms.uScale.value = easeOutCubic(progress(t, appear, 0.7))
    rings.uniforms.uPulse.value = t > appear ? ((t - appear) % 2.1) / 1.7 : 0
  })

  return (
    <>
      <Marker at={request.pin} material={rings} y={0.012} renderOrder={3} />
      <group ref={parcel} visible={false}>
        <ParcelMesh />
      </group>
      <group ref={pin} visible={false}>
        <PinMesh />
      </group>
    </>
  )
}

/* ------------------------------------------------------------------------ */
/* Routes                                                                    */
/* ------------------------------------------------------------------------ */

/**
 * A route that draws itself from `draw`, dims behind its vehicle as it goes
 * (`passed`, 0..1 of the route) and fades out at `fade`.
 */
function Route({
  points,
  draw,
  duration,
  passed,
  fade,
  shared,
}: Shared & { points: THREE.Vector3[]; draw: number; duration: number; passed?: (t: number) => number; fade?: number }) {
  const timeline = useTimeline()
  const route = useMemo(() => createRouteGeometry(points), [points])
  useEffect(() => () => route.geometry.dispose(), [route])
  const material = useDisposable(() => createRouteMaterial(PALETTE, shared), [shared])
  useFrame(() => {
    const t = timeline.current.loop
    material.uniforms.uHead.value = easeInOutCubic(progress(t, draw, duration)) * route.length
    material.uniforms.uHeadGlow.value = envelope(t, draw, 0.3, draw + duration - 0.1, 0.5)
    material.uniforms.uPassed.value = (passed?.(t) ?? 0) * route.length
    material.uniforms.uOpacity.value = envelope(t, draw, 0.15, fade ?? T.curtain + 1, 0.6)
  })
  return <mesh geometry={route.geometry} material={material} position={[0, 0.016, 0]} renderOrder={5} />
}

/* ------------------------------------------------------------------------ */
/* Vehicles                                                                  */
/* ------------------------------------------------------------------------ */

/** Van A: parked in its bay, out to the restaurant once the bid is won, then on its way. */
function useVanA() {
  const parked = useMemo(curves.parkedA, [])
  const a = useMemo(curves.a, [])
  const on = useMemo(curves.aOn, [])
  return useCallback(
    (t: number): Drive => {
      if (t >= T.vanAOn) return { curve: on, u: easeInOutCubic(progress(t, T.vanAOn, T.vanAOnTravel)), moving: t < T.vanAOn + T.vanAOnTravel, visible: true }
      if (t >= T.vanA) return { curve: a, u: easeInOutCubic(progress(t, T.vanA, T.vanATravel)), moving: t < T.loadA, visible: true }
      return { curve: parked, u: 1, moving: false, visible: true }
    },
    [parked, a, on],
  )
}

/** Van B: parked until the pharmacy job comes in, then out to the pharmacy. */
function useVanB() {
  const parked = useMemo(curves.parkedB, [])
  const b = useMemo(curves.b, [])
  return useCallback(
    (t: number): Drive =>
      t >= T.vanB
        ? { curve: b, u: easeInOutCubic(progress(t, T.vanB, T.vanBTravel)), moving: t < T.loadB, visible: true }
        : { curve: parked, u: 1, moving: false, visible: true },
    [parked, b],
  )
}

/** The courier: rides in from the top of the map and finishes an electronics delivery. */
function useRider() {
  const route = useMemo(curves.rider, [])
  return useCallback(
    (t: number): Drive => ({
      curve: route,
      u: easeInOutCubic(progress(t, T.rider, T.riderTravel)),
      moving: t >= T.rider && t < T.delivered,
      visible: t >= T.rider,
    }),
    [route],
  )
}

/** Brand stripes light up as each vehicle is given a job. */
const lightUp = (from: number) => (t: number) => lerp(0.15, 1.5, easeOutCubic(progress(t, from, 0.6)))

/* ------------------------------------------------------------------------ */
/* Drop-off                                                                  */
/* ------------------------------------------------------------------------ */

function ElectronicsDrop({ shared }: Shared) {
  const timeline = useTimeline()
  const marker = useDisposable(() => createMarkerMaterial(dotRing(), shared), [shared])
  const pin = useRef<THREE.Group>(null)
  useFrame(() => {
    const { total, loop: t } = timeline.current
    const appear = T.rider + 0.4
    marker.uniforms.uScale.value = easeOutBack(progress(t, appear, 0.6))
    marker.uniforms.uOpacity.value = easeOutCubic(progress(t, appear, 0.3))
    marker.uniforms.uPulse.value = t > appear && t < T.delivered ? ((t - appear) % 1.8) / 1.3 : 0
    marker.uniforms.uPulse2.value = progress(t, T.delivered, 1.4)
    const p = pin.current
    if (!p) return
    p.visible = t >= appear
    p.scale.setScalar(Math.max(0.0001, easeOutBack(progress(t, appear + 0.1, 0.6))))
    p.position.set(ELECTRONICS_DROP[0], 0.05 + Math.sin(total * 1.8) * 0.05, ELECTRONICS_DROP[1])
  })
  return (
    <>
      <Marker at={ELECTRONICS_DROP} material={marker} renderOrder={6} />
      <group ref={pin} visible={false}>
        <PinMesh />
      </group>
    </>
  )
}

/* ------------------------------------------------------------------------ */

export function OperationsScene({ staticTime, parallax, overlay }: { staticTime?: number; parallax: boolean; overlay: RefObject<HTMLDivElement | null> }) {
  const width = useThree((s) => s.size.width)
  const shared = useMemo(() => {
    const s = createSharedUniforms(PALETTE.background)
    s.uVignetteCenter.value.set(0, 0)
    s.uVignette.value.z = 0.95
    s.uVignette.value.w = 1.1
    return s
  }, [])
  const clock = useRef<TimelineState>({ total: 0, loop: 0, cycle: 0 })
  const soft = useSoftMaterials()
  const vanARef = useRef<THREE.Group>(null)
  const vanBRef = useRef<THREE.Group>(null)

  const compact = width > 0 && width < COMPACT_WIDTH
  const buildings = useMemo(() => generateBuildings(compact), [compact])
  const shots = useCallback((unit: number, isCompact: boolean): [FocusItem[], FocusItem[]] => {
    const items = focus(unit, isCompact)
    return [items, items]
  }, [])
  const still = useCallback(() => 0, [])
  // A slow push-in over the loop; the curtain hides the reset.
  const dolly = useCallback((t: number) => lerp(1.06, 1, easeInOutCubic(progress(t, 0, T.curtain))), [])

  const driveA = useVanA()
  const driveB = useVanB()
  const driveRider = useRider()
  const routeA = useMemo(routeAPoints, [])
  const routeAOn = useMemo(routeAOnPoints, [])
  const routeB = useMemo(routeBPoints, [])
  const rider = useMemo(riderPoints, [])

  return (
    <TimelineContext.Provider value={clock}>
      <Backdrop />
      <TimelineDriver clock={clock} shared={shared} staticTime={staticTime} length={T.length} tempo={TEMPO} reveal={T.reveal} />
      <CameraRig parallax={parallax && staticTime === undefined} overlay={overlay} focus={shots} blend={still} dolly={dolly} />
      <Lighting accent={{ position: [HUB.center[0] + 2, HUB.height + 2.2, HUB.center[1] + 1.5], intensity: 10 }} />

      <Ground shared={shared} segments={ROAD_SEGMENTS} arcs={ROAD_ARCS} />
      <GlowDisc at={[HUB.center[0] + 1, HUB.center[1]]} radius={10} color="#00e0b0" alpha={0.12} shared={shared} />
      <GlowDisc at={[-12, -14]} radius={18} color="#1173ac" alpha={0.12} shared={shared} />
      <City shared={shared} buildings={buildings} windows />
      <Hub />

      <RequestMarker request={RESTAURANT} appear={T.requests[0]} collect={T.loadA} vehicle={vanARef} shared={shared} />
      <RequestMarker request={PHARMACY} appear={T.requests[1]} collect={T.loadB} vehicle={vanBRef} shared={shared} />
      {!compact && (
        <>
          <RequestMarker request={REQUESTS[2]} appear={T.requests[2]} shared={shared} />
          <RequestMarker request={NEW_REQUEST} appear={T.newRequest} shared={shared} />
        </>
      )}

      <Route points={routeA} draw={T.routeA} duration={T.routeDuration} passed={(t) => easeInOutCubic(progress(t, T.vanA, T.vanATravel))} fade={T.vanAOn} shared={shared} />
      <Route points={routeAOn} draw={T.vanAOn - 0.5} duration={0.9} passed={(t) => easeInOutCubic(progress(t, T.vanAOn, T.vanAOnTravel))} shared={shared} />
      <Route points={routeB} draw={T.routeB} duration={T.routeDuration} passed={(t) => easeInOutCubic(progress(t, T.vanB, T.vanBTravel))} shared={shared} />
      <Route points={rider} draw={T.rider} duration={1.2} passed={(t) => easeInOutCubic(progress(t, T.rider, T.riderTravel))} fade={T.delivered + 0.6} shared={shared} />

      <DrivenVehicle kind="panel" soft={soft} drive={driveA} stripe={lightUp(T.accepted)} vehicleRef={vanARef} />
      <DrivenVehicle kind="city" soft={soft} drive={driveB} stripe={lightUp(T.pharmacyAccepted)} vehicleRef={vanBRef} />
      <DrivenVehicle kind="scooter" soft={soft} drive={driveRider} stripe={lightUp(T.rider)} />
      <ElectronicsDrop shared={shared} />

      <OverlayContext.Provider value={overlay}>
        <Labels compact={compact} />
      </OverlayContext.Provider>
      <Curtain start={T.curtain} duration={T.curtainDuration} />
    </TimelineContext.Provider>
  )
}
