import { useFrame } from '@react-three/fiber'
import { useRef, type RefObject } from 'react'
import * as THREE from 'three'
import { Anchor, Check, Label, ParcelIcon } from '../kit/labels'
import { useStage } from '../kit/scene'
import { BUDGET, CHOSEN, DESTINATION, PARCEL, PARCEL_HEIGHT, PROVIDERS, type Provider } from './config'
import { offersShownAt, type Phase, phaseAt } from './timeline'

/** Heights (world units) at which cards sit above their anchors. */
export const BUDGET_HEIGHT = PARCEL_HEIGHT + 1.7
export const CARD_HEIGHT = 2.1
export const CHIP_HEIGHT = 2.2

/** Approximate card sizes in ems of the label font size, for framing. */
export const CARDS = {
  budget: { full: [12.5, 5], compact: [8.5, 3.4] },
  offer: { full: [12.5, 5.4], compact: [9, 3.4] },
  chip: { full: [12, 2.6], compact: [9.5, 2.4] },
} as const

type CardState = 'hidden' | 'shown' | 'chosen' | 'receded'

function offerState(provider: Provider, index: number, phase: Phase, offers: number): CardState {
  if (phase === 'offers') return offers > index ? 'shown' : 'hidden'
  if (phase === 'chosen') return provider.chosen ? 'chosen' : 'receded'
  return 'hidden'
}

const stageAt = (t: number) => ({ phase: phaseAt(t), offers: offersShownAt(t) })

export function Labels({ providers, chosenVan }: { providers: Provider[]; chosenVan: RefObject<THREE.Group | null> }) {
  const { phase, offers } = useStage(stageAt, (s) => `${s.phase}:${s.offers}`)
  const chipAnchor = useRef<THREE.Group>(null)

  // Keep the chip above the chosen van as it drives.
  useFrame(() => {
    const van = chosenVan.current
    const anchor = chipAnchor.current
    if (!van || !anchor) return
    anchor.position.set(van.position.x, CHIP_HEIGHT, van.position.z)
    anchor.updateMatrixWorld()
  }, -0.5)

  const budgetShown = phase === 'budget' || phase === 'offers' || phase === 'chosen'
  // Once the chosen van moves, a chip above it takes over from its offer card.
  const chipShown = phase === 'pickup' || phase === 'riding' || phase === 'delivered'
  const chipText = phase === 'delivered' ? 'Delivered' : `${CHOSEN.name} · ${phase === 'pickup' ? 'picking up' : 'on the way'}`
  const dropoffShown = phase === 'pickup' || phase === 'riding' || phase === 'delivered'

  return (
    <>
      <Anchor at={PARCEL} height={BUDGET_HEIGHT}>
        <div className="il-card" data-state={budgetShown ? 'shown' : 'hidden'}>
          <span className="il-card__icon">
            <ParcelIcon />
          </span>
          <span className="il-card__body">
            <span className="il-card__eyebrow">Your budget</span>
            <span className="il-card__title">{BUDGET}</span>
            <span className="il-card__meta">Small box · 2 kg</span>
          </span>
        </div>
      </Anchor>

      {providers.map((p) => {
        const index = PROVIDERS.indexOf(p)
        return (
          <Anchor key={p.name} at={p.stop} height={p.card === 'below' ? 0 : CARD_HEIGHT} placement={p.card}>
            <div className="il-card" data-state={offerState(p, index, phase, offers)}>
              <span className="il-avatar">
                {p.initials}
                <span className="il-avatar__check">
                  <Check />
                </span>
              </span>
              <span className="il-card__body">
                <span className="il-card__eyebrow">{p.name}</span>
                <span className="il-offer">
                  <span className="il-offer__price">{p.price}</span>
                  <span className="il-offer__eta">{p.eta}</span>
                </span>
                <span className="il-tag" data-tone={p.withinBudget ? 'good' : 'warn'}>
                  {p.withinBudget ? 'Within budget' : 'Over budget'}
                </span>
              </span>
            </div>
          </Anchor>
        )
      })}

      <Anchor at={DESTINATION} height={0} placement="below">
        <div className="il-pill" data-state={dropoffShown ? 'shown' : 'hidden'}>
          <span className="il-pill__dot" />
          Drop-off
        </div>
      </Anchor>

      <group ref={chipAnchor}>
        <Label>
          <div className="il-anchor il-anchor--above">
            <div className="il-chip" data-state={chipShown ? 'shown' : 'hidden'}>
              <span className="il-chip__avatar">{phase === 'delivered' ? <Check /> : CHOSEN.initials}</span>
              {chipText}
            </div>
          </div>
        </Label>
      </group>
    </>
  )
}
