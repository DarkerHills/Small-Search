import * as THREE from 'three'
import { easeInOutCubic, progress } from '../lib/math'
import { BIKE, buildRidePoints } from './cityLayout'
import { CYCLE } from './timeline'

/*
 * The motorcycle's ride to the drop-off.
 *
 * `bikePoseAt` turns a cycle time into everything the motorcycle needs to
 * draw itself: where it is, which way it faces, how far it leans and steers,
 * how far the wheels have turned, and whether the side stand is down.
 */

/** Parked on the side stand: leaning left with the bars turned left. */
export const PARKED_LEAN = THREE.MathUtils.degToRad(6.5)
export const PARKED_STEER = 0.34

/** Tyre radius (0.31 m) at the motorcycle's scale. */
const WHEEL_RADIUS = 0.31 * BIKE.scale

export const RIDE_CURVE = new THREE.CatmullRomCurve3(buildRidePoints(), false, 'centripetal')
export const RIDE_LENGTH = RIDE_CURVE.getLength()

/** Heading (rotation around Y) that points the bike's +X along `t`, kept continuous over the ride. */
function headingOf(t: THREE.Vector3) {
  const h = Math.atan2(-t.z, t.x)
  return h < 0 ? h + Math.PI * 2 : h
}

/* ------------------------------------------------------------------------ */
/* Path profile: heading and curvature by distance                           */
/* ------------------------------------------------------------------------ */

const SAMPLES = 400
const headings = new Float32Array(SAMPLES + 1)
const curvatures = new Float32Array(SAMPLES + 1)
{
  const t = new THREE.Vector3()
  for (let i = 0; i <= SAMPLES; i++) headings[i] = headingOf(RIDE_CURVE.getTangentAt(i / SAMPLES, t))
  const ds = RIDE_LENGTH / SAMPLES
  for (let i = 0; i <= SAMPLES; i++) {
    const a = headings[Math.max(0, i - 2)]
    const b = headings[Math.min(SAMPLES, i + 2)]
    curvatures[i] = (b - a) / (ds * (Math.min(SAMPLES, i + 2) - Math.max(0, i - 2)))
  }
}

function sampleAt(table: Float32Array, s: number) {
  const f = THREE.MathUtils.clamp(s / RIDE_LENGTH, 0, 1) * SAMPLES
  const i = Math.floor(f)
  const j = Math.min(SAMPLES, i + 1)
  return THREE.MathUtils.lerp(table[i], table[j], f - i)
}

/* ------------------------------------------------------------------------ */
/* Speed profile: pull away, ease off through the turn, brake to a stop      */
/* ------------------------------------------------------------------------ */

const STEPS = 600
/** Distance travelled (0..1 of the ride) at each step of ride time. */
const travelled = new Float32Array(STEPS + 1)
{
  // Where the turn is tightest, as a fraction of the distance.
  let peak = 0
  for (let i = 1; i <= SAMPLES; i++) if (Math.abs(curvatures[i]) > Math.abs(curvatures[peak])) peak = i
  const turnAt = peak / SAMPLES

  const integrate = (dipAt: number | null) => {
    let sum = 0
    travelled[0] = 0
    for (let i = 1; i <= STEPS; i++) {
      const u = i / STEPS
      const pull = THREE.MathUtils.smoothstep(u, 0, 0.24)
      const brake = 1 - THREE.MathUtils.smoothstep(u, 0.68, 1)
      const dip = dipAt === null ? 1 : 1 - 0.32 * Math.exp(-(((u - dipAt) / 0.1) ** 2))
      sum += pull * brake * dip
      travelled[i] = sum
    }
    for (let i = 0; i <= STEPS; i++) travelled[i] /= sum
  }
  // Pass 1 finds when the turn is reached; pass 2 slows down there.
  integrate(null)
  let turnTime = 0
  while (turnTime < STEPS && travelled[turnTime] < turnAt) turnTime++
  integrate(turnTime / STEPS)
}

function travelledAt(u: number) {
  const f = THREE.MathUtils.clamp(u, 0, 1) * STEPS
  const i = Math.floor(f)
  const j = Math.min(STEPS, i + 1)
  return THREE.MathUtils.lerp(travelled[i], travelled[j], f - i)
}

/** Ride progress (0..1 of the distance) at a cycle time. */
export function rideProgressAt(cycle: number) {
  return travelledAt(progress(cycle, CYCLE.rideStart, CYCLE.rideDuration))
}

/** Cycle time at which the bike has covered `fraction` of the ride. */
function timeAtProgress(fraction: number) {
  let i = 0
  while (i < STEPS && travelled[i] < fraction) i++
  return CYCLE.rideStart + (i / STEPS) * CYCLE.rideDuration
}

/** When the right turn ends (cycle time), for the indicator. */
export const TURN_END_TIME = (() => {
  let last = 0
  for (let i = 0; i <= SAMPLES; i++) if (Math.abs(curvatures[i]) > 0.05) last = i
  return timeAtProgress(last / SAMPLES)
})()

/* ------------------------------------------------------------------------ */
/* Pose                                                                      */
/* ------------------------------------------------------------------------ */

export interface BikePose {
  x: number
  z: number
  /** Rotation around Y. */
  heading: number
  /** Rotation around the bike's long axis; negative leans onto the side stand. */
  lean: number
  /** Front-end rotation around the steering axis; positive turns left. */
  steer: number
  /** Wheel rotation, radians. */
  wheel: number
  /** Side stand: 1 down, 0 tucked up. */
  stand: number
  /** Distance covered, 0..1 of the ride. */
  progress: number
  /** 0 standing still, 1 at top speed. */
  speed: number
}

const _p = new THREE.Vector3()

export function bikePoseAt(cycle: number, out: BikePose): BikePose {
  const u = progress(cycle, CYCLE.rideStart, CYCLE.rideDuration)
  const f = travelledAt(u)
  const s = f * RIDE_LENGTH
  // Speed from the slope of the distance curve, normalised to ~1 at cruise.
  const du = 1 / STEPS
  const speed = Math.min(1, ((travelledAt(u + du) - travelledAt(u - du)) / (2 * du)) * 0.62)
  const moving = u > 0 && u < 1 ? speed : 0

  RIDE_CURVE.getPointAt(f, _p)
  out.x = _p.x
  out.z = _p.z
  // Blend from the parked angle onto the road over the first metre or so.
  out.heading = THREE.MathUtils.lerp(BIKE.heading, sampleAt(headings, s), THREE.MathUtils.smoothstep(s, 0, 1.2))

  const k = sampleAt(curvatures, s)
  const rideLean = THREE.MathUtils.clamp(-k * moving * moving * 1.1, -0.2, 0.2)
  const rideSteer = THREE.MathUtils.clamp(k * 0.45 * (0.4 + 0.6 * moving), -0.3, 0.3)

  // Upright while riding, back onto the stand after arriving.
  const upright =
    easeInOutCubic(progress(cycle, CYCLE.depart, 0.5)) * (1 - easeInOutCubic(progress(cycle, CYCLE.arrive + 0.15, 0.6)))
  out.lean = THREE.MathUtils.lerp(-PARKED_LEAN, rideLean, upright)
  out.steer = THREE.MathUtils.lerp(PARKED_STEER, rideSteer, upright)
  out.stand =
    1 -
    easeInOutCubic(progress(cycle, CYCLE.depart + 0.05, 0.4)) +
    easeInOutCubic(progress(cycle, CYCLE.arrive + 0.1, 0.4))
  out.wheel = s / WHEEL_RADIUS
  out.progress = f
  out.speed = moving
  return out
}

export function createBikePose(): BikePose {
  return {
    x: BIKE.position[0],
    z: BIKE.position[1],
    heading: BIKE.heading,
    lean: -PARKED_LEAN,
    steer: PARKED_STEER,
    wheel: 0,
    stand: 1,
    progress: 0,
    speed: 0,
  }
}
