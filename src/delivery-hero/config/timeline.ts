/**
 * Animation timeline.
 *
 * Every loop opens with the intro, then plays the delivery story:
 *
 *   intro      the map grows out from the centre, neighbourhood markers pop in
 *   order      vendor pickup marker pops, "New order" card appears
 *   created    the order is confirmed
 *   searching  radar pulses sweep out from the vendor, candidate riders light up
 *   routing    the route draws from the vendor to the selected rider
 *   assigned   rider marker pops, motorcycle lights up, rider card appears
 *   dropoff    the scene changes: the camera moves to the delivery, the drop-off
 *              pin drops and the route to it draws
 *   enroute    the motorcycle rides to the drop-off; distance and ETA count down
 *   delivered  the motorcycle parks at the drop-off; "Delivered"
 *   curtain    everything fades into the page, and the loop starts again
 *
 * All times are in seconds. WebGL objects sample the clock every frame; the
 * HTML overlay only re-renders when the discrete `Phase` changes and lets CSS
 * transitions handle the motion.
 */
export const INTRO_DURATION = 1.6

/** Story beats, in seconds after the intro. */
export const CYCLE = {
  order: 0.2,
  orderCreated: 1.1,
  searching: 1.9,
  routing: 3.7,
  routeDuration: 1.9,
  assigned: 5.6,
  /** Scene change towards the delivery. */
  dropoff: 8.2,
  cameraMove: 1.8,
  dropoffPin: 8.9,
  deliveryRoute: 9.2,
  deliveryRouteDuration: 1.4,
  /** Kickstand up, wheels start turning. */
  depart: 10.8,
  rideStart: 11.0,
  rideDuration: 6.6,
  /** rideStart + rideDuration. */
  arrive: 17.6,
  curtain: 20.2,
  curtainDuration: 0.8,
  length: 21,
} as const

/** One full loop, intro included. */
export const LOOP_DURATION = INTRO_DURATION + CYCLE.length

export type Phase =
  | 'intro'
  | 'order'
  | 'created'
  | 'searching'
  | 'routing'
  | 'assigned'
  | 'dropoff'
  | 'enroute'
  | 'delivered'
  | 'curtain'

/** A cycle time at which the first half of the story is fully on screen; used for reduced motion. */
export const STATIC_CYCLE_TIME = 7.5

export function phaseAt(cycleTime: number): Phase {
  if (cycleTime < CYCLE.order) return 'intro'
  if (cycleTime < CYCLE.orderCreated) return 'order'
  if (cycleTime < CYCLE.searching) return 'created'
  if (cycleTime < CYCLE.routing) return 'searching'
  if (cycleTime < CYCLE.assigned) return 'routing'
  if (cycleTime < CYCLE.dropoff) return 'assigned'
  if (cycleTime < CYCLE.depart) return 'dropoff'
  if (cycleTime < CYCLE.arrive) return 'enroute'
  if (cycleTime < CYCLE.curtain) return 'delivered'
  return 'curtain'
}

/** Seconds into the current loop (intro included). */
export function loopTimeAt(totalTime: number): number {
  return totalTime % LOOP_DURATION
}

/** Cycle time for a loop time. Negative while the intro is playing. */
export function cycleTimeAt(loopTime: number): number {
  return loopTime - INTRO_DURATION
}
