import { useEffect, useId, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { askQuestion, AskNotConfiguredError } from '../ask'
import { faqs, links } from '../content'
import { ArrowRightIcon, ChevronDownIcon } from './icons'
import { Section } from './Section'
import { useReveal } from './useReveal'

type Exchange = {
  id: number
  question: string
  status: 'loading' | 'done' | 'error' | 'unavailable'
  answer?: string
}

const row = 'px-4 py-4 font-display text-lg/6 font-medium tracking-[-0.02em] text-fg sm:px-6 sm:text-xl/6'

export function Faqs() {
  const ref = useRef<HTMLDivElement>(null)
  const reveal = useReveal(ref)
  const [asked, setAsked] = useState<Exchange[]>([])
  const busy = asked.some((exchange) => exchange.status === 'loading')

  const fetchAnswer = async (id: number, question: string) => {
    const settle = (patch: Partial<Exchange>) =>
      setAsked((all) => all.map((exchange) => (exchange.id === id ? { ...exchange, ...patch } : exchange)))
    try {
      settle({ status: 'done', answer: await askQuestion(question) })
    } catch (error) {
      settle({ status: error instanceof AskNotConfiguredError ? 'unavailable' : 'error' })
    }
  }

  const ask = (question: string) => {
    const id = Date.now()
    setAsked((all) => [...all, { id, question, status: 'loading' }])
    void fetchAnswer(id, question)
  }

  const retry = (exchange: Exchange) => {
    setAsked((all) => all.map((e) => (e.id === exchange.id ? { ...e, status: 'loading' } : e)))
    void fetchAnswer(exchange.id, exchange.question)
  }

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
          {/* Questions visitors ask here join the list with their answer. */}
          {asked.map((exchange) => (
            <li key={exchange.id} className="rounded-lg bg-sunken">
              <h3 className={`${row} pb-2`}>
                <span className="sr-only">Your question: </span>
                {exchange.question}
              </h3>
              <div aria-live="polite" className="px-4 pb-4 sm:px-6">
                <Answer exchange={exchange} onRetry={() => retry(exchange)} />
              </div>
            </li>
          ))}
        </ul>
        <div className="reveal" style={{ '--i': 2 } as CSSProperties}>
          <QuestionField onAsk={ask} busy={busy} />
        </div>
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
          className={`flex w-full items-center justify-between gap-4 rounded-lg text-left ${row}`}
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

// The prompt types itself out, pauses, deletes and moves to the next one.
const PROMPTS = ['Do you have a question?', 'Type it here']

function useTypewriter(phrases: string[], running: boolean) {
  const [text, setText] = useState(phrases[0])

  useEffect(() => {
    if (!running) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setText(phrases[0])
      return
    }
    let phrase = 0
    let length = 0
    let deleting = false
    let timer = 0
    const tick = () => {
      const full = phrases[phrase]
      length += deleting ? -1 : 1
      setText(full.slice(0, length))
      if (!deleting && length === full.length) {
        deleting = true
        timer = window.setTimeout(tick, 1800)
      } else if (deleting && length === 0) {
        deleting = false
        phrase = (phrase + 1) % phrases.length
        timer = window.setTimeout(tick, 350)
      } else {
        timer = window.setTimeout(tick, deleting ? 28 : 55)
      }
    }
    setText('')
    timer = window.setTimeout(tick, 400)
    return () => window.clearTimeout(timer)
  }, [phrases, running])

  return text
}

function QuestionField({ onAsk, busy }: { onAsk: (question: string) => void; busy: boolean }) {
  const [value, setValue] = useState('')
  const [focused, setFocused] = useState(false)
  const showPrompt = !focused && !value
  const prompt = useTypewriter(PROMPTS, showPrompt)
  const canSend = value.trim().length > 0 && !busy

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!canSend) return
    onAsk(value.trim())
    setValue('')
  }

  return (
    <form onSubmit={submit} className="relative">
      <label htmlFor="faq-question" className="sr-only">
        Ask your own question
      </label>
      <input
        id="faq-question"
        type="text"
        enterKeyHint="send"
        autoComplete="off"
        maxLength={300}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder={focused ? 'Type it here' : ''}
        className={`w-full rounded-lg bg-surface pr-16 outline-1 -outline-offset-1 outline-white/10 placeholder:text-fg/40 focus:outline-brand ${row}`}
      />
      {showPrompt && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-y-0 left-0 flex items-center ${row}`}
        >
          {prompt}
          <span className="typing-caret">|</span>
        </span>
      )}
      {value.trim() && (
        <button
          type="submit"
          disabled={!canSend}
          aria-label="Ask"
          className="absolute top-1/2 right-3 grid size-9 -translate-y-1/2 place-items-center rounded-md bg-brand text-on-brand transition-colors hover:bg-[#5dd6b5] disabled:opacity-40 sm:right-4"
        >
          <ArrowRightIcon className="size-5" />
        </button>
      )}
    </form>
  )
}

function Answer({ exchange, onRetry }: { exchange: Exchange; onRetry: () => void }) {
  const text = 'text-base/6 tracking-[0.01em]'
  switch (exchange.status) {
    case 'loading':
      return <p className={`${text} animate-pulse text-muted motion-reduce:animate-none`}>Finding an answer…</p>
    case 'done':
      return <p className={`${text} whitespace-pre-line text-muted`}>{exchange.answer}</p>
    case 'unavailable':
      return (
        <p className={`${text} text-muted`}>
          Answers aren't switched on yet. Email us at{' '}
          <a href={`mailto:${links.email}`} className="text-fg underline underline-offset-2 hover:text-brand">
            {links.email}
          </a>{' '}
          and we'll get back to you.
        </p>
      )
    case 'error':
      return (
        <p className={`${text} text-muted`}>
          We couldn't get an answer just now.{' '}
          <button type="button" onClick={onRetry} className="text-fg underline underline-offset-2 hover:text-brand">
            Try again
          </button>
        </p>
      )
  }
}
