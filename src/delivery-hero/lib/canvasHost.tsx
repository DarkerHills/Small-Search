import { Component, useEffect, useState, type ReactNode, type RefObject } from 'react'

/*
 * What a lazily mounted WebGL illustration needs from the page: whether it is
 * near or on screen, whether the tab is visible, the visitor's motion
 * preference, and a fallback if WebGL is missing or fails.
 */

export function usePrefersReducedMotion() {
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
export function useViewport(ref: RefObject<HTMLElement | null>) {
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

export function usePageVisible() {
  const [visible, setVisible] = useState(() => (typeof document === 'undefined' ? true : !document.hidden))
  useEffect(() => {
    const onChange = () => setVisible(!document.hidden)
    document.addEventListener('visibilitychange', onChange)
    return () => document.removeEventListener('visibilitychange', onChange)
  }, [])
  return visible
}

/** Keeps the static poster if WebGL fails at runtime (context creation, driver errors). */
export class CanvasBoundary extends Component<{ children: ReactNode; onError?: () => void }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch() {
    this.props.onError?.()
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

export function supportsWebGL() {
  try {
    const canvas = document.createElement('canvas')
    return !!(canvas.getContext('webgl2') || canvas.getContext('webgl'))
  } catch {
    return false
  }
}
