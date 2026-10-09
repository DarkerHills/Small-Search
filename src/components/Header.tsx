import { LogoMark } from './icons'
import { SocialLinks } from './Social'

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
        <div className="flex items-center gap-4">
          <span className="hidden text-lg/6 font-semibold tracking-[0.01em] text-fg sm:inline">
            Join the community
          </span>
          <SocialLinks />
        </div>
      </div>
    </header>
  )
}
