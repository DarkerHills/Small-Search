/**
 * Colour tokens for the delivery network scene.
 *
 * Every colour the WebGL scene uses lives here so that both themes stay in
 * lock-step. Hex values are sRGB; three.js converts them to linear space when
 * they are wrapped in `THREE.Color`, and the shaders convert back on output,
 * so the canvas background matches the CSS background exactly.
 */
export type DeliveryTheme = 'dark' | 'light'

export interface ScenePalette {
  /** Canvas + container background. */
  background: string
  /** Dotted grid. */
  dot: string
  dotAlpha: number
  /** Road surface, curb hairline and lane dashes. */
  road: string
  roadEdge: string
  roadEdgeAlpha: number
  lane: string
  laneAlpha: number
  /** Building fills: lit / shadowed faces. Kept close to the background. */
  buildingLit: string
  buildingShadow: string
  /** Hairline building edges (the "linear" illustration layer). */
  buildingLine: string
  buildingLineAlpha: number
  /** Brand teal and a brighter variant used for lines that must read at small sizes. */
  teal: string
  tealBright: string
  /** Route core and halo. */
  route: string
  routeGlow: string
  routeGlowAlpha: number
  /** Vendor pickup marker. */
  vendor: string
  vendorRing: string
  /** Idle rider candidates shown while searching. */
  candidate: string
  /** Ground shadow under the motorcycle. */
  shadow: string
  shadowOpacity: number
  /** Whether glows should add light (dark mode) or alpha-blend (light mode). */
  additiveGlow: boolean
  /** Scene lighting. */
  ambientIntensity: number
  keyIntensity: number
  rimIntensity: number
  envIntensity: number
}

export const PALETTES: Record<DeliveryTheme, ScenePalette> = {
  dark: {
    background: '#0A0C0D',
    dot: '#FFFFFF',
    dotAlpha: 0.075,
    road: '#101415',
    roadEdge: '#FFFFFF',
    roadEdgeAlpha: 0.075,
    lane: '#FFFFFF',
    laneAlpha: 0.05,
    buildingLit: '#121718',
    buildingShadow: '#0B0E0F',
    buildingLine: '#C9DDD8',
    buildingLineAlpha: 0.26,
    teal: '#0C9F83',
    tealBright: '#22D3AE',
    route: '#2BE0B9',
    routeGlow: '#0C9F83',
    routeGlowAlpha: 0.55,
    vendor: '#F3F5F4',
    vendorRing: '#F3F5F4',
    candidate: '#6B7A78',
    shadow: '#000000',
    shadowOpacity: 0.95,
    additiveGlow: true,
    ambientIntensity: 0.35,
    keyIntensity: 2.2,
    rimIntensity: 2.6,
    envIntensity: 0.9,
  },
  light: {
    background: '#F5F3EF',
    dot: '#1B2A4A',
    dotAlpha: 0.14,
    road: '#EAE4D9',
    roadEdge: '#1B2A4A',
    roadEdgeAlpha: 0.09,
    lane: '#FFFFFF',
    laneAlpha: 0.7,
    buildingLit: '#FBFAF7',
    buildingShadow: '#E7E2D9',
    buildingLine: '#1B2A4A',
    buildingLineAlpha: 0.2,
    teal: '#0C9F83',
    tealBright: '#0C9F83',
    route: '#14213D',
    routeGlow: '#14213D',
    routeGlowAlpha: 0.12,
    vendor: '#14213D',
    vendorRing: '#14213D',
    candidate: '#9AA1AC',
    shadow: '#2E2A24',
    shadowOpacity: 0.42,
    additiveGlow: false,
    ambientIntensity: 0.9,
    keyIntensity: 2.4,
    rimIntensity: 1.2,
    envIntensity: 1.0,
  },
}
