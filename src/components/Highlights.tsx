import { useRef, type CSSProperties, type ReactNode } from 'react'
import { MarketplaceIllustration } from '../illustrations/marketplace'
import { OperationsIllustration } from '../illustrations/operations'
import { TrackingIllustration } from '../illustrations/tracking'
import { Illustration } from './Illustration'
import { useReveal } from './useReveal'
import { Words } from './Words'

// Each block has a picture under its copy: an animated illustration, or an
// image slot that shows as an empty panel until the file is added to
// public/images (see the README).
const highlights: HighlightProps[] = [
  {
    title: 'Your delivery. Your budget. More choice.',
    body: "Finding a delivery company shouldn't mean accepting the first price you see. Tell logistics companies what you need and what you're willing to pay. Compare their offers and choose the one that works for your business.",
    visual: <MarketplaceIllustration />,
    // This block's copy runs the full width of the picture in the design.
    wide: true,
  },
  {
    title: 'More delivery opportunities. Better control of your operations.',
    body: 'Connect with businesses looking for delivery services, bid on jobs that fit your operations, and manage accepted deliveries in one place.',
    visual: <OperationsIllustration />,
  },
  {
    title: 'Know where your delivery stands.',
    body: 'From pickup to drop-off, keep delivery progress visible. Give businesses and recipients a clearer view of their shipments while helping logistics companies stay on top of their deliveries.',
    visual: <TrackingIllustration />,
  },
]

export function Highlights() {
  return (
    <div>
      {highlights.map((highlight) => (
        <Highlight key={highlight.title} {...highlight} />
      ))}
    </div>
  )
}

type HighlightProps = { title: string; body: string; image?: string; visual?: ReactNode; wide?: boolean }

function Highlight({ title, body, image, visual, wide = false }: HighlightProps) {
  const ref = useRef<HTMLElement>(null)
  const reveal = useReveal(ref)
  return (
    <section ref={ref} data-reveal={reveal} className="px-4 py-20 sm:px-8 lg:px-39 lg:py-32">
      <div className="mx-auto flex max-w-242 flex-col items-center gap-8">
        <div className={`flex flex-col items-center gap-2 text-center ${wide ? '' : 'max-w-235.5'}`}>
          <h2 className="font-display text-3xl/10 font-semibold tracking-[-0.02em] text-balance text-white sm:text-[40px]/[51px]">
            <Words>{title}</Words>
          </h2>
          <p className="reveal text-base/6.5 text-soft sm:text-[16.2px]/6.5" style={{ '--i': 1 } as CSSProperties}>
            {body}
          </p>
        </div>
        {/* The illustration gets a taller frame on phones so its cards stay readable. */}
        <div
          className={`reveal relative w-full overflow-hidden ${visual ? 'aspect-[4/3] sm:aspect-[968/453]' : 'aspect-[968/453] bg-white/5'}`}
          style={{ '--i': 2 } as CSSProperties}
        >
          {visual ?? (image && <Illustration src={image} className="size-full object-cover" />)}
        </div>
      </div>
    </section>
  )
}
