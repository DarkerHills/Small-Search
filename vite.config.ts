import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  build: {
    target: 'es2020',
    // three.js lives in its own lazily-loaded chunk, so a larger limit is expected.
    chunkSizeWarningLimit: 1100,
  },
})
