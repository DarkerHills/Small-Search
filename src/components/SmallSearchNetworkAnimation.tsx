import { Component, lazy, Suspense, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { Quality } from './network/geometry'

// The "One network, everyone connected" scene for the About section. Three.js
// is only fetched as the section comes within a screen or so of the viewport,
// so the copy around it never waits. People who prefer reduced motion get a
// single still frame of the finished network; without WebGL 2, or if the
// scene fails, a static SVG of the same network stands in. It is decorative:
// hidden from assistive tech and never in the way of pointer or keyboard.
const NetworkScene = lazy(() => import('./network/NetworkScene'))
const NetworkFallback = lazy(() => import('./network/NetworkFallback'))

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

function supportsWebGL2() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2')
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    return !!gl
  } catch {
    return false
  }
}

// Phones, small screens and low-end devices get fewer blocks, a lower pixel ratio and no MSAA.
function pickQuality(): Quality {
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

export function SmallSearchNetworkAnimation({ className = '', style }: { className?: string; style?: CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null)
  const reducedMotion = usePrefersReducedMotion()
  const [webgl] = useState(supportsWebGL2)
  const [quality] = useState(pickQuality)
  const [failed, setFailed] = useState(false)
  const [near, setNear] = useState(false)
  const fail = () => setFailed(true)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (!('IntersectionObserver' in window)) {
      setNear(true)
      return
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setNear(true)
          observer.disconnect()
        }
      },
      { rootMargin: '600px 0px' },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  return (
    <div ref={ref} aria-hidden="true" className={`network-stage relative isolate overflow-hidden select-none ${className}`} style={style}>
      {near &&
        (!webgl || failed ? (
          <Suspense fallback={null}>
            <NetworkFallback />
          </Suspense>
        ) : (
          <SceneBoundary onError={fail}>
            <Suspense fallback={null}>
              <NetworkScene still={reducedMotion} quality={quality} onFail={fail} />
            </Suspense>
          </SceneBoundary>
        ))}
    </div>
  )
}
