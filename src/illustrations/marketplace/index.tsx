import { lazy } from 'react'
import { Illustration } from '../kit/Illustration'
import { STATIC_TIME } from './timeline'

const Canvas = lazy(() => import('./Canvas'))

/**
 * "Your delivery. Your budget. More choice.": one delivery request, competing
 * offers, one choice, told on a small isometric map.
 */
export function MarketplaceIllustration({ className }: { className?: string }) {
  return (
    <Illustration
      Canvas={Canvas}
      stillTime={STATIC_TIME}
      devKey="marketTime"
      poster="/images/marketplace-poster.jpg"
      className={className}
      label="Illustration with sample prices: a parcel waits with a budget of N3,500. Three logistics companies arrive and offer N3,300, N3,900 and N4,100. The N3,300 offer, within budget, is chosen, and its van picks up the parcel and drives it to the drop-off."
    />
  )
}
