import { useRef, type CSSProperties, type ReactNode } from 'react'
import { NewDeliveryScreen, OffersScreen, Phone, TrackingScreen } from './Phone'
import { useReveal } from './useReveal'
import { Words } from './Words'

const GREEN = '69 204 167'
const BLUE = '2 119 204'
const NAVY = '1 59 101'

const glow = (a: string, b: string, c?: string) =>
  [
    `radial-gradient(55% 70% at 18% 25%, rgb(${a} / 0.5), transparent 70%)`,
    `radial-gradient(55% 70% at 85% 75%, rgb(${b} / 0.55), transparent 70%)`,
    c && `radial-gradient(45% 55% at 55% 105%, rgb(${c} / 0.6), transparent 70%)`,
  ]
    .filter(Boolean)
    .join(', ')

const steps: { title: string; description: string; screen: ReactNode; label: string; backdrop: string }[] = [
  {
    title: 'Create a delivery request',
    description: 'Enter your pickup location, destination, parcel details, and proposed budget.',
    screen: <NewDeliveryScreen />,
    label: 'The Small Search app: a new delivery request from Fresh Bakes, Yaba to 12 Admiralty Way, Lekki.',
    backdrop: glow(GREEN, NAVY),
  },
  {
    title: 'Receive competing offers',
    description: 'Logistics companies review your request and submit bids or counteroffers.',
    screen: <OffersScreen />,
    label: 'The Small Search app: three logistics companies offering between N3,300 and N4,100 against a N3,500 budget.',
    backdrop: glow(BLUE, GREEN, NAVY),
  },
  {
    title: 'Track the delivery',
    description: 'Follow your shipment from pickup to drop-off while the logistics company coordinates the delivery.',
    screen: <TrackingScreen />,
    label: 'The Small Search app: a delivery on its way, 12 minutes from drop-off.',
    backdrop: glow(GREEN, NAVY),
  },
]

export function HowItWorks() {
  const ref = useRef<HTMLHeadingElement>(null)
  const reveal = useReveal(ref)
  return (
    <section id="how-it-works" aria-labelledby="how-it-works-title" className="scroll-mt-6">
      <div className="px-4 py-16 sm:px-8 lg:px-39">
        <h2
          id="how-it-works-title"
          ref={ref}
          data-reveal={reveal}
          className="text-center font-display text-3xl/10 font-semibold tracking-[-0.02em] text-balance text-white sm:text-[40px]/[51px]"
        >
          <Words>We have simplified your delivery process</Words>
        </h2>
      </div>
      <ol>
        {steps.map((step, index) => (
          <Step key={step.title} index={index} {...step} />
        ))}
      </ol>
    </section>
  )
}

function Step({ index, title, description, screen, label, backdrop }: (typeof steps)[number] & { index: number }) {
  const ref = useRef<HTMLLIElement>(null)
  const reveal = useReveal(ref)
  return (
    <li
      ref={ref}
      data-reveal={reveal}
      className="relative isolate flex items-center justify-center overflow-hidden px-4 py-20 sm:px-8 md:h-200 md:py-0"
    >
      {/* The glow drifts inside a fixed, edge-faded frame, so the steps still run into each other. */}
      <div aria-hidden="true" className="step-backdrop absolute inset-0 -z-10 overflow-hidden">
        <div className="step-drift absolute -inset-[8%]" style={{ background: backdrop, animationDelay: `${index * -6}s` }} />
      </div>
      {/* Steps alternate: the middle one has its phone on the left and its text on the right. */}
      <div
        className={`flex w-full max-w-242 flex-col items-center gap-10 md:justify-center md:gap-8 ${index % 2 ? 'md:flex-row-reverse' : 'md:flex-row'}`}
      >
        <div className="flex w-full max-w-76.5 flex-col gap-2 md:w-84 md:max-w-none md:p-4">
          <h3 className="font-display text-2xl/6.5 font-bold tracking-[-0.02em] text-white">
            <span className="sr-only">Step {index + 1}: </span>
            <Words>{title}</Words>
          </h3>
          <p className="reveal text-base/6 tracking-[0.01em] text-faint" style={{ '--i': 1 } as CSSProperties}>
            {description}
          </p>
        </div>
        {/* The phone settles in, its screen fills row by row, then it floats on its own beat. */}
        <div className="reveal reveal-media" style={{ '--i': 1 } as CSSProperties}>
          <div className="phone-float" style={{ animationDelay: `${index * -2.7}s` }}>
            <Phone label={label}>{screen}</Phone>
          </div>
        </div>
      </div>
    </li>
  )
}
