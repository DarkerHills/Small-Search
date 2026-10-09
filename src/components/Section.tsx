import type { ReactNode } from 'react'

export function Section({
  id,
  className = '',
  spacing = 'py-16 lg:py-26',
  children,
}: {
  id?: string
  className?: string
  /** Vertical padding classes. */
  spacing?: string
  children: ReactNode
}) {
  return (
    <section id={id} className={`scroll-mt-6 px-4 sm:px-8 ${spacing} ${className}`}>
      <div className="mx-auto max-w-264">{children}</div>
    </section>
  )
}
