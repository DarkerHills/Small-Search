import { lazy, Suspense, useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { links } from '../content'
import { LogoMark } from './icons'
import { SocialLinks } from './Social'
import { useReveal } from './useReveal'

const ChromaFlowBackground = lazy(() => import('./ChromaFlowBackground'))

const heading = 'font-display text-sm/5 font-semibold text-white/50'
// Padded to a comfortable tap height; the lists' gap is tightened to match.
const link = 'link-sweep inline-block py-1 text-[15px]/6 text-white hover:text-brand'
const at = (i: number) => ({ '--i': i }) as CSSProperties

/**
 * Where there is a mouse, liquid colour that follows it is the footer's glow.
 * Needs WebGPU and loads as the footer nears the screen; not for reduced
 * motion.
 */
function useMouseFlow(ref: RefObject<HTMLElement | null>) {
  const [flow, setFlow] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (
      !el ||
      !('gpu' in navigator) ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      !window.matchMedia('(hover: hover) and (pointer: fine)').matches
    )
      return
    const near = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        near.disconnect()
        setFlow(true)
      },
      { rootMargin: '400px 0px' },
    )
    near.observe(el)
    return () => near.disconnect()
  }, [ref])
  return [flow, () => setFlow(false)] as const
}

export function Footer() {
  const ref = useRef<HTMLElement>(null)
  const reveal = useReveal(ref)
  const [flow, unavailable] = useMouseFlow(ref)

  return (
    <footer ref={ref} data-reveal={reveal} className="px-3 pb-3 sm:px-4 sm:pb-4">
      <div className="footer-card relative isolate overflow-hidden rounded-[28px] border border-white/8 bg-surface">
        {/* No background glow, for legibility; on desktop, liquid colour follows the mouse. */}
        {flow && (
          <div aria-hidden="true" className="footer-shader absolute inset-0 -z-10">
            <Suspense fallback={null}>
              <ChromaFlowBackground onUnavailable={unavailable} />
            </Suspense>
          </div>
        )}

        <div className="flex flex-col gap-12 px-6 pt-8 sm:px-10 sm:pt-10 md:flex-row md:justify-between">
          <div className="reveal flex max-w-80 flex-col gap-3" style={at(0)}>
            <a href="/" className="flex items-center gap-2 self-start rounded-sm" aria-label="SmallSearch home">
              <LogoMark className="h-8 w-[30.7px] shrink-0" />
              <span className="font-display text-xl/6 font-bold tracking-[-0.02em] text-white">SmallSearch</span>
            </a>
            <p className="text-[15px]/6 text-soft">
              A simpler way to connect businesses with delivery providers and manage shipments.
            </p>
          </div>

          <div className="flex flex-col gap-8 md:items-end">
            <div className="reveal" style={at(1)}>
              <SocialLinks />
            </div>
            <nav aria-label="Footer" className="flex gap-16 md:text-right">
              <div className="reveal flex flex-col gap-3" style={at(2)}>
                <h2 className={heading}>Company</h2>
                <ul className="flex flex-col">
                  <li>
                    <a href={`mailto:${links.email}`} className={link}>
                      Contact
                    </a>
                  </li>
                  <li>
                    <a href="#ask" className={link}>
                      FAQs
                    </a>
                  </li>
                </ul>
              </div>
              <div className="reveal flex flex-col gap-3" style={at(3)}>
                <h2 className={heading}>Legal</h2>
                <ul className="flex flex-col">
                  <li>
                    <a href={links.terms} className={link}>
                      Terms and conditions
                    </a>
                  </li>
                  <li>
                    <a href={links.privacy} className={link}>
                      Privacy policy
                    </a>
                  </li>
                </ul>
              </div>
            </nav>
          </div>
        </div>

        {/* The name, huge across the bottom: frosted letters whose lower halves catch the glow. */}
        <p aria-hidden="true" className="footer-wordmark reveal" style={at(4)}>
          <span className="footer-wordmark__base">SmallSearch</span>
          <span className="footer-wordmark__glow">SmallSearch</span>
        </p>
      </div>
    </footer>
  )
}
