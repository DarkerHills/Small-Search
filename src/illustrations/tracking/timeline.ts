// Kept free of three.js so the page can read it without loading the 3D chunk.

/**
 * How much slower than its 15-second schedule the story plays. 1 is the
 * schedule as written below; 1.6 makes a 24-second loop.
 */
export const TEMPO = 1.6

/** Story beats, in seconds of the schedule (multiply by TEMPO for real time). */
export const T = {
  /** 01 Pickup confirmed: the map opens, the parcel waits, a pin rises over the shop. */
  reveal: 1.2,
  parcel: 0.3,
  pin: 0.8,
  /** The tracking card comes up over the shop, then rides above the van. */
  card: 1.2,
  /** 02 Route established: the route draws to the customer, the van pulls up and loads. */
  route: 2.0,
  routeDuration: 1.6,
  destination: 3.3,
  vanIn: 1.5,
  vanInTravel: 1.6,
  load: 3.25,
  loadDuration: 0.45,
  pickedUp: 3.75,
  /** 03 In transit: the van follows the route and the camera drifts with it. */
  depart: 4.1,
  transit: 4.6,
  /** 04 Approaching: the card changes and the destination brightens. */
  near: 8.4,
  /** 05 Delivered: the van stops, the route lights up end to end, a check appears. */
  arrive: 11.2,
  delivered: 11.3,
  /** The camera eases back to the opening shot, then the loop fades and restarts. */
  settle: 12.2,
  curtain: 14.3,
  curtainDuration: 0.7,
  length: 15,
} as const

/** On the way, nearly there, with both ends of the route in view: reduced motion and the poster. */
export const STATIC_TIME = 9.2

export type CardStep = 'hidden' | 'confirmed' | 'picked' | 'transit' | 'near' | 'delivered'

export function cardStepAt(t: number): CardStep {
  if (t < T.card || t >= T.curtain) return 'hidden'
  if (t < T.pickedUp) return 'confirmed'
  if (t < T.transit) return 'picked'
  if (t < T.near) return 'transit'
  if (t < T.delivered) return 'near'
  return 'delivered'
}

/**
 * How far along the route the van is (0..1) at a story time: it pulls away
 * gently, cruises at an even pace and slows to a stop, rather than racing
 * through the middle of the trip.
 */
export function routeProgressAt(t: number, ramp = 0.18) {
  const p = Math.min(1, Math.max(0, (t - T.depart) / (T.arrive - T.depart)))
  const top = 1 / (1 - ramp)
  if (p < ramp) return (top * p * p) / (2 * ramp)
  if (p > 1 - ramp) return 1 - (top * (1 - p) * (1 - p)) / (2 * ramp)
  return top * (p - ramp / 2)
}

/** Minutes left on the (illustrative) estimate, from the van's progress. */
export const TRIP_MINUTES = 12
export const minutesLeftAt = (t: number) => Math.max(1, Math.ceil(TRIP_MINUTES * (1 - routeProgressAt(t))))
