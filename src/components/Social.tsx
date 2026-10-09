import { links } from '../content'
import { WhatsAppIcon, XIcon } from './icons'

export function SocialLinks({ className = '' }: { className?: string }) {
  return (
    <div className={`flex items-center gap-4 ${className}`}>
      <a
        href={links.whatsapp}
        aria-label="Small Search on WhatsApp"
        className="rounded-sm transition-opacity hover:opacity-80"
      >
        <WhatsAppIcon className="size-5" />
      </a>
      <a
        href={links.x}
        aria-label="Small Search on X"
        className="rounded-sm text-fg transition-opacity hover:opacity-80"
      >
        <XIcon className="size-5" />
      </a>
    </div>
  )
}
