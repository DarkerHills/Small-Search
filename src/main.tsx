import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Inter with its optical-size axis, as Paper renders it, so text wraps where the design does.
import '@fontsource-variable/inter/opsz.css'
import '@fontsource-variable/manrope'
import './index.css'
import App from './App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
