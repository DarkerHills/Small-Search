import type { ReactNode } from 'react'
import { Anchor, Check } from '../kit/labels'
import { useStage } from '../kit/scene'
import { type Category, ELECTRONICS_DROP, NEW_REQUEST, PANEL_ANCHOR, PHARMACY, type Request, RESTAURANT, SUPERMARKET } from './config'
import { type CardStep, cardStepAt, T } from './timeline'

/** Heights (world units) at which cards sit above their anchors. */
export const PILL_HEIGHT = 2.1

/** Approximate card sizes in ems of the label font size, for framing. */
export const CARDS = {
  pill: { full: [11, 2.5], compact: [8.5, 2.3] },
  request: { full: [13.5, 8.2], compact: [10, 5.2] },
  panel: { full: [15, 12.2], compact: [11, 8.6] },
} as const

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  )
}

const ICONS: Record<Category | 'electronics', ReactNode> = {
  restaurant: (
    <Icon>
      <path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M17 21V3c-2 1-3 3.5-3 7h3" />
    </Icon>
  ),
  pharmacy: (
    <Icon>
      <rect x="4" y="4" width="16" height="16" rx="4" />
      <path d="M12 8v8M8 12h8" />
    </Icon>
  ),
  supermarket: (
    <Icon>
      <path d="M3 4h2.2l2.3 11h10.2l2-8H6.3" />
      <circle cx="9.5" cy="19" r="1.3" />
      <circle cx="16.5" cy="19" r="1.3" />
    </Icon>
  ),
  bakery: (
    <Icon>
      <path d="M4 14c0-4.4 3.6-8 8-8s8 3.6 8 8v2H4v-2zM9 8.5 10 16M15 8.5 14 16" />
    </Icon>
  ),
  electronics: (
    <Icon>
      <rect x="3" y="5" width="18" height="12" rx="2" />
      <path d="M8 21h8M12 17v4" />
    </Icon>
  ),
}

type PillState = 'hidden' | 'shown' | 'accepted'

interface Stage {
  card: CardStep
  restaurant: PillState
  pharmacy: PillState
  supermarket: PillState
  bakery: PillState
  panel: boolean
  restaurantPicked: boolean
  pharmacyPicked: boolean
  delivered: boolean
}

function stageAt(t: number): Stage {
  const appeared = (i: number) => t >= T.requests[i] + 0.25 && t < T.curtain
  return {
    card: cardStepAt(t),
    // The restaurant's pill opens into the request card.
    restaurant: appeared(0) && t < T.card ? 'shown' : 'hidden',
    // The pharmacy job is accepted when the panel comes up, then its pill goes.
    pharmacy: !appeared(1) || t >= T.pharmacyAccepted + 1 ? 'hidden' : t >= T.pharmacyAccepted ? 'accepted' : 'shown',
    supermarket: appeared(2) ? 'shown' : 'hidden',
    bakery: t >= T.newRequest && t < T.curtain ? 'shown' : 'hidden',
    panel: t >= T.panel && t < T.curtain,
    restaurantPicked: t >= T.loadA + 0.3,
    pharmacyPicked: t >= T.loadB + 0.3,
    delivered: t >= T.delivered,
  }
}

const keyOf = (s: Stage) => Object.values(s).join(':')

function RequestPill({ request, state, fresh = false }: { request: Request; state: PillState; fresh?: boolean }) {
  return (
    <Anchor at={request.pin} height={PILL_HEIGHT}>
      <div className="il-pill il-pill--request" data-state={state === 'hidden' ? 'hidden' : 'shown'} data-accepted={state === 'accepted' || undefined}>
        <span className="il-pill__icon">{state === 'accepted' ? <Check /> : ICONS[request.category]}</span>
        {fresh && <span className="il-pill__new">New</span>}
        {request.name}
        <span className="il-pill__value">{state === 'accepted' ? 'Accepted' : request.payout}</span>
      </div>
    </Anchor>
  )
}

/** One row of the "Active deliveries" panel. */
function DeliveryRow({ icon, status, place, eta, tone }: { icon: 'pickup' | 'route' | 'done'; status: string; place: string; eta: string; tone?: 'done' }) {
  return (
    <li className="il-row" data-tone={tone}>
      <span className="il-row__icon" data-icon={icon}>
        {icon === 'done' ? <Check /> : <span />}
      </span>
      <span className="il-row__body">
        <span className="il-row__status">{status}</span>
        <span className="il-row__place">{place}</span>
      </span>
      <span className="il-row__eta">{eta}</span>
    </li>
  )
}

export function Labels({ compact }: { compact: boolean }) {
  const s = useStage(stageAt, keyOf)

  return (
    <>
      <RequestPill request={RESTAURANT} state={s.restaurant} />
      <RequestPill request={PHARMACY} state={s.pharmacy} />
      {!compact && (
        <>
          <RequestPill request={SUPERMARKET} state={s.supermarket} />
          <RequestPill request={NEW_REQUEST} state={s.bakery} fresh />
        </>
      )}

      {/* 02–03: the restaurant's request, the bid, and the win. */}
      <Anchor at={RESTAURANT.pin} height={PILL_HEIGHT}>
        <div className="il-card il-card--request" data-state={s.card === 'hidden' ? 'hidden' : s.card === 'accepted' ? 'chosen' : 'shown'}>
          <span className="il-card__icon">{ICONS.restaurant}</span>
          <span className="il-card__body">
            <span className="il-card__eyebrow">{s.card === 'accepted' ? 'Bid accepted' : 'New delivery request'}</span>
            <span className="il-card__meta">
              {RESTAURANT.name} · {RESTAURANT.distance}
            </span>
            <span className="il-card__title">{RESTAURANT.payout}</span>
            <span className="il-btn" data-done={s.card !== 'request' || undefined}>
              {s.card === 'request' ? (
                'Place bid'
              ) : (
                <>
                  <Check />
                  {s.card === 'bid' ? 'Bid placed' : 'Van A assigned'}
                </>
              )}
            </span>
          </span>
        </div>
      </Anchor>

      {/* 04–05: everything the provider is running, at a glance. */}
      <Anchor at={PANEL_ANCHOR} height={0}>
        <div className="il-card il-card--panel" data-state={s.panel ? 'shown' : 'hidden'}>
          <span className="il-panel__head">
            <span className="il-card__title">Active deliveries</span>
            <span className="il-card__meta">3 in progress</span>
          </span>
          <ul className="il-panel__rows">
            {s.restaurantPicked ? (
              <DeliveryRow icon="route" status="En route" place="Restaurant" eta="18 min" />
            ) : (
              <DeliveryRow icon="pickup" status="Pickup" place="Restaurant" eta="2 min" />
            )}
            {s.pharmacyPicked ? (
              <DeliveryRow icon="route" status="Picked up" place="Pharmacy" eta="9 min" />
            ) : (
              <DeliveryRow icon="route" status="En route" place="Pharmacy" eta="12 min" />
            )}
            {s.delivered ? (
              <DeliveryRow icon="done" status="Delivered" place="Electronics" eta="Done" tone="done" />
            ) : (
              <DeliveryRow icon="route" status="En route" place="Electronics" eta="1 min" />
            )}
          </ul>
        </div>
      </Anchor>

      <Anchor at={ELECTRONICS_DROP} height={0} placement="below">
        <div className="il-chip" data-state={s.delivered && s.panel ? 'shown' : 'hidden'}>
          <span className="il-chip__avatar">
            <Check />
          </span>
          Delivered
        </div>
      </Anchor>
    </>
  )
}
