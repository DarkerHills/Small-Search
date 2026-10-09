/**
 * Animation timeline.
 *
 * The story runs as a looping cycle that starts after a one-off intro:
 *
 *   intro      map, neighbourhood markers and labels settle in (first run only)
 *   order      vendor pickup marker pops, "New order" card appears
 *   created    the order is confirmed
 *   searching  radar pulses sweep out from the vendor, candidate riders light up
 *   routing    the route draws from the vendor to the selected rider
 *   assigned   rider marker pops, motorcycle lights up, rider card appears
 *   outro      cards, route and lights ease back out
 *   rest       a beat of calm before the loop restarts
 *
 * All times are in seconds. WebGL objects sample the clock every frame; the
 * HTML overlay only re-renders when the discrete `Phase` changes and lets CSS
 * transitions handle the motion.
 */
export const INTRO_DURATION = 1.6

export const CYCLE = {
  order: 0.2,
  orderCreated: 1.1,
  searching: 1.9,
  routing: 3.7,
  routeDuration: 1.9,
  assigned: 5.6,
  outro: 10.4,
  length: 12,
} as const

export type Phase = 'intro' | 'order' | 'created' | 'searching' | 'routing' | 'assigned' | 'outro' | 'rest'

/** A cycle time at which every element is fully on screen; used for reduced motion. */
export const STATIC_CYCLE_TIME = 7.5

export function phaseAt(cycleTime: number): Phase {
  if (cycleTime < 0) return 'intro'
  if (cycleTime < CYCLE.order) return 'rest'
  if (cycleTime < CYCLE.orderCreated) return 'order'
  if (cycleTime < CYCLE.searching) return 'created'
  if (cycleTime < CYCLE.routing) return 'searching'
  if (cycleTime < CYCLE.assigned) return 'routing'
  if (cycleTime < CYCLE.outro) return 'assigned'
  if (cycleTime < CYCLE.outro + 0.9) return 'outro'
  return 'rest'
}

/** Cycle time for a total elapsed time. Negative while the intro is playing. */
export function cycleTimeAt(totalTime: number): number {
  const t = totalTime - INTRO_DURATION
  return t < 0 ? t : t % CYCLE.length
}
