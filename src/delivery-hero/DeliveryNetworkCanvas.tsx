import { Canvas, useThree } from '@react-three/fiber'
import { useEffect } from 'react'
import { CAMERA, viewDirection } from './config/camera'
import type { DeliveryTheme } from './config/theme'
import { DeliveryScene } from './scene/DeliveryScene'

export interface DeliveryNetworkCanvasProps {
  theme: DeliveryTheme
  staticTime?: number
  parallax: boolean
  /** False while the hero is off-screen or the tab is hidden: rendering pauses. */
  active: boolean
  /** DOM layer for the floating labels, rendered above the canvas. */
  overlay: React.RefObject<HTMLDivElement | null>
  onReady?: () => void
}

const INITIAL_POSITION = viewDirection(CAMERA.wide).multiplyScalar(CAMERA.distance).add(CAMERA.target).toArray()

/** In on-demand mode, re-render once late resources (web fonts for the box decal) are ready. */
function StaticInvalidator() {
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => {
    let cancelled = false
    invalidate()
    document.fonts?.ready.then(() => {
      if (!cancelled) invalidate()
    })
    return () => {
      cancelled = true
    }
  }, [invalidate])
  return null
}

/** The WebGL canvas. Loaded lazily so three.js never blocks the hero's first paint. */
export default function DeliveryNetworkCanvas({
  theme,
  staticTime,
  parallax,
  active,
  overlay,
  onReady,
}: DeliveryNetworkCanvasProps) {
  const isStatic = staticTime !== undefined
  return (
    <Canvas
      className="dn-canvas"
      dpr={[1, 2]}
      frameloop={isStatic ? 'demand' : active ? 'always' : 'never'}
      camera={{ fov: CAMERA.fov, position: INITIAL_POSITION, near: 10, far: 400 }}
      gl={{ antialias: true, alpha: false, powerPreference: 'high-performance', stencil: false }}
      onCreated={() => {
        // Two frames: the environment map and contact shadow are baked on the first.
        requestAnimationFrame(() => requestAnimationFrame(() => onReady?.()))
      }}
    >
      {isStatic && <StaticInvalidator />}
      <DeliveryScene theme={theme} staticTime={staticTime} parallax={parallax} overlay={overlay} />
    </Canvas>
  )
}
