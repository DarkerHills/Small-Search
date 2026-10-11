import { links } from '../content'
import { WhatsAppIcon, XIcon } from './icons'

export function SocialLinks({ className = '' }: { className?: string }) {
  return (
    <div className={`flex items-center gap-4 ${className}`}>
      <a
        href={links.whatsapp}
        aria-label="Small Search on WhatsApp"
        className="-m-2 rounded-sm p-2 transition-[opacity,translate] duration-200 hover:-translate-y-0.5 hover:opacity-80"
      >
        <WhatsAppIcon className="size-5" />
      </a>
      <a
        href={links.x}
        aria-label="Small Search on X"
        className="-m-2 rounded-sm p-2 text-fg transition-[opacity,translate] duration-200 hover:-translate-y-0.5 hover:opacity-80"
      >
        <XIcon className="size-5" />
      </a>
    </div>
  )
}
