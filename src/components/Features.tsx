import type { ReactNode } from 'react'
import { Illustration } from './Illustration'
import { Section } from './Section'

const features: { title: string; description: string; art: ReactNode }[] = [
  {
    title: 'Find a delivery company in seconds.',
    description: 'Access multiple verified couriers and get your deliveries moving fast.',
    art: (
      <Illustration
        src="/images/feature-courier.png"
        className="size-full object-cover contrast-[1.24] saturate-200"
      />
    ),
  },
  {
    title: 'Track Every Delivery in Real Time',
    description: 'Instant, accurate updates on orders for vendors, logistics and customers.',
    art: (
      <div className="relative size-full overflow-hidden">
        <Illustration
          src="/images/feature-parcel.png"
          className="absolute max-w-none"
          style={{ width: '146.92%', height: '88.16%', left: '-20.4%', top: '6.25%' }}
        />
        <Illustration
          src="/images/feature-pin.png"
          className="absolute top-[4.17%] left-[32.5%] size-1/3 object-cover"
        />
      </div>
    ),
  },
  {
    title: 'Route optimization for quick deliveries',
    description: 'Instant, accurate updates on orders for vendors, logistics and customers.',
    art: <Illustration src="/images/feature-route.png" className="size-full object-cover saturate-200" />,
  },
  {
    title: 'Insightful Analytics for Better Decisions',
    description: 'We provide the data logistics companies need to improve and scale.',
    art: <Illustration src="/images/feature-analytics.png" className="size-[68.33%] object-cover" />,
  },
]

export function Features() {
  return (
    <Section>
      <ul className="grid gap-4 md:grid-cols-2">
        {features.map((feature) => (
          <li
            key={feature.title}
            className="flex min-h-36 items-center justify-between gap-4 rounded-xl bg-surface px-4 py-3 outline-1 -outline-offset-1 outline-fg/10"
          >
            <div className="flex min-w-0 max-w-88 flex-col gap-2">
              <h3 className="font-display text-xl/6 font-bold tracking-[-0.02em] text-fg min-[1120px]:whitespace-nowrap">
                {feature.title}
              </h3>
              <p className="max-w-82.5 text-base/6 tracking-[0.01em] text-muted">{feature.description}</p>
            </div>
            <div className="grid size-20 shrink-0 place-items-center sm:size-30">{feature.art}</div>
          </li>
        ))}
      </ul>
    </Section>
  )
}
