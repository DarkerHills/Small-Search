import type { CSSProperties } from 'react'
import { MotorcycleIcon, UserCircleIcon } from './icons'

// Positions are in pixels inside the 1005.66 x 1099.65 map, taken from the
// Paper export. Sizing and responsive placement are handled by `.hero-map`;
// the load sequence and live effects are the `.map-*` / `.route-*` classes.

const BLOCK_PATH =
  'M440 318c0 17.673-14.327 32-32 32H269c-17.673 0-32-14.327-32-32V175c0-9.389-7.611-17-17-17s-17 7.611-17 17v143c0 17.673-14.327 32-32 32H32c-17.673 0-32-14.327-32-32V32C0 14.327 14.327 0 32 0h376c17.673 0 32 14.327 32 32z'

// Starts at the rider and ends at the customer ("Route 1").
const ROUTE_PATH =
  'M177.5 0 308.225 256.024C309.212 257.957 308.477 260.325 306.568 261.36L90.101 378.653C89.153 379.166 88.039 379.275 87.011 378.956C85.982 378.637 85.125 377.917 84.634 376.958L0 211.604'

const delay = (seconds: number) => ({ '--d': `${seconds}s` }) as CSSProperties

const blockStyle = (left: number, top: number): CSSProperties => ({
  position: 'absolute',
  left,
  top,
  width: 440,
  height: 350,
  rotate: '-26.86deg',
  transformOrigin: '0 0',
  overflow: 'visible',
})

function Road({ style, width, height }: { style: CSSProperties; width: number; height: number }) {
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      className="absolute overflow-visible"
      style={style}
    >
      <path
        d={`M0 ${height}L${width} 0`}
        fill="none"
        stroke="rgb(245 245 245 / 10%)"
        strokeWidth="4"
        strokeLinecap="round"
        strokeDasharray="12 12"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}

function MapDot({ fill, id, appear, ping }: { fill: string; id: string; appear: number; ping?: number }) {
  return (
    <svg viewBox="0 0 16 16" className="map-pop size-4 shrink-0 overflow-visible" style={delay(appear)}>
      <defs>
        <filter id={id} x="-50%" y="-50%" width="200%" height="200%" colorInterpolationFilters="sRGB">
          <feDropShadow dx="0" dy="0" stdDeviation="1" floodColor="#fff" />
        </filter>
      </defs>
      {ping !== undefined && <circle className="map-ping" cx="8" cy="8" r="8" fill="#F5F5F5" style={delay(ping)} />}
      <circle cx="8" cy="8" r="6" fill={fill} stroke="#5C5C5C" />
      <circle cx="8" cy="8" r="8" fill="none" stroke="#F5F5F5" strokeWidth="2" filter={`url(#${id})`} />
    </svg>
  )
}

const pill =
  'flex items-center justify-center gap-1.25 overflow-clip rounded-[20px] bg-fg/10 px-3 py-2 outline outline-1 -outline-offset-1 outline-fg/20 font-medium text-base/6 tracking-[-0.02em] text-fg'

export function HeroMap() {
  return (
    <div className="hero-map" aria-hidden="true">
      <div className="map-fade absolute inset-0">
        <svg viewBox="0 0 440 350" style={blockStyle(0, 415.4)}>
          <path d={BLOCK_PATH} fill="#141414" />
        </svg>
        <svg viewBox="0 0 440 350" style={blockStyle(455, 170.78)}>
          <path d={BLOCK_PATH} fill="#1C1C1C" />
        </svg>
        <div className="rounded-4xl bg-surface" style={blockStyle(200, 787.4)} />

        <Road width={523} height={280} style={{ left: 175, top: 475.62 }} />
        <Road
          width={543.87}
          height={268.06}
          style={{ left: 445.03, top: 755.54, rotate: '-91.48deg', transformOrigin: '0 0' }}
        />
      </div>

      <div className="absolute" style={{ left: 275, top: 245.62, width: 318.5, height: 408 }}>
        <svg
          viewBox="0 0 310 380.6"
          width="310"
          height="380.6"
          className="absolute overflow-visible"
          style={{ left: 8.5, top: 27.4 }}
        >
          <path
            className="route-draw"
            d={ROUTE_PATH}
            pathLength={1}
            fill="none"
            stroke="#37A386"
            strokeWidth="4"
            strokeLinecap="round"
          />
          {/* A pulse of light that keeps travelling from the rider to the customer. */}
          <path
            className="route-flow"
            d={ROUTE_PATH}
            pathLength={1}
            fill="none"
            stroke="rgb(0 255 225 / 0.25)"
            strokeWidth="12"
            strokeLinecap="round"
          />
          <path
            className="route-flow"
            d={ROUTE_PATH}
            pathLength={1}
            fill="none"
            stroke="#B8FFEF"
            strokeWidth="4"
            strokeLinecap="round"
          />
        </svg>

        <div className="absolute flex items-center gap-1" style={{ left: 0, top: 217.38, height: 40 }}>
          <MapDot id="hero-map-route-dot" fill="#37A386" appear={1.55} ping={4.55} />
          <div className={`${pill} map-pop origin-left`} style={delay(1.7)}>
            <UserCircleIcon className="size-6 shrink-0 text-fg" />
            Route 1
          </div>
        </div>

        <div className="absolute flex items-center gap-1" style={{ left: 177, top: 0.38, height: 48 }}>
          <MapDot id="hero-map-rider-dot" fill="#012F51" appear={0.35} ping={2} />
          <div
            className="map-pop relative h-12 w-25 shrink-0 origin-left overflow-clip rounded-3xl border border-fg/40 drop-shadow-[0_0_4px_#fff]"
            style={delay(0.5)}
          >
            <div className={`${pill} absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2`}>
              <MotorcycleIcon className="size-6 shrink-0 text-fg" />
              Rider
            </div>
          </div>
        </div>
      </div>

      <div
        className="map-fade absolute whitespace-nowrap font-medium text-sm/6 tracking-[-0.02em] text-fg"
        style={{ left: 445, top: 623.72, rotate: '-28.98deg', transformOrigin: '0 0', ...delay(1.3) }}
      >
        11km, 35 mins away
      </div>
    </div>
  )
}
