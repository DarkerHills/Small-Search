import type { ReactNode } from 'react'

export function Section({
  id,
  className = '',
  children,
}: {
  id?: string
  className?: string
  children: ReactNode
}) {
  return (
    <section id={id} className={`scroll-mt-6 px-4 py-16 sm:px-8 lg:py-26 ${className}`}>
      <div className="mx-auto max-w-264">{children}</div>
    </section>
  )
}
