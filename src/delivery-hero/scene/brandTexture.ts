import * as THREE from 'three'

const TEAL = '#0C9F83'
const FONT_STACK = '"Inter Variable", Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'

/** SmallSearch mark: a search lens whose centre is a location dot. */
function drawMark(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  const r = size * 0.22
  ctx.save()
  ctx.fillStyle = TEAL
  ctx.beginPath()
  ctx.roundRect(x, y, size, size, size * 0.26)
  ctx.fill()

  const cx = x + size * 0.45
  const cy = y + size * 0.45
  ctx.strokeStyle = '#FFFFFF'
  ctx.lineWidth = size * 0.085
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(cx + r * 0.72, cy + r * 0.72)
  ctx.lineTo(x + size * 0.76, y + size * 0.76)
  ctx.stroke()
  ctx.fillStyle = '#FFFFFF'
  ctx.beginPath()
  ctx.arc(cx, cy, size * 0.065, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function drawBadge(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.clearRect(0, 0, w, h)
  const mark = h * 0.62
  const pad = (h - mark) / 2
  drawMark(ctx, pad, pad, mark)
  ctx.fillStyle = '#F4F6F6'
  ctx.textBaseline = 'middle'
  ctx.font = `600 ${Math.round(h * 0.4)}px ${FONT_STACK}`
  ctx.fillText('SmallSearch', pad + mark + h * 0.2, h / 2 + h * 0.01)
}

/**
 * Wordmark decal for the delivery box. Drawn to a canvas so no image asset
 * is needed; redrawn once web fonts are ready so the wordmark uses Inter.
 */
export function createBrandTexture(anisotropy = 8) {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 256
  const ctx = canvas.getContext('2d')!
  drawBadge(ctx, canvas.width, canvas.height)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = anisotropy

  if (typeof document !== 'undefined' && document.fonts) {
    document.fonts.ready.then(() => {
      drawBadge(ctx, canvas.width, canvas.height)
      texture.needsUpdate = true
    })
  }
  return texture
}

/** Square version of the mark for the box lid and rear. */
export function createMarkTexture(anisotropy = 8) {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 256
  const ctx = canvas.getContext('2d')!
  drawMark(ctx, 8, 8, 240)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = anisotropy
  return texture
}
