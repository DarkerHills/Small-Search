import { RoundedBox } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { easeOutCubic, progress } from '../../delivery-hero/lib/math'
import { useTimeline } from '../../delivery-hero/lib/timelineContext'
import { HUB } from './config'
import { T } from './timeline'

/** The roof sign: the brand's "S" in teal on a dark tile. */
function createLogoTexture() {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#0f1716'
  ctx.beginPath()
  ctx.roundRect(16, 16, size - 32, size - 32, 36)
  ctx.fill()
  ctx.lineWidth = 6
  ctx.strokeStyle = 'rgba(0, 224, 176, 0.55)'
  ctx.stroke()
  ctx.fillStyle = '#00e0b0'
  ctx.shadowColor = 'rgba(0, 224, 176, 0.9)'
  ctx.shadowBlur = 24
  ctx.font = '800 168px "Manrope Variable", Manrope, ui-sans-serif, system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('S', size / 2, size / 2 + 8)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

/**
 * The provider's warehouse: a low block with lit windows along the avenue,
 * two loading bays with warm light spilling out, a teal trim and the brand
 * sign glowing on the roof.
 */
export function Hub() {
  const timeline = useTimeline()
  const materials = useMemo(() => {
    const logo = createLogoTexture()
    return {
      body: new THREE.MeshStandardMaterial({ color: '#1e2524', roughness: 0.75, metalness: 0.1 }),
      roof: new THREE.MeshStandardMaterial({ color: '#252d2c', roughness: 0.8 }),
      trim: new THREE.MeshStandardMaterial({ color: '#17594b', emissive: '#00e0b0', emissiveIntensity: 0.9 }),
      window: new THREE.MeshStandardMaterial({ color: '#3a2c18', emissive: '#ffc979', emissiveIntensity: 1.2 }),
      bay: new THREE.MeshStandardMaterial({ color: '#2a2016', emissive: '#ffb45e', emissiveIntensity: 0.9 }),
      logo: new THREE.MeshStandardMaterial({ map: logo, emissiveMap: logo, emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.4 }),
    }
  }, [])
  useEffect(
    () => () => {
      materials.logo.map?.dispose()
      Object.values(materials).forEach((m) => m.dispose())
    },
    [materials],
  )

  // The sign and trim light up as the map opens.
  useFrame(() => {
    const on = easeOutCubic(progress(timeline.current.loop, T.hub, 0.8))
    materials.logo.emissiveIntensity = 1.1 * on
    materials.trim.emissiveIntensity = 0.9 * on
  })

  const [cx, cz] = HUB.center
  const [hx, hz] = HUB.half
  const h = HUB.height
  const front = cx + hx
  return (
    <group>
      <RoundedBox args={[hx * 2, h, hz * 2]} radius={0.06} smoothness={2} position={[cx, h / 2, cz]} material={materials.body} />
      <mesh position={[cx, h + 0.04, cz]} material={materials.roof}>
        <boxGeometry args={[hx * 2 - 0.1, 0.08, hz * 2 - 0.1]} />
      </mesh>
      {/* Teal trim around the roof edge */}
      {[
        [cx, cz + hz, hx * 2, 0.04],
        [cx, cz - hz, hx * 2, 0.04],
      ].map(([x, z, w, d], i) => (
        <mesh key={`tz${i}`} position={[x, h + 0.09, z]} material={materials.trim}>
          <boxGeometry args={[w, 0.04, d]} />
        </mesh>
      ))}
      {[cx + hx, cx - hx].map((x, i) => (
        <mesh key={`tx${i}`} position={[x, h + 0.09, cz]} material={materials.trim}>
          <boxGeometry args={[0.04, 0.04, hz * 2]} />
        </mesh>
      ))}
      {/* Roof sign, turned to read upright from the camera */}
      <mesh position={[cx, h + 0.1, cz]} rotation={[-Math.PI / 2, 0, Math.PI / 4]} material={materials.logo}>
        <planeGeometry args={[1.9, 1.9]} />
      </mesh>
      {/* Lit window band on the two faces the camera sees */}
      <mesh position={[cx, h * 0.7, cz + hz + 0.005]} material={materials.window}>
        <boxGeometry args={[hx * 1.6, 0.16, 0.01]} />
      </mesh>
      <mesh position={[front + 0.005, h * 0.7, cz]} material={materials.window}>
        <boxGeometry args={[0.01, 0.16, 0.5]} />
      </mesh>
      {/* Loading bays, either side of the window, glowing warm */}
      {[-1.1, 1.1].map((z) => (
        <mesh key={z} position={[front + 0.006, 0.55, cz + z]} material={materials.bay}>
          <boxGeometry args={[0.01, 0.95, 1.1]} />
        </mesh>
      ))}
    </group>
  )
}
