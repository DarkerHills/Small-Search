import { FeatureGrid } from './Features'
import { Section } from './Section'

export function About() {
  return (
    // The hero already ends in open space, so this section starts close to it,
    // and the feature cards sit right under the intro they belong to.
    <Section id="about" spacing="pt-12 pb-16 lg:pb-26">
      <div className="flex flex-col gap-10 lg:gap-12">
        <div className="flex flex-col gap-2">
          <h2 className="font-display text-3xl/10 font-bold tracking-[-0.02em] text-fg sm:text-4xl/11">
            Small Search helps you move smarter.
          </h2>
          <p className="text-base/6 tracking-[0.01em] text-muted">
            Vendors get quick access to trusted logistics partners. Logistics companies get real-time
            tracking and clear analytics to grow their business. Customers get simple, transparent
            updates on their deliveries. One platform built to make every step of the delivery
            process easier for you.
          </p>
        </div>
        <FeatureGrid />
      </div>
    </Section>
  )
}
