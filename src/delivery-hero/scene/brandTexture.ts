import * as THREE from 'three'

/*
 * Small Search branding for the delivery box, drawn to canvases from the logo
 * paths in src/components/icons.tsx (LogoMark) so no image asset is needed.
 * On the dark box the lens is drawn light instead of navy so it stays visible.
 */

const LOGO_WIDTH = 37.47
const LOGO_HEIGHT = 39
const LENS =
  'M22.335 0C30.692 0 37.466 6.774 37.466 15.131C37.466 23.488 30.692 30.263 22.335 30.263C18.845 30.263 15.632 29.08 13.072 27.096C13.017 27.194 12.95 27.288 12.87 27.375L2.627 38.511C2.061 39.126 1.103 39.166 0.488 38.601C-0.127 38.035 -0.166 37.078 0.399 36.463L10.644 25.326C10.732 25.23 10.831 25.149 10.935 25.081C8.612 22.421 7.204 18.94 7.204 15.131C7.204 6.774 13.978 0 22.335 0ZM22.335 2.724C15.483 2.724 9.928 8.278 9.928 15.131C9.928 21.983 15.482 27.539 22.335 27.539C29.187 27.539 34.742 21.983 34.742 15.131C34.742 8.278 29.187 2.724 22.335 2.724Z'
const PARCEL_OFFSET = [16.027, 11.101] as const
const PARCEL =
  'M3.316 1.048L6.524 0.128C6.814 0.044 7.123 0.05 7.409 0.143L12.573 1.822C13.196 2.024 13.618 2.605 13.618 3.261L13.618 6.8C13.618 7.477 13.169 8.071 12.518 8.256L8.495 9.397C8.038 9.526 7.548 9.434 7.169 9.148C6.791 8.862 6.569 8.416 6.569 7.941L6.569 5.211C6.569 4.553 6.144 3.971 5.518 3.77L3.284 3.053C2.845 2.912 2.55 2.501 2.557 2.039C2.564 1.578 2.872 1.175 3.316 1.048Z'
const PARCEL_EDGES = 'M0 1.999L0 6.687C0 7.34 0.419 7.92 1.04 8.124L6.569 9.943M6.569 4.107L13.618 2.162'

const BRAND = '#45CCA7'
const LIGHT = '#F5F5F5'
const DISPLAY_FONT = '"Manrope Variable", Manrope, "Inter Variable", Inter, ui-sans-serif, system-ui, sans-serif'

/** Draws the logo mark with its top-left at (x, y), `size` px tall. */
function drawMark(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  const scale = size / LOGO_HEIGHT
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(scale, scale)
  ctx.fillStyle = LIGHT
  ctx.fill(new Path2D(LENS))
  ctx.translate(...PARCEL_OFFSET)
  ctx.fillStyle = BRAND
  ctx.fill(new Path2D(PARCEL))
  ctx.strokeStyle = BRAND
  ctx.lineWidth = 0.9
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.stroke(new Path2D(PARCEL_EDGES))
  ctx.restore()
}

function drawBadge(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.clearRect(0, 0, w, h)
  const mark = h * 0.66
  const pad = (h - mark) / 2
  drawMark(ctx, pad, pad, mark)
  ctx.fillStyle = LIGHT
  ctx.textBaseline = 'middle'
  ctx.font = `700 ${Math.round(h * 0.4)}px ${DISPLAY_FONT}`
  ctx.fillText('Small Search', pad + (mark * LOGO_WIDTH) / LOGO_HEIGHT + h * 0.16, h / 2 + h * 0.02)
}

function canvasTexture(canvas: HTMLCanvasElement, anisotropy: number) {
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = anisotropy
  return texture
}

/** Mark + wordmark for the sides of the box. Redrawn once web fonts are ready. */
export function createBrandTexture(anisotropy = 8) {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 256
  const ctx = canvas.getContext('2d')!
  drawBadge(ctx, canvas.width, canvas.height)
  const texture = canvasTexture(canvas, anisotropy)

  if (typeof document !== 'undefined' && document.fonts) {
    document.fonts.load(`700 32px "Manrope Variable"`).finally(() => {
      drawBadge(ctx, canvas.width, canvas.height)
      texture.needsUpdate = true
    })
  }
  return texture
}

/** The mark alone, for the lid and the rear of the box. */
export function createMarkTexture(anisotropy = 8) {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 256
  const ctx = canvas.getContext('2d')!
  const size = 220
  drawMark(ctx, (256 - (size * LOGO_WIDTH) / LOGO_HEIGHT) / 2, (256 - size) / 2, size)
  return canvasTexture(canvas, anisotropy)
}
