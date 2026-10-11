import { Suspense, lazy, useRef, useState } from 'react'
import type { DeliveryTheme } from './config/theme'
import { STATIC_CYCLE_TIME } from './config/timeline'
import { CanvasBoundary, supportsWebGL, usePageVisible, usePrefersReducedMotion, useViewport } from './lib/canvasHost'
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
