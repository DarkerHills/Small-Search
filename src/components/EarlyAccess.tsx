import { links } from '../content'

// The glow is three blurred ellipses sitting just above the bottom edge,
// as in the design: two green ones and a grey "horizon" on top.
const glows = [
  { bottomOffset: 48, height: 285, blur: 405.68, color: 'rgb(69 204 167 / 60%)' },
  { bottomOffset: 58, height: 286, blur: 64.91, color: 'rgb(69 204 167 / 60%)' },
  { bottomOffset: 42, height: 286, blur: 16.23, color: '#5C5C5C' },
]

export function EarlyAccess() {
  return (
    <section id="early-access" className="scroll-mt-6 px-4 py-16 sm:px-8 lg:py-26">
      <div className="relative mx-auto flex min-h-90 max-w-264 items-center justify-center overflow-hidden px-4 pt-12 pb-24 sm:px-8 sm:pb-20 lg:py-12">
        {glows.map((glow) => (
          <div
            key={glow.blur}
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 w-[811px] -translate-x-1/2 rounded-[50%]"
            style={{
              top: `calc(100% - ${glow.bottomOffset}px)`,
              height: glow.height,
              background: glow.color,
              filter: `blur(${glow.blur}px)`,
            }}
          />
        ))}
        <div className="relative flex flex-col items-center gap-4 text-center">
          <div className="flex flex-col gap-2">
            <h2 className="font-display text-3xl/10 font-medium tracking-[-0.02em] text-fg sm:text-4xl/11">
              Get early access
            </h2>
            <p className="text-base/6 tracking-[0.01em] text-muted">
              Join the SmallSearch waitlist today and get early access to seamless vendor–logistics
              matching, real-time tracking, and transparent analytics designed to simplify your entire
              delivery workflow.
            </p>
          </div>
          <a
            href={links.waitlist}
            className="rounded-lg bg-fg px-4 py-3 text-base/6 font-bold tracking-[0.01em] text-stone shadow-[0_0_8px_2px_#F5F5F5CC] transition-colors hover:bg-white"
          >
            Join waitlist
          </a>
        </div>
      </div>
    </section>
  )
}
