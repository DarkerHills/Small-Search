import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import type * as THREE from 'three'
import { useTimeline } from '../../delivery-hero/lib/timelineContext'
import { Anchor, Check, Label, ParcelIcon, type Placement } from '../kit/labels'
import { type Drive, useStage } from '../kit/scene'
import { HOUSE, PICKUP_STOP } from './config'
import { type CardStep, cardStepAt, minutesLeftAt, routeProgressAt, T, TRIP_MINUTES } from './timeline'

/** Height (world units) the tracking card rides above the van. */
export const CARD_HEIGHT = 2.3
/** Where the delivered check sits, over the customer's roof. */
export const BADGE_HEIGHT = HOUSE.height + 1.25

/** Approximate card sizes in ems of the label font size, for framing. */
export const CARDS = {
  track: { full: [15.5, 6], compact: [12, 3.6] },
} as const

/** Route progress at which the van turns into the customer's street. */
const LAST_TURN = 0.8

/**
 * The card hangs left of the van for most of the trip; once the van turns into
 * the customer's street it swings right, clear of the house.
 */
export const placementAt = (u: number): Placement => (u >= LAST_TURN ? 'above-right' : 'above-left')

const stageAt = (t: number) => ({ step: cardStepAt(t), placement: placementAt(routeProgressAt(t)) })

const STATUS: Record<CardStep, string> = {
  hidden: 'Pickup confirmed',
  confirmed: 'Pickup confirmed',
  picked: 'Picked up',
  transit: 'In transit',
  near: 'Near destination',
  delivered: 'Delivered',
}

const META: Record<CardStep, string> = {
  hidden: 'Corner Shop · parcel ready',
  confirmed: 'Corner Shop · parcel ready',
  picked: 'Corner Shop → Palm Close',
  transit: 'Corner Shop → Palm Close',
  near: 'Arriving at Palm Close',
  delivered: 'Left at the front door',
}

function VanIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 6.5h10.5v9.5H3zM13.5 9.5h3.8l3.2 3.4V16h-7" />
      <circle cx="7" cy="17.3" r="1.6" />
      <circle cx="17" cy="17.3" r="1.6" />
    </svg>
  )
}

/** The text on the right of the card at a story time. */
function etaAt(t: number, step: CardStep) {
  if (step === 'picked') return `${TRIP_MINUTES} min`
  if (step === 'transit' || step === 'near') return `${minutesLeftAt(t)} min`
  return ''
}

/**
 * One tracking card for the whole story. It comes up over the shop, then
 * rides above the van; its status, minutes and progress bar follow the trip.
 */
export function Labels({ drive }: { drive: (t: number) => Drive }) {
  const timeline = useTimeline()
  const { step, placement } = useStage(stageAt, (s) => `${s.step}:${s.placement}`)
  const anchor = useRef<THREE.Group>(null)
  const eta = useRef<HTMLSpanElement>(null)
  const bar = useRef<HTMLSpanElement>(null)
  const shown = useRef({ eta: '', progress: -1 })

  useFrame(() => {
    const t = timeline.current.loop
    const group = anchor.current
    if (group) {
      // Over the pickup point until the van pulls up, then above the van.
      if (t < T.vanIn + T.vanInTravel) group.position.set(PICKUP_STOP[0], CARD_HEIGHT, PICKUP_STOP[1])
      else {
        const { curve, u } = drive(t)
        curve.getPointAt(u, group.position)
        group.position.y = CARD_HEIGHT
      }
      group.updateMatrixWorld()
    }
    // Live figures, written straight to the DOM so React stays out of the frame loop.
    const s = cardStepAt(t)
    const text = etaAt(t, s)
    if (eta.current && text !== shown.current.eta) {
      eta.current.textContent = text
      shown.current.eta = text
    }
    const p = s === 'confirmed' || s === 'hidden' ? 0 : routeProgressAt(t)
    if (bar.current && Math.abs(p - shown.current.progress) > 0.001) {
      bar.current.style.setProperty('--p', p.toFixed(3))
      shown.current.progress = p
    }
  }, -0.5)

  return (
    <>
      <group ref={anchor}>
        <Label>
          <div className={`il-anchor il-anchor--${placement} il-anchor--track`}>
            <div className="il-card il-card--track" data-state={step === 'hidden' ? 'hidden' : step === 'delivered' ? 'chosen' : 'shown'} data-step={step}>
              <span className="il-card__icon">{step === 'delivered' ? <Check /> : step === 'confirmed' ? <ParcelIcon /> : <VanIcon />}</span>
              <span className="il-card__body il-track">
                <span className="il-track__head">
                  <span className="il-track__status">{STATUS[step]}</span>
                  <span className="il-track__eta" ref={eta} />
                </span>
                <span className="il-track__bar" ref={bar} aria-hidden="true">
                  <span className="il-track__fill" />
                </span>
                <span className="il-card__meta">{META[step]}</span>
              </span>
            </div>
          </div>
        </Label>
      </group>

      <Anchor at={HOUSE.center} height={BADGE_HEIGHT}>
        <div className="il-badge" data-state={step === 'delivered' ? 'shown' : 'hidden'}>
          <Check />
        </div>
      </Anchor>
    </>
  )
}
