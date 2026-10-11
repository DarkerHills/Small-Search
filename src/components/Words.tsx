import { Fragment, type CSSProperties } from 'react'

/**
 * A heading's text split into words that arrive one after another (`.word` in
 * index.css). Screen readers get the sentence whole. Words listed in `accent`
 * (as written, punctuation included) are set in the brand colour.
 */
export function Words({ children, accent = [] }: { children: string; accent?: string[] }) {
  const words = children.split(' ')
  return (
    <>
      <span aria-hidden="true">
        {words.map((word, index) => (
          <Fragment key={index}>
            {index > 0 && ' '}
            <span className={accent.includes(word) ? 'word text-brand' : 'word'} style={{ '--w': index } as CSSProperties}>
              {word}
            </span>
          </Fragment>
        ))}
      </span>
      <span className="sr-only">{children}</span>
    </>
  )
}
