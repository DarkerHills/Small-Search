import { Component, Suspense, lazy, useEffect, useRef, useState, type ReactNode } from 'react'
import type { DeliveryTheme } from './config/theme'
import { STATIC_CYCLE_TIME } from './config/timeline'
import './deliveryHero.css'

const DeliveryNetworkCanvas = lazy(() => import('./DeliveryNetworkCanvas'))

export interface DeliveryNetworkHeroProps {
  /** Colour theme. Defaults to dark. */
  theme?: DeliveryTheme
  /**
   * Freeze the story at a cycle time in seconds (e.g. 7.5 shows every element).
   * Reduced-motion users always get a still frame.
   */
  freezeAt?: number
  /** Gentle camera drift following the mouse. Defaults to true. */
  parallax?: boolean
  /**
   * `'aspect'` (default): a 16:9 block as wide as its container.
   * `'fill'`: cover the nearest positioned parent at any size; the camera
   * re-frames the story to fit (wide frames get the isometric view, tall
   * frames a rotated top-to-bottom view).
   */
  fit?: 'aspect' | 'fill'
  className?: string
  /** Accessible description of the animation. */
  label?: string
}

const DEFAULT_LABEL =
  'Animated map of Port Harcourt: a vendor at Mile 1 Market creates a delivery order, Small Search assigns the closest rider, and the rider delivers the parcel to GRA.'

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(prefers-reduced-motion: reduce)').matches : false,
  )
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => setReduced(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return reduced
}

/** `near`: within a margin of the viewport (start loading). `visible`: actually on screen (render). */
function useViewport(ref: React.RefObject<HTMLElement | null>) {
  const [state, setState] = useState({ near: false, visible: false })
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (typeof IntersectionObserver === 'undefined') {
      setState({ near: true, visible: true })
      return
    }
    const nearObs = new IntersectionObserver(([e]) => e.isIntersecting && setState((s) => ({ ...s, near: true })), {
      rootMargin: '300px',
    })
    const visObs = new IntersectionObserver(([e]) => setState((s) => ({ ...s, visible: e.isIntersecting })))
    nearObs.observe(el)
    visObs.observe(el)
    return () => {
      nearObs.disconnect()
      visObs.disconnect()
    }
  }, [ref])
  return state
}

function usePageVisible() {
  const [visible, setVisible] = useState(() => (typeof document === 'undefined' ? true : !document.hidden))
  useEffect(() => {
    const onChange = () => setVisible(!document.hidden)
    document.addEventListener('visibilitychange', onChange)
    return () => document.removeEventListener('visibilitychange', onChange)
  }, [])
  return visible
}

/** Keeps the static poster if WebGL fails at runtime (context creation, driver errors). */
class CanvasBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

function supportsWebGL() {
  try {
    const canvas = document.createElement('canvas')
    return !!(canvas.getContext('webgl2') || canvas.getContext('webgl'))
  } catch {
    return false
  }
}

/**
 * Small Search hero animation: a vendor creates a delivery order and a rider
 * is assigned to it, told on a linear-style isometric map of Port Harcourt.
 */
export function DeliveryNetworkHero({
  theme = 'dark',
  freezeAt,
  parallax = true,
  fit = 'aspect',
  className,
  label = DEFAULT_LABEL,
}: DeliveryNetworkHeroProps) {
  const ref = useRef<HTMLDivElement>(null)
  const overlayRef = useRef<HTMLDivElement>(null)
  const { near, visible } = useViewport(ref)
  const pageVisible = usePageVisible()
  const reducedMotion = usePrefersReducedMotion()
  const [webgl] = useState(() => (typeof window === 'undefined' ? true : supportsWebGL()))
  const [ready, setReady] = useState(false)

  const staticTime = freezeAt ?? (reducedMotion ? STATIC_CYCLE_TIME : undefined)

  return (
    <div
      ref={ref}
      className={['dn-hero', className].filter(Boolean).join(' ')}
      data-theme={theme}
      data-fit={fit}
      data-ready={ready || undefined}
      role="img"
      aria-label={label}
    >
      <div className="dn-hero__poster" aria-hidden="true" />
      {webgl && near && (
        <div className="dn-hero__stage" aria-hidden="true">
          <CanvasBoundary>
            <Suspense fallback={null}>
              <DeliveryNetworkCanvas
                theme={theme}
                staticTime={staticTime}
                parallax={parallax && !reducedMotion}
                active={visible && pageVisible}
                overlay={overlayRef}
                onReady={() => setReady(true)}
              />
            </Suspense>
          </CanvasBoundary>
          <div ref={overlayRef} className="dn-hero__overlay" />
        </div>
      )}
    </div>
  )
}
