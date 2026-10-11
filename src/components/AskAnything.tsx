import { useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { askQuestion, AskNotConfiguredError } from '../ask'
import { links } from '../content'
import { AskOrb } from './AskOrb'
import { ArrowRightIcon } from './icons'
import { useReveal } from './useReveal'
import { Words } from './Words'

type Exchange = {
  id: number
  question: string
  status: 'loading' | 'done' | 'error' | 'unavailable'
  answer?: string
}

// Visitors' questions go to the endpoint in src/ask.ts; each one is shown
// with its answer above the box.
export function AskAnything() {
  const ref = useRef<HTMLDivElement>(null)
  const reveal = useReveal(ref)
  const input = useRef<HTMLInputElement>(null)
  const [value, setValue] = useState('')
  // The orb above the heading grows while the question box has focus.
  const [focused, setFocused] = useState(false)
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

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const question = value.trim()
    if (!question) {
      input.current?.focus()
      return
    }
    if (busy) return
    const id = Date.now()
    setAsked((all) => [...all, { id, question, status: 'loading' }])
    setValue('')
    void fetchAnswer(id, question)
  }

  const retry = (exchange: Exchange) => {
    setAsked((all) => all.map((e) => (e.id === exchange.id ? { ...e, status: 'loading' } : e)))
    void fetchAnswer(exchange.id, exchange.question)
  }

  return (
    <section id="ask" aria-labelledby="ask-title" className="scroll-mt-6 px-4 py-24 sm:px-8 lg:px-39 lg:py-34.75">
      <div ref={ref} data-reveal={reveal} className="mx-auto flex max-w-152 flex-col items-center gap-16 p-4">
        <div className="flex max-w-74 flex-col items-center gap-4 text-center">
          <span aria-hidden="true" className="reveal relative size-12">
            <AskOrb active={focused} />
          </span>
          {/* Positioned so the heading paints over the orb's glow. */}
          <div className="relative flex flex-col gap-2">
            <h2
              id="ask-title"
              className="font-display text-2xl/6 font-semibold tracking-[-0.03em] text-white"
              style={{ '--i': 1 } as CSSProperties}
            >
              <Words>Ask anything</Words>
            </h2>
            <p className="reveal text-base/6 text-soft" style={{ '--i': 2 } as CSSProperties}>
              A smart assistant that can answer your questions about SmallSearch.
            </p>
          </div>
        </div>

        <div className="reveal flex w-full flex-col gap-4" style={{ '--i': 3 } as CSSProperties}>
          {asked.length > 0 && (
            <ul aria-live="polite" className="flex flex-col gap-4">
              {asked.map((exchange) => (
                <li key={exchange.id} className="flex flex-col gap-2">
                  <p className="chat-in max-w-[85%] self-end rounded-2xl bg-white/8 px-4 py-2.5 text-[15px]/5.5 text-white">
                    <span className="sr-only">You asked: </span>
                    {exchange.question}
                  </p>
                  {/* Keyed by status so each new state of the answer slides in. */}
                  <div key={exchange.status} className="chat-in" style={{ '--d': '0.12s' } as CSSProperties}>
                    <Answer exchange={exchange} onRetry={() => retry(exchange)} />
                  </div>
                </li>
              ))}
            </ul>
          )}

          <form onSubmit={submit} className="flex flex-col gap-1">
            <div className="flex h-14.5 items-center justify-between gap-3 rounded-full border border-white/16 bg-black/30 pr-2 pl-4 transition-[border-color,box-shadow] duration-300 focus-within:border-signal/60 focus-within:shadow-[0_0_0_4px_rgb(94_255_170/0.07),0_0_36px_-10px_rgb(94_255_170/0.5)]">
              <label htmlFor="ask-question" className="sr-only">
                Ask a question about SmallSearch
              </label>
              <input
                ref={input}
                id="ask-question"
                type="text"
                enterKeyHint="send"
                autoComplete="off"
                maxLength={300}
                value={value}
                onChange={(event) => setValue(event.target.value)}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                placeholder="Type your question..."
                className="min-w-0 grow self-stretch bg-transparent text-[15.3px]/5.5 text-white outline-none placeholder:text-white/45"
              />
              <button
                type="submit"
                aria-label="Ask"
                disabled={busy}
                className="group grid size-10.75 shrink-0 place-items-center rounded-full bg-signal text-on-signal transition-[background-color,scale,box-shadow] duration-200 hover:bg-[#8affc4] hover:shadow-[0_0_20px_rgb(94_255_170/0.45)] active:scale-95 disabled:opacity-50"
              >
                <ArrowRightIcon className="size-4.5 transition-transform duration-300 [stroke-width:2.4] group-hover:translate-x-0.5" />
              </button>
            </div>
            <p className="text-center text-xs/[17px] text-white/40">
              Please don’t share personal or payment details. AI may make mistakes
            </p>
          </form>
        </div>
      </div>
    </section>
  )
}

function Answer({ exchange, onRetry }: { exchange: Exchange; onRetry: () => void }) {
  const text = 'text-[15px]/6 text-soft'
  switch (exchange.status) {
    case 'loading':
      return <p className={`${text} animate-pulse motion-reduce:animate-none`}>Finding an answer…</p>
    case 'done':
      return <p className={`${text} whitespace-pre-line`}>{exchange.answer}</p>
    case 'unavailable':
      return (
        <p className={text}>
          Answers aren't switched on yet. Email us at{' '}
          <a href={`mailto:${links.email}`} className="text-white underline underline-offset-2 hover:text-brand">
            {links.email}
          </a>{' '}
          and we'll get back to you.
        </p>
      )
    case 'error':
      return (
        <p className={text}>
          We couldn't get an answer just now.{' '}
          <button type="button" onClick={onRetry} className="text-white underline underline-offset-2 hover:text-brand">
            Try again
          </button>
        </p>
      )
  }
}
