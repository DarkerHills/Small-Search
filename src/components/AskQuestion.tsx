import { useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent } from 'react'
import { askQuestion, AskNotConfiguredError } from '../ask'
import { links } from '../content'
import { LogoMark } from './icons'
import { Section } from './Section'
import { useReveal } from './useReveal'

type Exchange = {
  id: number
  question: string
  status: 'loading' | 'done' | 'error' | 'unavailable'
  answer?: string
}

const MAX_LENGTH = 500

export function AskQuestion() {
  const ref = useRef<HTMLDivElement>(null)
  const reveal = useReveal(ref)
  const [question, setQuestion] = useState('')
  const [exchanges, setExchanges] = useState<Exchange[]>([])
  const busy = exchanges.some((exchange) => exchange.status === 'loading')

  const ask = async (id: number, text: string) => {
    const settle = (patch: Partial<Exchange>) =>
      setExchanges((all) => all.map((exchange) => (exchange.id === id ? { ...exchange, ...patch } : exchange)))
    try {
      settle({ status: 'done', answer: await askQuestion(text) })
    } catch (error) {
      settle({ status: error instanceof AskNotConfiguredError ? 'unavailable' : 'error' })
    }
  }

  const submit = (event?: FormEvent) => {
    event?.preventDefault()
    const text = question.trim()
    if (!text || busy) return
    const id = Date.now()
    setExchanges((all) => [...all, { id, question: text, status: 'loading' }])
    setQuestion('')
    void ask(id, text)
  }

  const retry = (exchange: Exchange) => {
    setExchanges((all) => all.map((e) => (e.id === exchange.id ? { ...e, status: 'loading' } : e)))
    void ask(exchange.id, exchange.question)
  }

  // Enter sends; Shift+Enter starts a new line.
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      submit()
    }
  }

  return (
    <Section id="ask" spacing="pb-16 lg:pb-26">
      <div ref={ref} data-reveal={reveal} className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h2 className="reveal font-display text-3xl/10 font-bold tracking-[-0.02em] text-fg sm:text-4xl/11">
            Still have a question?
          </h2>
          <p className="reveal text-base/6 tracking-[0.01em] text-muted" style={{ '--i': 1 } as CSSProperties}>
            Ask anything about Small Search and get an answer here.
          </p>
        </div>

        {exchanges.length > 0 && (
          <ol aria-live="polite" className="flex flex-col gap-4">
            {exchanges.map((exchange) => (
              <li key={exchange.id} className="flex flex-col gap-3 rounded-xl bg-sunken p-4 sm:p-6">
                <p className="self-end rounded-lg bg-surface px-3 py-2 text-base/6 tracking-[0.01em] text-fg">
                  <span className="sr-only">You asked: </span>
                  {exchange.question}
                </p>
                <div className="flex items-start gap-3">
                  <LogoMark className="mt-0.5 h-6 w-[23px] shrink-0" />
                  <Answer exchange={exchange} onRetry={() => retry(exchange)} />
                </div>
              </li>
            ))}
          </ol>
        )}

        <form
          onSubmit={submit}
          className="reveal flex flex-col gap-3 rounded-xl bg-sunken p-4 outline-1 -outline-offset-1 outline-fg/10 focus-within:outline-brand/60 sm:p-5"
          style={{ '--i': 2 } as CSSProperties}
        >
          <label htmlFor="ask-question" className="sr-only">
            Your question
          </label>
          <textarea
            id="ask-question"
            rows={3}
            maxLength={MAX_LENGTH}
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder="For example: which areas do your couriers deliver to?"
            className="w-full resize-none bg-transparent text-base/6 tracking-[0.01em] text-fg placeholder:text-fg/40 focus:outline-none"
          />
          <div className="flex items-center justify-between gap-4">
            <p className="text-xs/5 tracking-[0.01em] text-fg/40">
              <span className="hidden sm:inline">Enter to send, Shift+Enter for a new line · </span>
              {question.length}/{MAX_LENGTH}
            </p>
            <button
              type="submit"
              disabled={!question.trim() || busy}
              className="hero-button rounded-lg bg-brand px-4 py-2 text-base/6 font-bold tracking-[0.01em] text-on-brand [--glow:rgb(69_204_167/0.55)] hover:bg-[#5dd6b5] disabled:pointer-events-none disabled:opacity-40"
            >
              Ask
            </button>
          </div>
        </form>
      </div>
    </Section>
  )
}

function Answer({ exchange, onRetry }: { exchange: Exchange; onRetry: () => void }) {
  const text = 'text-base/6 tracking-[0.01em]'
  switch (exchange.status) {
    case 'loading':
      return <p className={`${text} animate-pulse text-muted motion-reduce:animate-none`}>Finding an answer…</p>
    case 'done':
      return <p className={`${text} whitespace-pre-line text-fg`}>{exchange.answer}</p>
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
