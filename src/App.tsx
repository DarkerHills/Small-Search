import { useEffect, useState } from 'react'
import { DeliveryNetworkHero, type DeliveryTheme } from './delivery-hero'

/**
 * Demo landing page for the hero animation.
 *
 * Query parameters (handy for reviews and stills):
 *   ?theme=light   start in the light theme
 *   ?t=7.5         freeze the story at a cycle time in seconds
 *   ?bare          render only the animation, full width
 */
function useQuery() {
  const params = new URLSearchParams(window.location.search)
  const t = params.get('t')
  return {
    theme: (params.get('theme') === 'light' ? 'light' : 'dark') as DeliveryTheme,
    freezeAt: t !== null && !Number.isNaN(Number(t)) ? Number(t) : undefined,
    bare: params.has('bare'),
  }
}

function Logo() {
  return (
    <span className="logo">
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="8" fill="#0C9F83" />
        <circle cx="14.4" cy="14.4" r="7" fill="none" stroke="#fff" strokeWidth="2.7" />
        <path d="M19.4 19.4l4.9 4.9" stroke="#fff" strokeWidth="2.7" strokeLinecap="round" />
        <circle cx="14.4" cy="14.4" r="2.1" fill="#fff" />
      </svg>
      SmallSearch
    </span>
  )
}

export function App() {
  const query = useQuery()
  const [theme, setTheme] = useState<DeliveryTheme>(query.theme)

  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  if (query.bare) {
    return <DeliveryNetworkHero theme={theme} freezeAt={query.freezeAt} />
  }

  return (
    <div className="page">
      <header className="nav">
        <Logo />
        <nav className="nav__links" aria-label="Primary">
          <a href="#vendors">Vendors</a>
          <a href="#riders">Riders</a>
          <a href="#tracking">Tracking</a>
          <a href="#pricing">Pricing</a>
        </nav>
        <div className="nav__actions">
          <button
            type="button"
            className="theme-toggle"
            onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
          >
            {theme === 'dark' ? 'Light' : 'Dark'}
          </button>
          <a className="button button--primary" href="#start">
            Get started
          </a>
        </div>
      </header>

      <main>
        <section className="hero">
          <a className="hero__eyebrow" href="#dispatch">
            <span className="hero__eyebrow-tag">New</span>
            Instant rider dispatch across Abuja
            <span aria-hidden="true">→</span>
          </a>
          <h1 className="hero__title">
            From order to rider
            <br />
            in seconds.
          </h1>
          <p className="hero__lede">
            SmallSearch matches every vendor order with the nearest available rider, then tracks the delivery live —
            from pickup to doorstep.
          </p>
          <div className="hero__actions">
            <a className="button button--primary button--lg" href="#start">
              Start delivering
            </a>
            <a className="button button--ghost button--lg" href="#demo">
              Book a demo
            </a>
          </div>

          <div className="hero__visual">
            <DeliveryNetworkHero theme={theme} freezeAt={query.freezeAt} />
          </div>
        </section>
      </main>
    </div>
  )
}
