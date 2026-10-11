import { lazy, Suspense, useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { links } from '../content'
import { LogoMark } from './icons'
import { SocialLinks } from './Social'
import { useReveal } from './useReveal'

const ChromaFlowBackground = lazy(() => import('./ChromaFlowBackground'))
const AuroraBackground = lazy(() => import('./AuroraBackground'))

const heading = 'font-display text-sm/5 font-semibold text-white/50'
// Padded to a comfortable tap height; the lists' gap is tightened to match.
const link = 'link-sweep inline-block py-1 text-[15px]/6 text-white hover:text-brand'
const at = (i: number) => ({ '--i': i }) as CSSProperties

type Glow = 'static' | 'flow' | 'aurora'

/**
 * The footer's live glow: liquid colour that follows the mouse where there is
 * one, a slow aurora on touch screens. Both need WebGPU and load as the footer
 * nears the screen; without them (or for reduced motion) the static glow
 * underneath is all there is.
 */
function useFooterGlow(ref: RefObject<HTMLElement | null>) {
  const [glow, setGlow] = useState<Glow>('static')
  useEffect(() => {
    const el = ref.current
    if (!el || !('gpu' in navigator) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const near = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        near.disconnect()
        setGlow(window.matchMedia('(hover: hover) and (pointer: fine)').matches ? 'flow' : 'aurora')
      },
      { rootMargin: '400px 0px' },
    )
    near.observe(el)
    return () => near.disconnect()
  }, [ref])
  return [glow, () => setGlow('static')] as const
}

export function Footer() {
  const ref = useRef<HTMLElement>(null)
  const reveal = useReveal(ref)
  const [glow, unavailable] = useFooterGlow(ref)

  return (
    <footer ref={ref} data-reveal={reveal} className="px-3 pb-3 sm:px-4 sm:pb-4">
      <div className="footer-card relative isolate overflow-hidden rounded-[28px] border border-white/8 bg-surface">
        {/* A soft glow rising from the lower right; the live shader plays over it. */}
        <div aria-hidden="true" className="footer-glow absolute inset-0 -z-10" />
        {glow !== 'static' && (
          <div aria-hidden="true" className="footer-shader absolute inset-0 -z-10">
            <Suspense fallback={null}>
              {glow === 'flow' ? (
                <ChromaFlowBackground onUnavailable={unavailable} />
              ) : (
                <AuroraBackground onUnavailable={unavailable} />
              )}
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
