import { useId, useRef, useState, type CSSProperties } from 'react'
import { faqs } from '../content'
import { ChevronDownIcon } from './icons'
import { Section } from './Section'
import { useReveal } from './useReveal'

export function Faqs() {
  const ref = useRef<HTMLDivElement>(null)
  const reveal = useReveal(ref)
  return (
    <Section id="faqs">
      <div ref={ref} data-reveal={reveal} className="flex flex-col gap-4">
        <h2 className="reveal font-display text-3xl/10 font-bold tracking-[-0.02em] text-fg sm:text-4xl/11">
          FAQs
        </h2>
        <ul className="reveal flex flex-col gap-4" style={{ '--i': 1 } as CSSProperties}>
          {faqs.map((faq) => (
            <FaqItem key={faq.question} {...faq} />
          ))}
        </ul>
      </div>
    </Section>
  )
}

function FaqItem({ question, answer }: { question: string; answer: string }) {
  const [open, setOpen] = useState(false)
  const id = useId()

  return (
    <li className="rounded-lg bg-sunken">
      <h3>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen(!open)}
          className="flex w-full items-center justify-between gap-4 rounded-lg px-4 py-4 text-left font-display text-lg/6 font-medium tracking-[-0.02em] text-fg sm:px-6 sm:text-xl/6"
        >
          {question}
          <ChevronDownIcon
            className={`size-8 shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
          />
        </button>
      </h3>
      <div
        id={id}
        role="region"
        inert={!open}
        className={`grid transition-[grid-template-rows] duration-200 ${open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}
      >
        <div className="overflow-hidden">
          <p className="px-4 pb-4 text-base/6 tracking-[0.01em] text-muted sm:px-6">{answer}</p>
        </div>
      </div>
    </li>
  )
}
