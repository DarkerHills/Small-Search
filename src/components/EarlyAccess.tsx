import {
  Component,
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
} from 'react'
import { StaticRadialGradient } from '@paper-design/shaders-react'
import { links } from '../content'

// The background is ChromaFlow (shaders.com), a liquid that follows the
// mouse. It needs WebGPU and its library is large (~700 KB gzipped), so it is
// only fetched for mouse users with a working GPU adapter, as the section
// comes near the viewport. Everyone else, people who prefer reduced motion,
// and any load or render failure get Paper's static glow instead. That glow
// needs WebGL2; without it we draw a CSS approximation.
const ChromaFlowBackground = lazy(() => import('./ChromaFlowBackground'))

const canTryFlow = () =>
  typeof navigator !== 'undefined' &&
  'gpu' in navigator &&
  window.matchMedia('(hover: hover) and (pointer: fine)').matches &&
  !prefersReducedMotion()

type Background = 'deciding' | 'flow' | 'glow'
type GPULike = { requestAdapter: () => Promise<unknown | null> }

class FlowBoundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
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

const hasWebGL2 = (() => {
  try {
    return !!document.createElement('canvas').getContext('webgl2')
  } catch {
    return false
  }
})()

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export function EarlyAccess() {
  const ref = useRef<HTMLElement>(null)
  // "pending" holds the entrance pose until the section scrolls into view.
  const [reveal, setReveal] = useState<'idle' | 'pending' | 'shown'>('idle')
  const [background, setBackground] = useState<Background>(() => (canTryFlow() ? 'deciding' : 'glow'))
  const fallBackToGlow = () => setBackground('glow')

  // Ask for a GPU adapter once the section is within a screen or so; only then
  // fetch ChromaFlow.
  useEffect(() => {
    const el = ref.current
    if (background !== 'deciding' || !el) return
    let cancelled = false
    const decide = async () => {
      try {
        const adapter = await (navigator as Navigator & { gpu: GPULike }).gpu.requestAdapter()
        if (!cancelled) setBackground(adapter ? 'flow' : 'glow')
      } catch {
        if (!cancelled) setBackground('glow')
      }
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          observer.disconnect()
          decide()
        }
      },
      { rootMargin: '800px 0px' },
    )
    observer.observe(el)
    return () => {
      cancelled = true
      observer.disconnect()
    }
  }, [background])

  useEffect(() => {
    const el = ref.current
    if (!el || !('IntersectionObserver' in window) || prefersReducedMotion()) return
    if (el.getBoundingClientRect().top < window.innerHeight * 0.8) return

    setReveal('pending')
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setReveal('shown')
          observer.disconnect()
        }
      },
      { threshold: 0.3 },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // Desktop only: the glow leans a little toward the pointer.
  const frame = useRef(0)
  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    if (event.pointerType !== 'mouse' || prefersReducedMotion()) return
    const el = event.currentTarget
    const { clientX, clientY } = event
    cancelAnimationFrame(frame.current)
    frame.current = requestAnimationFrame(() => {
      const box = el.getBoundingClientRect()
      const x = (clientX - box.left) / box.width - 0.5
      const y = (clientY - box.top) / box.height - 0.5
      el.style.setProperty('--drift-x', `${(x * 32).toFixed(1)}px`)
      el.style.setProperty('--drift-y', `${(y * 20).toFixed(1)}px`)
    })
  }
  const onPointerLeave = (event: PointerEvent<HTMLElement>) => {
    cancelAnimationFrame(frame.current)
    event.currentTarget.style.removeProperty('--drift-x')
    event.currentTarget.style.removeProperty('--drift-y')
  }

  return (
    <section
      ref={ref}
      id="early-access"
      data-reveal={reveal}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      className="relative isolate flex min-h-155 flex-col items-center overflow-hidden bg-page px-4 sm:px-8 md:h-150 md:min-h-0 md:justify-center"
    >
      {background === 'deciding' ? null : background === 'flow' ? (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <FlowBoundary onError={fallBackToGlow}>
            <Suspense fallback={null}>
              <ChromaFlowBackground onUnavailable={fallBackToGlow} />
            </Suspense>
          </FlowBoundary>
        </div>
      ) : (
        <div aria-hidden="true" className="ea-stage pointer-events-none">
          <div className="ea-orb absolute inset-0">
            <div className="ea-orb-core absolute inset-0">
              {hasWebGL2 ? (
                <StaticRadialGradient
                  scale={1}
                  offsetX={0}
                  offsetY={0}
                  radius={0.8}
                  focalDistance={0.99}
                  focalAngle={0}
                  falloff={0.24}
                  mixing={0.5}
                  distortionShift={0}
                  distortionFreq={12}
                  colors={['#45CCA799', '#00FFE1', '#FFFFFF']}
                  colorBack="#00000000"
                  className="absolute inset-0"
                />
              ) : (
                <div className="ea-orb-fallback" />
              )}
            </div>
          </div>
        </div>
      )}
      <div aria-hidden="true" className="absolute inset-0 bg-black/8" />

      <div className="relative flex w-full max-w-186.5 flex-col items-center gap-4 pt-16 text-center md:pt-0">
        <div className="flex flex-col gap-2">
          <h2
            className="ea-reveal font-display text-3xl/10 font-medium tracking-[-0.02em] text-balance text-fg sm:text-4xl/11"
            style={{ '--i': 0 } as CSSProperties}
          >
            Get early access
          </h2>
          <p
            className="ea-reveal text-base/6 tracking-[0.01em] text-muted [text-shadow:0_1px_12px_rgb(0_0_0/0.45)]"
            style={{ '--i': 1 } as CSSProperties}
          >
            Join the SmallSearch waitlist today and get early access to seamless vendor–logistics
            matching, real-time tracking, and transparent analytics designed to simplify your entire
            delivery workflow.
          </p>
        </div>
        <a
          href={links.waitlist}
          className="ea-reveal ea-button rounded-lg bg-fg px-4 py-3 text-base/6 font-bold tracking-[0.01em] text-stone"
          style={{ '--i': 2 } as CSSProperties}
        >
          <span className="relative z-10">Join waitlist</span>
        </a>
      </div>
    </section>
  )
}
