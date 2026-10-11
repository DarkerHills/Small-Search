import { Fragment, type CSSProperties } from 'react'

/**
 * A heading's text split into words that arrive one after another (`.word` in
 * index.css). Screen readers get the sentence whole.
 */
export function Words({ children }: { children: string }) {
  const words = children.split(' ')
  return (
    <>
      <span aria-hidden="true">
        {words.map((word, index) => (
          <Fragment key={index}>
            {index > 0 && ' '}
            <span className="word" style={{ '--w': index } as CSSProperties}>
              {word}
            </span>
          </Fragment>
        ))}
      </span>
      <span className="sr-only">{children}</span>
    </>
  )
}
