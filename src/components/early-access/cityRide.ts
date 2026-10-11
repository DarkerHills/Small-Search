import * as THREE from 'three'

/*
 * The night-time delivery ride behind "Get early access", ported from the
 * original SmallSearch site (SmallSearch Frontend/src/v2.src.html in
 * SmallSearchHQ/pre-launch-Website-). A verified rider on a teal scooter
 * collects parcels from shops and delivers them to customers' doors, through
 * a seeded city of lit windows, shops, pedestrians, traffic and traffic
 * lights, seen from the original's "High" chase camera.
 *
 * Only the 3D scene is kept: the tracker card, dialogs, toasts, minimap,
 * drag-to-look and controls belonged to the old hero and are left out, so
 * the scene sits quietly behind the section's copy.
 *
 * The original ran on three.js r128. Two things changed since, and are
 * handled here so it looks the same: colours are no longer passed straight
 * through (the scene is built with colour management off and rendered to
 * linear output, as r128 did), and lights are physically based (intensities
 * are scaled by π and distance falloffs re-fitted, see LIGHTS).
 */

type Vec2 = [number, number]

const PITCH = 64
const GRID = 13
const LANE = 3.6
const ROAD_HALF = 7
const FONT = "'Inter Variable', Inter, 'Helvetica Neue', Arial, sans-serif"

/**
 * r128's legacy lighting multiplied every light by π and faded point and
 * spot lights linearly to their range. These intensities and decays give
 * the same brightness under today's physically based lights.
 */
const LIGHTS = {
  hemisphere: 1.05 * Math.PI,
  /** Street-lamp pools: r128 intensity 1.5, decay 2 over 36 units. */
  pool: { intensity: 1.5 * Math.PI * 5, distance: 36, decay: 1 },
  /** The scooter's headlight: r128 intensity 2.6, decay 1.2 over 95 units. */
  head: { intensity: 2.6 * Math.PI * 1.75, distance: 95, decay: 0.3 },
  /** A soft light over the delivery box: r128 intensity 0.9, decay 2 over 7 units. */
  carry: { intensity: 0.9 * Math.PI, distance: 7, decay: 1 },
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
const ease = (k: number) => k * k * (3 - 2 * k)
const mod = (a: number, n: number) => ((a % n) + n) % n
function angDiff(a: number, b: number) {
  let d = a - b
  while (d > Math.PI) d -= 2 * Math.PI
  while (d < -Math.PI) d += 2 * Math.PI
  return d
}

interface Line {
  s0: number
  len: number
  dir: Vec2
  idx: number
}

interface Person {
  g: THREE.Group
  ph: number
  seed: number
  legL: THREE.Mesh
  legR: THREE.Mesh
  armL: THREE.Mesh
  armR: THREE.Mesh
}

/** Anyone who can turn and wave at the rider. */
interface Reactor {
  P: Person
  react: number
  walking?: boolean
}

interface Walker extends Reactor {
  s0: number
  lat: number
  amp: number
  spd: number
  ph: number
}

interface Stander extends Reactor {
  base: number
  chat: boolean
}

interface TrafficLight {
  s: number
  sx: number
  off: number
  g?: THREE.Group
  x?: number
  z?: number
  last?: number
  lamps?: THREE.MeshBasicMaterial[]
}

interface Crosser extends Reactor {
  L: TrafficLight
  A: number
  B: number
  t: number
  walking: boolean
  delay: number
  spd: number
  s: number
}

interface Stop {
  type: 'v' | 'c'
  name: string
  line: Line
  s: number
  rt: Vec2
  f: Vec2
  door: Vec2
  base: Vec2
  box: { cx: number; cz: number; w: number; d: number; h: number }
  cp: number
  marker?: THREE.Group
  pin?: THREE.Group
  signMat?: THREE.MeshBasicMaterial
  keeper?: Person
  rec?: Reactor
}

interface Car {
  g: THREE.Group
  axis: 'x' | 'z'
  line: number
  dir: number
  t: number
  v: number
  sp: number
  x: number
  z: number
  fx: number
  fz: number
}

export interface CityRide {
  dispose(): void
}

/**
 * Builds the ride into `host` (which it fills) and runs it while on screen.
 * `still` shows one frame, the rider handing over a parcel, for reduced
 * motion. Throws if WebGL is unavailable.
 */
export function startCityRide(host: HTMLElement, { still, onReady }: { still: boolean; onReady?: () => void }): CityRide {
  // The original's seeded random numbers: the same city, shops and people every time.
  let rs = 4242
  const r01 = () => {
    rs = (rs * 16807) % 2147483647
    return (rs - 1) / 2147483646
  }
  const between = (a: number, b: number) => a + (b - a) * r01()
  const pk = <T>(a: T[]): T => a[Math.floor(r01() * a.length)]

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  // r128 wrote colours out unconverted; so does this scene.
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace
  const narrow = host.clientWidth < 700
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, narrow ? 1.5 : 1.75))
  renderer.setSize(host.clientWidth, host.clientHeight)
  renderer.domElement.className = 'ride-canvas'
  host.appendChild(renderer.domElement)
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy())

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(58, host.clientWidth / Math.max(1, host.clientHeight), 0.03, 1400)
  camera.rotation.order = 'YXZ'
  scene.add(camera)

  // Build with colour management off, so every colour means what it meant in r128.
  const managed = THREE.ColorManagement.enabled
  THREE.ColorManagement.enabled = false
  let world: ReturnType<typeof build>
  try {
    world = build()
  } finally {
    THREE.ColorManagement.enabled = managed
  }

  function build() {
    renderer.setClearColor(0x10201a)
    scene.fog = new THREE.FogExp2(0x10201a, 0.0125)

    /* sky: horizon colour matches the fog so distant blocks melt into it */
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(900, 24, 12),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        vertexShader:
          'varying float vY; void main(){ vY = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader:
          'varying float vY; void main(){ vec3 h = vec3(0.063, 0.125, 0.102); vec3 t = vec3(0.012, 0.02, 0.024); gl_FragColor = vec4(mix(h, t, smoothstep(0.0, 0.5, vY)), 1.0); }',
      }),
    )
    scene.add(sky)

    /* lights */
    scene.add(new THREE.HemisphereLight(0x6f9f90, 0x1a201e, LIGHTS.hemisphere))
    const head = new THREE.SpotLight(0xfff0c8, LIGHTS.head.intensity, LIGHTS.head.distance, 0.6, 0.65, LIGHTS.head.decay)
    const pool: THREE.PointLight[] = []
    for (let i = 0; i < 4; i++) {
      const pl = new THREE.PointLight(0xffd9a0, LIGHTS.pool.intensity, LIGHTS.pool.distance, LIGHTS.pool.decay)
      scene.add(pl)
      pool.push(pl)
    }

    /* ---------- textures ---------- */
    function wallTex(tint: string, litProb: number, seedN: number) {
      const c = document.createElement('canvas')
      c.width = 256
      c.height = 512
      const e = document.createElement('canvas')
      e.width = 256
      e.height = 512
      const g = c.getContext('2d')!
      const ge = e.getContext('2d')!
      g.fillStyle = tint
      g.fillRect(0, 0, 256, 512)
      ge.fillStyle = '#000'
      ge.fillRect(0, 0, 256, 512)
      let r = seedN
      const rr = () => {
        r = (r * 16807) % 2147483647
        return (r - 1) / 2147483646
      }
      for (let i = 0; i < 1400; i++) {
        g.fillStyle = 'rgba(255,255,255,' + (rr() * 0.05).toFixed(3) + ')'
        g.fillRect(rr() * 256, rr() * 512, 2, 2)
      }
      for (let row = 0; row < 16; row++) {
        for (let col = 0; col < 8; col++) {
          const x = col * 32
          const y = row * 32
          g.fillStyle = 'rgba(0,0,0,.28)'
          g.fillRect(x, y + 29, 32, 3)
          g.fillStyle = '#0e1416'
          g.fillRect(x + 8, y + 8, 16, 15)
          g.fillStyle = 'rgba(255,255,255,.05)'
          g.fillRect(x + 8, y + 8, 16, 5)
          const q = rr()
          if (q < litProb) {
            ge.fillStyle = q < litProb * 0.5 ? '#ffd9a0' : q < litProb * 0.8 ? '#fff0cf' : '#40cea6'
            ge.fillRect(x + 8, y + 8, 16, 15)
          }
        }
      }
      const map = new THREE.CanvasTexture(c)
      const em = new THREE.CanvasTexture(e)
      for (const t of [map, em]) {
        t.wrapS = t.wrapT = THREE.RepeatWrapping
        t.anisotropy = maxAniso
      }
      return { map, em }
    }
    function glowTex() {
      const c = document.createElement('canvas')
      c.width = c.height = 64
      const g = c.getContext('2d')!
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32)
      gr.addColorStop(0, 'rgba(255,255,255,1)')
      gr.addColorStop(0.25, 'rgba(255,255,255,.45)')
      gr.addColorStop(1, 'rgba(255,255,255,0)')
      g.fillStyle = gr
      g.fillRect(0, 0, 64, 64)
      return new THREE.CanvasTexture(c)
    }
    function roadTex() {
      const c = document.createElement('canvas')
      c.width = 512
      c.height = 140
      const g = c.getContext('2d')!
      g.fillStyle = '#171a19'
      g.fillRect(0, 0, 512, 140)
      for (let i = 0; i < 2600; i++) {
        g.fillStyle = 'rgba(255,255,255,' + (r01() * 0.05).toFixed(3) + ')'
        g.fillRect(r01() * 512, r01() * 140, 2, 2)
      }
      g.fillStyle = 'rgba(255,255,255,.07)'
      g.fillRect(150, 20, 60, 100)
      g.fillRect(330, 28, 70, 90)
      g.fillStyle = '#6a706d'
      g.fillRect(0, 5, 512, 3)
      g.fillRect(0, 132, 512, 3)
      g.fillStyle = '#d8cf9a'
      for (let x = 44; x < 470; x += 62) g.fillRect(x, 68, 32, 4)
      g.fillStyle = 'rgba(236,236,236,.72)'
      for (let y = 16; y < 126; y += 18) {
        g.fillRect(2, y, 34, 9)
        g.fillRect(476, y, 34, 9)
      }
      const t = new THREE.CanvasTexture(c)
      t.anisotropy = maxAniso
      return t
    }
    function labelTex(text: string, w: number, h: number, bg: string | null, fg: string, size: number) {
      const c = document.createElement('canvas')
      c.width = w
      c.height = h
      const g = c.getContext('2d')!
      if (bg) {
        g.fillStyle = bg
        g.beginPath()
        if (g.roundRect) g.roundRect(0, 0, w, h, h * 0.22)
        else g.rect(0, 0, w, h)
        g.fill()
      }
      g.fillStyle = fg
      g.font = '700 ' + size + 'px ' + FONT
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillText(text, w / 2, h / 2 + size * 0.04)
      const t = new THREE.CanvasTexture(c)
      t.anisotropy = maxAniso
      return t
    }

    /* ---------- merged building geometry ---------- */
    class Mesher {
      p: number[] = []
      n: number[] = []
      u: number[] = []
      i: number[] = []
      c = 0
      quad(a: number[], b: number[], c: number[], d: number[], nx: number, ny: number, nz: number, u0: number, v0: number, u1: number, v1: number) {
        const base = this.c
        for (const q of [a, b, c, d]) {
          this.p.push(q[0], q[1], q[2])
          this.n.push(nx, ny, nz)
        }
        this.u.push(u0, v0, u1, v0, u1, v1, u0, v1)
        this.i.push(base, base + 1, base + 2, base, base + 2, base + 3)
        this.c += 4
      }
      box(cx: number, cz: number, y0: number, w: number, h: number, d: number) {
        const x0 = cx - w / 2
        const x1 = cx + w / 2
        const z0 = cz - d / 2
        const z1 = cz + d / 2
        const y1 = y0 + h
        const ou = Math.floor(r01() * 8) / 8
        const ov = Math.floor(r01() * 16) / 16
        const cw = Math.max(1, Math.round(w / 2.7)) / 8
        const cd = Math.max(1, Math.round(d / 2.7)) / 8
        const fh = Math.max(1, Math.round(h / 3.3)) / 16
        this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], 1, 0, 0, ou, ov, ou + cd, ov + fh)
        this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], -1, 0, 0, ou, ov, ou + cd, ov + fh)
        this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], 0, 0, 1, ou, ov, ou + cw, ov + fh)
        this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], 0, 0, -1, ou, ov, ou + cw, ov + fh)
        this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], 0, 1, 0, 0.02, 0.004, 0.03, 0.01)
      }
      mesh(mat: THREE.Material) {
        const g = new THREE.BufferGeometry()
        g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3))
        g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3))
        g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2))
        g.setIndex(this.i)
        return new THREE.Mesh(g, mat)
      }
    }

    /* ---------- the ride path: rounded corners along the right-hand lane ---------- */
    const WP: Vec2[] = [[2, 2], [6, 2], [6, 4], [4, 4], [4, 6], [8, 6], [8, 3], [10, 3], [10, 8], [7, 8], [7, 10], [3, 10], [3, 7], [2, 7]]
    const nW = WP.length
    const dirs: Vec2[] = []
    const rights: Vec2[] = []
    const corners: Vec2[] = []
    for (let k = 0; k < nW; k++) {
      const a = WP[k]
      const b = WP[(k + 1) % nW]
      const dx = Math.sign(b[0] - a[0])
      const dz = Math.sign(b[1] - a[1])
      dirs.push([dx, dz])
      rights.push([-dz, dx])
    }
    for (let k = 0; k < nW; k++) {
      const rin = rights[(k - 1 + nW) % nW]
      const rout = rights[k]
      corners.push([WP[k][0] * PITCH + (rin[0] + rout[0]) * LANE, WP[k][1] * PITCH + (rin[1] + rout[1]) * LANE])
    }
    const pts: Vec2[] = []
    const cum: number[] = []
    const lines: Line[] = []
    let dist = 0
    const STEP = 0.5
    function pushPt(x: number, z: number) {
      if (pts.length) dist += Math.hypot(x - pts[pts.length - 1][0], z - pts[pts.length - 1][1])
      pts.push([x, z])
      cum.push(dist)
    }
    const R = 9
    for (let k = 0; k < nW; k++) {
      const cPrev = corners[(k - 1 + nW) % nW]
      const c0 = corners[k]
      const d0 = dirs[(k - 1 + nW) % nW]
      const d1 = dirs[k]
      // straight run from the exit of the previous corner to the entry of this one
      const startX = cPrev[0] + d0[0] * R
      const startZ = cPrev[1] + d0[1] * R
      const endX = c0[0] - d0[0] * R
      const endZ = c0[1] - d0[1] * R
      const lineLen = Math.hypot(endX - startX, endZ - startZ)
      const s0 = dist
      const n1 = Math.max(1, Math.ceil(lineLen / STEP))
      for (let q = 0; q <= n1; q++) pushPt(startX + ((endX - startX) * q) / n1, startZ + ((endZ - startZ) * q) / n1)
      lines.push({ s0, len: lineLen, dir: d0, idx: (k - 1 + nW) % nW })
      // quadratic corner (entry -> exit via corner)
      const exX = c0[0] + d1[0] * R
      const exZ = c0[1] + d1[1] * R
      for (let q = 1; q <= 18; q++) {
        const t = q / 18
        const u = 1 - t
        pushPt(u * u * endX + 2 * u * t * c0[0] + t * t * exX, u * u * endZ + 2 * u * t * c0[1] + t * t * exZ)
      }
    }
    // close the loop
    pushPt(pts[0][0], pts[0][1])
    const LOOP_LEN = dist
    function indexAt(s: number) {
      s = mod(s, LOOP_LEN)
      let lo = 0
      let hi = cum.length - 1
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1
        if (cum[mid] <= s) lo = mid
        else hi = mid
      }
      return [lo, hi, s] as const
    }
    function pointAt(s: number): Vec2 {
      const [lo, hi, sm] = indexAt(s)
      const seg = cum[hi] - cum[lo]
      const f = seg ? (sm - cum[lo]) / seg : 0
      return [pts[lo][0] + (pts[hi][0] - pts[lo][0]) * f, pts[lo][1] + (pts[hi][1] - pts[lo][1]) * f]
    }
    // slow down before and through corners
    const curv: number[] = []
    const curvMax: number[] = []
    for (let ci = 0; ci < pts.length - 2; ci++) {
      const h1 = Math.atan2(pts[ci + 1][1] - pts[ci][1], pts[ci + 1][0] - pts[ci][0])
      const h2 = Math.atan2(pts[ci + 2][1] - pts[ci + 1][1], pts[ci + 2][0] - pts[ci + 1][0])
      curv.push(Math.abs(angDiff(h2, h1)) / Math.max(0.05, cum[ci + 1] - cum[ci]))
    }
    for (let ci = 0; ci < curv.length; ci++) {
      let mx = 0
      for (let cj = 0; cj < 34 && ci + cj < curv.length; cj++) mx = Math.max(mx, curv[ci + cj])
      curvMax.push(mx)
    }
    const curvAt = (s: number) => curvMax[Math.min(indexAt(s)[0], curvMax.length - 1)]

    /* ---------- stops (shop pickups and customer drop-offs) ---------- */
    const longLines = lines.filter((l) => l.len >= 150)
    const pick = [0, 2, 4, 6].map((i) => longLines[Math.min(longLines.length - 1, Math.floor((i * longLines.length) / 8))])
    const STOP_DEF: Stop[] = (
      [
        ['v', 'Fresh Bakes', pick[0]],
        ['c', 'Amaka', pick[1]],
        ['v', 'Tech Spot', pick[2]],
        ['c', 'Aminu', pick[3]],
      ] as const
    ).map(([type, name, line]): Stop => {
      const s = line.s0 + line.len * 0.55
      const lp = pointAt(s)
      const dir = line.dir
      const rt: Vec2 = [-dir[1], dir[0]]
      const cl: Vec2 = [lp[0] - rt[0] * LANE, lp[1] - rt[1] * LANE]
      const along = Math.abs(dir[0]) > 0.5 ? 'x' : 'z'
      const sw = type === 'v' ? 24 : 18
      const sdp = 16
      const sh = type === 'v' ? 11 : 18
      const cen = [cl[0] + rt[0] * (10.4 + sdp / 2), cl[1] + rt[1] * (10.4 + sdp / 2)]
      return {
        type,
        name,
        line,
        s,
        rt,
        f: [-rt[0], -rt[1]],
        door: [cl[0] + rt[0] * 10.5, cl[1] + rt[1] * 10.5],
        base: [cl[0] + rt[0] * 8.6, cl[1] + rt[1] * 8.6],
        box: { cx: cen[0], cz: cen[1], w: along === 'x' ? sw : sdp, d: along === 'x' ? sdp : sw, h: sh },
        cp: 0,
      }
    })

    /* ---------- buildings ---------- */
    const lots: { cx: number; cz: number; w: number; d: number; h: number; a: number; b: number }[] = []
    for (let bi = 0; bi < GRID - 1; bi++) {
      for (let bj = 0; bj < GRID - 1; bj++) {
        const bcx = (bi + 0.5) * PITCH
        const bcz = (bj + 0.5) * PITCH
        for (let la = 0; la < 2; la++)
          for (let lb = 0; lb < 2; lb++) {
            const w = between(17, 20.5)
            const d = between(17, 20.5)
            const cx = bcx + (la ? 11 : -11) + between(-0.8, 0.8)
            const cz = bcz + (lb ? 11 : -11) + between(-0.8, 0.8)
            const dc = Math.hypot(cx - 6 * PITCH, cz - 6 * PITCH)
            let h = 9 + r01() * 16 + 80 * Math.exp(-Math.pow(dc / 180, 2)) * r01()
            if (r01() < 0.07) h = 5 + r01() * 3
            const overlaps = STOP_DEF.some(
              (sd) => Math.abs(cx - sd.box.cx) < (w + sd.box.w) / 2 + 1.4 && Math.abs(cz - sd.box.cz) < (d + sd.box.d) / 2 + 1.4,
            )
            if (!overlaps) lots.push({ cx, cz, w, d, h, a: la, b: lb })
          }
      }
    }
    const variants = [wallTex('#1b2120', 0.32, 11), wallTex('#212726', 0.4, 23), wallTex('#171c1e', 0.26, 37)]
    const meshers = variants.map(() => new Mesher())
    lots.forEach((lot) => meshers[Math.floor(r01() * 3)].box(lot.cx, lot.cz, 0.24, lot.w, lot.h, lot.d))
    STOP_DEF.forEach((sd) => meshers[sd.type === 'v' ? 1 : 0].box(sd.box.cx, sd.box.cz, 0.24, sd.box.w, sd.box.h, sd.box.d))
    meshers.forEach((m, i) => {
      scene.add(
        m.mesh(
          new THREE.MeshStandardMaterial({
            map: variants[i].map,
            emissiveMap: variants[i].em,
            emissive: 0xffffff,
            emissiveIntensity: 0.78,
            roughness: 0.9,
            metalness: 0.05,
          }),
        ),
      )
    })

    /* ---------- ground, sidewalks, roads ---------- */
    const cityC = ((GRID - 1) / 2) * PITCH
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(1800, 1800).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0x121514, roughness: 1 }),
    )
    ground.position.set(cityC, -0.03, cityC)
    scene.add(ground)
    const m4 = new THREE.Matrix4()
    let ix = 0
    const slabs = new THREE.InstancedMesh(
      new THREE.BoxGeometry(50, 0.24, 50),
      new THREE.MeshStandardMaterial({ color: 0x343b3a, roughness: 0.95 }),
      (GRID - 1) * (GRID - 1),
    )
    for (let bi = 0; bi < GRID - 1; bi++)
      for (let bj = 0; bj < GRID - 1; bj++) {
        m4.makeTranslation((bi + 0.5) * PITCH, 0.09, (bj + 0.5) * PITCH)
        slabs.setMatrixAt(ix++, m4)
      }
    scene.add(slabs)
    const roads = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(50, 14).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ map: roadTex(), roughness: 0.82, metalness: 0.1 }),
      GRID * (GRID - 1) * 2,
    )
    ix = 0
    const lampPos: { x: number; z: number; tx: number; tz: number; hx: number; hz: number }[] = []
    for (let ri = 0; ri < GRID; ri++) {
      for (let rj = 0; rj < GRID - 1; rj++) {
        m4.makeTranslation((rj + 0.5) * PITCH, 0.02, ri * PITCH)
        roads.setMatrixAt(ix++, m4)
        m4.makeRotationY(Math.PI / 2)
        m4.setPosition(ri * PITCH, 0.02, (rj + 0.5) * PITCH)
        roads.setMatrixAt(ix++, m4)
        for (const side of [-1, 1]) {
          let off = between(-9, 9)
          lampPos.push({ x: (rj + 0.5) * PITCH + off, z: ri * PITCH + side * (ROAD_HALF + 1.4), tx: 0, tz: -side, hx: 0, hz: 0 })
          off = between(-9, 9)
          lampPos.push({ x: ri * PITCH + side * (ROAD_HALF + 1.4), z: (rj + 0.5) * PITCH + off, tx: -side, tz: 0, hx: 0, hz: 0 })
        }
      }
    }
    scene.add(roads)
    const inter = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(14, 14).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0x181b1a, roughness: 0.85, metalness: 0.1 }),
      GRID * GRID,
    )
    ix = 0
    for (let ri = 0; ri < GRID; ri++)
      for (let rj = 0; rj < GRID; rj++) {
        m4.makeTranslation(ri * PITCH, 0.021, rj * PITCH)
        inter.setMatrixAt(ix++, m4)
      }
    scene.add(inter)

    /* ---------- street lamps ---------- */
    const nl = lampPos.length
    const poles = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.09, 0.13, 8.2, 6).translate(0, 4.1, 0),
      new THREE.MeshStandardMaterial({ color: 0x2b3231, roughness: 0.8 }),
      nl,
    )
    const heads = new THREE.InstancedMesh(new THREE.BoxGeometry(0.55, 0.16, 1.3), new THREE.MeshBasicMaterial({ color: 0xffeab8 }), nl)
    const halo = new Float32Array(nl * 3)
    lampPos.forEach((lp, i) => {
      m4.makeTranslation(lp.x, 0.2, lp.z)
      poles.setMatrixAt(i, m4)
      const hx = lp.x + lp.tx * 0.9
      const hz = lp.z + lp.tz * 0.9
      m4.makeRotationY(lp.tx ? Math.PI / 2 : 0)
      m4.setPosition(hx, 8.3, hz)
      heads.setMatrixAt(i, m4)
      halo[i * 3] = hx
      halo[i * 3 + 1] = 8.2
      halo[i * 3 + 2] = hz
      lp.hx = hx
      lp.hz = hz
    })
    scene.add(poles, heads)
    const haloGeo = new THREE.BufferGeometry()
    haloGeo.setAttribute('position', new THREE.BufferAttribute(halo, 3))
    scene.add(
      new THREE.Points(
        haloGeo,
        new THREE.PointsMaterial({
          size: 7,
          map: glowTex(),
          color: 0xffd9a0,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          sizeAttenuation: true,
        }),
      ),
    )

    /* ---------- neon shop signs ---------- */
    const signCols = [0x40cea6, 0xf08a2c, 0x1777de, 0xff5d73, 0xf5f5f5]
    const signs: { x: number; y: number; z: number; w: number; rotY: number; c: number }[] = []
    lots.forEach((lot) => {
      if (r01() < 0.32) {
        const onX = r01() < 0.5
        const sw2 = between(2.6, 5.5)
        const sx = lot.cx + (onX ? (lot.a ? 1 : -1) * (lot.w / 2 + 0.09) : between(-4, 4))
        const sz = lot.cz + (onX ? between(-4, 4) : (lot.b ? 1 : -1) * (lot.d / 2 + 0.09))
        signs.push({ x: sx, y: between(3.4, 6.4), z: sz, w: sw2, rotY: onX ? Math.PI / 2 : 0, c: signCols[Math.floor(r01() * signCols.length)] })
      }
    })
    const signMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.9, 0.12), new THREE.MeshBasicMaterial({ color: 0xffffff }), Math.max(1, signs.length))
    const col = new THREE.Color()
    signs.forEach((s, i) => {
      m4.makeRotationY(s.rotY)
      m4.scale(new THREE.Vector3(s.w, 1, 1))
      m4.setPosition(s.x, s.y, s.z)
      signMesh.setMatrixAt(i, m4)
      signMesh.setColorAt(i, col.setHex(s.c))
    })
    scene.add(signMesh)

    /* ---------- traffic ---------- */
    const cars: Car[] = []
    const carCols = [0x2a2f2e, 0x3a4442, 0x6b2323, 0x203353, 0xcfd3d1, 0x4a4a2a]
    const carBodyGeo = new THREE.BoxGeometry(1.8, 0.62, 4.2)
    const carCabGeo = new THREE.BoxGeometry(1.55, 0.5, 2.1)
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f161a, roughness: 0.25, metalness: 0.6 })
    const headMat = new THREE.MeshBasicMaterial({ color: 0xfff3c9 })
    const carTailMat = new THREE.MeshBasicMaterial({ color: 0xff3b3b })
    const lightGeo = new THREE.BoxGeometry(0.42, 0.18, 0.08)
    const nCars = narrow ? 9 : 16
    for (let ca = 0; ca < nCars; ca++) {
      const cg = new THREE.Group()
      const body = new THREE.Mesh(carBodyGeo, new THREE.MeshStandardMaterial({ color: carCols[ca % carCols.length], roughness: 0.45, metalness: 0.5 }))
      body.position.y = 0.66
      cg.add(body)
      const cab = new THREE.Mesh(carCabGeo, glassMat)
      cab.position.set(0, 1.2, 0.15)
      cg.add(cab)
      for (const x of [-0.6, 0.6]) {
        const hl = new THREE.Mesh(lightGeo, headMat)
        hl.position.set(x, 0.72, -2.12)
        cg.add(hl)
        const tl = new THREE.Mesh(lightGeo, carTailMat)
        tl.position.set(x, 0.78, 2.12)
        cg.add(tl)
      }
      const axis = r01() < 0.5 ? 'x' : 'z'
      const line = 1 + Math.floor(r01() * (GRID - 2))
      const dir = r01() < 0.5 ? 1 : -1
      const t = r01() * (GRID - 1) * PITCH
      const v = between(6, 11)
      scene.add(cg)
      cars.push({ g: cg, axis, line, dir, t, v, sp: v, x: NaN, z: NaN, fx: 0, fz: 0 })
    }

    /* ---------- shop fronts, customer houses, markers ---------- */
    const stripeTex = (() => {
      const c = document.createElement('canvas')
      c.width = 256
      c.height = 32
      const g = c.getContext('2d')!
      for (let i = 0; i < 8; i++) {
        g.fillStyle = i % 2 ? '#ffffff' : '#f2692b'
        g.fillRect(i * 32, 0, 32, 32)
      }
      return new THREE.CanvasTexture(c)
    })()
    const parcelMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.26, 0.3),
      new THREE.MeshStandardMaterial({ color: 0xc9a77c, roughness: 0.8, emissive: 0x3a2c18 }),
    )
    parcelMesh.visible = false
    scene.add(parcelMesh)
    const badge = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: (() => {
          const c = document.createElement('canvas')
          c.width = c.height = 128
          const g = c.getContext('2d')!
          g.fillStyle = '#40cea6'
          g.beginPath()
          g.arc(64, 64, 58, 0, 7)
          g.fill()
          g.strokeStyle = '#0b2c25'
          g.lineWidth = 12
          g.lineCap = g.lineJoin = 'round'
          g.beginPath()
          g.moveTo(36, 66)
          g.lineTo(56, 86)
          g.lineTo(92, 44)
          g.stroke()
          return new THREE.CanvasTexture(c)
        })(),
        transparent: true,
        depthWrite: false,
        fog: false,
      }),
    )
    badge.visible = false
    scene.add(badge)

    STOP_DEF.forEach((sd) => {
      const yaw = Math.atan2(sd.f[0], sd.f[1])
      const g = new THREE.Group()
      scene.add(g)
      const door = new THREE.Vector3(sd.door[0] + sd.f[0] * 0.14, 0, sd.door[1] + sd.f[1] * 0.14)
      const plane = (w: number, h: number, mat: THREE.Material, x: number, y: number, off = 0) => {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat)
        m.position.set(door.x + sd.f[0] * off + sd.rt[0] * x, y, door.z + sd.f[1] * off + sd.rt[1] * x)
        m.rotation.y = yaw
        g.add(m)
        return m
      }
      if (sd.type === 'v') {
        plane(9.4, 2.4, new THREE.MeshBasicMaterial({ map: labelTex(sd.name, 512, 128, '#f08a2c', '#ffffff', 74), transparent: true }), 0, 6.6, 0.06)
        plane(13, 3.4, new THREE.MeshBasicMaterial({ color: 0xffcf8f, transparent: true, opacity: 0.88 }), 0, 2.2, 0.04)
        plane(2.2, 3, new THREE.MeshBasicMaterial({ color: 0x1a1410 }), 0, 1.7, 0.07)
        const aw = new THREE.Mesh(
          new THREE.BoxGeometry(12, 0.22, 2.6),
          new THREE.MeshStandardMaterial({ map: stripeTex, roughness: 0.7, emissive: 0x331a0c }),
        )
        aw.position.set(door.x + sd.f[0] * 1.5, 4.3, door.z + sd.f[1] * 1.5)
        aw.rotation.y = yaw
        g.add(aw)
      } else {
        plane(1.9, 3.1, new THREE.MeshBasicMaterial({ color: 0x1777de }), 0, 1.6, 0.06)
        sd.signMat = plane(
          10,
          1.6,
          new THREE.MeshBasicMaterial({ map: labelTex(sd.name, 512, 96, 'rgba(14,17,16,.82)', '#ffffff', 58), transparent: true }),
          0,
          sd.box.h + 5.6,
          0.1,
        ).material as THREE.MeshBasicMaterial
        const pin = new THREE.Group()
        const ball = new THREE.Mesh(new THREE.SphereGeometry(1.15, 20, 14), new THREE.MeshBasicMaterial({ color: 0x1777de }))
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.95, 2.1, 20), new THREE.MeshBasicMaterial({ color: 0x1777de }))
        cone.rotation.x = Math.PI
        cone.position.y = -1.3
        pin.add(ball, cone)
        pin.position.set(door.x + sd.f[0] * 0.2, sd.box.h + 3.2, door.z + sd.f[1] * 0.2)
        g.add(pin)
        sd.pin = pin
      }
      const markColor = sd.type === 'v' ? 0x40cea6 : 0x4aa3ff
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.7, 0.7, 80, 18, 1, true),
        new THREE.MeshBasicMaterial({
          color: markColor,
          transparent: true,
          opacity: 0.26,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
        }),
      )
      beam.position.set(sd.base[0], 40, sd.base[1])
      // Drawn before the other see-through things, as r128 happened to, so the ring and check sit on top.
      beam.renderOrder = -1
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(1.3, 1.75, 40).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: markColor, transparent: true, opacity: 0.8, depthWrite: false }),
      )
      ring.position.set(sd.base[0], 0.32, sd.base[1])
      const mk = new THREE.Group()
      mk.add(beam, ring)
      mk.visible = false
      scene.add(mk)
      sd.marker = mk
    })

    /* ---------- route helpers ---------- */
    function lineIdxAt(s: number) {
      s = mod(s, LOOP_LEN)
      let lo = 0
      let hi = lines.length - 1
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1
        if (lines[mid].s0 <= s) lo = mid
        else hi = mid - 1
      }
      return lo
    }
    function frameAt(s: number, lat: number) {
      const p = pointAt(s)
      const q = pointAt(s + 1)
      let tx = q[0] - p[0]
      let tz = q[1] - p[1]
      const L = Math.hypot(tx, tz) || 1
      tx /= L
      tz /= L
      return { x: p[0] - tz * lat, z: p[1] + tx * lat, tx, tz }
    }
    function alongCoord(s: number) {
      const ln = lines[lineIdxAt(s)]
      const p = pointAt(s)
      return Math.abs(ln.dir[0]) > 0.5 ? p[0] : p[1]
    }

    /* ---------- people ---------- */
    const skinC = [0xf1c9a5, 0xc98e63, 0x8a5a3c, 0x5a3825, 0x3a2216]
    const shirtC = [0xe8e8e8, 0x4aa3ff, 0xf2b84b, 0xe0585b, 0x7bd88f, 0xb48cf2, 0xff8a5b, 0x2fa58a, 0x1777de]
    const pantC = [0x2a3345, 0x3a3a3a, 0x4a3d2e, 0x1f2a38, 0x5a4a3a]
    const pmat: Record<string, THREE.MeshStandardMaterial> = {}
    const pm = (c: number, em = 0.2) =>
      (pmat[c + '_' + em] ??= new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, emissive: c, emissiveIntensity: em }))
    const legGeo = new THREE.BoxGeometry(0.15, 0.82, 0.17).translate(0, -0.41, 0)
    const armGeo = new THREE.BoxGeometry(0.1, 0.56, 0.12).translate(0, -0.28, 0)
    const torsoGeo = new THREE.BoxGeometry(0.44, 0.6, 0.26)
    const headGeo = new THREE.SphereGeometry(0.125, 10, 8)
    const hairGeo = new THREE.SphereGeometry(0.133, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55)
    const apronGeo = new THREE.BoxGeometry(0.4, 0.5, 0.02)
    function makePerson(o: { shirt: number; pants: number; skin?: number; apron?: boolean }): Person {
      const g = new THREE.Group()
      const skin = o.skin ?? pk(skinC)
      const ph = r01() * 6.28
      const seed = r01() * 6.28
      const legL = new THREE.Mesh(legGeo, pm(o.pants))
      legL.position.set(-0.09, 0.84, 0)
      const legR = new THREE.Mesh(legGeo, pm(o.pants))
      legR.position.set(0.09, 0.84, 0)
      const tor = new THREE.Mesh(torsoGeo, pm(o.shirt))
      tor.position.y = 1.16
      const headM = new THREE.Mesh(headGeo, pm(skin, 0.15))
      headM.position.y = 1.58
      const hair = new THREE.Mesh(hairGeo, pm(0x1a1210, 0.1))
      hair.position.y = 1.59
      hair.rotation.x = -0.2
      const armL = new THREE.Mesh(armGeo, pm(o.shirt))
      armL.position.set(-0.27, 1.43, 0)
      const armR = new THREE.Mesh(armGeo, pm(o.shirt))
      armR.position.set(0.27, 1.43, 0)
      g.add(legL, legR, tor, headM, hair, armL, armR)
      if (o.apron) {
        const ap = new THREE.Mesh(apronGeo, pm(0xffffff, 0.35))
        ap.position.set(0, 1.04, -0.14)
        g.add(ap)
      }
      g.scale.setScalar(1.12)
      scene.add(g)
      return { g, ph, seed, legL, legR, armL, armR }
    }
    const newPerson = () => makePerson({ shirt: pk(shirtC), pants: pk(pantC) })
    // The original gave everyone a name and a line to say when tapped. Those
    // are gone, but they drew from the seeded random numbers, so the draws are
    // kept: everything else lands exactly where it did.
    const skipName = () => void r01()

    const people: Reactor[] = []
    const walkers: Walker[] = []
    const standers: Stander[] = []
    const crossers: Crosser[] = []
    const keepers: Reactor[] = []
    function addStand(x: number, z: number, yaw: number, named: boolean, said: boolean, chat: boolean) {
      const P = newPerson()
      P.g.position.set(x, 0, z)
      P.g.rotation.y = yaw
      if (!named) skipName()
      if (!said) skipName()
      const w: Stander = { P, react: 0, base: yaw, chat }
      standers.push(w)
      people.push(w)
    }
    const nWalk = narrow ? 30 : 56
    let tries = 0
    while (walkers.length < nWalk && tries++ < 1500) {
      const ws = r01() * LOOP_LEN
      const ln0 = lines[lineIdxAt(ws)]
      if (ws < ln0.s0 + 20 || ws > ln0.s0 + ln0.len - 20) continue
      const mm = mod(alongCoord(ws), 64)
      if (mm < 22 || mm > 42) continue
      if (STOP_DEF.some((sd) => Math.abs(sd.s - ws) < 14)) continue
      const sideW = r01() < 0.55 ? 1 : -1
      const P = newPerson()
      const lat = sideW > 0 ? between(4.3, 5.8) : -between(11.2, 12.7)
      const amp = between(5, 8)
      const spd = between(1.0, 1.5)
      const ph = r01() * 6.28
      skipName()
      skipName()
      const w: Walker = { P, s0: ws, lat, amp, spd, ph, react: 0 }
      walkers.push(w)
      people.push(w)
    }

    /* ---------- shops along the streets ---------- */
    const shopNames: [string, string, number][] = [
      ['Mama Put Kitchen', '#d9731f', 0xf08a2c],
      ['Naija Phones', '#1777de', 0x1777de],
      ['Glow Salon', '#d9435a', 0xff5d73],
      ['Fresh Mart', '#23906f', 0x2fa58a],
      ['Book Nook', '#7a5cc6', 0x8a6bd6],
      ['Suya Spot', '#c23d22', 0xd9482b],
      ['City Pharmacy', '#1f9461', 0x22a06b],
      ['Tailor & Sons', '#a67724', 0xb9852f],
      ['Café 24', '#5b4331', 0x8a6a4f],
      ['Gadget Hub', '#3568c0', 0x3d7bd6],
      ['Barber Lounge', '#33383c', 0x9aa3a0],
      ['Corner Bakery', '#d9962f', 0xe8a33d],
    ]
    const stripe2 = (() => {
      const c = document.createElement('canvas')
      c.width = 256
      c.height = 32
      const g = c.getContext('2d')!
      for (let i = 0; i < 8; i++) {
        g.fillStyle = i % 2 ? '#ffffff' : '#9c9c9c'
        g.fillRect(i * 32, 0, 32, 32)
      }
      return new THREE.CanvasTexture(c)
    })()
    const shopBoxMat = new THREE.MeshStandardMaterial({ color: 0x1b2321, roughness: 0.9 })
    const glassCols = [0xffd9a0, 0xfff0cf, 0xcdeee4, 0xffc7a3]
    const shopMats: Record<string, { sign: THREE.Material; awn: THREE.Material; glass: THREE.Material }> = {}
    const doorMat = new THREE.MeshBasicMaterial({ color: 0x141816 })
    const shops: { g: THREE.Group; x: number; z: number }[] = []
    function addShop(s: number, side: number, k: number) {
      const def = shopNames[k % shopNames.length]
      const W = between(9, 12.5)
      const sm = (shopMats[def[0]] ??= {
        sign: new THREE.MeshBasicMaterial({ map: labelTex(def[0], 512, 112, def[1], '#ffffff', 54), transparent: true }),
        awn: new THREE.MeshStandardMaterial({ map: stripe2, color: def[2], roughness: 0.7, emissive: def[2], emissiveIntensity: 0.12 }),
        glass: new THREE.MeshBasicMaterial({ color: pk(glassCols) }),
      })
      const latc = (side > 0 ? 6.9 : -14.1) + side * 1.7
      const fc = frameAt(s, latc)
      const g = new THREE.Group()
      g.position.set(fc.x, 0, fc.z)
      g.rotation.y = Math.atan2(side * fc.tz, -side * fc.tx)
      const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
        const m = new THREE.Mesh(geo, mat)
        m.position.set(x, y, z)
        g.add(m)
        return m
      }
      add(new THREE.BoxGeometry(W, 4.6, 3.4), shopBoxMat, 0, 2.3, 0)
      add(new THREE.PlaneGeometry(W - 3.4, 2.5), sm.glass, -0.8, 1.75, 1.72)
      add(new THREE.PlaneGeometry(1.7, 2.9), doorMat, W / 2 - 1.3, 1.55, 1.73)
      add(new THREE.PlaneGeometry(W - 1.0, 1.1), sm.sign, 0, 3.75, 1.74)
      add(new THREE.BoxGeometry(W - 0.4, 0.14, 1.8), sm.awn, 0, 3.2, 2.55).rotation.x = 0.3
      scene.add(g)
      shops.push({ g, x: fc.x, z: fc.z })
      const fl = frameAt(s, side > 0 ? 5.6 : -12.8)
      const toShop = Math.atan2(-(side * -fl.tz), -(side * fl.tx))
      if (r01() < 0.5) addStand(fl.x - fl.tz * side * 0.2 + fl.tx * 2.4, fl.z + fl.tx * side * 0.2 + fl.tz * 2.4, toShop, false, false, false)
      if (r01() < 0.3) {
        addStand(fl.x + fl.tx * -1.6, fl.z + fl.tz * -1.6, Math.atan2(-fl.tx, -fl.tz), false, false, true)
        addStand(fl.x + fl.tx * -0.2, fl.z + fl.tz * -0.2, Math.atan2(fl.tx, fl.tz), false, false, true)
      }
    }
    {
      let s = 24
      let k = 0
      while (s < LOOP_LEN - 10) {
        const ln1 = lines[lineIdxAt(s)]
        const ok = s > ln1.s0 + 12 && s < ln1.s0 + ln1.len - 12
        const m1 = mod(alongCoord(s), 64)
        const nearStop = STOP_DEF.some((sd) => Math.abs(sd.s - s) < 24)
        if (ok && m1 > 17 && m1 < 47 && !(m1 > 27 && m1 < 37) && !nearStop) {
          addShop(s, k % 2 ? 1 : -1, k)
          k++
          s += between(32, 48)
        } else s += 5
      }
    }

    /* ---------- the stops: shopkeepers, customers, a small queue ---------- */
    STOP_DEF.forEach((sd) => {
      sd.cp = 0
      const P = makePerson({
        shirt: sd.type === 'v' ? 0xf08a2c : 0x1777de,
        pants: 0x2a3345,
        apron: sd.type === 'v',
        skin: sd.type === 'v' ? 0x8a5a3c : 0xc98e63,
      })
      sd.keeper = P
      P.g.rotation.y = Math.atan2(-sd.f[0], -sd.f[1])
      const rec: Reactor = { P, react: 0 }
      keepers.push(rec)
      sd.rec = rec
      const pe: Vec2 = [-sd.f[1], sd.f[0]]
      const yawToDoor = Math.atan2(sd.f[0], sd.f[1])
      if (sd.type === 'v') {
        addStand(sd.door[0] + sd.f[0] * 2.6 + pe[0] * 2.8, sd.door[1] + sd.f[1] * 2.6 + pe[1] * 2.8, yawToDoor, false, true, false)
        addStand(sd.door[0] + sd.f[0] * 2.4 - pe[0] * 3.2, sd.door[1] + sd.f[1] * 2.4 - pe[1] * 3.2, yawToDoor, false, false, false)
      } else {
        addStand(sd.door[0] + sd.f[0] * 1.8 + pe[0] * 4.2, sd.door[1] + sd.f[1] * 1.8 + pe[1] * 4.2, yawToDoor + 0.6, true, true, false)
      }
    })

    /* ---------- traffic lights + crossing pedestrians ---------- */
    const TLIGHTS: TrafficLight[] = []
    {
      let lastS = -999
      for (let i = 1; i < pts.length - 2 && TLIGHTS.length < 9; i++) {
        const ax = Math.abs(pts[i + 1][0] - pts[i][0]) > Math.abs(pts[i + 1][1] - pts[i][1]) ? 0 : 1
        const c0 = pts[i][ax] / PITCH
        const c1 = pts[i + 1][ax] / PITCH
        if (Math.floor(c0) === Math.floor(c1)) continue
        const sx = cum[i]
        const ln2 = lines[lineIdxAt(sx)]
        if (sx < ln2.s0 + 26 || sx > ln2.s0 + ln2.len - 26 || sx < 40 || sx - lastS < 150) continue
        const ls = sx - 11.6
        if (STOP_DEF.some((sd) => Math.abs(sd.s - ls) < 50)) continue
        lastS = sx
        TLIGHTS.push({ s: ls, sx, off: r01() * 20 })
      }
    }
    const lampOn = [0xff3b3b, 0xffc83b, 0x35e08c].map((c) => new THREE.Color(c))
    const lampOff = [0x3a1212, 0x3a2e10, 0x10321f].map((c) => new THREE.Color(c))
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x2b3231, roughness: 0.8 })
    const boxMat = new THREE.MeshStandardMaterial({ color: 0x0d1110, roughness: 0.6 })
    TLIGHTS.forEach((L) => {
      const f = frameAt(L.s + 1.2, 0)
      const g = new THREE.Group()
      g.position.set(f.x, 0, f.z)
      g.rotation.y = Math.atan2(-f.tx, -f.tz)
      const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
        const m = new THREE.Mesh(geo, mat)
        m.position.set(x, y, z)
        g.add(m)
      }
      add(new THREE.CylinderGeometry(0.1, 0.13, 5.9, 8), poleMat, 4.6, 2.95, 0)
      add(new THREE.BoxGeometry(3.9, 0.12, 0.12), poleMat, 2.7, 5.8, 0)
      add(new THREE.BoxGeometry(0.5, 1.3, 0.4), boxMat, 0.8, 5.1, 0)
      L.lamps = [0, 1, 2].map((i) => {
        const m = new THREE.MeshBasicMaterial({ color: lampOff[i] })
        add(new THREE.SphereGeometry(0.16, 12, 8), m, 0.8, 5.5 - i * 0.4, 0.24)
        return m
      })
      scene.add(g)
      L.g = g
      L.x = f.x
      L.z = f.z
      L.last = -1
      for (let n = 0; n < 3; n++) {
        const P = newPerson()
        const side = n % 2 ? 1 : -1
        const spd = 2.15 + r01() * 0.2
        skipName()
        skipName()
        const c: Crosser = {
          P,
          L,
          A: side > 0 ? 4.7 : -11.8,
          B: side > 0 ? -11.8 : 4.7,
          t: 0,
          walking: false,
          delay: 0.2 + n * 0.35,
          spd,
          react: 0,
          s: L.s + 2.7 + (n - 1) * 0.5,
        }
        crossers.push(c)
        people.push(c)
      }
    })

    /* ---------- rider and scooter (seen from behind) ---------- */
    const rider = new THREE.Group()
    scene.add(rider)
    const dark = new THREE.MeshStandardMaterial({ color: 0x151918, roughness: 0.55, metalness: 0.4 })
    const chrome = new THREE.MeshStandardMaterial({ color: 0xaab5b2, roughness: 0.2, metalness: 0.9, emissive: 0x1d2a27 })
    const rubber = new THREE.MeshStandardMaterial({ color: 0x0a0c0b, roughness: 0.95 })
    const tealM = new THREE.MeshStandardMaterial({ color: 0x40cea6, roughness: 0.5, emissive: 0x0f3d31 })
    const jacket = new THREE.MeshStandardMaterial({ color: 0x27343a, roughness: 0.8, emissive: 0x0d1417 })
    const jeans = new THREE.MeshStandardMaterial({ color: 0x1d2530, roughness: 0.9, emissive: 0x080b10 })
    const glove = new THREE.MeshStandardMaterial({ color: 0x101312, roughness: 0.7, emissive: 0x050606 })
    const V3 = THREE.Vector3
    function rbox(w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = rider) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat)
      m.position.set(x, y, z)
      parent.add(m)
      return m
    }
    function limb(a: number[], b: number[], r0: number, r1: number, mat: THREE.Material, parent: THREE.Object3D = rider) {
      const A = new V3(a[0], a[1], a[2])
      const B = new V3(b[0], b[1], b[2])
      const d = new V3().subVectors(B, A)
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, d.length(), 10), mat)
      m.position.copy(A).addScaledVector(d, 0.5)
      m.quaternion.setFromUnitVectors(new V3(0, 1, 0), d.normalize())
      parent.add(m)
      return m
    }
    // shadow blob
    const shC = document.createElement('canvas')
    shC.width = shC.height = 64
    const shg = shC.getContext('2d')!
    const shGr = shg.createRadialGradient(32, 32, 2, 32, 32, 32)
    shGr.addColorStop(0, 'rgba(0,0,0,.65)')
    shGr.addColorStop(1, 'rgba(0,0,0,0)')
    shg.fillStyle = shGr
    shg.fillRect(0, 0, 64, 64)
    const blob = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 2.9).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shC), transparent: true, depthWrite: false }),
    )
    blob.position.set(0, 0.045, 0.1)
    rider.add(blob)
    // wheels, deck, body
    const wheelGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.11, 20).rotateZ(Math.PI / 2)
    const rw = new THREE.Mesh(wheelGeo, rubber)
    rw.position.set(0, 0.24, 0.66)
    rider.add(rw)
    const rhub = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.125, 12).rotateZ(Math.PI / 2), chrome)
    rhub.position.copy(rw.position)
    rider.add(rhub)
    rbox(0.4, 0.09, 1.05, dark, 0, 0.3, 0.05)
    rbox(0.44, 0.34, 0.62, tealM, 0, 0.5, 0.52)
    rbox(0.5, 0.05, 0.1, tealM, 0, 0.7, 0.86) // rear fender lip
    rbox(0.34, 0.09, 0.6, dark, 0, 0.74, 0.28) // seat
    rbox(0.42, 0.55, 0.09, tealM, 0, 0.58, -0.5).rotation.x = 0.28 // leg shield
    // fork + steering assembly (turns with the bars)
    const fork = new THREE.Group()
    fork.position.set(0, 0, -0.62)
    rider.add(fork)
    const fw = new THREE.Mesh(wheelGeo, rubber)
    fw.position.set(0, 0.24, 0)
    fork.add(fw)
    const fhub = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.125, 12).rotateZ(Math.PI / 2), chrome)
    fhub.position.set(0, 0.24, 0)
    fork.add(fhub)
    limb([0, 0.24, 0], [0, 1.0, 0.18], 0.035, 0.035, dark, fork) // steering column
    rbox(0.34, 0.2, 0.08, tealM, 0, 0.92, 0.16, fork).rotation.x = -0.15 // headset cowl
    // handlebars: a swept bar with rubber grips, brake levers, and mirrors on stems
    const BAR_Y = 1.03
    const BAR_Z = 0.2
    limb([-0.3, BAR_Y, BAR_Z - 0.05], [0.3, BAR_Y, BAR_Z - 0.05], 0.018, 0.018, dark, fork)
    for (const sg of [-1, 1]) {
      limb([sg * 0.26, BAR_Y, BAR_Z - 0.05], [sg * 0.34, BAR_Y - 0.03, BAR_Z + 0.07], 0.019, 0.019, dark, fork)
      const gr = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.14, 12).rotateZ(Math.PI / 2), rubber)
      gr.position.set(sg * 0.37, BAR_Y - 0.03, BAR_Z + 0.07)
      gr.rotation.y = -sg * 0.1
      fork.add(gr)
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), chrome)
      cap.position.set(sg * 0.445, BAR_Y - 0.03, BAR_Z + 0.07)
      fork.add(cap)
      limb([sg * 0.37, BAR_Y - 0.02, BAR_Z - 0.04], [sg * 0.43, BAR_Y - 0.06, BAR_Z - 0.2], 0.008, 0.008, chrome, fork) // brake lever
      limb([sg * 0.33, BAR_Y, BAR_Z - 0.05], [sg * 0.37, BAR_Y + 0.3, BAR_Z - 0.1], 0.009, 0.009, dark, fork) // mirror stem
      const mir = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 10), chrome)
      mir.scale.set(1, 0.7, 0.15)
      mir.position.set(sg * 0.38, BAR_Y + 0.33, BAR_Z - 0.11)
      mir.rotation.y = -sg * 0.3
      fork.add(mir)
    }
    // delivery box with brand panel
    const logoC = document.createElement('canvas')
    logoC.width = 256
    logoC.height = 160
    const lg = logoC.getContext('2d')!
    const logoTex = new THREE.CanvasTexture(logoC)
    logoTex.anisotropy = maxAniso
    lg.fillStyle = '#40cea6'
    lg.fillRect(0, 0, 256, 160)
    lg.fillStyle = '#0b2c25'
    lg.textAlign = 'center'
    lg.textBaseline = 'middle'
    lg.font = '700 31px ' + FONT
    lg.fillText('9ja Logistics', 128, 58)
    lg.font = '700 20px ' + FONT
    lg.fillText('✓ Verified by SmallSearch', 128, 112)
    lg.fillRect(40, 84, 176, 3)
    rbox(0.52, 0.06, 0.6, dark, 0, 0.84, 0.82) // rack
    rbox(0.54, 0.42, 0.54, new THREE.MeshStandardMaterial({ color: 0x2fb391, roughness: 0.55, emissive: 0x0b2a22 }), 0, 1.07, 0.82)
    const logo = new THREE.Mesh(
      new THREE.PlaneGeometry(0.46, 0.29),
      new THREE.MeshStandardMaterial({ map: logoTex, emissiveMap: logoTex, emissive: 0xffffff, emissiveIntensity: 0.3, roughness: 0.6 }),
    )
    logo.position.set(0, 1.07, 1.104)
    rider.add(logo)
    rbox(0.5, 0.025, 0.01, new THREE.MeshBasicMaterial({ color: 0xe8f2ef }), 0, 0.92, 1.105)
    const tailMat = new THREE.MeshBasicMaterial({ color: 0x8a1414 })
    const brakeOn = new THREE.Color(0xff4a4a)
    const brakeOff = new THREE.Color(0x8a1414)
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.07, 0.04), tailMat)
    tail.position.set(0, 0.55, 0.85)
    rider.add(tail)
    rbox(0.2, 0.12, 0.012, new THREE.MeshBasicMaterial({ color: 0xe9e9e9 }), 0, 0.4, 0.865)
    // rider: legs, torso, helmet, arms ending in gloved hands on the grips
    for (const sg of [-1, 1]) {
      limb([sg * 0.16, 0.8, 0.24], [sg * 0.19, 0.76, -0.2], 0.075, 0.065, jeans) // thigh
      limb([sg * 0.19, 0.76, -0.2], [sg * 0.17, 0.3, -0.3], 0.062, 0.05, jeans) // shin
      rbox(0.12, 0.07, 0.26, dark, sg * 0.17, 0.33, -0.36) // boot
    }
    rbox(0.5, 0.62, 0.3, jacket, 0, 1.13, 0.1).rotation.x = -0.16
    rbox(0.52, 0.045, 0.31, new THREE.MeshStandardMaterial({ color: 0x40cea6, emissive: 0x40cea6, emissiveIntensity: 0.55 }), 0, 1.22, 0.1).rotation.x = -0.16 // reflective stripe
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.1, 8), pm(0xc98e63))
    neck.position.set(0, 1.5, 0.02)
    rider.add(neck)
    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.17, 18, 14),
      new THREE.MeshStandardMaterial({ color: 0x40cea6, roughness: 0.3, metalness: 0.2, emissive: 0x0f3d31 }),
    )
    helmet.scale.set(1, 1.03, 1.12)
    helmet.position.set(0, 1.63, 0.0)
    rider.add(helmet)
    rbox(0.18, 0.025, 0.2, new THREE.MeshBasicMaterial({ color: 0xe8f2ef }), 0, 1.66, 0.13) // helmet stripe, seen from behind
    interface Arm {
      sh: THREE.Vector3
      elL: THREE.Vector3
      up: THREE.Mesh
      ej: THREE.Mesh
      sg: number
      wv: THREE.Group
      wfg: THREE.Group
      pieces: THREE.Object3D[]
    }
    const arms: Arm[] = []
    for (const sg of [-1, 1]) {
      const sh = new V3(sg * 0.27, 1.37, 0.06)
      const sj = new THREE.Mesh(new THREE.SphereGeometry(0.078, 12, 10), jacket)
      sj.position.copy(sh)
      rider.add(sj)
      const ej = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), jacket)
      rider.add(ej)
      const up = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1, 10), jacket)
      rider.add(up)
      // fork-local, so they turn with the bars
      const n0 = fork.children.length
      const elL = new V3(sg * 0.33, 1.08, 0.5)
      const hdL = new V3(sg * 0.37, BAR_Y - 0.005, BAR_Z + 0.06)
      limb([elL.x, elL.y, elL.z], [hdL.x, hdL.y + 0.035, hdL.z + 0.04], 0.058, 0.044, jacket, fork) // forearm
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.058, 12, 10), glove)
      hand.scale.set(1.15, 0.95, 1.25)
      hand.position.set(hdL.x, hdL.y + 0.04, hdL.z + 0.02)
      fork.add(hand)
      const knuck = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.1, 10).rotateZ(Math.PI / 2), glove)
      knuck.position.set(hdL.x, hdL.y, hdL.z - 0.045)
      fork.add(knuck)
      const fingers = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.1, 10).rotateZ(Math.PI / 2), glove)
      fingers.position.set(hdL.x, hdL.y - 0.045, hdL.z)
      fork.add(fingers)
      // the waving arm, shown instead when the rider waves back at someone
      const wv = new THREE.Group()
      wv.position.copy(sh)
      wv.visible = false
      rider.add(wv)
      const wu = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.066, 0.3, 10), jacket)
      wu.position.y = 0.15
      wv.add(wu)
      const wfg = new THREE.Group()
      wfg.position.y = 0.3
      wv.add(wfg)
      wfg.add(new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), jacket))
      const wf = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.056, 0.28, 10), jacket)
      wf.position.y = 0.14
      wfg.add(wf)
      const wh = new THREE.Mesh(new THREE.SphereGeometry(0.062, 12, 10), glove)
      wh.position.y = 0.32
      wh.scale.set(1, 1.15, 0.7)
      wfg.add(wh)
      arms.push({ sh, elL, up, ej, sg, wv, wfg, pieces: [...fork.children.slice(n0), up, ej] })
    }
    const carry = new THREE.PointLight(0xffffff, LIGHTS.carry.intensity, LIGHTS.carry.distance, LIGHTS.carry.decay)
    carry.position.set(0, 2.4, 2.2)
    rider.add(carry)
    head.position.set(0, 1.0, -0.9)
    head.target.position.set(0, 0, -22)
    rider.add(head, head.target)

    return {
      sky, pool, lampPos, LOOP_LEN, pointAt, curvAt, frameAt, STOP_DEF, cars, parcelMesh, badge, walkers, standers,
      crossers, keepers, shops, TLIGHTS, lampOn, lampOff, rider, fork, arms, tailMat, brakeOn, brakeOff, labelTex,
    }
  }

  const {
    sky, pool, lampPos, LOOP_LEN, pointAt, curvAt, frameAt, STOP_DEF, cars, parcelMesh, badge, walkers, standers,
    crossers, keepers, shops, TLIGHTS, lampOn, lampOff, rider, fork, arms, tailMat, brakeOn, brakeOff, labelTex,
  } = world

  /* ---------- traffic ---------- */
  const CITY_LEN = (GRID - 1) * PITCH
  const RID = { x: 0, z: 0, hx: 0, hz: -1 }
  function updateCars(dt: number) {
    for (const c of cars) {
      // yield to the rider when he is ahead in the same lane, same direction
      const fx0 = c.axis === 'x' ? c.dir : 0
      const fz0 = c.axis === 'x' ? 0 : c.dir
      let target = c.v
      if (!Number.isNaN(c.x) && RID.hx * fx0 + RID.hz * fz0 > 0.75) {
        const rx = RID.x - c.x
        const rz = RID.z - c.z
        const al = rx * fx0 + rz * fz0
        const la = -rx * fz0 + rz * fx0
        if (al > 0 && al < 22 && Math.abs(la) < 2.3) target = c.v * Math.max(0, Math.min(1, (al - 8.4) / 10))
      }
      c.sp += (target - c.sp) * Math.min(1, dt * (target < c.sp ? 6 : 1.5))
      c.t += c.dir * c.sp * dt
      if (c.t > CITY_LEN + 30) c.t = -30
      if (c.t < -30) c.t = CITY_LEN + 30
      const lat = c.line * PITCH
      if (c.axis === 'x') {
        c.g.position.set(c.t, 0.02, lat + c.dir * LANE)
        c.g.rotation.y = Math.atan2(-c.dir, 0)
        c.fx = c.dir
        c.fz = 0
      } else {
        c.g.position.set(lat - c.dir * LANE, 0.02, c.t)
        c.g.rotation.y = Math.atan2(0, -c.dir)
        c.fx = 0
        c.fz = c.dir
      }
      c.x = c.g.position.x
      c.z = c.g.position.z
    }
  }

  /* ---------- journey ---------- */
  const CUSTOMERS = ['Amaka', 'Aminu', 'Folake']
  const stopS = (i: number) => STOP_DEF[i % 4].s + LOOP_LEN * Math.floor(i / 4)
  let S = Math.max(0, STOP_DEF[0].s - 95)
  let v = 0
  let mode: 'move' | 'dwell' = 'move'
  let dwell = 0
  let idx = 0
  let sinceLeave = 9
  // The rider waits a little longer at shops (the original showed the vendor's instructions then).
  const VOFF = 1.8
  // Customers' door signs change name each round.
  function nameStop(i: number) {
    const sd = STOP_DEF[i % 4]
    sd.name = CUSTOMERS[Math.floor(i / 2) % 3]
    if (sd.signMat) {
      sd.signMat.map?.dispose()
      sd.signMat.map = labelTex(sd.name, 512, 96, 'rgba(14,17,16,.82)', '#ffffff', 58)
      sd.signMat.needsUpdate = true
    }
  }
  nameStop(1)
  nameStop(3)
  let rYaw = 0
  let cYaw = 0
  let yawInit = false
  let steer = 0
  let lean = 0
  let bobT = 0
  let braking = false
  let simT = 0
  let clock = 0
  const CRUISE = 11
  /** The original's "High" chase camera. */
  const CAM = { d: 10, h: 6.5, look: 7, fov: 58 }
  const lightPhase = (L: TrafficLight) => mod(simT + L.off, 20)
  const lightState = (L: TrafficLight) => {
    const t = lightPhase(L)
    return t < 9 ? 0 : t < 11 ? 1 : 2
  }
  function nextLight() {
    let best: TrafficLight | null = null
    let bd = 1e9
    for (const L of TLIGHTS) {
      let d = mod(L.s - S, LOOP_LEN)
      if (d > LOOP_LEN - 1.2) d -= LOOP_LEN
      if (d > -0.01 && d < bd) {
        bd = d
        best = L
      }
    }
    return best && bd < 110 ? { L: best, d: bd } : null
  }
  function update(dt: number) {
    const st = STOP_DEF[idx % 4]
    if (mode === 'dwell') {
      dwell += dt
      braking = true
      const done = st.type === 'v' ? dwell >= 2.1 + VOFF : dwell >= 4.6
      if (done) {
        if (st.type === 'c') nameStop(idx + 4)
        mode = 'move'
        idx++
        dwell = 0
        sinceLeave = 0
      }
      return
    }
    const next = stopS(idx)
    const rem = next - S
    const vc = Math.max(6.2, CRUISE / (1 + 3.5 * curvAt(S)))
    const vs = Math.max(1.3, rem > 0.4 ? Math.sqrt(2 * 4.4 * (rem - 0.3)) : 0.8)
    let vd = Math.min(vc, vs)
    const nl = nextLight()
    if (nl) {
      const stN = lightState(nl.L)
      const brk = (v * v) / (2 * 4.4) + 1.6
      const arrive = mod(lightPhase(nl.L) + nl.d / Math.max(v, 3), 20)
      if (nl.d < rem - 1 && (stN === 2 || (nl.d > brk && arrive >= 9))) vd = Math.min(vd, Math.sqrt(2 * 4.4 * Math.max(0, nl.d - 0.4)))
    }
    // never ride through traffic: look ahead along the path for any car
    const p0 = pointAt(S)
    const p1 = pointAt(S + 2)
    const hl = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) || 1
    const hx = (p1[0] - p0[0]) / hl
    const hz = (p1[1] - p0[1]) / hl
    RID.x = p0[0]
    RID.z = p0[1]
    RID.hx = hx
    RID.hz = hz
    let hit = false
    for (let d = 1.2; d <= 21 && !hit; d += 1.6) {
      const q = pointAt(S + d)
      for (const cc of cars) {
        if (Number.isNaN(cc.x)) continue
        const ddx = q[0] - cc.x
        const ddz = q[1] - cc.z
        const al2 = ddx * cc.fx + ddz * cc.fz
        const la2 = -ddx * cc.fz + ddz * cc.fx
        if (Math.abs(al2) < 3.9 && Math.abs(la2) < 1.9) {
          const vsafe = Math.sqrt(2 * 4.4 * Math.max(0, d - 1.2)) + Math.max(0, cc.sp * (cc.fx * hx + cc.fz * hz))
          if (vsafe < vd) vd = vsafe
          hit = true
          break
        }
      }
    }
    braking = vd < v - 0.35
    v += clamp(vd - v, -10 * dt, 3.4 * dt)
    const step = Math.max(0, v) * dt
    if (rem <= Math.max(step, 0.12)) {
      S = next
      v = 0
      mode = 'dwell'
      dwell = 0
    } else S += step
    sinceLeave += dt
  }

  function updateArms() {
    const e = new THREE.Vector3()
    const d = new THREE.Vector3()
    const upAxis = new THREE.Vector3(0, 1, 0)
    for (const a of arms) {
      e.copy(a.elL).applyAxisAngle(upAxis, fork.rotation.y).add(fork.position)
      a.ej.position.copy(e)
      d.subVectors(e, a.sh)
      const len = d.length()
      a.up.position.copy(a.sh).addScaledVector(d, 0.5)
      a.up.scale.y = len
      a.up.quaternion.setFromUnitVectors(upAxis, d.normalize())
    }
  }

  function applyCamera(dt: number, snap: boolean): Vec2 {
    const p = pointAt(S)
    const q = pointAt(S + 1.8)
    const target = Math.atan2(-(q[0] - p[0]), -(q[1] - p[1]))
    if (!yawInit || snap) {
      rYaw = cYaw = target
      yawInit = true
    }
    const dy = angDiff(target, rYaw)
    const k = Math.min(1, dt * 9)
    const rate = (dy * k) / Math.max(dt, 1e-4)
    rYaw += dy * k
    cYaw += angDiff(rYaw, cYaw) * Math.min(1, dt * 2.6)
    steer += (clamp(rate * 0.26, -0.3, 0.3) - steer) * Math.min(1, dt * 8)
    lean += (clamp(rate * 0.12, -0.3, 0.3) - lean) * Math.min(1, dt * 5)
    bobT += dt * (3 + v * 0.9)
    const bob = Math.sin(bobT * 11) * 0.004 * Math.min(1, v / 4)
    rider.position.set(p[0], bob, p[1])
    rider.rotation.y = rYaw
    rider.rotation.z = lean
    fork.rotation.y = steer
    updateArms()
    tailMat.color.copy(braking ? brakeOn : brakeOff)
    camera.position.set(p[0] + Math.sin(cYaw) * CAM.d, Math.max(0.55, CAM.h), p[1] + Math.cos(cYaw) * CAM.d)
    camera.lookAt(p[0] - Math.sin(cYaw) * CAM.look, 1.2, p[1] - Math.cos(cYaw) * CAM.look)
    sky.position.copy(camera.position)
    return p
  }

  /** The four street-lamp lights follow the lamps just ahead of the rider. */
  function updateLamps() {
    const ahead = pointAt(S + 14)
    const best: [number, number][] = []
    for (let i = 0; i < lampPos.length; i++) {
      const l = lampPos[i]
      const d = (l.hx - ahead[0]) ** 2 + (l.hz - ahead[1]) ** 2
      if (best.length < 4) {
        best.push([d, i])
        best.sort((a, b) => a[0] - b[0])
      } else if (d < best[3][0]) {
        best[3] = [d, i]
        best.sort((a, b) => a[0] - b[0])
      }
    }
    pool.forEach((pl, k) => {
      const l = lampPos[best[k][1]]
      pl.position.set(l.hx, 7.6, l.hz)
    })
  }

  const rack = new THREE.Vector3()
  const keeperHand = new THREE.Vector3()
  function animateProps(p: Vec2, dt: number) {
    const st = STOP_DEF[idx % 4]
    const fwx = -Math.sin(rYaw)
    const fwz = -Math.cos(rYaw)
    rack.set(p[0] - fwx * 0.82, 1.1, p[1] - fwz * 0.82)
    let hasHand = false
    STOP_DEF.forEach((sd, k) => {
      const cur = k === idx % 4
      sd.marker!.visible = cur
      if (sd.pin) {
        sd.pin.position.y = sd.box.h + 3.2 + Math.sin(clock * 2.2) * 0.35
        sd.pin.rotation.y = clock * 0.9
      }
      // The shopkeeper or customer steps out to meet the rider.
      const active = cur && mode === 'dwell' && dwell > 0.15 && !(sd.type === 'c' && dwell > 4.2)
      sd.cp += ((active ? 1 : 0) - sd.cp) * Math.min(1, dt * 1.6)
      const K = sd.keeper!
      const off = 1.0 + 2.3 * sd.cp
      const moving = Math.abs((active ? 1 : 0) - sd.cp) > 0.05 && dt > 0
      K.g.position.set(sd.door[0] + sd.f[0] * off, 0, sd.door[1] + sd.f[1] * off)
      const fy = Math.atan2(-sd.f[0], -sd.f[1])
      K.g.rotation.y = moving && !active ? fy + Math.PI : fy
      if (moving) K.ph += dt * 7
      const sw = moving ? Math.sin(K.ph) * 0.6 : 0
      K.legL.rotation.x = sw
      K.legR.rotation.x = -sw
      const dd = sd.type === 'v' ? dwell - VOFF : dwell
      const handing = cur && mode === 'dwell' && dd > 0.25 && dd < 1.15
      const wave = cur && mode === 'dwell' && dd > (sd.type === 'c' ? 1.35 : 1.15)
      K.armL.rotation.x = handing ? 1.25 : -sw * 0.8
      K.armR.rotation.x = handing ? 1.25 : sw * 0.8
      K.armR.rotation.z = wave ? 2.7 + Math.sin(clock * 9) * 0.25 : 0
      if (cur) {
        keeperHand.set(K.g.position.x, 1.15, K.g.position.z)
        hasHand = true
      }
    })
    // The parcel passes between the rider's box and the shopkeeper or customer.
    parcelMesh.visible = false
    badge.visible = false
    if (mode === 'dwell') {
      const pp = clamp(((st.type === 'v' ? dwell - VOFF : dwell) - 0.3) / 0.8, 0, 1)
      if (pp > 0 && pp < 1 && hasHand) {
        const a = st.type === 'v' ? keeperHand : rack
        const b = st.type === 'v' ? rack : keeperHand
        parcelMesh.visible = true
        parcelMesh.position.lerpVectors(a, b, ease(pp))
        parcelMesh.position.y += Math.sin(Math.PI * pp) * 0.7
        parcelMesh.rotation.y = pp * 5
        const inBox = st.type === 'v' ? ease(pp) : 1 - ease(pp)
        parcelMesh.scale.setScalar(1 - 0.55 * inBox * inBox)
      }
      if (st.type === 'c' && dwell > 1.35) {
        const bk = clamp((dwell - 1.35) / 0.35, 0, 1)
        badge.visible = true
        badge.position.set(st.door[0] + st.f[0] * 0.4, 3.0, st.door[1] + st.f[1] * 0.4)
        badge.scale.setScalar((0.6 + 0.4 * ease(bk) + 0.2 * Math.sin(Math.PI * bk)) * 2.4)
      }
    } else if (sinceLeave < 0.7 && STOP_DEF[(idx - 1 + 4) % 4].type === 'c') {
      const pr = STOP_DEF[(idx - 1 + 4) % 4]
      badge.visible = true
      badge.position.set(pr.door[0] + pr.f[0] * 0.4, 3.0, pr.door[1] + pr.f[1] * 0.4)
      badge.scale.setScalar(2.4 * (1 - sinceLeave / 0.7))
    }
  }

  /* ---------- people: walking, waiting, crossing, and waving at the rider ---------- */
  const faceTo = (P: Person, x: number, z: number) => {
    P.g.rotation.y = Math.atan2(-(x - P.g.position.x), -(z - P.g.position.z))
  }
  let waveT = 0
  let waveDelay = 0
  let waveOn = false
  let waveSide = 1
  function riderWave(rdt: number) {
    if (waveDelay > 0) {
      waveDelay -= rdt
      if (waveDelay > 0) return
    }
    const on = waveT > 0
    if (on) waveT -= rdt
    if (on !== waveOn) {
      waveOn = on
      for (const a of arms) {
        if (a.sg !== waveSide) continue
        a.wv.visible = on
        for (const m of a.pieces) m.visible = !on
      }
    }
    if (on)
      for (const a of arms) {
        if (a.sg !== waveSide) continue
        a.wv.rotation.z = -a.sg * 0.5
        a.wv.rotation.x = 0
        a.wfg.rotation.z = Math.sin(clock * 11) * 0.55
      }
  }
  // Now and then someone on the pavement waves at the rider, and he waves back.
  let hailer: Reactor | null = null
  let hailT = 0
  let hailGap = 0
  let firstHail = true
  let hailRs = 77
  const rnd = () => {
    hailRs = (hailRs * 16807) % 2147483647
    return (hailRs - 1) / 2147483646
  }
  function pickHailer(px: number, pz: number) {
    const opts: Reactor[] = []
    for (const w of [...walkers, ...standers, ...crossers] as Reactor[]) {
      const P = w.P
      if (!P.g.visible || w.react > 0 || w.walking) continue
      const dx = P.g.position.x - px
      const dz = P.g.position.z - pz
      const d = Math.hypot(dx, dz)
      if (d < 9 || d > 26) continue
      if ((dx * RID.hx + dz * RID.hz) / d < 0.5) continue
      opts.push(w)
    }
    return opts.length ? opts[Math.floor(rnd() * opts.length)] : null
  }
  function hailStep(rdt: number, px: number, pz: number) {
    if (still) return
    if (hailer) {
      hailT -= rdt
      if (hailT <= 0) hailer = null
      return
    }
    if (mode === 'dwell') return
    if (firstHail && !(v > 1)) return // wait until the ride is actually rolling
    hailGap -= rdt
    if (hailGap > 0) return
    if (!firstHail) {
      hailGap = 2 + rnd() * 3
      if (rnd() >= 0.35) return
    }
    const w = pickHailer(px, pz)
    if (!w) return
    firstHail = false
    hailGap = 2 + rnd() * 3
    hailer = w
    hailT = 2.6
    w.react = 2.6
    const lat = (w.P.g.position.x - px) * -RID.hz + (w.P.g.position.z - pz) * RID.hx
    waveSide = lat > 0 ? -1 : 1
    waveDelay = 0.55
    waveT = 2.0
    waveOn = false
  }
  function updatePeople(sdt: number, rdt: number, px: number, pz: number) {
    const R2 = 190 * 190
    riderWave(rdt)
    hailStep(rdt, px, pz)
    const vis = (P: Person) => {
      const dx = P.g.position.x - px
      const dz = P.g.position.z - pz
      return dx * dx + dz * dz < R2
    }
    const reactPose = (w: Reactor) => {
      faceTo(w.P, px, pz)
      w.P.armR.rotation.z = 2.7 + Math.sin(clock * 12) * 0.3
      w.P.armR.rotation.x = 0
      w.P.legL.rotation.x = w.P.legR.rotation.x = 0
      w.react -= rdt
    }
    for (const w of walkers) {
      const P = w.P
      const home = frameAt(w.s0, w.lat)
      P.g.visible = (home.x - px) ** 2 + (home.z - pz) ** 2 < R2
      if (!P.g.visible) continue
      if (w.react > 0) {
        reactPose(w)
        continue
      }
      w.ph += (sdt * w.spd) / w.amp
      const d = w.amp * Math.sin(w.ph)
      const sg = Math.cos(w.ph) >= 0 ? 1 : -1
      const f = frameAt(w.s0 + d, w.lat)
      P.g.position.set(f.x, 0, f.z)
      P.g.rotation.y = Math.atan2(-f.tx * sg, -f.tz * sg)
      const gait = Math.sin(simT * w.spd * 5 + P.seed) * 0.6
      P.legL.rotation.x = gait
      P.legR.rotation.x = -gait
      P.armL.rotation.x = -gait * 0.8
      P.armR.rotation.x = gait * 0.8
      P.armR.rotation.z = 0
    }
    for (const w of standers) {
      const P = w.P
      P.g.visible = vis(P)
      if (!P.g.visible) continue
      if (w.react > 0) {
        reactPose(w)
        continue
      }
      P.g.rotation.y = w.base
      const t = simT + P.seed * 3
      P.armL.rotation.x = 0
      P.armR.rotation.x = 0
      P.armR.rotation.z = 0
      P.legL.rotation.x = P.legR.rotation.x = 0
      P.g.rotation.z = Math.sin(t * 0.9) * 0.015
      if (w.chat) {
        P.armR.rotation.x = 0.9 + Math.sin(t * 3.3) * 0.35
        P.g.rotation.y = w.base + Math.sin(t * 1.1) * 0.12
      }
    }
    for (const w of keepers) {
      w.P.g.visible = vis(w.P)
      if (w.react > 0) {
        faceTo(w.P, px, pz)
        w.react -= rdt
      }
    }
    for (const c of crossers) {
      const P = c.P
      const L = c.L
      const stL = lightState(L)
      const redAge = lightPhase(L) - 11
      if (!c.walking && stL === 2 && redAge > c.delay && redAge < 3.2 && c.t === 0) c.walking = true
      if (c.walking && sdt > 0) {
        c.t += (sdt * c.spd) / 16.5
        if (c.t >= 1) {
          c.walking = false
          c.t = 0
          ;[c.A, c.B] = [c.B, c.A]
        }
      }
      const lat = c.A + (c.B - c.A) * c.t
      const f = frameAt(c.s, lat)
      P.g.position.set(f.x, 0, f.z)
      P.g.visible = vis(P)
      if (c.react > 0 && !c.walking) {
        reactPose(c)
        continue
      }
      const dirS = c.B > c.A ? 1 : -1
      P.g.rotation.y = Math.atan2(-(-f.tz) * dirS, -f.tx * dirS)
      const gait = c.walking ? Math.sin(simT * 10.5 + P.seed) * 0.65 : 0
      P.legL.rotation.x = gait
      P.legR.rotation.x = -gait
      P.armL.rotation.x = -gait * 0.8
      P.armR.rotation.x = gait * 0.8
      P.armR.rotation.z = 0
    }
    for (const s of shops) s.g.visible = (s.x - px) ** 2 + (s.z - pz) ** 2 < R2
    for (const L of TLIGHTS) {
      L.g!.visible = (L.x! - px) ** 2 + (L.z! - pz) ** 2 < R2
      const stt = lightState(L)
      if (stt !== L.last) {
        L.last = stt
        for (let i = 0; i < 3; i++) L.lamps![i].color.copy(i === 2 - stt ? lampOn[i] : lampOff[i])
      }
    }
  }

  /* ---------- running ---------- */
  function resize() {
    const w = host.clientWidth
    const h = host.clientHeight
    if (w < 2 || h < 2) return
    renderer.setSize(w, h)
    camera.aspect = w / h
    camera.fov = CAM.fov * (camera.aspect < 0.8 ? 1.4 : camera.aspect < 1.3 ? 1.18 : 1)
    // On tall, narrow frames the copy covers the middle, so the rider is framed lower, under the button.
    if (camera.aspect < 1) camera.setViewOffset(w, h, 0, -h * 0.22, w, h)
    else camera.clearViewOffset()
    camera.updateProjectionMatrix()
  }
  function step(dt: number) {
    clock += dt
    simT += dt
    update(dt)
    const p = applyCamera(dt, false)
    updateCars(dt)
    updateLamps()
    animateProps(p, dt)
    updatePeople(dt, dt, p[0], p[1])
  }
  function render() {
    renderer.render(scene, camera)
  }

  resize()
  updateCars(0)
  if (still) {
    // The rider at a customer's door, parcel delivered, check mark up.
    idx = 1
    S = stopS(1)
    mode = 'dwell'
    dwell = 2.0
    simT = 3
    STOP_DEF[1].cp = 1
  }
  const p0 = applyCamera(0.016, true)
  updateLamps()
  animateProps(p0, 0)
  updatePeople(0, 0.016, p0[0], p0[1])
  render()
  onReady?.()

  let raf = 0
  let last = 0
  let onScreen = false
  const frame = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    step(dt)
    render()
    raf = requestAnimationFrame(frame)
  }
  const sync = () => {
    const run = !still && onScreen && !document.hidden
    if (run && !raf) {
      last = performance.now()
      raf = requestAnimationFrame(frame)
    } else if (!run && raf) {
      cancelAnimationFrame(raf)
      raf = 0
    }
  }
  const io = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting
    sync()
  })
  io.observe(host)
  const ro = new ResizeObserver(() => {
    resize()
    if (!raf) render()
  })
  ro.observe(host)
  document.addEventListener('visibilitychange', sync)

  return {
    dispose() {
      cancelAnimationFrame(raf)
      raf = 0
      io.disconnect()
      ro.disconnect()
      document.removeEventListener('visibilitychange', sync)
      const textures = new Set<THREE.Texture>()
      scene.traverse((o) => {
        const m = o as THREE.Mesh
        m.geometry?.dispose()
        const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : []
        for (const mat of mats) {
          for (const value of Object.values(mat)) if (value instanceof THREE.Texture) textures.add(value)
          mat.dispose()
        }
      })
      textures.forEach((t) => t.dispose())
      renderer.dispose()
      renderer.forceContextLoss()
      renderer.domElement.remove()
    },
  }
}
