import { Canvas, useThree } from '@react-three/fiber'
import { useEffect, type ReactNode, type RefObject } from 'react'

/** What each story's lazily loaded canvas receives from <Illustration>. */
export interface StoryCanvasProps {
  /** Freeze the story at this time (seconds of its schedule); used for reduced motion. */
  staticTime?: number
  parallax: boolean
  /** False while the illustration is off-screen or the tab is hidden: rendering pauses. */
  active: boolean
  /** DOM layer for the cards, rendered above the canvas. */
  overlay: RefObject<HTMLDivElement | null>
  onReady?: () => void
}

/** In on-demand mode, re-render while the camera fit and cards settle, and once web fonts are ready. */
function StaticInvalidator() {
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => {
    let cancelled = false
    let frames = 0
    const tick = () => {
      if (cancelled || frames++ > 6) return
      invalidate()
      requestAnimationFrame(tick)
    }
    tick()
    document.fonts?.ready.then(() => {
      if (!cancelled) invalidate()
    })
    return () => {
      cancelled = true
    }
  }, [invalidate])
  return null
}

/** The WebGL canvas shared by the section illustrations. */
export function IllustrationCanvas({
  staticTime,
  active,
  onReady,
  children,
}: Pick<StoryCanvasProps, 'staticTime' | 'active' | 'onReady'> & { children: ReactNode }) {
  const isStatic = staticTime !== undefined
  // Phones get a lower pixel ratio cap: the scene is small there and fill rate is precious.
  const maxDpr = typeof window !== 'undefined' && window.innerWidth < 640 ? 1.5 : 2
  return (
    <Canvas
      className="il-canvas"
      dpr={[1, maxDpr]}
      frameloop={isStatic ? 'demand' : active ? 'always' : 'never'}
      camera={{ fov: 20, position: [40, 40, 40], near: 1, far: 400 }}
      gl={{ antialias: true, alpha: false, powerPreference: 'high-performance', stencil: false }}
      onCreated={() => {
        requestAnimationFrame(() => requestAnimationFrame(() => onReady?.()))
      }}
    >
      {isStatic && <StaticInvalidator />}
      {children}
    </Canvas>
  )
}
