import { Aurora, Shader } from 'shaders/react'

// Loaded on demand by the footer on touch screens. Needs WebGPU; reports back
// through onUnavailable so the footer keeps its static glow.
// Colors are the brand blue, green and cyan in place of Aurora's default
// purple, green and blue.
export default function AuroraBackground({ onUnavailable }: { onUnavailable: () => void }) {
  return (
    <Shader disableTelemetry className="absolute inset-0" onUnavailable={onUnavailable}>
      <Aurora colorA="#0277CC" colorB="#45CCA7" colorC="#00FFE1" />
    </Shader>
  )
}
