import { IllustrationCanvas, type StoryCanvasProps } from '../kit/canvas'
import { OperationsScene } from './Scene'

/** Loaded lazily by OperationsIllustration. */
export default function OperationsCanvas({ staticTime, parallax, active, overlay, onReady }: StoryCanvasProps) {
  return (
    <IllustrationCanvas staticTime={staticTime} active={active} onReady={onReady}>
      <OperationsScene staticTime={staticTime} parallax={parallax} overlay={overlay} />
    </IllustrationCanvas>
  )
}
