import { Html } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { createContext, useContext, useRef, type ReactNode, type RefObject } from 'react'
import * as THREE from 'three'
import { NEIGHBORHOODS, RIDER_POINT, VENDOR, type Vec2 } from '../config/cityLayout'
import type { Phase } from '../config/timeline'
import { LABEL_HEIGHT, ORDER_LABEL_HEIGHT, RIDER_LABEL_HEIGHT } from '../config/framing'

/*
 * Floating UI rendered as real DOM (crisp text, CSS shadows, backdrop blur)
 * and pinned to 3D anchors with drei's <Html>. Each label only re-renders when
 * the story phase changes; CSS transitions handle the motion.
 */

const Z_RANGE: [number, number] = [6, 0]

/**
 * DOM element the labels are portalled into. It exists before the canvas
 * mounts, so drei never has to move a label's root between containers.
 */
export const OverlayContext = createContext<RefObject<HTMLDivElement | null> | null>(null)

function Anchor({ at, height, children }: { at: Vec2; height: number; children: ReactNode }) {
  const overlay = useContext(OverlayContext)
  return (
    <Html
      position={[at[0], height, at[1]]}
      portal={(overlay ?? undefined) as RefObject<HTMLElement> | undefined}
      zIndexRange={Z_RANGE}
      pointerEvents="none"
      style={{ pointerEvents: 'none' }}
    >
      {children}
    </Html>
  )
}

function Check() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path
        d="M3.5 8.5l3 3 6-7"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function Spinner() {
  return <span className="dn-spinner" aria-hidden="true" />
}

function PackageIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3zm0 0v18M4 7.5l8 4.5 8-4.5M8 5.3l8 4.4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  )
}

const ORDER_STATUS: Partial<Record<Phase, { label: string; done: boolean }>> = {
  order: { label: 'Creating order', done: false },
  created: { label: 'Order created', done: true },
  searching: { label: 'Finding nearby riders', done: false },
  routing: { label: 'Matching rider', done: false },
  assigned: { label: 'Rider assigned', done: true },
  outro: { label: 'Rider assigned', done: true },
}

/** Pills further out than this (NDC) are hidden rather than clipped by the frame edge. */
const PILL_SAFE_X = 0.84
const PILL_SAFE_Y = 0.82

/** Hides neighbourhood pills whose anchors fall near the edge of the current framing. */
function useEdgeHiding(anchors: Vec2[], height: number) {
  const camera = useThree((s) => s.camera)
  const elements = useRef<(HTMLDivElement | null)[]>([])
  const v = useRef(new THREE.Vector3())
  useFrame(() => {
    anchors.forEach((a, i) => {
      const el = elements.current[i]
      if (!el) return
      v.current.set(a[0], height, a[1]).project(camera)
      const inside = Math.abs(v.current.x) < PILL_SAFE_X && Math.abs(v.current.y) < PILL_SAFE_Y
      if (inside === (el.dataset.edge === undefined)) return
      if (inside) delete el.dataset.edge
      else el.dataset.edge = ''
    })
  })
  return elements
}

const NEIGHBORHOOD_ANCHORS = NEIGHBORHOODS.map((n) => n.position)

export function Labels({ phase }: { phase: Phase }) {
  const pills = useEdgeHiding(NEIGHBORHOOD_ANCHORS, LABEL_HEIGHT)
  const orderVisible =
    phase === 'order' || phase === 'created' || phase === 'searching' || phase === 'routing' || phase === 'assigned'
  const riderVisible = phase === 'assigned'
  const status = ORDER_STATUS[phase] ?? ORDER_STATUS.order!

  return (
    <>
      {NEIGHBORHOODS.map((n, i) => (
        <Anchor key={n.name} at={n.position} height={LABEL_HEIGHT}>
          <div
            className="dn-anchor dn-anchor--above"
            ref={(el) => {
              pills.current[i] = el
            }}
          >
            {/* Enters with its marker during the intro (CSS keyframes, staggered). */}
            <div className="dn-pill" style={{ animationDelay: `${0.45 + i * 0.12}s` }}>
              <span className="dn-pill__dot" />
              {n.name}
            </div>
          </div>
        </Anchor>
      ))}

      <Anchor at={VENDOR} height={ORDER_LABEL_HEIGHT}>
        <div className="dn-anchor dn-anchor--above">
          <div className="dn-card dn-card--order" data-visible={orderVisible || undefined}>
            <div className="dn-card__icon">
              <PackageIcon />
            </div>
            <div className="dn-card__body">
              <div className="dn-card__eyebrow">New order · #SS-2481</div>
              <div className="dn-card__title">Pickup at Wuse Market</div>
              <div className="dn-status" data-done={status.done || undefined} key={status.label}>
                <span className="dn-status__icon">{status.done ? <Check /> : <Spinner />}</span>
                {status.label}
              </div>
            </div>
          </div>
        </div>
      </Anchor>

      <Anchor at={RIDER_POINT} height={RIDER_LABEL_HEIGHT}>
        <div className="dn-anchor dn-anchor--above-right">
          <div className="dn-card dn-card--rider" data-visible={riderVisible || undefined}>
            <div className="dn-avatar" aria-hidden="true">
              TA
              <span className="dn-avatar__badge">
                <Check />
              </span>
            </div>
            <div className="dn-card__body">
              <div className="dn-card__eyebrow dn-card__eyebrow--accent">Rider assigned</div>
              <div className="dn-card__title">
                Tunde A. <span className="dn-rating">★ 4.9</span>
              </div>
              <div className="dn-card__meta">
                <span>3.2 km</span>
                <span className="dn-card__sep" />
                <span>8 min to pickup</span>
              </div>
            </div>
          </div>
        </div>
      </Anchor>
    </>
  )
}
