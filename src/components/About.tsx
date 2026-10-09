import { useRef, type CSSProperties } from 'react'
import { FeatureTour } from './Features'
import { Section } from './Section'
import { SmallSearchNetworkAnimation } from './SmallSearchNetworkAnimation'
import { useReveal } from './useReveal'

export function About() {
  const ref = useRef<HTMLDivElement>(null)
  const reveal = useReveal(ref)
  return (
    <>
      {/* The hero already ends in open space, so this section starts close to it. */}
      <Section id="about" spacing="pt-12 pb-8 lg:pb-12">
        <div ref={ref} data-reveal={reveal} className="flex flex-col gap-10 lg:gap-12">
          <div className="flex flex-col gap-2">
            <h2 className="reveal font-display text-3xl/10 font-bold tracking-[-0.02em] text-fg sm:text-4xl/11">
              Small Search helps you move smarter.
            </h2>
            <p className="reveal text-base/6 tracking-[0.01em] text-muted" style={{ '--i': 1 } as CSSProperties}>
              Vendors get quick access to trusted logistics partners. Logistics companies get real-time
              tracking and clear analytics to grow their business. Customers get simple, transparent
              updates on their deliveries. One platform built to make every step of the delivery
              process easier for you.
            </p>
          </div>
          <SmallSearchNetworkAnimation
            className="reveal aspect-[4/3] rounded-xl outline-1 -outline-offset-1 outline-fg/10 sm:aspect-video lg:aspect-[21/9]"
            style={{ '--i': 2 } as CSSProperties}
          />
        </div>
      </Section>
      {/* Full width, so its gradient backdrop can run edge to edge. */}
      <FeatureTour />
    </>
  )
}
