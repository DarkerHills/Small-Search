import { links } from '../content'
import { SocialLinks } from './Social'

const heading = 'font-display text-sm/4.5 font-bold tracking-[-0.02em] text-white'
const link = 'text-sm/4.5 tracking-[0.01em] text-white transition-colors hover:text-brand'

export function Footer() {
  return (
    <footer className="px-4 pt-6 pb-6 sm:px-8">
      <div className="mx-auto flex max-w-264 flex-col gap-16">
        <div className="flex flex-col gap-10 md:flex-row md:items-center md:justify-between">
          <nav aria-label="Footer" className="grid grid-cols-2 gap-x-16 gap-y-8 sm:flex sm:items-start">
            <div className="flex flex-col items-start gap-2">
              <h2 className={heading}>Legal</h2>
              <a href={links.terms} className={link}>
                Terms & conditions
              </a>
              <a href={links.privacy} className={link}>
                Privacy policy
              </a>
            </div>
            <div className="flex flex-col items-start gap-2">
              <h2 className={heading}>Quick links</h2>
              <a href="#about" className={link}>
                What is Small search?
              </a>
              <a href="#faqs" className={link}>
                FAQs
              </a>
            </div>
            <div className="col-span-2 flex flex-col items-start gap-2 sm:col-span-1">
              <h2 className="font-display text-sm/4.5 font-semibold text-fg">Contact us</h2>
              <a href={`mailto:${links.email}`} className={link}>
                {links.email}
              </a>
            </div>
          </nav>
          <div className="flex flex-col items-start gap-2 md:items-end">
            <h2 className="font-display text-sm/4.5 font-semibold text-fg">Join the community</h2>
            <SocialLinks />
          </div>
        </div>
        <p className="flex items-center gap-px text-sm/4.5 tracking-[0.01em] text-white">
          <span
            aria-hidden="true"
            className="grid size-4.5 place-items-center rounded-full font-display text-[10px]/3 font-extrabold outline-1 -outline-offset-1 outline-white"
          >
            C
          </span>
          <span className="sr-only">©</span>
          Small search, ENT
        </p>
      </div>
    </footer>
  )
}
