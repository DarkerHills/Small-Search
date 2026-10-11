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
  type SoftMaterials,
  TimelineDriver,
  useDisposable,
  useSoftMaterials,
  vehicleItems,
} from '../kit/scene'
import { VEHICLE_SIZE } from '../kit/Vehicles'
import {
  arrivalPath,
  CHOSEN,
  deliveryPath,
  deliveryRoutePoints,
  DESTINATION,
  generateBuildings,
  offerRoutePoints,
  PARCEL,
  PARCEL_HEIGHT,
  pickupPath,
  type Provider,
  PROVIDERS,
  ROAD_ARCS,
  ROAD_SEGMENTS,
} from './config'
import { BUDGET_HEIGHT, CARD_HEIGHT, CARDS, CHIP_HEIGHT, Labels } from './Labels'
import { T, TEMPO } from './timeline'

type Shared = { shared: SharedUniforms }

/* ------------------------------------------------------------------------ */
/* Framing                                                                   */
/* ------------------------------------------------------------------------ */

/** The offers shot: the parcel and its card, and every provider with its card. */
function compareFocus(providers: Provider[], unit: number, compact: boolean): FocusItem[] {
  const size = compact ? 'compact' : 'full'
  const items: FocusItem[] = [{ point: v3(PARCEL), extent: [24, 24, 24, 24] }, cardItem(PARCEL, BUDGET_HEIGHT, CARDS.budget[size], unit)]
  for (const p of providers) {
    items.push(...vehicleItems(p.stop, VEHICLE_SIZE[p.vehicle]))
    items.push(cardItem(p.stop, p.card === 'below' ? 0 : CARD_HEIGHT, CARDS.offer[size], unit, p.card))
  }
  return items
}

/** The delivery shot: the parcel, the whole ride, the drop-off, and the chip over the van. */
function deliveryFocus(unit: number, compact: boolean): FocusItem[] {
  const size = compact ? 'compact' : 'full'
  const items: FocusItem[] = [{ point: v3(PARCEL), extent: [20, 20, 20, 20] }]
  const curve = deliveryPath()
  for (let i = 0; i <= 12; i++) {
    const p = curve.getPointAt(i / 12)
    items.push(...vehicleItems([p.x, p.z], VEHICLE_SIZE.box))
  }
  items.push({ point: v3(DESTINATION), extent: [30, 30, 30, 30] })
  const end = curve.getPointAt(1)
  items.push(cardItem([end.x, end.z], CHIP_HEIGHT, CARDS.chip[size], unit))
  return items
}

/* ------------------------------------------------------------------------ */
/* Parcel                                                                    */
/* ------------------------------------------------------------------------ */

/** The parcel is the illustration's anchor: drawn larger than life next to the vans. */
const PARCEL_SCALE = 1.4

function Parcel({ shared, chosenVan }: Shared & { chosenVan: RefObject<THREE.Group | null> }) {
  const timeline = useTimeline()
  const group = useRef<THREE.Group>(null)
  const pin = useRef<THREE.Group>(null)
  const rings = useDisposable(() => createMarkerMaterial(ring({ haloRadius: 1.35, pulseRadius: 3.4 }), shared), [shared])
  const cargo = useMemo(() => new THREE.Vector3(), [])

  useFrame(() => {
    const { total, loop: t } = timeline.current
    const g = group.current
    const p = pin.current
    if (!g || !p) return
    const appear = easeOutBack(progress(t, T.parcel, 0.8))
    const bob = Math.sin(total * 1.6) * 0.06
    const load = easeInOutCubic(progress(t, T.load, T.loadDuration))
    const y = PARCEL_HEIGHT - 0.5 * (1 - easeOutCubic(progress(t, T.parcel, 0.9))) + bob * (1 - load)
    g.position.set(PARCEL[0], y, PARCEL[1])
    g.rotation.y = 0.35 + Math.sin(total * 0.5) * 0.12
    // Loading: the parcel drops into the van's cargo box and shrinks away.
    const van = chosenVan.current
    if (van && load > 0) {
      cargo.set(-0.43, 1.0, 0).applyMatrix4(van.matrixWorld)
      g.position.lerp(cargo, load)
    }
    g.scale.setScalar(Math.max(0.0001, PARCEL_SCALE * appear * (1 - load)))
    g.visible = t >= T.parcel && load < 1

    const pinIn = easeOutBack(progress(t, T.pin, 0.6))
    const pinOut = easeInOutCubic(progress(t, T.pickup + 0.6, 0.5))
    p.position.set(PARCEL[0], PARCEL_HEIGHT + 0.95 + bob * 1.5, PARCEL[1])
    p.scale.setScalar(Math.max(0.0001, 1.25 * pinIn * (1 - pinOut)))
    p.visible = t >= T.pin && pinOut < 1

    rings.uniforms.uOpacity.value = envelope(t, T.parcel + 0.2, 0.5, T.load, 0.4)
    rings.uniforms.uScale.value = easeOutCubic(progress(t, T.parcel, 0.9))
    rings.uniforms.uPulse.value = t > T.parcel ? ((t - T.parcel) % 1.9) / 1.6 : 0
    rings.uniforms.uPulse2.value = t > T.parcel + 0.95 ? ((t - T.parcel - 0.95) % 1.9) / 1.6 : 0
  })

  return (
    <>
      <Marker at={PARCEL} material={rings} y={0.01} renderOrder={3} />
      <group ref={group} visible={false}>
        <ParcelMesh />
      </group>
      <group ref={pin} visible={false}>
        <PinMesh />
      </group>
    </>
  )
}

/* ------------------------------------------------------------------------ */
/* Providers                                                                 */
/* ------------------------------------------------------------------------ */

function ProviderVehicle({
  provider,
  index,
  shared,
  soft,
  vanRef,
}: Shared & {
  provider: Provider
  index: number
  soft: SoftMaterials
  vanRef?: RefObject<THREE.Group | null>
}) {
  const timeline = useTimeline()
  const start = T.arrive[index]
  const arrival = useMemo(() => arrivalPath(provider), [provider])
  const pickup = useMemo(() => (provider.chosen ? pickupPath() : null), [provider])
  const delivery = useMemo(() => (provider.chosen ? deliveryPath() : null), [provider])

  const drive = useCallback(
    (t: number): Drive => {
      if (pickup && delivery && t >= T.ride) {
        return { curve: delivery, u: easeInOutCubic(progress(t, T.ride, T.rideDuration)), moving: t < T.delivered, visible: true }
      }
      if (pickup && t >= T.pickup) {
        return { curve: pickup, u: easeInOutCubic(progress(t, T.pickup, T.pickupDuration)), moving: t < T.pickup + T.pickupDuration, visible: true }
      }
      return { curve: arrival, u: easeOutCubic(progress(t, start, T.driveIn)), moving: t >= start && t < start + T.driveIn, visible: t >= start }
    },
    [arrival, pickup, delivery, start],
  )
  // The chosen van's brand stripe lights up; the others dim as they step back.
  const stripe = useCallback(
    (t: number) =>
      provider.chosen
        ? lerp(0.15, 1.6, easeOutCubic(progress(t, T.choose, 0.6)))
        : lerp(0.15, 0.04, easeInOutCubic(progress(t, T.recede, 0.6))),
    [provider],
  )

  const route = useMemo(() => createRouteGeometry(offerRoutePoints(provider)), [provider])
  useEffect(() => () => route.geometry.dispose(), [route])
  const routeMaterial = useDisposable(() => createRouteMaterial(PALETTE, shared), [shared])
  const glow = useDisposable(
    () => createMarkerMaterial(ring({ haloRadius: 1.9, haloAlpha: 0.12, ringAlpha: 0.6, pulseRadius: 2.8, size: 6.4 }), shared),
    [shared],
  )
  const glowMesh = useRef<THREE.Mesh>(null)
  const own = useRef<THREE.Group>(null)
  const ref = vanRef ?? own

  useFrame(() => {
    const t = timeline.current.loop
    // Offer route: draws towards the parcel as the vehicle pulls up.
    const draw = easeInOutCubic(progress(t, start + T.routeDelay, T.routeDuration))
    routeMaterial.uniforms.uHead.value = draw * route.length
    routeMaterial.uniforms.uHeadGlow.value = envelope(t, start + T.routeDelay, 0.3, start + T.routeDelay + T.routeDuration - 0.1, 0.5)
    if (provider.chosen) {
      routeMaterial.uniforms.uPassed.value = easeInOutCubic(progress(t, T.pickup, T.pickupDuration)) * route.length
      routeMaterial.uniforms.uOpacity.value = envelope(t, start + T.routeDelay, 0.15, T.load, 0.5)
      // A teal halo under the chosen van, following it until it sets off.
      glow.uniforms.uOpacity.value = envelope(t, T.choose, 0.5, T.ride + 0.4, 0.6)
      glow.uniforms.uScale.value = 0.85 + 0.15 * easeOutBack(progress(t, T.choose, 0.7))
      glow.uniforms.uPulse.value = progress(t, T.choose + 0.05, 1.3)
      const van = ref.current
      if (van) glowMesh.current?.position.set(van.position.x, 0.012, van.position.z)
    } else {
      routeMaterial.uniforms.uPassed.value = 0
      const recede = easeInOutCubic(progress(t, T.recede, 0.6))
      routeMaterial.uniforms.uOpacity.value = envelope(t, start + T.routeDelay, 0.15, T.othersLeave, 0.6) * lerp(1, 0.3, recede)
    }
  })

  return (
    <>
      <mesh geometry={route.geometry} material={routeMaterial} position={[0, 0.016, 0]} renderOrder={5} />
      {provider.chosen && (
        <mesh ref={glowMesh} material={glow} rotation={[-Math.PI / 2, 0, 0]} renderOrder={3}>
          <planeGeometry args={[6.4, 6.4]} />
        </mesh>
      )}
      <DrivenVehicle kind={provider.vehicle} soft={soft} drive={drive} stripe={stripe} vehicleRef={ref} />
    </>
  )
}

/** Parcel → customer: drawn once the offer is chosen, dimming behind the van as it drives. */
function DeliveryRoute({ shared }: Shared) {
  const timeline = useTimeline()
  const route = useMemo(() => createRouteGeometry(deliveryRoutePoints()), [])
  useEffect(() => () => route.geometry.dispose(), [route])
  const material = useDisposable(() => createRouteMaterial(PALETTE, shared), [shared])
  useFrame(() => {
    const t = timeline.current.loop
    const draw = easeInOutCubic(progress(t, T.deliveryRoute, T.deliveryRouteDuration))
    material.uniforms.uHead.value = draw * route.length
    material.uniforms.uHeadGlow.value = envelope(t, T.deliveryRoute, 0.3, T.deliveryRoute + T.deliveryRouteDuration - 0.1, 0.5)
    material.uniforms.uPassed.value = easeInOutCubic(progress(t, T.ride, T.rideDuration)) * route.length
    material.uniforms.uOpacity.value = easeOutCubic(progress(t, T.deliveryRoute, 0.15))
  })
  return <mesh geometry={route.geometry} material={material} position={[0, 0.017, 0]} renderOrder={5} />
}

function Destination({ shared }: Shared) {
  const timeline = useTimeline()
  const marker = useDisposable(() => createMarkerMaterial(dotRing(), shared), [shared])
  const pin = useRef<THREE.Group>(null)
  useFrame(() => {
    const { total, loop: t } = timeline.current
    marker.uniforms.uScale.value = easeOutBack(progress(t, T.destination, 0.6))
    marker.uniforms.uOpacity.value = easeOutCubic(progress(t, T.destination, 0.3))
    const since = t - T.destination
    marker.uniforms.uPulse.value = since > 0 ? (since % 1.8) / 1.3 : 0
    marker.uniforms.uPulse2.value = progress(t, T.delivered, 1.4)
    const p = pin.current
    if (!p) return
    p.visible = t >= T.destination
    p.scale.setScalar(Math.max(0.0001, easeOutBack(progress(t, T.destination + 0.1, 0.6))))
    p.position.set(DESTINATION[0], 0.05 + Math.sin(total * 1.8) * 0.05, DESTINATION[1])
  })
  return (
    <>
      <Marker at={DESTINATION} material={marker} renderOrder={6} />
      <group ref={pin} visible={false}>
        <PinMesh />
      </group>
    </>
  )
}

/* ------------------------------------------------------------------------ */

export function MarketScene({ staticTime, parallax, overlay }: { staticTime?: number; parallax: boolean; overlay: RefObject<HTMLDivElement | null> }) {
  const width = useThree((s) => s.size.width)
  const shared = useMemo(() => {
    const s = createSharedUniforms(PALETTE.background)
    s.uVignetteCenter.value.set(0, 0)
    s.uVignette.value.z = 0.95
    s.uVignette.value.w = 1.1
    return s
  }, [])
  const clock = useRef<TimelineState>({ total: 0, loop: 0, cycle: 0 })
  const chosenVan = useRef<THREE.Group>(null)
  const soft = useSoftMaterials()

  const compact = width > 0 && width < COMPACT_WIDTH
  const providers = useMemo(() => PROVIDERS.filter((p) => !(compact && p.optional)), [compact])
  const buildings = useMemo(() => generateBuildings(compact), [compact])
  const focus = useCallback(
    (unit: number, isCompact: boolean): [FocusItem[], FocusItem[]] => [compareFocus(providers, unit, isCompact), deliveryFocus(unit, isCompact)],
    [providers],
  )
  const blend = useCallback((t: number) => easeInOutCubic(progress(t, T.camera, T.cameraDuration)), [])

  return (
    <TimelineContext.Provider value={clock}>
      <Backdrop />
      <TimelineDriver clock={clock} shared={shared} staticTime={staticTime} length={T.length} tempo={TEMPO} reveal={T.reveal} />
      <CameraRig parallax={parallax && staticTime === undefined} overlay={overlay} focus={focus} blend={blend} />
      <Lighting accent={{ position: [PARCEL[0] - 1.2, PARCEL_HEIGHT + 1.6, PARCEL[1] - 1.2] }} />

      <Ground shared={shared} segments={ROAD_SEGMENTS} arcs={ROAD_ARCS} />
      <GlowDisc at={PARCEL} radius={9} color="#00e0b0" alpha={0.13} shared={shared} />
      <GlowDisc at={[-10, -12]} radius={18} color="#1173ac" alpha={0.12} shared={shared} />
      <City shared={shared} buildings={buildings} />

      <Parcel shared={shared} chosenVan={chosenVan} />
      {providers.map((p) => (
        <ProviderVehicle
          key={p.name}
          provider={p}
          index={PROVIDERS.indexOf(p)}
          shared={shared}
          soft={soft}
          vanRef={p === CHOSEN ? chosenVan : undefined}
        />
      ))}
      <DeliveryRoute shared={shared} />
      <Destination shared={shared} />

      <OverlayContext.Provider value={overlay}>
        <Labels providers={providers} chosenVan={chosenVan} />
      </OverlayContext.Provider>
      <Curtain start={T.curtain} duration={T.curtainDuration} />
    </TimelineContext.Provider>
  )
}
