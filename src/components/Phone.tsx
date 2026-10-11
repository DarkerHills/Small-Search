import type { CSSProperties, ReactNode } from 'react'
import { StarIcon } from './icons'

/** A phone outline, 306 × 576 as in the design, with a screen for the app UI. */
export function Phone({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div
      role="img"
      aria-label={label}
      className="flex h-144 w-76.5 shrink-0 rounded-[41.4px] border border-white/20 bg-device p-2.25"
    >
      <div className="relative flex grow flex-col justify-between rounded-[32.4px] bg-screen px-[16.2px] pt-9.25 pb-[16.2px]">
        <div className="absolute top-2.25 left-1/2 h-[5.4px] w-[75.6px] -translate-x-1/2 rounded-[2.7px] bg-device" />
        {children}
      </div>
    </div>
  )
}

const title = 'text-[21.6px]/5.5 font-semibold tracking-[-0.02em] text-white'
const card = 'rounded-[12.6px] bg-surface px-[14.4px] py-[12.6px]'
const fieldLabel = 'text-xs/[13px] tracking-[0.02em] text-faint'
const fieldValue = 'text-base/5.5 font-semibold tracking-[0.01em] text-white'
const button =
  'flex h-12.5 items-center justify-center rounded-[7.2px] bg-accent text-[15.3px]/5.5 font-semibold text-on-accent'

/** Screen rows fill in one after another once the phone has settled (the step's reveal). */
const row = (i: number, className = '') => ({
  className: `reveal ${className}`,
  style: { '--i': i + 2 } as CSSProperties,
})

/** Step 1: the vendor fills in a delivery request. */
export function NewDeliveryScreen() {
  const fields = [
    ['Pickup', 'Fresh Bakes, Yaba'],
    ['Deliver to', '12 Admiralty Way, Lekki'],
    ['Parcel', 'Small box · 2 kg'],
  ]
  return (
    <div className="flex flex-col gap-3.25">
      <p {...row(0, title)}>New delivery</p>
      {fields.map(([label, value], index) => (
        <div key={label} {...row(index + 1)}>
          <div className={`flex flex-col gap-[1.5px] ${card}`}>
            <span className={fieldLabel}>{label}</span>
            <span className={fieldValue}>{value}</span>
          </div>
        </div>
      ))}
      <div {...row(4)}>
        <div className={`mt-1.25 ${button}`}>Get quotes</div>
      </div>
    </div>
  )
}

const offers = [
  { name: 'Dan Logistics', rating: '4.3', price: 'N3,300', deliveries: 45, color: 'bg-accent' },
  { name: 'Levi Logistics', rating: '4.9', price: 'N4,100', deliveries: 488, color: 'bg-[#f08a2c]' },
  { name: 'Kelly Logistics', rating: '4.5', price: 'N3,900', deliveries: 458, color: 'bg-[#8ab4ff]' },
]

/** Step 2: logistics companies bid on the request. */
export function OffersScreen() {
  const label = 'text-base/5.5 tracking-[-0.02em] text-white/60'
  return (
    <div className="flex flex-col gap-4">
      <div {...row(0)}>
        <div className="flex flex-col gap-1">
          <span className={label}>Delivery budget</span>
          <span className="text-2xl/5.5 font-semibold tracking-[-0.02em] text-white">N3,500.00</span>
        </div>
      </div>
      <div {...row(1)}>
        <div className="flex flex-col gap-1">
          <span className={label}>Destination</span>
          <span className="text-base/5.5 font-medium tracking-[-0.02em] text-white">No3 Transamadi road</span>
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <span {...row(2, 'text-xs/4 tracking-[0.02em] text-white/60')}>Offers</span>
        {offers.map((offer, index) => (
          <div key={offer.name} {...row(index + 3)}>
            <div className="flex flex-col gap-2 rounded-lg bg-surface p-2">
              <div className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-1 text-sm/[13px] text-white">
                  <span
                    className={`grid size-6 shrink-0 place-items-center rounded-full font-display text-[9px] font-bold text-on-accent ${offer.color}`}
                  >
                    {initials(offer.name)}
                  </span>
                  {offer.name}
                </span>
                <span className="flex items-center gap-1 font-display text-base/4.5 font-medium tracking-[0.01em] text-white">
                  {offer.rating}
                  <StarIcon className="size-4 text-brand-deep" />
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 font-display tracking-[0.01em]">
                <span className="text-base/4.5 font-extrabold text-white">{offer.price}</span>
                <span className="text-xs/4.5 text-white/60">{offer.deliveries} Deliveries</span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

const stages = ['Matched', 'Picked up', 'On the way', 'Delivered']

/**
 * Step 3: the customer follows the delivery. The design leaves this screen
 * empty for now; it follows the accepted offer from step 2.
 */
export function TrackingScreen() {
  const current = 2
  return (
    <div className="flex flex-col gap-3.25">
      <div {...row(0)}>
        <div className="flex items-center justify-between">
          <p className={title}>Tracking</p>
          <span className="text-xs/4 tracking-[0.02em] text-faint">#SS-2481</span>
        </div>
      </div>
      <div {...row(1)}>
        <div className={`flex flex-col gap-3 ${card}`}>
          <span className="self-start rounded-full bg-accent px-2.5 text-xs/5.5 font-bold text-on-accent">
            On the way
          </span>
          <div className="flex items-baseline gap-2">
            <span className="text-[32px]/9 font-semibold tracking-[-0.03em] text-white">12 min</span>
            <span className="text-sm/5 text-soft">to drop-off</span>
          </div>
          <ol className="grid grid-cols-4 gap-1">
            {stages.map((stage, index) => (
              <li
                key={stage}
                className={`flex flex-col gap-1.5 text-[9.5px]/3.5 whitespace-nowrap ${index <= current ? 'text-white' : 'text-faint'}`}
              >
                <span
                  className={`h-1 rounded-full ${index < current ? 'bg-accent' : 'bg-white/20'}`}
                  style={
                    index === current
                      ? { background: 'linear-gradient(90deg, #40cea6 55%, rgb(255 255 255 / 0.2) 55%)' }
                      : undefined
                  }
                />
                {stage}
              </li>
            ))}
          </ol>
        </div>
      </div>
      <div {...row(2)}>
        <RouteMap />
      </div>
      <div {...row(3)}>
        <div className={`flex items-center gap-2.5 ${card}`}>
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent text-sm font-bold text-on-accent">
            TA
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="text-[15px]/5 font-semibold text-white">Tunde A. · Dan Logistics</span>
            <span className="text-xs/4 text-faint">Bajaj Boxer · PHC 412 KT</span>
          </span>
        </div>
      </div>
    </div>
  )
}

/** A small route sketch: pickup, the rider part-way along, and the drop-off. */
function RouteMap() {
  const route = 'M22 92 C 60 92, 64 40, 112 44 S 170 24, 214 30'
  return (
    <div className="rounded-[12.6px] bg-surface">
      <svg viewBox="0 0 236 116" className="block h-29 w-full" aria-hidden="true">
        <defs>
          <pattern id="route-dots" width="12" height="12" patternUnits="userSpaceOnUse">
            <circle cx="1" cy="1" r="1" fill="rgb(255 255 255 / 0.08)" />
          </pattern>
        </defs>
        <rect width="236" height="116" rx="12.6" fill="url(#route-dots)" />
        <path
          d={route}
          fill="none"
          stroke="rgb(255 255 255 / 0.18)"
          strokeWidth="3"
          strokeDasharray="2 6"
          strokeLinecap="round"
        />
        <path
          d={route}
          className="map-route"
          fill="none"
          stroke="#40cea6"
          strokeWidth="3"
          strokeLinecap="round"
          pathLength="100"
          strokeDasharray="58 100"
        />
        <circle cx="22" cy="92" r="6" fill="#ff8a3d" />
        <circle cx="214" cy="30" r="6" fill="#0e1110" stroke="#40cea6" strokeWidth="3" />
        <circle cx="128" cy="40" r="10" fill="rgb(64 206 166 / 0.25)" className="map-pulse" />
        <circle cx="128" cy="40" r="5" fill="#40cea6" stroke="#0e1110" strokeWidth="2" />
      </svg>
    </div>
  )
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
}
