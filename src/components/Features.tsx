import { useEffect, useRef, useState, type ComponentType, type CSSProperties, type ReactNode, type SVGProps } from 'react'
import { CourierDiscoveryAnimation } from './CourierDiscoveryAnimation'
import { ChartIcon, PinIcon, RouteIcon, SearchIcon } from './icons'
import { Illustration } from './Illustration'

type Feature = {
  label: string
  Icon: ComponentType<SVGProps<SVGSVGElement>>
  title: string
  description: string
  /** Main image, checked so an icon can stand in until it is added. */
  image: string
  art: ReactNode
  /** Animated visual, shown in place of the still one while the feature is current. */
  Animation?: ComponentType<{ active: boolean; fallback: ReactNode }>
  /** Brand colors (as "r g b") for the backdrop gradient and visual glow. */
  glow: [string, string, string?]
}

const GREEN = '69 204 167'
const DEEP_GREEN = '55 163 134'
const CYAN = '0 255 225'
const BLUE = '2 119 204'
const NAVY = '1 59 101'

const features: Feature[] = [
  {
    label: 'Couriers',
    Icon: SearchIcon,
    title: 'Find a delivery company in seconds.',
    description: 'Access multiple verified couriers and get your deliveries moving fast.',
    image: '/images/feature-courier.png',
    art: (
      <Illustration
        src="/images/feature-courier.png"
        className="size-full object-cover contrast-[1.24] saturate-200"
      />
    ),
    Animation: CourierDiscoveryAnimation,
    glow: [GREEN, NAVY],
  },
  {
    label: 'Tracking',
    Icon: PinIcon,
    title: 'Track Every Delivery in Real Time',
    description: 'Instant, accurate updates on orders for vendors, logistics and customers.',
    image: '/images/feature-parcel.png',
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
    glow: [CYAN, DEEP_GREEN],
  },
  {
    label: 'Routes',
    Icon: RouteIcon,
    title: 'Route optimization for quick deliveries',
    description: 'Instant, accurate updates on orders for vendors, logistics and customers.',
    image: '/images/feature-route.png',
    art: <Illustration src="/images/feature-route.png" className="size-full object-cover saturate-200" />,
    glow: [DEEP_GREEN, BLUE],
  },
  {
    label: 'Analytics',
    Icon: ChartIcon,
    title: 'Insightful Analytics for Better Decisions',
    description: 'We provide the data logistics companies need to improve and scale.',
    image: '/images/feature-analytics.png',
    art: <Illustration src="/images/feature-analytics.png" className="size-[68.33%] object-cover" />,
    glow: [BLUE, GREEN, NAVY],
  },
]

// Scroll distance given to each feature while the stage is pinned.
const STEP = '60svh'

const backdrop = ([a, b, c]: Feature['glow']) =>
  [
    `radial-gradient(55% 70% at 18% 25%, rgb(${a} / 0.5), transparent 70%)`,
    `radial-gradient(55% 70% at 85% 75%, rgb(${b} / 0.55), transparent 70%)`,
    c && `radial-gradient(45% 55% at 55% 105%, rgb(${c} / 0.6), transparent 70%)`,
  ]
    .filter(Boolean)
    .join(', ')

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

function useImageAvailable(src: string) {
  const [available, setAvailable] = useState(false)
  useEffect(() => {
    const img = new Image()
    img.onload = () => setAvailable(true)
    img.onerror = () => setAvailable(false)
    img.src = src
  }, [src])
  return available
}

/*
 * A scroll-driven tour of the features. The track is tall; the stage inside it
 * stays pinned to the viewport while the page scrolls through the track, and
 * the scroll position picks which feature is shown. The icon menu at the top
 * shows where you are and jumps to a feature.
 */
export function FeatureTour() {
  const track = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(0)

  useEffect(() => {
    let frame = 0
    const update = () => {
      frame = 0
      const el = track.current
      if (!el) return
      const box = el.getBoundingClientRect()
      const scrollable = box.height - window.innerHeight
      const progress = scrollable > 0 ? Math.min(1, Math.max(0, -box.top / scrollable)) : 0
      setActive(Math.min(features.length - 1, Math.floor(progress * features.length)))
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
    }
  }, [])

  // Scroll to the middle of a feature's stretch of the track.
  const goTo = (index: number) => {
    const el = track.current
    if (!el) return
    const top = el.getBoundingClientRect().top + window.scrollY
    const scrollable = el.offsetHeight - window.innerHeight
    window.scrollTo({
      top: top + scrollable * ((index + 0.5) / features.length),
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    })
  }

  return (
    <div
      ref={track}
      id="features"
      className="relative"
      style={{ height: `calc(100svh + ${features.length} * ${STEP})` }}
    >
      <div className="sticky top-0 isolate flex h-svh flex-col items-center justify-center gap-4 overflow-hidden px-4 sm:px-8">
        <div aria-hidden="true" className="tour-backdrop absolute inset-0 -z-10">
          {features.map((feature, index) => (
            <div
              key={feature.label}
              className="tour-fade absolute inset-0"
              style={{ background: backdrop(feature.glow), opacity: index === active ? 1 : 0 }}
            />
          ))}
        </div>

        <nav aria-label="Features" className="flex gap-2">
          {features.map(({ label, Icon }, index) => {
            const current = index === active
            return (
              <button
                key={label}
                type="button"
                title={label}
                aria-current={current ? 'step' : undefined}
                onClick={() => goTo(index)}
                className={`grid size-12 place-items-center rounded-lg outline-1 -outline-offset-1 transition-colors ${
                  current
                    ? 'bg-brand text-on-brand outline-transparent'
                    : 'bg-page/80 text-muted outline-fg/10 backdrop-blur-sm hover:bg-surface hover:text-fg'
                }`}
              >
                <Icon className="size-5" />
                <span className="sr-only">{label}</span>
              </button>
            )
          })}
        </nav>

        <div className="grid w-full max-w-264 gap-4 rounded-xl bg-page/80 p-4 outline-1 -outline-offset-1 outline-fg/10 backdrop-blur-md md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:gap-6 md:p-5">
          {/* Every feature stays in the page for screen readers; only the current one is shown. */}
          <div className="grid">
            {features.map((feature, index) => (
              <div
                key={feature.label}
                className={`tour-fade col-start-1 row-start-1 flex flex-col justify-center gap-3 p-2 sm:gap-4 sm:p-4 lg:px-8 lg:py-12 ${
                  index === active ? '' : 'tour-hidden'
                }`}
              >
                <p className="flex items-center gap-2 text-base/6 tracking-[0.01em] text-muted">
                  <feature.Icon className="size-5 shrink-0" />
                  {feature.label}
                </p>
                <h3 className="font-display text-2xl/8 font-bold tracking-[-0.02em] text-balance text-fg sm:text-3xl/10">
                  {feature.title}
                </h3>
                <p className="max-w-sm text-base/6 tracking-[0.01em] text-muted">{feature.description}</p>
              </div>
            ))}
          </div>

          <div className="relative grid min-h-48 overflow-hidden rounded-lg outline-1 -outline-offset-1 outline-fg/10 sm:min-h-64 md:min-h-96 lg:min-h-105">
            {features.map((feature, index) => (
              <FeatureVisual key={feature.label} feature={feature} shown={index === active} />
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

function FeatureVisual({ feature, shown }: { feature: Feature; shown: boolean }) {
  const available = useImageAvailable(feature.image)
  const still = available ? (
    <div className="grid size-40 place-items-center sm:size-60">{feature.art}</div>
  ) : (
    <div className="grid size-24 place-items-center rounded-full bg-fg/5 text-brand outline-1 -outline-offset-1 outline-fg/10 sm:size-32">
      <feature.Icon className="size-10 sm:size-12" />
    </div>
  )
  return (
    <div
      aria-hidden="true"
      className={`tour-fade feature-visual col-start-1 row-start-1 grid place-items-center ${shown ? '' : 'tour-hidden'}`}
      style={{ '--accent': feature.glow[0] } as CSSProperties}
    >
      {feature.Animation ? <feature.Animation active={shown} fallback={still} /> : still}
    </div>
  )
}
