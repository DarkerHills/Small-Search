import { useEffect, useRef, useState } from 'react'

/*
 * The assistant's orb above "Ask anything": a glass bubble full of slowly
 * rising smoke, lit from below, with glossy highlights on its rim and a soft
 * glow pooling underneath. Drawn by one small fragment shader (no three.js),
 * and only while it is on screen. While `active` (the question box has
 * focus) the smoke churns faster and the glow brightens; the CSS around it
 * scales the orb up.
 */

/** How much the orb grows while active (matches `.ask-orb[data-active]` in index.css). */
const GROW = 1.6
/** Sphere radius as a fraction of the canvas half-width; the rest is glow. */
const RADIUS = 0.4

const VERTEX = /* glsl */ `
  attribute vec2 position;
  varying vec2 vUv;
  void main() {
    vUv = position * 0.5 + 0.5;
    gl_Position = vec4(position, 0.0, 1.0);
  }
`

const FRAGMENT = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform float uTime;
  uniform float uActive;
  uniform float uPx;

  // The site's palette: navy and blue up top, teal smoke, a mint glow at the base.
  const vec3 NAVY = vec3(0.004, 0.16, 0.30);
  const vec3 BLUE = vec3(0.008, 0.467, 0.8);
  const vec3 TEAL = vec3(0.271, 0.8, 0.655);
  const vec3 MINT = vec3(0.369, 1.0, 0.667);
  const vec3 MIST = vec3(0.86, 1.0, 0.95);
  const float RADIUS = ${RADIUS.toFixed(2)};

  float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
    for (int i = 0; i < 5; i++) {
      v += a * noise(p);
      p = m * p;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    vec2 q = p / RADIUS;
    float r = length(q);
    float t = uTime;
    float energy = mix(1.0, 1.8, uActive);
    // How far "down" a point is, from its direction around the centre.
    float below = smoothstep(0.5, -1.0, q.y / max(r, 0.001));

    // Glow around the orb, pooling underneath and breathing slowly.
    float breathe = 0.88 + 0.12 * sin(t * 1.1);
    float g = exp(-max(r - 1.0, 0.0) * 2.3) * (0.28 + 0.72 * below) * breathe * mix(0.62, 1.0, uActive);
    g *= smoothstep(1.0, 0.62, length(p));
    vec3 glow = mix(TEAL, MINT, below);

    // The glass: the inside is seen through a lens, squeezed towards the rim.
    float z = sqrt(max(1.0 - r * r, 0.0));
    vec2 lens = q * mix(1.4, 1.0, z);
    vec3 col = mix(NAVY * 1.4, BLUE * 0.85, smoothstep(-0.4, 1.0, q.y));
    col = mix(col, TEAL * 0.7, smoothstep(0.25, -1.0, q.y));

    // Smoke: warped noise drifting upwards, thick near the lit base, thinning towards the top.
    float ts = t * 0.14 * energy;
    vec2 s = lens * 1.8;
    vec2 warp = vec2(fbm(s + vec2(0.0, -ts * 1.3)), fbm(s + vec2(4.7, 1.3) + vec2(ts * 0.7, -ts)));
    float smoke = fbm(s * 1.1 + warp * 2.4 + vec2(ts * 0.4, -ts * 1.9));
    float body = fbm(lens * 0.9 + warp * 1.2 + vec2(0.0, -ts * 1.2));
    float rise = smoothstep(1.15, -0.9, q.y);
    float wisps = smoothstep(0.32, 0.95, smoke) * mix(0.35, 1.0, rise) * mix(0.85, 1.2, uActive);
    col += TEAL * smoothstep(0.3, 0.8, body) * mix(0.15, 0.4, rise);
    col += mix(TEAL, MIST, smoothstep(0.5, 0.95, smoke)) * wisps * 0.95;

    // Light welling up from the base, and a cool Fresnel edge.
    col += MINT * smoothstep(-0.15, -1.05, q.y) * mix(0.45, 0.7, uActive);
    col += mix(BLUE, MINT, smoothstep(0.4, -0.8, q.y)) * pow(1.0 - z, 2.4) * 0.85;

    // Sparkles drifting up through the lower half.
    vec2 sp = lens * 9.0 + vec2(0.0, -t * 0.3 * energy);
    vec2 cell = floor(sp);
    vec2 jitter = vec2(hash(cell + 7.1), hash(cell + 3.3)) - 0.5;
    float h = hash(cell);
    float spark = smoothstep(0.09, 0.0, length(fract(sp) - 0.5 - jitter * 0.6)) * step(0.8, h);
    col += MIST * spark * (0.5 + 0.5 * sin(t * 3.0 + h * 40.0)) * 0.65 * smoothstep(0.7, -0.6, q.y);

    // Glossy highlights: crescents on the upper left and upper right, a soft window
    // reflection across the top, and a bright line along the bottom of the rim.
    float ang = atan(q.y, q.x);
    float band = smoothstep(0.84, 0.93, r) * (1.0 - smoothstep(0.965, 0.995, r));
    float arcs = band * (smoothstep(0.6, 0.0, abs(ang - 2.25)) + smoothstep(0.32, 0.0, abs(ang - 0.72)) * 0.65);
    float window = smoothstep(1.0, 0.15, length((q - vec2(-0.04, 0.6)) / vec2(0.42, 0.13))) * 0.16;
    float base = smoothstep(0.86, 0.97, r) * (1.0 - smoothstep(0.975, 1.0, r)) * smoothstep(0.55, 0.95, below);
    col += vec3(arcs + window) + MIST * base * 0.9;

    col = min(col, vec3(1.0));
    float inside = 1.0 - smoothstep(1.0 - uPx, 1.0 + uPx, r);
    // Premultiplied: the glass is opaque, the glow is light over the page.
    gl_FragColor = vec4(col * inside + glow * g * (1.0 - inside), inside + g * (1.0 - inside));
  }
`

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type)
  if (!shader) return null
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null
}

export function AskOrb({ active }: { active: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const target = useRef(active ? 1 : 0)
  // Redraws straight away when nothing is animating (reduced motion, off screen).
  const refresh = useRef<() => void>(() => {})
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    target.current = active ? 1 : 0
    refresh.current()
  }, [active])

  useEffect(() => {
    const el = canvas.current
    const gl = el?.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false })
    if (!el || !gl) {
      setFailed(true)
      return
    }
    const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX)
    const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT)
    const program = gl.createProgram()
    if (!vertex || !fragment || !program) {
      setFailed(true)
      return
    }
    gl.attachShader(program, vertex)
    gl.attachShader(program, fragment)
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      setFailed(true)
      return
    }
    gl.useProgram(program)
    // One triangle covering the canvas.
    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const position = gl.getAttribLocation(program, 'position')
    gl.enableVertexAttribArray(position)
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0)
    const uTime = gl.getUniformLocation(program, 'uTime')
    const uActive = gl.getUniformLocation(program, 'uActive')
    const uPx = gl.getUniformLocation(program, 'uPx')

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    // Start a few seconds in, so the smoke is already swirling on the first frame.
    let time = 6
    let level = target.current
    let visible = false
    let raf = 0
    let last = 0

    const draw = () => {
      // Sized for its grown state, so it stays sharp while scaled up.
      const px = Math.round(el.clientWidth * Math.min(window.devicePixelRatio || 1, 2) * GROW)
      if (px > 0 && el.width !== px) {
        el.width = el.height = px
        gl.viewport(0, 0, px, px)
      }
      gl.uniform1f(uTime, time)
      gl.uniform1f(uActive, level)
      gl.uniform1f(uPx, 2 / Math.max(px, 1) / RADIUS)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }

    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.1)
      last = now
      time += dt
      level += (target.current - level) * (1 - Math.exp(-dt * 4))
      draw()
      raf = requestAnimationFrame(frame)
    }

    const update = () => {
      if (visible && !document.hidden && !reduced.matches) {
        if (!raf) {
          last = performance.now()
          raf = requestAnimationFrame(frame)
        }
        return
      }
      cancelAnimationFrame(raf)
      raf = 0
      level = target.current
      draw()
    }
    refresh.current = update

    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      update()
    })
    observer.observe(el)
    document.addEventListener('visibilitychange', update)
    reduced.addEventListener('change', update)
    draw()

    return () => {
      cancelAnimationFrame(raf)
      observer.disconnect()
      document.removeEventListener('visibilitychange', update)
      reduced.removeEventListener('change', update)
      refresh.current = () => {}
      gl.deleteBuffer(buffer)
      gl.deleteProgram(program)
      gl.deleteShader(vertex)
      gl.deleteShader(fragment)
    }
  }, [])

  return (
    <span className="ask-orb" data-active={active || undefined}>
      {failed ? <span className="ask-orb__fallback" /> : <canvas ref={canvas} className="ask-orb__canvas" />}
    </span>
  )
}
