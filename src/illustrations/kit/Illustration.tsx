import { Suspense, useEffect, useRef, useState, type ComponentType, type CSSProperties, type LazyExoticComponent } from 'react'
import {
  CanvasBoundary,
  supportsWebGL,
  usePageVisible,
  usePrefersReducedMotion,
  useViewport,
} from '../../delivery-hero/lib/canvasHost'
import type { StoryCanvasProps } from './canvas'
import './illustration.css'

/** In development, `#<key>=8.2` freezes a story at that moment (seconds of its schedule). */
function useDevTime(key: string) {
  const read = () => {
    if (!import.meta.env.DEV || typeof location === 'undefined') return undefined
    const match = new RegExp(`${key}=([\\d.]+)`).exec(location.hash)
    return match ? parseFloat(match[1]) : undefined
  }
  const [time, setTime] = useState(read)
  useEffect(() => {
    if (!import.meta.env.DEV) return
    const onChange = () => setTime(read())
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [key])
  return time
}

export interface IllustrationProps {
  /** The story's canvas, loaded lazily so three.js never blocks the page. */
  Canvas: LazyExoticComponent<ComponentType<StoryCanvasProps>>
  /** The moment shown as a still for reduced motion. */
  stillTime: number
  /** URL hash key for freezing the story in development, e.g. `marketTime`. */
  devKey: string
  /** Accessible description of the whole animation. */
  label: string
  /** Still image shown when WebGL is unavailable. */
  poster: string
  className?: string
}

/**
 * A section illustration: fills its positioned parent, plays when it scrolls
 * into view, pauses off-screen, shows a still for reduced motion and a poster
 * when WebGL is unavailable.
 */
export function Illustration({
  Canvas,
  stillTime,
  devKey,
  label,
  poster,
  className,
}: IllustrationProps) {
  const ref = useRef<HTMLDivElement>(null)
  const overlayRef = useRef<HTMLDivElement>(null)
  const { near, visible } = useViewport(ref)
  const pageVisible = usePageVisible()
  const reducedMotion = usePrefersReducedMotion()
  const [webgl] = useState(() => (typeof window === 'undefined' ? true : supportsWebGL()))
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const devTime = useDevTime(devKey)
  const staticTime = devTime ?? (reducedMotion ? stillTime : undefined)

  return (
    <div
      ref={ref}
      className={['il-illus', className].filter(Boolean).join(' ')}
      style={{ '--il-poster': `url('${poster}')` } as CSSProperties}
      data-ready={ready || undefined}
      data-fallback={!webgl || failed || undefined}
      role="img"
      aria-label={label}
    >
      <div className="il-poster" aria-hidden="true" />
      {webgl && near && (
        <div className="il-stage" aria-hidden="true">
          <CanvasBoundary onError={() => setFailed(true)}>
            <Suspense fallback={null}>
              <Canvas
                staticTime={staticTime}
                parallax={staticTime === undefined}
                active={visible && pageVisible}
                overlay={overlayRef}
                onReady={() => setReady(true)}
              />
            </Suspense>
          </CanvasBoundary>
          <div ref={overlayRef} className="il-overlay" />
        </div>
      )}
    </div>
  )
}
