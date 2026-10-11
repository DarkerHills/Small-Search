// Kept free of three.js so the page can read it without loading the 3D chunk.

/* ------------------------------------------------------------------------ */
/* Timeline (seconds into the loop)                                          */
/* ------------------------------------------------------------------------ */

/**
 * How much slower than its 15-second schedule the story plays. 1 is the
 * schedule as written below; 1.6 makes a 24-second loop.
 */
export const TEMPO = 1.6

/** Story beats, in seconds of the schedule (multiply by TEMPO for real time). */
export const T = {
  /** The map grows out from the centre. */
  reveal: 1.2,
  parcel: 0.35,
  pin: 0.9,
  budget: 1.25,
  /** Each provider starts driving in at its time, in PROVIDERS order. */
  arrive: [2.0, 2.45, 2.9],
  driveIn: 1.7,
  /** Its route draws towards the parcel as it pulls up. */
  routeDelay: 1.0,
  routeDuration: 1.1,
  offer: [4.1, 4.55, 5.0],
  choose: 7.0,
  /** The other offers recede, then go. */
  recede: 7.35,
  othersLeave: 9.0,
  /** The chosen van pulls up under the parcel and loads it. */
  pickup: 8.6,
  pickupDuration: 1.25,
  load: 9.75,
  loadDuration: 0.45,
  destination: 9.2,
  deliveryRoute: 9.3,
  deliveryRouteDuration: 1.3,
  ride: 10.3,
  rideDuration: 2.9,
  /** ride + rideDuration. */
  delivered: 13.2,
  camera: 9.3,
  cameraDuration: 2.6,
  curtain: 14.3,
  curtainDuration: 0.7,
  length: 15,
} as const

/** A moment with every offer on screen and one chosen: used for reduced motion and the poster. */
export const STATIC_TIME = 8.2

export type Phase =
  | 'intro'
  | 'budget'
  | 'offers'
  | 'chosen'
  | 'pickup'
  | 'riding'
  | 'delivered'
  | 'curtain'

export function phaseAt(t: number): Phase {
  if (t < T.budget) return 'intro'
  if (t < T.offer[0]) return 'budget'
  if (t < T.choose) return 'offers'
  if (t < T.pickup) return 'chosen'
  if (t < T.ride) return 'pickup'
  if (t < T.delivered) return 'riding'
  if (t < T.curtain) return 'delivered'
  return 'curtain'
}

/** How many offer cards are showing at time t (they come in one by one). */
export const offersShownAt = (t: number) => T.offer.filter((o) => t >= o).length
