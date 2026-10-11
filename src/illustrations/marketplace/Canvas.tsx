import { IllustrationCanvas, type StoryCanvasProps } from '../kit/canvas'
import { MarketScene } from './Scene'

/** Loaded lazily by MarketplaceIllustration. */
export default function MarketplaceCanvas({ staticTime, parallax, active, overlay, onReady }: StoryCanvasProps) {
  return (
    <IllustrationCanvas staticTime={staticTime} active={active} onReady={onReady}>
      <MarketScene staticTime={staticTime} parallax={parallax} overlay={overlay} />
    </IllustrationCanvas>
  )
}
