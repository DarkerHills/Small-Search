import { Html } from '@react-three/drei'
import { createContext, useContext, type ReactNode, type RefObject } from 'react'
import type { Vec2 } from './city'

/*
 * Cards are real DOM pinned to 3D points with drei's <Html>, so the text stays
 * crisp and readable. Stories re-render them only when their stage changes;
 * CSS transitions handle the motion (see illustration.css).
 */

/** Where a card sits relative to its anchor. */
export type Placement = 'above' | 'above-left' | 'above-right' | 'below'

/** Cards hanging left or right of their anchor overlap it by this much (ems; matches illustration.css). */
export const CARD_OVERHANG = 2.2

const Z_RANGE: [number, number] = [6, 0]

/** DOM layer the cards are portalled into; it exists before the canvas mounts. */
export const OverlayContext = createContext<RefObject<HTMLDivElement | null> | null>(null)

export function Label({ position, children }: { position?: [number, number, number]; children: ReactNode }) {
  const overlay = useContext(OverlayContext)
  return (
    <Html
      position={position}
      portal={(overlay ?? undefined) as RefObject<HTMLElement> | undefined}
      zIndexRange={Z_RANGE}
      pointerEvents="none"
      style={{ pointerEvents: 'none' }}
    >
      {children}
    </Html>
  )
}

export function Anchor({ at, height, placement = 'above', children }: { at: Vec2; height: number; placement?: Placement; children: ReactNode }) {
  return (
    <Label position={[at[0], height, at[1]]}>
      <div className={`il-anchor il-anchor--${placement}`}>{children}</div>
    </Label>
  )
}

export function Check() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/** 24px line icons used on the cards. */
function LineIcon({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  )
}

export function ParcelIcon() {
  return (
    <LineIcon>
      <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3zm0 0v18M4 7.5l8 4.5 8-4.5M8 5.3l8 4.4" />
    </LineIcon>
  )
}
