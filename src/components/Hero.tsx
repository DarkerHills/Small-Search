import type { CSSProperties } from 'react'
import { testimonial } from '../content'
import { DeliveryNetworkHero } from '../delivery-hero'
import { NewspaperIcon, StarIcon } from './icons'
import { Illustration } from './Illustration'

const button =
  'hero-button group flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-lg/6 font-bold tracking-[0.01em] whitespace-nowrap text-on-brand'

const delay = (seconds: number) => ({ '--d': `${seconds}s` }) as CSSProperties

export function Hero() {
  return (
    <section className="relative overflow-hidden bg-page">
      <div className="relative mx-auto flex max-w-7xl flex-col lg:min-h-[757px] lg:flex-row lg:items-center">
        {/*
          WebGL delivery story (see src/delivery-hero). A band under the copy on
          phones; from lg up it fills the right of the hero out to the viewport
          edge. The scene re-frames itself for whatever shape this box is and
          fades into the page colour at its edges.
        */}
        <div className="relative h-[440px] sm:h-[500px] lg:absolute lg:inset-y-0 lg:left-[34rem] lg:right-[calc(50%-50vw)] lg:h-auto">
          <DeliveryNetworkHero fit="fill" />
        </div>

        <div className="relative order-first flex flex-col gap-12 px-4 pt-12 sm:px-8 lg:order-none lg:gap-32 lg:py-12">
          <div className="flex max-w-135.5 flex-col gap-4">
            <div className="flex flex-col gap-2">
              <h1 style={delay(0.05)} className="hero-in max-w-124.25 font-display text-4xl/11 font-bold tracking-[-0.02em] text-fg sm:text-5xl/14.5">
                Real-time tracking for all your parcels
              </h1>
              <p style={delay(0.15)} className="hero-in text-base/6 font-medium tracking-[0.01em] text-muted">
                Track every parcel in real time and unlock delivery analytics that boost speed,
                coordination, and transparency.
              </p>
            </div>
            <div style={delay(0.25)} className="hero-in flex">
              <a href="#early-access" className={`${button} bg-brand [--glow:rgb(69_204_167/0.55)] hover:bg-[#5dd6b5]`}>
                <NewspaperIcon className="hero-button-icon size-6 shrink-0" />
                Get early access
              </a>
            </div>
          </div>

          <figure style={delay(0.4)} className="hero-in flex max-w-85.75 flex-col gap-2">
            <figcaption className="flex items-center gap-1">
              <span className="relative grid size-6 shrink-0 place-items-center overflow-hidden rounded-full bg-surface font-display text-[10px] font-bold text-fg">
                {initials(testimonial.name)}
                <Illustration
                  src="/images/testimonial-avatar.jpg"
                  className="absolute inset-0 size-full object-cover"
                />
              </span>
              <span className="font-display text-base/5 font-medium tracking-[-0.02em] text-fg">
                {testimonial.name}
              </span>
            </figcaption>
            <blockquote className="text-xs/5 tracking-[-0.02em] text-muted">{testimonial.quote}</blockquote>
            <div
              className="flex gap-1 text-star"
              role="img"
              aria-label={`Rated ${testimonial.rating} out of 5`}
            >
              {Array.from({ length: testimonial.rating }, (_, i) => (
                <StarIcon key={i} className="size-4 shrink-0" />
              ))}
            </div>
          </figure>
        </div>
      </div>
    </section>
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
