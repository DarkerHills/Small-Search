import { lazy } from 'react'
import { Illustration } from '../kit/Illustration'
import './operations.css'
import { STATIC_TIME } from './timeline'

const Canvas = lazy(() => import('./Canvas'))

/**
 * "More delivery opportunities. Better control of your operations.": requests
 * appear around a provider's hub, the provider bids on one and wins it, and
 * the deliveries it is running are tracked in one panel.
 */
export function OperationsIllustration({ className }: { className?: string }) {
  return (
    <Illustration
      Canvas={Canvas}
      stillTime={STATIC_TIME}
      devKey="opsTime"
      poster="/images/operations-poster.jpg"
      className={className}
      label="Illustration with sample prices: delivery requests from a restaurant, a pharmacy and a supermarket appear around a logistics company's hub. The company bids N2,800 on the restaurant job, wins it and sends a van, while a panel tracks three active deliveries and a courier completes a drop."
    />
  )
}
