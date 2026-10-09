import { useEffect, useState, type RefObject } from 'react'

export type RevealState = 'idle' | 'pending' | 'shown'

/**
 * The scroll-in animation shared by every section's text. Put the returned
 * value on the container's data-reveal attribute and give its children the
 * `reveal` class (and an optional --i for the stagger); see index.css. Only
 * content that starts below the fold waits, and nothing waits when the viewer
 * prefers reduced motion or IntersectionObserver is missing.
 */
export function useReveal(ref: RefObject<HTMLElement | null>): RevealState {
  const [state, setState] = useState<RevealState>('idle')

  useEffect(() => {
    const el = ref.current
    if (
      !el ||
      !('IntersectionObserver' in window) ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      el.getBoundingClientRect().top < window.innerHeight * 0.9
    ) {
      return
    }
    setState('pending')
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setState('shown')
          observer.disconnect()
        }
      },
      { rootMargin: '0px 0px -10% 0px' },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [ref])

  return state
}
