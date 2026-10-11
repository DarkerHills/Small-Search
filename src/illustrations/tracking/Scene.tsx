import { useFrame, useThree } from '@react-three/fiber'
import { useCallback, useEffect, useMemo, useRef, type RefObject } from 'react'
import * as THREE from 'three'
import type { FocusItem } from '../../delivery-hero/config/camera'
import { easeInOutCubic, easeOutBack, easeOutCubic, envelope, lerp, progress } from '../../delivery-hero/lib/math'
import { TimelineContext, type TimelineState, useTimeline } from '../../delivery-hero/lib/timelineContext'
import { createSharedUniforms, type SharedUniforms } from '../../delivery-hero/shaders/common'
import { createMarkerMaterial } from '../../delivery-hero/shaders/markerMaterial'
import { createRouteGeometry, createRouteMaterial } from '../../delivery-hero/shaders/routeMaterial'
import { v3, type Vec2 } from '../kit/city'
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
  DESTINATION,
  DROPOFF_STOP,
  generateBuildings,
  HOUSE,
  lightPositions,
  PARCEL_SPOT,
  ROAD_ARCS,
  ROAD_SEGMENTS,
  routePoints,
  SHOP,
  treePositions,
  WAYPOINTS,
} from './config'
import { BADGE_HEIGHT, CARD_HEIGHT, CARDS, Labels, placementAt } from './Labels'
import { Bridge, House, River, Shop, Streetlights, Trees } from './Props'
import { routeProgressAt, T, TEMPO } from './timeline'

type Shared = { shared: SharedUniforms }

/** Pins float just above the roofs they mark. */
const SHOP_PIN_Y = SHOP.height + 0.05
const HOUSE_PIN_Y = HOUSE.height + 0.75
const PIN_SCALE = 1.3

/** Story time at which the van passes a fraction of the route. */
function passTime(u: number) {
  for (let t = T.depart; t <= T.arrive; t += 0.01) if (routeProgressAt(t) >= u) return t
  return T.arrive
}

/* ------------------------------------------------------------------------ */
/* Framing                                                                   */
/* ------------------------------------------------------------------------ */

/**
 * Two shots the camera blends between as the van travels. Wide frames: the
 * whole trip, and its second half for a gentle drift towards the house.
 * Small frames: the first and second halves of the trip, so the camera
 * follows the van and the scene stays large enough to read. The card is kept
 * in frame wherever the van is when each shot is in use.
 */
function framing(route: THREE.Curve<THREE.Vector3>) {
  const at = (u: number): Vec2 => {
    const p = route.getPointAt(u)
    return [p.x, p.z]
  }
  const ground = (p: Vec2, e = 24): FocusItem => ({ point: v3(p), extent: [e, e, e, e] })
  const span = (from: number, to: number, steps: number) => Array.from({ length: steps + 1 }, (_, i) => from + ((to - from) * i) / steps)
  return (unit: number, compact: boolean): [FocusItem[], FocusItem[]] => {
    const size = compact ? CARDS.track.compact : CARDS.track.full
    const card = (u: number) => cardItem(at(u), CARD_HEIGHT, size, unit, placementAt(u))
    const pickup: FocusItem[] = [{ point: v3(SHOP.center, SHOP_PIN_Y + 1), extent: [24, 24, 24, 24] }, ground(PARCEL_SPOT)]
    const destination: FocusItem[] = [
      ground(DESTINATION),
      ground(DROPOFF_STOP),
      { point: v3(HOUSE.center, BADGE_HEIGHT), extent: [24, 40, 24, 0] },
      ...[0.79, 0.8, 0.9, 1].map(card),
    ]
    if (compact) {
      const first = [...pickup, ...span(0, 0.6, 6).map((u) => ground(at(u))), ...span(0, 0.6, 6).map(card)]
      const second = [...destination, ...span(0.4, 1, 6).map((u) => ground(at(u))), ...span(0.4, 0.78, 4).map(card)]
      return [first, second]
    }
    const whole: FocusItem[] = [
      ...pickup,
      ...destination,
      ...span(0, 0.75, 3).map((u) => ground(at(u))),
      ...[0, 0.15, 0.3, 0.45, 0.6, 0.7].map(card),
    ]
    const second: FocusItem[] = [...destination, ...[0.45, 0.6, 0.8].map((u) => ground(at(u))), ...[0.45, 0.55, 0.7].map(card)]
    return [whole, second]
  }
}

/* ------------------------------------------------------------------------ */
/* 01 Pickup                                                                 */
/* ------------------------------------------------------------------------ */

/** The parcel waiting outside the shop, the pin rising over it, and the van loading it. */
function Pickup({ shared, van }: Shared & { van: RefObject<THREE.Group | null> }) {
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
    const load = easeInOutCubic(progress(t, T.load, T.loadDuration))
    p.visible = t >= T.parcel && load < 1
    p.position.set(PARCEL_SPOT[0], 0.18, PARCEL_SPOT[1])
    p.rotation.y = 0.35
    const vehicle = van.current
    if (vehicle && load > 0) {
      cargo.set(-0.3, 0.9, 0).applyMatrix4(vehicle.matrixWorld)
      p.position.lerp(cargo, load)
    }
    p.scale.setScalar(Math.max(0.0001, 0.5 * easeOutBack(progress(t, T.parcel, 0.6)) * (1 - load)))

    // The pin rises out of the roof and keeps marking the pickup point for the whole trip.
    const rise = easeOutCubic(progress(t, T.pin, 0.8))
    q.visible = t >= T.pin
    q.position.set(SHOP.center[0], SHOP_PIN_Y + rise * 0.25 + Math.sin(total * 1.7) * 0.04, SHOP.center[1])
    q.scale.setScalar(Math.max(0.0001, PIN_SCALE * easeOutBack(progress(t, T.pin, 0.6))))

    rings.uniforms.uOpacity.value = envelope(t, T.parcel, 0.4, T.load, 0.4)
    rings.uniforms.uScale.value = easeOutCubic(progress(t, T.parcel, 0.7))
    rings.uniforms.uPulse.value = t > T.pin ? ((t - T.pin) % 1.6) / 1.3 : 0
  })

  return (
    <>
      <Marker at={PARCEL_SPOT} material={rings} y={0.012} renderOrder={3} />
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
/* 02 Route                                                                  */
/* ------------------------------------------------------------------------ */

/**
 * The route draws itself to the customer, dims behind the van as it goes,
 * then lights up end to end when the parcel is delivered.
 */
function Route({ points, shared }: Shared & { points: THREE.Vector3[] }) {
  const timeline = useTimeline()
  const route = useMemo(() => createRouteGeometry(points), [points])
  useEffect(() => () => route.geometry.dispose(), [route])
  const material = useDisposable(() => createRouteMaterial(PALETTE, shared), [shared])
  useFrame(() => {
    const t = timeline.current.loop
    const u = material.uniforms
    u.uHead.value = easeInOutCubic(progress(t, T.route, T.routeDuration)) * route.length
    u.uHeadGlow.value = Math.max(envelope(t, T.route, 0.3, T.route + T.routeDuration - 0.1, 0.5), envelope(t, T.delivered, 0.3, T.delivered + 1.2, 0.8))
    const relit = easeInOutCubic(progress(t, T.delivered + 0.1, 1.1))
    u.uPassed.value = routeProgressAt(t) * route.length * (1 - relit)
    u.uOpacity.value = envelope(t, T.route, 0.15, T.curtain + 1, 0.6)
  })
  // Lifted clear of the bridge deck.
  return <mesh geometry={route.geometry} material={material} position={[0, 0.05, 0]} renderOrder={5} />
}

/** Checkpoints along the route: dim until the van passes, then a flash and they stay lit. */
function Waypoint({ u, route, shared }: Shared & { u: number; route: THREE.Curve<THREE.Vector3> }) {
  const timeline = useTimeline()
  const material = useDisposable(
    () => createMarkerMaterial(dotRing({ dotRadius: 0.2, strokeWidth: 0.07, haloRadius: 0.6, pulseRadius: 1.8, size: 4 }), shared),
    [shared],
  )
  const at = useMemo<Vec2>(() => {
    const p = route.getPointAt(u)
    return [p.x, p.z]
  }, [route, u])
  const passed = useMemo(() => passTime(u), [u])
  // When the drawing route reaches this point.
  const drawn = T.route + T.routeDuration * u
  useFrame(() => {
    const t = timeline.current.loop
    const lit = progress(t, passed, 0.3)
    material.uniforms.uScale.value = easeOutBack(progress(t, drawn, 0.5)) * lerp(0.8, 1, lit)
    material.uniforms.uOpacity.value = lerp(0.4, 1, lit) * envelope(t, drawn, 0.3, T.curtain, 0.5)
    material.uniforms.uPulse2.value = t >= passed ? progress(t, passed, 1.1) : 0
  })
  return <Marker at={at} material={material} y={0.06} renderOrder={6} />
}

/* ------------------------------------------------------------------------ */
/* 03 The van and its tracking marker                                        */
/* ------------------------------------------------------------------------ */

/** The van pulls up from the side street, waits while the parcel is loaded, then makes the trip. */
function useVan() {
  const arrive = useMemo(curves.in, [])
  const route = useMemo(curves.route, [])
  return useCallback(
    (t: number): Drive => {
      if (t >= T.depart) return { curve: route, u: routeProgressAt(t), moving: t < T.arrive, visible: true }
      const p = progress(t, T.vanIn, T.vanInTravel)
      return { curve: arrive, u: 1 - (1 - p) * (1 - p), moving: t >= T.vanIn && t < T.vanIn + T.vanInTravel, visible: t >= T.vanIn }
    },
    [arrive, route],
  )
}

/** A teal ring under the van while it is on its way: the live position the customer sees. */
function Tracker({ van, shared }: Shared & { van: RefObject<THREE.Group | null> }) {
  const timeline = useTimeline()
  const material = useDisposable(() => createMarkerMaterial(ring({ haloRadius: 1.15, haloAlpha: 0.14, ringAlpha: 0.6, pulseRadius: 2.5, size: 5.6 }), shared), [shared])
  const mesh = useRef<THREE.Mesh>(null)
  useFrame(() => {
    const t = timeline.current.loop
    const vehicle = van.current
    if (!vehicle || !mesh.current) return
    mesh.current.position.set(vehicle.position.x, 0.06, vehicle.position.z)
    material.uniforms.uOpacity.value = envelope(t, T.pickedUp, 0.4, T.delivered, 0.6)
    material.uniforms.uScale.value = easeOutCubic(progress(t, T.pickedUp, 0.6))
    material.uniforms.uPulse.value = t > T.pickedUp ? ((t - T.pickedUp) % 1.4) / 1.1 : 0
  })
  const size = material.uniforms.uSize.value as number
  return (
    <mesh ref={mesh} material={material} rotation={[-Math.PI / 2, 0, 0]} renderOrder={4}>
      <planeGeometry args={[size, size]} />
    </mesh>
  )
}

/** Brand stripe lights up once the parcel is on board. */
const stripe = (t: number) => lerp(0.15, 1.5, easeOutCubic(progress(t, T.pickedUp, 0.6)))

/* ------------------------------------------------------------------------ */
/* 04–05 Destination                                                         */
/* ------------------------------------------------------------------------ */

/**
 * The customer's door: a marker that appears as the route reaches it,
 * brightens as the van gets close and bursts on delivery, a pin over the roof
 * (replaced by the check), and a teal light that washes over the house.
 */
function Destination({ shared }: Shared) {
  const timeline = useTimeline()
  const marker = useDisposable(() => createMarkerMaterial(dotRing({ pulseRadius: 2.8 }), shared), [shared])
  const pin = useRef<THREE.Group>(null)
  const light = useRef<THREE.PointLight>(null)
  useFrame(() => {
    const { total, loop: t } = timeline.current
    const near = easeOutCubic(progress(t, T.near, 0.8))
    const done = progress(t, T.delivered, 1.4)
    marker.uniforms.uScale.value = easeOutBack(progress(t, T.destination, 0.6)) * lerp(1, 1.15, near)
    marker.uniforms.uOpacity.value = lerp(0.65, 1, near) * envelope(t, T.destination, 0.3, T.curtain, 0.5)
    // Pulses quicken as the van approaches.
    const period = lerp(2, 1.2, near)
    marker.uniforms.uPulse.value = t > T.destination && t < T.delivered ? ((t - T.destination) % period) / (period * 0.8) : 0
    marker.uniforms.uPulse2.value = done > 0 ? done : 0
    const p = pin.current
    if (p) {
      const gone = easeInOutCubic(progress(t, T.delivered, 0.35))
      p.visible = t >= T.destination && gone < 1
      p.scale.setScalar(Math.max(0.0001, PIN_SCALE * easeOutBack(progress(t, T.destination + 0.1, 0.6)) * lerp(1, 1.2, near) * (1 - gone)))
      p.position.set(HOUSE.center[0], HOUSE_PIN_Y + Math.sin(total * 1.8) * 0.05, HOUSE.center[1])
    }
    if (light.current) {
      const flash = Math.exp(-Math.max(0, t - T.delivered) * 2.2) * (t >= T.delivered ? 1 : 0)
      light.current.intensity = (lerp(1.5, 6, near) + flash * 8) * envelope(t, T.destination, 0.6, T.curtain, 0.5)
    }
  })
  return (
    <>
      <Marker at={DESTINATION} material={marker} y={0.03} renderOrder={6} />
      <group ref={pin} visible={false}>
        <PinMesh />
      </group>
      <pointLight ref={light} position={[DESTINATION[0] - 0.1, 2.4, DESTINATION[1] + 1.8]} color="#00e0b0" intensity={0} distance={7} decay={2} />
    </>
  )
}

/* ------------------------------------------------------------------------ */

export function TrackingScene({ staticTime, parallax, overlay }: { staticTime?: number; parallax: boolean; overlay: RefObject<HTMLDivElement | null> }) {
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
  const vanRef = useRef<THREE.Group>(null)

  const compact = width > 0 && width < COMPACT_WIDTH
  const buildings = useMemo(() => generateBuildings(compact), [compact])
  const trees = useMemo(() => treePositions(compact), [compact])
  const lights = useMemo(lightPositions, [])
  const points = useMemo(routePoints, [])
  const route = useMemo(curves.route, [])
  const shots = useMemo(() => framing(route), [route])

  const still = staticTime !== undefined
  const blend = useCallback(
    (t: number) => {
      // Small frames follow the van from one half of the trip to the other and stay on the house.
      if (compact) return THREE.MathUtils.smoothstep(routeProgressAt(t), 0.25, 0.7)
      // Wide frames drift towards the house as the van nears it, then ease back out after the drop.
      if (still) return 0
      const follow = THREE.MathUtils.smoothstep(routeProgressAt(t), 0.2, 0.8)
      return 0.6 * follow * (1 - easeInOutCubic(progress(t, T.settle, 2)))
    },
    [compact, still],
  )
  const dolly = useCallback(
    (t: number) => {
      if (still) return 1
      const open = lerp(1.05, 1, easeInOutCubic(progress(t, 0, T.depart)))
      const push = lerp(1, 0.96, easeInOutCubic(progress(t, T.depart, T.arrive - T.depart)))
      const out = lerp(1, 1.07, easeInOutCubic(progress(t, T.settle, T.curtain + T.curtainDuration - T.settle)))
      return open * push * out
    },
    [still],
  )
  const drive = useVan()

  return (
    <TimelineContext.Provider value={clock}>
      <Backdrop />
      <TimelineDriver clock={clock} shared={shared} staticTime={staticTime} length={T.length} tempo={TEMPO} reveal={T.reveal} />
      <CameraRig parallax={parallax && !still} overlay={overlay} focus={shots} blend={blend} dolly={dolly} />
      <Lighting />

      <Ground shared={shared} segments={ROAD_SEGMENTS} arcs={ROAD_ARCS} />
      <River shared={shared} />
      <GlowDisc at={[-1, 1]} radius={17} color="#00e0b0" alpha={0.06} shared={shared} />
      <GlowDisc at={[10, -14]} radius={14} color="#1173ac" alpha={0.1} shared={shared} />
      <City shared={shared} buildings={buildings} windows />
      <Bridge />
      <Trees positions={trees} />
      <Streetlights positions={lights} />
      <Shop />
      <House />

      <Pickup shared={shared} van={vanRef} />
      <Route points={points} shared={shared} />
      {WAYPOINTS.map((u) => (
        <Waypoint key={u} u={u} route={route} shared={shared} />
      ))}
      <Destination shared={shared} />
      <Tracker van={vanRef} shared={shared} />
      <DrivenVehicle kind="panel" soft={soft} drive={drive} stripe={stripe} vehicleRef={vanRef} />

      <OverlayContext.Provider value={overlay}>
        <Labels drive={drive} />
      </OverlayContext.Provider>
      <Curtain start={T.curtain} duration={T.curtainDuration} />
    </TimelineContext.Provider>
  )
}
