import { links } from '../content'
import { LogoMark } from './icons'

export function Header() {
  return (
    <header className="bg-ink">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4.5 sm:px-8">
        <a href="/" className="flex items-center gap-[6.05px] rounded-sm" aria-label="Small Search home">
          <LogoMark className="h-9.75 w-[37.47px] shrink-0" />
          <span className="font-display text-[18.16px]/[18.16px] font-semibold tracking-[-0.02em] text-white">
            Small
            <br />
            Search
          </span>
        </a>
        {/* 38px tall so the header keeps its 75px height from the design. */}
        <a
          href={links.waitlist}
          className="hero-button rounded-lg bg-brand px-4 py-1.75 text-base/6 font-bold tracking-[0.01em] whitespace-nowrap text-on-brand [--glow:rgb(69_204_167/0.55)] hover:bg-[#5dd6b5]"
        >
          Join the waitlist
        </a>
      </div>
    </header>
  )
}
