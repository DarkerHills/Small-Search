import { lazy } from 'react'
import { Illustration } from '../kit/Illustration'
import { STATIC_TIME } from './timeline'
import './tracking.css'

const Canvas = lazy(() => import('./Canvas'))

/**
 * "Track your delivery at every point": one parcel's trip from a shop to a
 * customer's door across the river, with a single tracking card that follows
 * the van from pickup to delivery.
 */
export function TrackingIllustration({ className }: { className?: string }) {
  return (
    <Illustration
      Canvas={Canvas}
      stillTime={STATIC_TIME}
      devKey="trackTime"
      poster="/images/tracking-poster.jpg"
      className={className}
      label="Illustration with sample tracking details: a parcel is picked up from a corner shop and a delivery van carries it across the river along a glowing route. A tracking card above the van moves from Pickup confirmed to Picked up, In transit and Near destination, counting down the minutes, until the parcel is delivered to the customer's front door."
    />
  )
}
