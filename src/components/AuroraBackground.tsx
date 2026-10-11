import { Aurora, Shader } from 'shaders/react'

// The Aurora shader from the shaders package, in the brand blue, green and
// cyan in place of Aurora's default purple, green and blue. Not on the page at
// the moment (it was the footer's glow on touch screens; removed for
// legibility). Needs WebGPU; reports back through onUnavailable.
export default function AuroraBackground({ onUnavailable }: { onUnavailable: () => void }) {
  return (
    <Shader disableTelemetry className="absolute inset-0" onUnavailable={onUnavailable}>
      <Aurora colorA="#0277CC" colorB="#45CCA7" colorC="#00FFE1" />
    </Shader>
  )
}
