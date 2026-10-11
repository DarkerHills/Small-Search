import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { links } from '../content'
import { supportsWebGL } from '../delivery-hero/lib/canvasHost'
import type { CityRide } from './early-access/cityRide'
import { useReveal } from './useReveal'
import { Words } from './Words'

/** Waits briefly for the font the shop signs are drawn in. */
function signFont() {
  const timeout = new Promise((resolve) => setTimeout(resolve, 1500))
  return Promise.race([document.fonts?.load("700 40px 'Inter Variable'") ?? Promise.resolve(), timeout])
}

/**
 * The night-time delivery ride from the original site, playing behind the
 * copy (see early-access/cityRide.ts). It loads as the section nears the
 * screen; until then, and without WebGL, a still of the same scene shows.
 */
function useCityRide(host: RefObject<HTMLDivElement | null>) {
  const [live, setLive] = useState(false)
  useEffect(() => {
    const el = host.current
    if (!el || !supportsWebGL()) return
    let ride: CityRide | undefined
    let cancelled = false
    const start = async () => {
      const [{ startCityRide }] = await Promise.all([import('./early-access/cityRide'), signFont()])
      if (cancelled) return
      try {
        ride = startCityRide(el, {
          still: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
          onReady: () => setLive(true),
        })
      } catch {
        // WebGL failed after all: the still stays.
      }
    }
    const near = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        near.disconnect()
        void start()
      },
      { rootMargin: '600px 0px' },
    )
    near.observe(el)
    return () => {
      cancelled = true
      near.disconnect()
      ride?.dispose()
      setLive(false)
    }
  }, [host])
  return live
}

// 120% of the visitor's screen height: the ride fills the view, with the copy over it.
export function EarlyAccess() {
  const ref = useRef<HTMLElement>(null)
  const reveal = useReveal(ref)
  const rideHost = useRef<HTMLDivElement>(null)
  const live = useCityRide(rideHost)

  return (
    <section
      ref={ref}
      id="early-access"
      data-reveal={reveal}
      className="relative isolate flex min-h-[120svh] flex-col items-center justify-center overflow-hidden bg-page px-4 py-16 sm:px-8"
    >
      <img
        src="/images/early-access-city.jpg"
        alt=""
        loading="lazy"
        decoding="async"
        className="ken-burns absolute inset-0 -z-10 size-full object-cover"
      />
      <div ref={rideHost} aria-hidden="true" data-live={live || undefined} className="ride-host absolute inset-0 -z-10" />
      {/* On phones the copy covers the brightest part of the street; dim it so the text stays readable. */}
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-black/40 md:hidden" />

      <div className="flex w-full max-w-186.5 flex-col items-center gap-4 text-center">
        <div className="flex flex-col gap-2">
          <h2 className="font-display text-3xl/10 font-medium tracking-[-0.02em] text-balance text-fg sm:text-4xl/11">
            <Words>Get early access</Words>
          </h2>
          <p
            className="reveal text-base/6 tracking-[0.01em] text-muted [text-shadow:0_1px_12px_rgb(0_0_0/0.45)]"
            style={{ '--i': 1 } as CSSProperties}
          >
            Join the SmallSearch waitlist today and get early access to seamless vendor–logistics
            matching, real-time tracking, and transparent analytics designed to simplify your entire
            delivery workflow.
          </p>
        </div>
        {/* The wrapper reveals, so the button's own hover lift isn't delayed. */}
        <div className="reveal" style={{ '--i': 2 } as CSSProperties}>
          <a
            href={links.waitlist}
            className="ea-button inline-block rounded-lg bg-fg px-4 py-3 text-base/6 font-bold tracking-[0.01em] text-stone"
          >
            <span className="relative z-10">Join waitlist</span>
          </a>
        </div>
      </div>
    </section>
  )
}
