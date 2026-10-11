import { IllustrationCanvas, type StoryCanvasProps } from '../kit/canvas'
import { TrackingScene } from './Scene'

/** Loaded lazily by TrackingIllustration. */
export default function TrackingCanvas({ staticTime, parallax, active, overlay, onReady }: StoryCanvasProps) {
  return (
    <IllustrationCanvas staticTime={staticTime} active={active} onReady={onReady}>
      <TrackingScene staticTime={staticTime} parallax={parallax} overlay={overlay} />
    </IllustrationCanvas>
  )
}
