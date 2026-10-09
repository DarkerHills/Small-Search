import { Vector3 } from 'three'
import {
  delivery,
  deliveryPath,
  PERIOD,
  RACK,
  retract,
  roadFade,
  sampleLut,
  signals,
  TEMPO,
  type BuiltRoute,
  type Layout,
} from './layout'

/*
 * The single timeline behind the whole animation. `sample(seconds)` slows the
 * time down by TEMPO onto the story clock (data.ts) and turns it into plain
 * numbers: how lit each node is, how much of each route is drawn and how
 * visible it is, where the signals and the rider are, where the camera sits.
 * Nothing else animates on its own, so every part stays in step, and every
 * value at the end of the loop matches its start, so the loop has no seam.
 */

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x)
const mix = (a: number, b: number, k: number) => a + (b - a) * k
const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2)
const easeInOutSine = (x: number) => -(Math.cos(Math.PI * x) - 1) / 2
const easeOutBack = (x: number) => {
  const c = 1.4
  return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2
}
/** 0 before `start`, 1 after `start + dur`, eased in between. */
const ramp = (t: number, start: number, dur: number) => easeInOut(clamp01((t - start) / dur))
/** A quick rise and a soft decay, for node pulses. */
const spike = (x: number) => (x < 0 ? 0 : x < 0.06 ? x / 0.06 : Math.exp(-(x - 0.06) * 4.5))

const BASE = 0.1
const LIT = 0.34
const ACTIVE = 0.78
// Nodes away from the main story (other vendors and customers, junctions off
// the rider's route) stay quieter, so they never compete with it.
const QUIET_LIT = 0.24
const QUIET_ACTIVE = 0.38
const QUIET_PULSE = 0.45

/** Rider speed profile: accelerate, cruise, then brake into the destination. */
function riderProgress(t: number) {
  const T = delivery.arrive - delivery.depart
  const ta = 0.5
  const td = 0.75
  const v = 1 / (T - ta / 2 - td / 2)
  const x = t - delivery.depart
  if (x <= 0) return 0
  if (x >= T) return 1
  if (x < ta) return (0.5 * v * x * x) / ta
  if (x < T - td) return v * (ta / 2 + (x - ta))
  return 1 - (0.5 * v * (T - x) ** 2) / td
}

/** The time at which the rider has covered fraction `f` of the trip. */
function riderTimeAt(f: number) {
  let lo = delivery.depart
  let hi = delivery.arrive
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2
    if (riderProgress(mid) < f) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}

export type TimelineState = ReturnType<typeof createTimeline>['state']

export function createTimeline(layout: Layout) {
  const N = layout.nodes.length
  const R = layout.routes.length

  // The trip, as consecutive road segments.
  const segments = deliveryPath.slice(1).map((id, i) => layout.findRoute(deliveryPath[i], id, 'road'))
  const segStart: number[] = []
  let total = 0
  for (const { route } of segments) {
    segStart.push(total)
    total += route.length
  }
  const segEnter = segStart.map((s) => riderTimeAt(s / total))
  const destination = layout.node(deliveryPath[deliveryPath.length - 1])
  const origin = layout.node(deliveryPath[0])

  const sigs = signals.map((s) => ({ ...s, ...layout.findRoute(s.from, s.to) }))
  // The main story's nodes: every node a key line (the rider's route or a confirmation arc) touches.
  const focus = layout.nodes.map((n) => layout.routes.some((r) => r.key && (r.a === n.index || r.b === n.index)))

  // --- Per-node schedule -------------------------------------------------------
  const connect = new Array<number>(N).fill(Infinity)
  for (const route of layout.routes) {
    const [start, dur] = route.draw
    connect[route.b] = Math.min(connect[route.b], start + dur)
    connect[route.a] = Math.min(connect[route.a], start - 0.1)
  }
  // Nodes dim in the order they connected, all settled before the loop wraps.
  const NODE_FADE = 0.4
  const retractAt = connect.map((c) => retract.start + 0.15 + (Math.min(c, 5) - 2) * 0.16)

  type Pulse = { time: number; strength: number }
  type Ring = { time: number; strength: number; radius: number; dur: number }
  const pulses: Pulse[][] = layout.nodes.map(() => [])
  const rings: Ring[][] = layout.nodes.map(() => [])

  layout.nodes.forEach((node, i) => {
    if (node.role === 'edge') return
    const strength = node.id === origin.id || node.id === 'L' || node.id === destination.id ? 1 : 0.7
    pulses[i].push({ time: connect[i], strength })
    rings[i].push({ time: connect[i], strength: strength * 0.6, radius: Math.max(0.45, node.ring * 2.6), dur: 0.9 })
  })
  // The rider passing through the junctions on its way.
  deliveryPath.slice(1, -1).forEach((id, k) => {
    const i = layout.node(id).index
    const time = segEnter[k + 1]
    pulses[i].push({ time, strength: 0.9 })
    rings[i].push({ time, strength: 0.7, radius: 0.75, dur: 0.85 })
  })
  // Information arriving at the end of each signal.
  for (const s of sigs) {
    const i = layout.node(s.to).index
    pulses[i].push({ time: s.start + s.dur, strength: 0.75 * s.strength })
  }
  // Arrival: the destination lights up and a pulse expands around it.
  pulses[destination.index].push({ time: delivery.arrive, strength: 1.6 })
  rings[destination.index].push({ time: delivery.arrive, strength: 1, radius: 1.9, dur: 1.5 })
  // The confirmation leaves the customer over the top; each participant it
  // reaches pulses and stays brightly lit: they know the parcel arrived.
  const confirmed = new Array<number>(N).fill(Infinity)
  confirmed[destination.index] = delivery.arrive
  for (const route of layout.routes) {
    if (route.kind !== 'link') continue
    const [start, dur] = route.draw
    pulses[route.a].push({ time: start, strength: 0.8 })
    pulses[route.b].push({ time: start + dur, strength: 1.3 })
    rings[route.b].push({ time: start + dur, strength: 0.9, radius: 1.3, dur: 1.2 })
    confirmed[route.b] = Math.min(confirmed[route.b], start + dur)
  }

  // --- Per-route schedule ------------------------------------------------------
  const baseGlow = (r: BuiltRoute) =>
    r.key ? (r.kind === 'link' ? 0.75 : 0.85) : r.kind === 'link' ? 0.12 : r.tier === 1 ? 0.12 : 0.08
  // The confirmation links unwind first, in the order they drew; the faded
  // roads follow, which brings back the dashed streets the loop starts with.
  const links = layout.routes.filter((r) => r.kind === 'link')
  const routeRetract = layout.routes.map((r) =>
    r.kind === 'link'
      ? retract.start + links.indexOf(r) * 0.3
      : retract.start + 0.3 + (r.draw[0] - 2.1) * retract.spread,
  )
  const fadeStart = (r: BuiltRoute) => (r.kind === 'link' ? Infinity : r.key ? roadFade.route : roadFade.others)
  const deliveryBoost = new Array<number>(R).fill(-1)
  segments.forEach(({ route }, k) => (deliveryBoost[route.index] = segEnter[k]))

  // --- Output buffers ----------------------------------------------------------
  const SPRITES = N + R + sigs.length + 1
  const state = {
    time: 0,
    /** Ground and building brightness, 0..1 between background and full. */
    env: 1,
    /** level, pulse, ring phase, ring strength. */
    nodeState: new Float32Array(N * 4),
    /** x, z, intensity, ring radius: light pools on the ground and buildings. */
    nodeLight: new Float32Array(N * 4),
    /** head, tail, glow, opacity. */
    routeState: new Float32Array(R * 4),
    /** signal progress, signed strength. */
    routeSig: new Float32Array(R * 2),
    sprites: {
      count: SPRITES,
      position: new Float32Array(SPRITES * 3),
      size: new Float32Array(SPRITES),
      alpha: new Float32Array(SPRITES),
      tint: new Float32Array(SPRITES),
      ring: new Float32Array(SPRITES),
    },
    marker: { scale: 0, position: new Vector3(), yaw: 0, moving: 0 },
    parcel: { scale: 0, position: new Vector3(), yaw: 0, glow: 0 },
    /** x, z, glow, shadow under the rider. */
    markerLight: new Float32Array(4),
    camera: { distance: 1, azimuth: 0, elevation: 0 },
    labels: { vendor: 0, logistics: 0, customer: 0, delivered: 0 },
  }

  layout.nodes.forEach((node, i) => {
    state.nodeLight[i * 4] = node.x
    state.nodeLight[i * 4 + 1] = node.z
    state.nodeLight[i * 4 + 3] = node.ring
    state.sprites.position.set([node.beacon.x, node.beacon.y, node.beacon.z], i * 3)
    state.sprites.ring[i] = node.important ? 1 : 0
  })

  const tmp = new Vector3()
  const tangent = new Vector3()
  // The parcel lands on the step in front of the customer's door (see the house in geometry.ts).
  const home = destination.building
  const doorstep = new Vector3(destination.x + (home?.dx ?? 0) - 0.08, 0, destination.z + (home?.dz ?? 0) + 0.3)
  const rack = new Vector3()

  function pathPoint(u: number, out: Vector3) {
    const d = u * total
    let k = segments.length - 1
    while (k > 0 && d < segStart[k]) k--
    const { route, reversed } = segments[k]
    const local = clamp01((d - segStart[k]) / route.length)
    return sampleLut(route.lut, reversed ? 1 - local : local, out)
  }

  /** `time` is in seconds of playback; everything else runs on the story clock. */
  function sample(time: number) {
    const story = time / TEMPO
    const t = ((story % PERIOD) + PERIOD) % PERIOD
    state.time = t
    state.env = 0.72 + 0.28 * (ramp(t, 0, 2) - ramp(t, retract.start, 1.1))

    // Nodes.
    const sp = state.sprites
    for (let i = 0; i < N; i++) {
      const node = layout.nodes[i]
      let level = 0
      let pulse = 0
      let ringPhase = -1
      let ringStrength = 0
      if (node.role !== 'edge') {
        level = BASE
        if (node.appear !== undefined) level += ((focus[i] ? LIT : QUIET_LIT) - BASE) * ramp(t, node.appear, 0.7)
        level = mix(level, focus[i] ? ACTIVE : QUIET_ACTIVE, ramp(t, connect[i], 0.35))
        level = mix(level, 1, ramp(t, confirmed[i], 0.3))
        // Junctions belong to the roads, so they fade with them.
        if (node.role === 'junction') level = mix(level, 0, ramp(t, roadFade.others, roadFade.dur))
        level = mix(level, BASE, ramp(t, retractAt[i], NODE_FADE))
        for (const p of pulses[i]) pulse = Math.max(pulse, p.strength * spike(t - p.time))
        if (!focus[i]) pulse *= QUIET_PULSE
        let latest = -Infinity
        for (const ring of rings[i]) {
          const x = t - ring.time
          if (x >= 0 && x < ring.dur && ring.time > latest) {
            latest = ring.time
            ringPhase = x / ring.dur
            ringStrength = ring.strength
            state.nodeLight[i * 4 + 3] = ring.radius
          }
        }
        if (ringPhase < 0) state.nodeLight[i * 4 + 3] = node.ring
        if (!focus[i]) ringStrength *= QUIET_PULSE
      }
      state.nodeState.set([level, pulse, ringPhase, ringStrength], i * 4)
      state.nodeLight[i * 4 + 2] = node.role === 'edge' ? 0 : (level - BASE * 0.5) * (node.important ? 0.8 : 0.45) + pulse * 0.6
      sp.size[i] = node.glow * (1 + 0.55 * pulse)
      sp.alpha[i] = node.role === 'edge' ? 0 : Math.min(1.6, level * 1.05 + pulse * 0.75)
      sp.tint[i] = clamp01(pulse * 0.7)
    }

    // Routes and their drawing heads.
    for (let r = 0; r < R; r++) {
      const route = layout.routes[r]
      const [start, dur] = route.draw
      const head = ramp(t, start, dur)
      const tail = ramp(t, routeRetract[r], retract.dur)
      const shine = (route.key ? 0.5 : 0.18) * ramp(t, start, dur) * (1 - ramp(t, start + dur, 0.8))
      let glow = baseGlow(route) + shine
      if (deliveryBoost[r] >= 0) {
        glow += 0.55 * ramp(t, deliveryBoost[r] - 0.25, 0.4) * (1 - ramp(t, delivery.arrive + 0.6, 1.2))
      }
      state.routeState[r * 4] = head
      state.routeState[r * 4 + 1] = tail
      state.routeState[r * 4 + 2] = glow
      state.routeState[r * 4 + 3] = 1 - ramp(t, fadeStart(route), roadFade.dur)
      // A confirmation link draws as a comet: a bright head trailing light.
      const drawing = route.kind === 'link' && head > 0 && head < 1
      state.routeSig[r * 2] = drawing ? head : 0
      state.routeSig[r * 2 + 1] = drawing ? 1 : 0

      const s = N + r
      if (head > 0 && head < 1) {
        sampleLut(route.lut, head, tmp)
        sp.position.set([tmp.x, tmp.y, tmp.z], s * 3)
        sp.alpha[s] = Math.sin(Math.PI * head) ** 0.4 * (route.key ? 1.1 : route.tier === 2 ? 0.22 : 0.35)
      } else sp.alpha[s] = 0
      sp.size[s] = route.key ? (route.kind === 'link' ? 0.4 : 0.44) : 0.22
      sp.tint[s] = route.kind === 'link' ? 1 : 0.35
    }

    // Information signals.
    sigs.forEach((sig, k) => {
      const s = N + R + k
      const x = (t - sig.start) / sig.dur
      const fadeOut = 0.6 / sig.dur
      if (x < 0 || x > 1 + fadeOut) {
        sp.alpha[s] = 0
        return
      }
      const along = easeInOutSine(clamp01(x))
      const p = sig.reversed ? 1 - along : along
      const strength = sig.strength * clamp01(x / 0.12) * (1 - clamp01((x - 1) / fadeOut))
      const r = sig.route.index
      state.routeSig[r * 2] = p
      state.routeSig[r * 2 + 1] = sig.reversed ? -strength : strength
      sampleLut(sig.route.lut, p, tmp)
      sp.position.set([tmp.x, tmp.y, tmp.z], s * 3)
      sp.alpha[s] = strength
      sp.size[s] = 0.42
      sp.tint[s] = 1
    })

    // The rider and the parcel.
    const u = riderProgress(t)
    const moving = t > delivery.depart && t < delivery.arrive ? 1 : 0
    const show = clamp01(easeOutBack(clamp01((t - delivery.appear) / 0.45))) * (1 - ramp(t, retract.start + 0.1, 0.5))
    pathPoint(u, state.marker.position)
    pathPoint(Math.min(1, u + 0.004), tmp)
    tangent.copy(tmp).sub(state.marker.position)
    if (u >= 0.996) {
      pathPoint(0.992, tmp)
      tangent.copy(state.marker.position).sub(tmp)
    }
    state.marker.yaw = Math.atan2(tangent.x, tangent.z)
    state.marker.scale = t < delivery.appear ? 0 : Math.max(0, show)
    state.marker.moving = moving
    state.markerLight.set([state.marker.position.x, state.marker.position.z, 0.9 * state.marker.scale * (0.5 + 0.5 * moving), state.marker.scale], 0)
    segments.forEach(({ route, reversed }, k) => {
      const r = route.index
      if (state.routeSig[r * 2 + 1] !== 0) return
      const local = (u * total - segStart[k]) / route.length
      const strength = 0.9 * clamp01((t - delivery.depart + 0.2) / 0.3) * (1 - ramp(t, delivery.arrive, 0.7))
      state.routeSig[r * 2] = reversed ? 1 - local : local
      state.routeSig[r * 2 + 1] = reversed ? -strength : strength
    })

    const ms = N + R + sigs.length
    sp.position.set([state.marker.position.x, 0.2, state.marker.position.z], ms * 3)
    sp.alpha[ms] = 0.5 * state.marker.scale
    sp.size[ms] = 0.9
    sp.tint[ms] = 0.2

    const [dropStart, dropDur] = delivery.drop
    const hop = clamp01((t - dropStart) / dropDur)
    const yaw = state.marker.yaw
    rack.set(0, RACK.y, RACK.z).applyAxisAngle(tmp.set(0, 1, 0), yaw).multiplyScalar(state.marker.scale).add(state.marker.position)
    state.parcel.position.lerpVectors(rack, doorstep, easeInOutSine(hop))
    state.parcel.position.y += Math.sin(Math.PI * hop) * 0.32
    state.parcel.yaw = mix(yaw, 0, easeInOutSine(hop))
    state.parcel.scale = t < delivery.appear ? 0 : Math.max(0, show)
    state.parcel.glow = ramp(t, dropStart + dropDur - 0.05, 0.15) * (1 - ramp(t, dropStart + dropDur + 0.4, 1.2))

    // Camera: a slow move in while the network forms, a pull back for the
    // reveal, then a hold. Drift is periodic, so it loops too.
    const phase = (t / PERIOD) * Math.PI * 2
    state.camera.distance = mix(mix(1, 0.9, ramp(t, 0, 5)), 1, ramp(t, 8.2, 2.4))
    state.camera.azimuth = 0.035 * Math.sin(phase)
    state.camera.elevation = 0.012 * Math.sin(phase + 1.3)

    // Labels follow their participants: on when connected, off as the network winds down.
    const off = (i: number) => 1 - ramp(t, retractAt[i], NODE_FADE)
    const L = layout.node('L').index
    state.labels.vendor = ramp(t, connect[origin.index], 0.5) * off(origin.index)
    state.labels.logistics = ramp(t, connect[L], 0.5) * off(L)
    state.labels.customer = ramp(t, connect[destination.index], 0.5) * off(destination.index)
    state.labels.delivered = ramp(t, delivery.arrive + 0.1, 0.4) * (1 - ramp(t, retract.start, 0.4))
    return state
  }

  return { state, sample, SPRITES }
}
