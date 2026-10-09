import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'

/*
 * Soft contact shadow, baked from below.
 *
 * Follows its caster and re-bakes only when the caster's silhouette changes
 * (signalled by `caster.userData.poseVersion`), so a parked object costs one
 * bake and a moving one a bake per frame.
 *
 * Renders the casters' depth from a camera looking up from the ground, turns
 * nearness-to-ground into opacity, then blurs it at two scales: a tight
 * contact shadow under the tyres and a wide, soft occlusion under the body.
 * Unlike drei's <ContactShadows>, the blur runs in its own screen-space pass,
 * so it works wherever the shadow is placed in the world.
 */

const FULLSCREEN_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`

function createBlurMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { tMap: { value: null }, uDir: { value: new THREE.Vector2() } },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: /* glsl */ `
      uniform sampler2D tMap;
      uniform vec2 uDir;
      varying vec2 vUv;
      void main() {
        vec4 sum = texture2D(tMap, vUv) * 0.2270270270;
        sum += texture2D(tMap, vUv + uDir * 1.3846153846) * 0.3162162162;
        sum += texture2D(tMap, vUv - uDir * 1.3846153846) * 0.3162162162;
        sum += texture2D(tMap, vUv + uDir * 3.2307692308) * 0.0702702703;
        sum += texture2D(tMap, vUv - uDir * 3.2307692308) * 0.0702702703;
        gl_FragColor = sum;
      }
    `,
    depthTest: false,
    depthWrite: false,
  })
}

/** Layer used to render only the casters into the shadow. */
const SHADOW_CASTER_LAYER = 1

export interface ContactShadowProps {
  /** Subtree that casts the shadow. Descendants with `userData.noShadow` are skipped. */
  caster: React.RefObject<THREE.Object3D | null>
  /** Shadow centre relative to the caster's position; y is the height above the ground. */
  offset?: [number, number, number]
  /** World-space size of the shadow area along X. */
  width: number
  /** World-space size of the shadow area along Z. */
  depth: number
  /** Height above the ground beyond which objects no longer cast. */
  far: number
  blur?: number
  opacity?: number
  color?: string
  resolution?: number
  /**
   * Ground offset per unit of height (x, z): tilts the projection so taller
   * parts cast further from the light, like a soft key-light shadow.
   */
  skew?: [number, number]
}

export function ContactShadow({
  caster,
  offset = [0, 0.01, 0],
  width,
  depth,
  far,
  blur = 2.5,
  opacity = 0.6,
  color = '#000000',
  resolution = 512,
  skew = [0, 0],
}: ContactShadowProps) {
  const [skewX, skewZ] = skew
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const invalidate = useThree((s) => s.invalidate)
  const mesh = useRef<THREE.Mesh>(null)

  const r = useMemo(() => {
    const w = width
    const d = depth
    const height = Math.round((resolution * d) / w)
    const opts = { depthBuffer: true }
    const rtA = new THREE.WebGLRenderTarget(resolution, height, opts)
    const rtB = new THREE.WebGLRenderTarget(resolution, height, { ...opts, depthBuffer: false })
    const rtWide = new THREE.WebGLRenderTarget(resolution, height, { ...opts, depthBuffer: false })

    // Looking straight up: image x → world +X, image y → world +Z.
    const camera = new THREE.OrthographicCamera(-w / 2, w / 2, d / 2, -d / 2, 0, far)
    camera.rotation.x = Math.PI / 2
    camera.layers.set(SHADOW_CASTER_LAYER)
    // Shear in view space: view x/y are world x/z, and -view z is height.
    camera.projectionMatrix.multiply(new THREE.Matrix4().set(1, 0, -skewX, 0, 0, 1, -skewZ, 0, 0, 0, 1, 0, 0, 0, 0, 1))
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()

    const depthMaterial = new THREE.ShaderMaterial({
      vertexShader: /* glsl */ `
        void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: /* glsl */ `
        void main() {
          // Orthographic depth is linear: 0 at the ground, 1 at "far".
          // Darkest at the contact patches, still present under the tallest parts.
          float a = 1.0 - 0.75 * gl_FragCoord.z;
          gl_FragColor = vec4(1.0, 1.0, 1.0, a);
        }
      `,
      // The depth test keeps the surface nearest the ground (nearest this upward camera).
      blending: THREE.NoBlending,
      depthTest: true,
      depthWrite: true,
      side: THREE.DoubleSide,
    })

    const blurMaterial = createBlurMaterial()
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blurMaterial)
    const quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)

    const display = new THREE.ShaderMaterial({
      uniforms: {
        tMap: { value: rtA.texture },
        tWide: { value: rtWide.texture },
        uColor: { value: new THREE.Color(color) },
        uOpacity: { value: opacity },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D tMap;
        uniform sampler2D tWide;
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          // The capture's v axis runs along world +Z; the ground plane's runs along -Z.
          vec2 uv = vec2(vUv.x, 1.0 - vUv.y);
          float contact = texture2D(tMap, uv).a;
          float wide = texture2D(tWide, uv).a;
          // Screen-combine the two scales, then fade the edges so no border shows.
          float a = 1.0 - (1.0 - contact) * (1.0 - wide * 0.75);
          vec2 e = smoothstep(0.0, 0.15, vUv) * smoothstep(0.0, 0.15, 1.0 - vUv);
          a *= uOpacity * e.x * e.y;
          gl_FragColor = vec4(uColor, a);
          #include <colorspace_fragment>
        }
      `,
      transparent: true,
      depthWrite: false,
    })

    return {
      rtA,
      rtB,
      rtWide,
      camera,
      depthMaterial,
      blurMaterial,
      quad,
      quadCamera,
      display,
      texel: new THREE.Vector2(1 / resolution, 1 / height),
    }
  }, [width, depth, far, resolution, color, opacity, skewX, skewZ])

  // What was last baked: a rebuild or a new caster pose triggers a fresh bake,
  // even in on-demand rendering where no further frames may follow.
  const baked = useRef<{ resources: typeof r | null; version: unknown }>({ resources: null, version: undefined })
  const casterPosition = useMemo(() => new THREE.Vector3(), [])

  useEffect(() => {
    invalidate()
    return () => {
      r.rtA.dispose()
      r.rtB.dispose()
      r.rtWide.dispose()
      r.depthMaterial.dispose()
      r.blurMaterial.dispose()
      r.quad.geometry.dispose()
      r.display.dispose()
    }
  }, [r, invalidate])

  useFrame(() => {
    const c = caster.current
    if (!c || !mesh.current) return
    const version = c.userData.poseVersion ?? 0
    if (baked.current.resources === r && baked.current.version === version) return
    baked.current = { resources: r, version }

    c.traverse((o) => {
      if (!o.userData.noShadow) o.layers.enable(SHADOW_CASTER_LAYER)
    })
    c.updateWorldMatrix(true, false)
    c.getWorldPosition(casterPosition)
    const x = casterPosition.x + offset[0]
    const z = casterPosition.z + offset[2]
    mesh.current.position.set(x, offset[1], z)
    r.camera.position.set(x, offset[1], z)
    r.camera.updateMatrixWorld()

    const prevTarget = gl.getRenderTarget()
    const prevOverride = scene.overrideMaterial
    const prevBackground = scene.background
    const prevAutoClear = gl.autoClear
    const prevClearColor = gl.getClearColor(new THREE.Color())
    const prevClearAlpha = gl.getClearAlpha()

    mesh.current.visible = false
    scene.overrideMaterial = r.depthMaterial
    scene.background = null
    gl.autoClear = true
    gl.setClearColor(0x000000, 0)

    gl.setRenderTarget(r.rtA)
    gl.render(scene, r.camera)

    // Separable Gaussian: horizontal into the scratch target, vertical into `dst`.
    const pass = (src: THREE.WebGLRenderTarget, dst: THREE.WebGLRenderTarget, amount: number) => {
      r.blurMaterial.uniforms.tMap.value = src.texture
      r.blurMaterial.uniforms.uDir.value.set(r.texel.x * amount, 0)
      gl.setRenderTarget(r.rtB)
      gl.render(r.quad, r.quadCamera)
      r.blurMaterial.uniforms.tMap.value = r.rtB.texture
      r.blurMaterial.uniforms.uDir.value.set(0, r.texel.y * amount)
      gl.setRenderTarget(dst)
      gl.render(r.quad, r.quadCamera)
    }
    // Contact: a tight blur and a finer one for a smooth penumbra.
    pass(r.rtA, r.rtA, blur)
    pass(r.rtA, r.rtA, blur * 0.5)
    // Occlusion: the contact shadow spread much wider.
    pass(r.rtA, r.rtWide, blur * 4)
    pass(r.rtWide, r.rtWide, blur * 3)
    pass(r.rtWide, r.rtWide, blur * 1.5)

    gl.setRenderTarget(prevTarget)
    gl.setClearColor(prevClearColor, prevClearAlpha)
    gl.autoClear = prevAutoClear
    scene.overrideMaterial = prevOverride
    scene.background = prevBackground
    mesh.current.visible = true
  }, -0.5)

  return (
    <mesh ref={mesh} rotation={[-Math.PI / 2, 0, 0]} material={r.display} renderOrder={1}>
      <planeGeometry args={[width, depth]} />
    </mesh>
  )
}
