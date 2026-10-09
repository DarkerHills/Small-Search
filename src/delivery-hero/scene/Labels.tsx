import { Html } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { createContext, useContext, useRef, type ReactNode, type RefObject } from 'react'
import * as THREE from 'three'
import { DROPOFF, NEIGHBORHOODS, RIDER_POINT, VENDOR, type Vec2 } from '../config/cityLayout'
import {
  CHIP_HEIGHT,
  DROPOFF_LABEL_HEIGHT,
  LABEL_HEIGHT,
  ORDER_LABEL_HEIGHT,
  RIDER_LABEL_HEIGHT,
} from '../config/framing'
import { rideProgressAt } from '../config/ride'
import type { Phase } from '../config/timeline'
import { useTimeline } from '../lib/timelineContext'

/*
 * Floating UI rendered as real DOM (crisp text, CSS shadows, backdrop blur)
 * and pinned to 3D anchors with drei's <Html>. Each label only re-renders when
 * the story phase changes; CSS transitions handle the motion, and the live
 * distance and ETA are written straight into the DOM.
 */

const Z_RANGE: [number, number] = [6, 0]

/** The delivery as the customer would see it: distance and time when the bike sets off. */
const DELIVERY_KM = 2.4
const DELIVERY_MINUTES = 6

/**
 * DOM element the labels are portalled into. It exists before the canvas
 * mounts, so drei never has to move a label's root between containers.
 */
export const OverlayContext = createContext<RefObject<HTMLDivElement | null> | null>(null)

function Label({ position, children }: { position?: [number, number, number]; children: ReactNode }) {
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

function Anchor({ at, height, children }: { at: Vec2; height: number; children: ReactNode }) {
  return <Label position={[at[0], height, at[1]]}>{children}</Label>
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

function LiveDot() {
  return <span className="dn-live" aria-hidden="true" />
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

function HomePinIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21zm-3-11.3L12 7.2l3 2.5V13H9z"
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

/** Sets an element's text only when it changes, so per-frame updates stay cheap. */
function setText(el: HTMLElement | null, text: string) {
  if (el && el.textContent !== text) el.textContent = text
}

const NEIGHBORHOOD_ANCHORS = NEIGHBORHOODS.map((n) => n.position)

export function Labels({ phase, bike }: { phase: Phase; bike: RefObject<THREE.Object3D | null> }) {
  const timeline = useTimeline()
  const pills = useEdgeHiding(NEIGHBORHOOD_ANCHORS, LABEL_HEIGHT)
  const chipAnchor = useRef<THREE.Group>(null)
  const km = useRef<HTMLSpanElement | null>(null)
  const minutes = useRef<HTMLSpanElement | null>(null)

  // Distance and minutes left, written straight into the DOM.
  const showCountdown = () => {
    const remaining = 1 - rideProgressAt(timeline.current.cycle)
    setText(km.current, (DELIVERY_KM * remaining).toFixed(1))
    setText(minutes.current, String(Math.max(1, Math.ceil(DELIVERY_MINUTES * remaining))))
  }
  // Fill a countdown span as soon as it mounts, so it is never empty for a frame.
  const countdownRef = (target: RefObject<HTMLSpanElement | null>) => (el: HTMLSpanElement | null) => {
    target.current = el
    if (el) showCountdown()
  }

  // Keep the tracking chip above the bike and count the delivery down.
  useFrame(() => {
    const b = bike.current
    const anchor = chipAnchor.current
    if (b && anchor) {
      anchor.position.set(b.position.x, CHIP_HEIGHT, b.position.z)
      anchor.updateMatrixWorld()
    }
    showCountdown()
  }, -0.7)

  const orderVisible =
    phase === 'order' || phase === 'created' || phase === 'searching' || phase === 'routing' || phase === 'assigned'
  const riderVisible = phase === 'assigned'
  const dropoffVisible = phase === 'dropoff' || phase === 'enroute' || phase === 'delivered'
  const chipVisible = phase === 'enroute'
  const pillsHidden = phase === 'curtain'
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
            {/* Enters with its marker in each loop's intro, staggered. */}
            <div
              className="dn-pill"
              data-hidden={pillsHidden || undefined}
              style={{
                animationDelay: `${0.45 + i * 0.12}s`,
                transitionDelay: `${pillsHidden ? 0 : 0.45 + i * 0.12}s`,
              }}
            >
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
              <div className="dn-card__title">Pickup at Mile 1 Market</div>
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
                <span>Bajaj Boxer</span>
                <span className="dn-card__sep" />
                <span>PHC 412 KT</span>
              </div>
            </div>
          </div>
        </div>
      </Anchor>

      {/* Hangs below the pin: the parked bike sits above it on screen. */}
      <Anchor at={DROPOFF} height={DROPOFF_LABEL_HEIGHT}>
        <div className="dn-anchor dn-anchor--below-right">
          <div className="dn-card dn-card--dropoff" data-visible={dropoffVisible || undefined}>
            <div className="dn-card__icon">
              <HomePinIcon />
            </div>
            <div className="dn-card__body">
              <div className="dn-card__eyebrow">Drop-off · Order #SS-2481</div>
              <div className="dn-card__title">GRA Phase 2</div>
              {phase === 'delivered' ? (
                <div className="dn-status" data-done key="delivered">
                  <span className="dn-status__icon">
                    <Check />
                  </span>
                  Delivered
                </div>
              ) : phase === 'enroute' ? (
                <div className="dn-status dn-status--live" key="enroute">
                  <span className="dn-status__icon">
                    <LiveDot />
                  </span>
                  {/* Filled in every frame by the countdown above (no React children). */}
                  Arriving in&nbsp;
                  <span ref={countdownRef(minutes)} />
                  &nbsp;min
                </div>
              ) : (
                <div className="dn-status" data-done key="confirmed">
                  <span className="dn-status__icon">
                    <Check />
                  </span>
                  Address confirmed
                </div>
              )}
            </div>
          </div>
        </div>
      </Anchor>

      {/* Tracking chip that rides above the motorcycle. */}
      <group ref={chipAnchor}>
        <Label>
          <div className="dn-anchor dn-anchor--above">
            <div className="dn-chip" data-visible={chipVisible || undefined}>
              <span className="dn-chip__avatar" aria-hidden="true">
                TA
              </span>
              Tunde A.
              <span className="dn-chip__meta">
                <span ref={countdownRef(km)} /> km
              </span>
            </div>
          </div>
        </Label>
      </group>
    </>
  )
}
