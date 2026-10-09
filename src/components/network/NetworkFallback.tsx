import { nodes, palette, ROAD_Y, routes } from './data'

/*
 * A still picture of the connected network for browsers without WebGL 2 (or
 * if the scene fails). Drawn from the same data as the 3D scene with a simple
 * oblique projection, so it tells the same story, and without three.js.
 */

const W = 1200
const H = 520
type Point = readonly [number, number]
const project = (x: number, y: number, z: number): Point => [W / 2 + x * 64 - z * 10, H / 2 + 10 + z * 36 - y * 46]
const f = (n: number) => n.toFixed(1)
const byId = new Map(nodes.map((n) => [n.id, n]))

/** A smooth path through the points (Catmull-Rom, as cubic Béziers). */
function smooth(points: Point[]) {
  let d = `M${f(points[0][0])} ${f(points[0][1])}`
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)]
    const [p1, p2] = [points[i], points[i + 1]]
    const p3 = points[Math.min(points.length - 1, i + 2)]
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
    d += `C${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(p2[0])} ${f(p2[1])}`
  }
  return d
}

const paths = routes.map((route) => {
  const a = byId.get(route.from)!
  const b = byId.get(route.to)!
  if (route.kind === 'link') {
    // Flat picture: links run between the node dots, arcing above them.
    const [ax, ay] = project(a.x, 0, a.z)
    const [bx, by] = project(b.x, 0, b.z)
    const lift = (route.lift ?? 1) * 46 * 2
    return { ...route, d: `M${f(ax)} ${f(ay)}Q${f((ax + bx) / 2)} ${f((ay + by) / 2 - lift)} ${f(bx)} ${f(by)}` }
  }
  const points = [[a.x, a.z], ...(route.via ?? []), [b.x, b.z]].map(([x, z]) => project(x, ROAD_Y, z))
  return { ...route, d: smooth(points) }
})

const dots = nodes
  .filter((n) => n.role !== 'edge')
  .map((n) => {
    const [x, y] = project(n.x, 0, n.z)
    const important = n.role !== 'junction'
    return { id: n.id, x, y, important, primary: n.id === 'V1' || n.id === 'L' || n.id === 'C1' }
  })

export default function NetworkFallback() {
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full">
      <defs>
        <radialGradient id="network-fallback-fade" cx="50%" cy="52%" r="62%">
          <stop offset="55%" stopColor="#fff" />
          <stop offset="100%" stopColor="#000" />
        </radialGradient>
        <mask id="network-fallback-mask">
          <rect width={W} height={H} fill="url(#network-fallback-fade)" />
        </mask>
        <radialGradient id="network-fallback-glow">
          <stop offset="0%" stopColor={palette.mint} stopOpacity="0.5" />
          <stop offset="100%" stopColor={palette.teal} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width={W} height={H} fill={palette.background} />
      <g mask="url(#network-fallback-mask)" fill="none" strokeLinecap="round">
        {paths.map((p, i) =>
          p.kind === 'link' ? (
            <path key={i} d={p.d} stroke={palette.mint} strokeOpacity={p.key ? 0.9 : 0.25} strokeWidth={p.key ? 2.4 : 1} />
          ) : (
            <path
              key={i}
              d={p.d}
              stroke={p.key ? palette.mint : palette.teal}
              strokeOpacity={p.key ? 1 : p.tier === 1 ? 0.45 : 0.25}
              strokeWidth={p.key ? 2.8 : 1.3}
            />
          ),
        )}
        {dots.map((n) => (
          <g key={n.id}>
            {n.important && <circle cx={n.x} cy={n.y} r={n.primary ? 22 : 15} fill="url(#network-fallback-glow)" />}
            {n.important && (
              <ellipse cx={n.x} cy={n.y} rx={n.primary ? 20 : 14} ry={n.primary ? 11 : 8} stroke={palette.teal} strokeOpacity="0.5" />
            )}
            <circle cx={n.x} cy={n.y} r={n.important ? 4 : 2.5} fill={n.primary ? palette.mint : palette.teal} />
          </g>
        ))}
      </g>
    </svg>
  )
}
