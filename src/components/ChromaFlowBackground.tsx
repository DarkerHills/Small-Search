import { ChromaFlow, Shader } from 'shaders/react'

// Loaded on demand by EarlyAccess. Needs WebGPU; reports back through
// onUnavailable (no WebGPU, or the GPU device was lost) so the section can
// fall back to the static glow.
export default function ChromaFlowBackground({ onUnavailable }: { onUnavailable: () => void }) {
  return (
    <Shader disableTelemetry className="absolute inset-0" onUnavailable={onUnavailable}>
      <ChromaFlow
        baseColor="#45CCA7"
        upColor="#00FFE1"
        downColor="#37A386"
        leftColor="#0277CC"
        rightColor="#B8FFEF"
      />
    </Shader>
  )
}
