import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import type { Detail } from './courier-discovery/geometry'

// "One search, multiple couriers": a magnifying glass finds couriers around
// it and verifies each one, on a seven-second loop, for the Couriers card of
// the feature tour. Three.js is only fetched as the card comes near the
// viewport, so the copy never waits; the loop only runs while the card is
// shown and on screen, and starts from the top each time it comes back.
// People who prefer reduced motion get one still frame of the verified
// couriers; without WebGL, or if the scene fails, `fallback` stays in place.
// Decorative: hidden from assistive tech and never in the way of the pointer.
const CourierDiscoveryScene = lazy(() => import('./courier-discovery/CourierDiscoveryScene'))

class SceneBoundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch() {
    this.props.onError()
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

function supportsWebGL() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2')
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    return !!gl
  } catch {
    return false
  }
}

// Phones, small screens and low-end devices get fewer segments and a lower pixel ratio.
function pickDetail(): Detail {
  const nav = navigator as Navigator & { deviceMemory?: number }
  const lowEnd = (nav.hardwareConcurrency ?? 8) <= 4 || (nav.deviceMemory ?? 8) <= 4
  return window.innerWidth < 768 || lowEnd ? 'low' : 'high'
}

const reducedMotionQuery = '(prefers-reduced-motion: reduce)'

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(() => window.matchMedia(reducedMotionQuery).matches)
  useEffect(() => {
    const query = window.matchMedia(reducedMotionQuery)
    const update = () => setReduced(query.matches)
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  return reduced
}

/** `near`: within a screen or so (start loading). `inView`: a good part of it is on screen (play). */
function useViewport(ref: RefObject<HTMLElement | null>) {
  const [near, setNear] = useState(false)
  const [inView, setInView] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (!('IntersectionObserver' in window)) {
      setNear(true)
      setInView(true)
      return
    }
    const nearby = new IntersectionObserver(([entry]) => entry.isIntersecting && setNear(true), {
      rootMargin: '600px 0px',
    })
    const visible = new IntersectionObserver(([entry]) => setInView(entry.intersectionRatio >= 0.3), {
      threshold: [0, 0.3],
    })
    nearby.observe(el)
    visible.observe(el)
    return () => {
      nearby.disconnect()
      visible.disconnect()
    }
  }, [ref])
  return { near, inView }
}

/** How long the card takes to fade out when the tour moves on; the loop keeps playing until then. */
const FADE_OUT_MS = 650

export function CourierDiscoveryAnimation({ active = true, fallback }: { active?: boolean; fallback?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const { near, inView } = useViewport(ref)
  const reducedMotion = usePrefersReducedMotion()
  const [webgl] = useState(supportsWebGL)
  const [detail] = useState(pickDetail)
  const [failed, setFailed] = useState(false)
  const [ready, setReady] = useState(false)

  // Play while the card is shown and on screen; keep going through the fade-out.
  const shown = active && inView
  const [running, setRunning] = useState(false)
  useEffect(() => {
    if (shown) {
      setRunning(true)
      return
    }
    const timer = setTimeout(() => setRunning(false), FADE_OUT_MS)
    return () => clearTimeout(timer)
  }, [shown])

  const scene = near && webgl && !failed
  return (
    <div ref={ref} aria-hidden="true" className="relative isolate place-self-stretch overflow-hidden select-none">
      {/* The still visual holds the space until the scene has drawn its first frame. */}
      <div
        className={`absolute inset-0 grid place-items-center transition-opacity duration-500 ${
          scene && ready ? 'opacity-0' : ''
        }`}
      >
        {fallback}
      </div>
      {scene && (
        <div className={`absolute inset-0 transition-opacity duration-700 ${ready ? '' : 'opacity-0'}`}>
          <SceneBoundary onError={() => setFailed(true)}>
            <Suspense fallback={null}>
              <CourierDiscoveryScene
                detail={detail}
                running={running}
                still={reducedMotion}
                onReady={() => setReady(true)}
                onFail={() => setFailed(true)}
              />
            </Suspense>
          </SceneBoundary>
        </div>
      )}
    </div>
  )
}
