export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** Progress of `t` through the window [start, start + duration], clamped to 0..1. */
export const progress = (t: number, start: number, duration: number) =>
  duration <= 0 ? (t >= start ? 1 : 0) : clamp01((t - start) / duration)

export const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3)
export const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
export const easeOutQuint = (t: number) => 1 - Math.pow(1 - t, 5)

/** Overshooting ease used for marker pops; restrained (≈6% overshoot). */
export const easeOutBack = (t: number) => {
  const c1 = 1.2
  const c3 = c1 + 1
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)
}

/**
 * Fade-in / fade-out envelope: 0 before `inStart`, eases to 1 over `inDuration`,
 * holds, then eases back to 0 over `outDuration` starting at `outStart`.
 */
export function envelope(
  t: number,
  inStart: number,
  inDuration: number,
  outStart: number,
  outDuration: number,
  ease: (x: number) => number = easeOutCubic,
) {
  return ease(progress(t, inStart, inDuration)) * (1 - easeInOutCubic(progress(t, outStart, outDuration)))
}

/** Deterministic PRNG (mulberry32) so the procedural city is identical on every load. */
export function createRandom(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
