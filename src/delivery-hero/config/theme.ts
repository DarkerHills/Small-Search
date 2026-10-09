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
  /** Matches the Small Search site: #171717 page, #45CCA7 brand, neutral grey hairlines. */
  dark: {
    background: '#171717',
    dot: '#F5F5F5',
    dotAlpha: 0.07,
    road: '#1D1D1D',
    roadEdge: '#F5F5F5',
    roadEdgeAlpha: 0.07,
    lane: '#F5F5F5',
    laneAlpha: 0.1,
    buildingLit: '#1F1F1F',
    buildingShadow: '#121212',
    buildingLine: '#F5F5F5',
    buildingLineAlpha: 0.17,
    teal: '#37A386',
    tealBright: '#45CCA7',
    route: '#45CCA7',
    routeGlow: '#00FFE1',
    routeGlowAlpha: 0.3,
    vendor: '#F5F5F5',
    vendorRing: '#F5F5F5',
    candidate: '#5C5C5C',
    shadow: '#000000',
    shadowOpacity: 0.9,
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
