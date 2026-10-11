import { ChromaFlow, Shader } from 'shaders/react'

// Loaded on demand by the footer on screens with a mouse: liquid colour that
// follows the pointer. Needs WebGPU; reports back through onUnavailable (no
// WebGPU, or the GPU device was lost), in which case the footer has no live glow.
export default function ChromaFlowBackground({ onUnavailable }: { onUnavailable: () => void }) {
  return (
    <Shader disableTelemetry className="absolute inset-0" onUnavailable={onUnavailable}>
      <ChromaFlow
        baseColor="#45CCA7"
        upColor="#00FFE1"
        downColor="#37A386"
        leftColor="#0277CC"
        rightColor="#B8FFEF"
        intensity={1.5}
        radius={4}
      />
    </Shader>
  )
}
