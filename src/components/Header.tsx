import { links } from '../content'
import { LogoMark } from './icons'

export function Header() {
  return (
    <header className="bg-ink">
      {/* 75px tall, as in the design; the button is centred in it. */}
      <div className="header-in flex h-18.75 items-center justify-between gap-4 px-4 sm:px-8 lg:px-16">
        <a href="/" className="flex items-center gap-[6.05px] rounded-sm" aria-label="Small Search home">
          <LogoMark className="h-9.75 w-[37.47px] shrink-0" />
          {/* On the narrowest phones the mark stands alone, so the partner button fits. */}
          <span className="font-display text-[18.16px]/[18.16px] font-semibold tracking-[-0.02em] text-white max-[359px]:hidden">
            Small
            <br />
            Search
          </span>
        </a>
        <a
          href={links.partner}
          className="hero-button rounded-lg bg-fg px-3 py-2 text-sm/6 font-bold tracking-[0.01em] whitespace-nowrap text-on-brand [--glow:rgb(245_245_245/0.3)] hover:bg-white sm:px-4 sm:py-3 sm:text-base/6"
        >
          Become a logistics partner
        </a>
      </div>
    </header>
  )
}
