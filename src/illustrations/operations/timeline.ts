// Kept free of three.js so the page can read it without loading the 3D chunk.

/**
 * How much slower than its 15-second schedule the story plays. 1 is the
 * schedule as written below; 1.6 makes a 24-second loop.
 */
export const TEMPO = 1.6

/** Story beats, in seconds of the schedule (multiply by TEMPO for real time). */
export const T = {
  /** 01 Opportunities appear: the map grows out, the hub lights up, requests pop in. */
  reveal: 1.2,
  hub: 0.2,
  /** Restaurant, pharmacy and supermarket requests, in REQUESTS order. */
  requests: [0.7, 1.2, 1.7],
  /** 02 View and bid: the restaurant request opens and the provider places a bid. */
  card: 3.0,
  bid: 4.5,
  /** 03 Job accepted: a route draws from the hub and van A sets off for the pickup. */
  accepted: 6.0,
  routeA: 6.1,
  routeDuration: 1.1,
  vanA: 6.6,
  vanATravel: 2.4,
  /** vanA + vanATravel: van A loads the restaurant's parcel. */
  loadA: 9.0,
  loadDuration: 0.5,
  vanAOn: 9.9,
  vanAOnTravel: 4.2,
  /** 04 Manage deliveries: the pharmacy job is accepted too, the courier finishes a drop. */
  panel: 8.0,
  pharmacyAccepted: 8.0,
  routeB: 8.1,
  vanB: 8.5,
  vanBTravel: 3.8,
  /** vanB + vanBTravel. */
  loadB: 12.3,
  rider: 6.4,
  riderTravel: 4.1,
  /** rider + riderTravel: the courier's delivery is done. */
  delivered: 10.5,
  /** 05 Operations in motion: a new request arrives while the vans drive on. */
  newRequest: 11.6,
  curtain: 14.3,
  curtainDuration: 0.7,
  length: 15,
} as const

/** A moment with the panel up, two vans working and the courier's drop done: reduced motion and the poster. */
export const STATIC_TIME = 10.9

export type CardStep = 'hidden' | 'request' | 'bid' | 'accepted'

export function cardStepAt(t: number): CardStep {
  if (t < T.card || t >= T.panel) return 'hidden'
  if (t < T.bid) return 'request'
  if (t < T.accepted) return 'bid'
  return 'accepted'
}
