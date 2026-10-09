import { createContext, useContext, type RefObject } from 'react'

export interface TimelineState {
  /** Seconds since the scene started (frozen in static mode). */
  total: number
  /** Seconds into the current loop, intro included. */
  loop: number
  /** Seconds into the current story cycle; negative during the intro. */
  cycle: number
}

export const TimelineContext = createContext<RefObject<TimelineState> | null>(null)

/** Mutable clock shared by every animated object; read it inside `useFrame`. */
export function useTimeline() {
  const ref = useContext(TimelineContext)
  if (!ref) throw new Error('useTimeline must be used inside <DeliveryScene>')
  return ref
}
