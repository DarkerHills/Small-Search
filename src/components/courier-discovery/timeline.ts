/*
 * The courier discovery loop as one deterministic function of time
 * (CourierDiscoveryTimeline). Every frame samples it once; nothing else keeps
 * animation state, so any moment can be shown on its own and 0 s and 7 s are
 * the same frame.
 *
 *   A  0.0–1.2  search    the disc lights up, the glass grows from 85% to full
 *                         size, one pulse ripples out and a highlight sweeps the lens
 *   B  1.2–3.2  discover  couriers slide out from behind the disc one at a time
 *                         and settle; a thin line draws out to each
 *   C  3.2–4.8  verify    a badge flips onto each courier in the same order, then a
 *                         single confirmation pulse and the glass glows softly
 *   D  4.8–5.8  connect   a teal pulse runs down each line and lights its courier
 *   E  5.8–7.0  reset     badges retract, couriers slide back behind the disc and
 *                         the glass settles to where the loop began
 */

export const LOOP = 7
export const COURIER_COUNT = 4

/** Per-courier beats: start of the first courier, gap between couriers, length. */
const EMERGE = { start: 1.2, stagger: 0.34, duration: 0.95 }
const LINE = { delay: 0.18, duration: 0.75 }
const BADGE = { start: 3.3, stagger: 0.2, duration: 0.4 }
const SIGNAL = { start: 4.85, stagger: 0.06, duration: 0.55 }
const BADGE_OUT = { start: 5.8, stagger: 0.06, duration: 0.26 }
const RETREAT = { start: 5.98, stagger: 0.07, duration: 0.72 }

/** The frame shown when motion is reduced: every courier found and verified, nothing in flight. */
export const STILL_TIME = 4.83

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const progress = (t: number, start: number, duration: number) => clamp01((t - start) / duration)
const smoothstep = (t: number, edge0: number, edge1: number) => {
  const x = clamp01((t - edge0) / (edge1 - edge0))
  return x * x * (3 - 2 * x)
}
const easeOutCubic = (t: number) => 1 - (1 - t) ** 3
const easeInCubic = (t: number) => t * t * t
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
/** Overshoots by roughly `overshoot / 25` before settling (1.1 ≈ 4%). */
const easeOutBack = (t: number, overshoot: number) => 1 + (overshoot + 1) * (t - 1) ** 3 + overshoot * (t - 1) ** 2

export interface CourierState {
  /** 0 behind the disc, 1 at its place (briefly past it while settling). */
  travel: number
  scale: number
  /** Screen-plane lean while moving: positive leans back against the direction of travel. */
  tilt: number
  /** Gentle vertical float once settled. */
  float: number
  /** How much of the connecting line is drawn, from the disc outwards (0–1). */
  line: number
  /** Brightness of the line's growing tip. */
  lineHead: number
  /** Where the connecting pulse is along the line (0–1), and how strong. */
  signal: number
  signalAmount: number
  /** Soft illumination when the pulse arrives. */
  lit: number
  /** Badge scale (0 hidden) and its turn as it flips in or out, radians. */
  badge: number
  badgeTurn: number
}

export interface DiscoveryState {
  /** Halo and border of the disc, 0 at rest. */
  discGlow: number
  glassScale: number
  /** Slow sway of the glass, radians; one period per loop. */
  glassSway: number
  /** Highlight band across the lens: position (−1.3 to 1.3) and strength. */
  sweep: number
  sweepAmount: number
  /** Soft glow of the search icon once the couriers are verified. */
  glow: number
  /** The ring pulse rippling out from the disc. */
  pulseRadius: number
  pulseOpacity: number
  couriers: CourierState[]
}

export function createDiscoveryState(): DiscoveryState {
  return {
    discGlow: 0,
    glassScale: 0.85,
    glassSway: 0,
    sweep: -1.3,
    sweepAmount: 0,
    glow: 0,
    pulseRadius: 1,
    pulseOpacity: 0,
    couriers: Array.from({ length: COURIER_COUNT }, () => ({
      travel: 0,
      scale: 0,
      tilt: 0,
      float: 0,
      line: 0,
      lineHead: 0,
      signal: 0,
      signalAmount: 0,
      lit: 0,
      badge: 0,
      badgeTurn: 0,
    })),
  }
}

/** Seconds into the loop for any time, including negative times. */
export const loopTime = (time: number) => ((time % LOOP) + LOOP) % LOOP

function travelAt(t: number, i: number) {
  const out = progress(t, EMERGE.start + i * EMERGE.stagger, EMERGE.duration)
  const back = progress(t, RETREAT.start + i * RETREAT.stagger, RETREAT.duration)
  return easeOutBack(out, 1.1) * (1 - easeInCubic(back))
}

/** A ring rippling from `r0` to `r1`, fading as it goes. */
function ripple(t: number, start: number, duration: number, r0: number, r1: number, peak: number) {
  const u = progress(t, start, duration)
  if (u <= 0 || u >= 1) return null
  return { radius: lerp(r0, r1, easeOutCubic(u)), opacity: peak * smoothstep(u, 0, 0.12) * (1 - u) ** 1.6 }
}

export function sampleDiscovery(time: number, s: DiscoveryState): DiscoveryState {
  const t = loopTime(time)

  // A — search.
  s.discGlow = easeInOutCubic(progress(t, 0, 0.8)) * (1 - easeInOutCubic(progress(t, 6.3, 0.7)))
  s.glassScale = 0.85 + 0.15 * (easeInOutCubic(progress(t, 0.08, 0.85)) - easeInOutCubic(progress(t, 6.25, 0.75)))
  s.glassSway = Math.sin((t / LOOP) * Math.PI * 2) * 0.06
  const sweep = progress(t, 0.42, 0.62)
  s.sweep = lerp(-1.3, 1.3, easeInOutCubic(sweep))
  s.sweepAmount = Math.sin(sweep * Math.PI)

  // C — the glass glows once every courier is verified, until the reset.
  s.glow = easeInOutCubic(progress(t, 4.15, 0.55)) * (1 - easeInOutCubic(progress(t, 6.0, 0.8)))

  // One ripple as the search starts (A), one to confirm the couriers (C).
  const pulse = ripple(t, 0.32, 0.85, 1.08, 1.5, 0.36) ?? ripple(t, 4.2, 0.62, 1.08, 1.62, 0.46)
  s.pulseRadius = pulse?.radius ?? 1
  s.pulseOpacity = pulse?.opacity ?? 0

  s.couriers.forEach((c, i) => {
    // B — out from behind the disc, then E — back again.
    const emerge = EMERGE.start + i * EMERGE.stagger
    const retreat = RETREAT.start + i * RETREAT.stagger
    const out = progress(t, emerge, EMERGE.duration)
    const back = progress(t, retreat, RETREAT.duration)
    c.travel = travelAt(t, i)
    c.scale = lerp(0.3, 1, easeOutCubic(out) * (1 - easeInCubic(back)))
    const dt = 1 / 120
    const velocity = (travelAt(t + dt, i) - travelAt(t - dt, i)) / (2 * dt)
    c.tilt = Math.max(-0.12, Math.min(0.12, velocity * 0.05))
    const settled = smoothstep(t, emerge + EMERGE.duration - 0.2, emerge + EMERGE.duration + 0.4) * (1 - smoothstep(t, retreat, retreat + 0.3))
    c.float = Math.sin((t / 3.5) * Math.PI * 2 + i * 1.7) * 0.035 * settled

    // The line draws out behind the courier and follows it back in.
    const draw = progress(t, emerge + LINE.delay, LINE.duration)
    c.line = easeOutCubic(draw) * (1 - easeInCubic(progress(t, retreat - 0.02, RETREAT.duration * 0.75)))
    c.lineHead = Math.sin(draw * Math.PI)

    // D — a pulse runs down the line and lights the courier when it arrives.
    const signalStart = SIGNAL.start + i * SIGNAL.stagger
    const signal = progress(t, signalStart, SIGNAL.duration)
    c.signal = easeInOutCubic(signal)
    c.signalAmount = signal > 0 && signal < 1 ? smoothstep(signal, 0, 0.15) * (1 - smoothstep(signal, 0.85, 1)) : 0
    const arrive = signalStart + SIGNAL.duration
    c.lit = smoothstep(t, arrive - 0.12, arrive + 0.06) * (1 - smoothstep(t, arrive + 0.15, arrive + 0.65))

    // C — badges flip in, in the order the couriers appeared; E — they retract first.
    const badgeIn = progress(t, BADGE.start + i * BADGE.stagger, BADGE.duration)
    const badgeOut = progress(t, BADGE_OUT.start + i * BADGE_OUT.stagger, BADGE_OUT.duration)
    c.badge = Math.max(0, easeOutBack(badgeIn, 1.4) * (1 - easeInCubic(badgeOut)))
    c.badgeTurn = (1 - easeOutCubic(badgeIn)) * -1.3 + easeInCubic(badgeOut) * 0.9
  })
  return s
}
