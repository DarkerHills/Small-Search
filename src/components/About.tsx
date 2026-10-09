import { Section } from './Section'

export function About() {
  return (
    <Section id="about">
      <div className="flex flex-col gap-2">
        <h2 className="font-display text-3xl/10 font-bold tracking-[-0.02em] text-fg sm:text-4xl/11">
          Small Search helps you move smarter.
        </h2>
        <p className="text-base/6 tracking-[0.01em] text-muted">
          Vendors get quick access to trusted logistics partners. Logistics companies get real-time
          tracking and clear analytics to grow their business. Customers get simple, transparent
          updates on their deliveries. One platform built to make every step of the delivery process
          easier for you.
        </p>
      </div>
    </Section>
  )
}
