import { useState, type CSSProperties } from 'react'

// Shows an image from /public, or nothing at all if the file is not there yet.
export function Illustration({
  src,
  className = '',
  style,
}: {
  src: string
  className?: string
  style?: CSSProperties
}) {
  const [missing, setMissing] = useState(false)
  if (missing) return null
  return (
    <img
      src={src}
      alt=""
      loading="lazy"
      decoding="async"
      className={className}
      style={style}
      onError={() => setMissing(true)}
    />
  )
}
