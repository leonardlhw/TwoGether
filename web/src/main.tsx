import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { applyTheme, loadTheme } from './lib/theme'
import { applyIcon } from './lib/appIcon'
import './styles.css'

applyTheme(loadTheme())
applyIcon()

// Feel like an app, not a web page: no pinch zoom (iPhone Safari ignores the viewport setting for
// this, so stop its zoom gestures directly). Double-tap zoom is already off via touch-action.
const noZoom = (e: Event) => e.preventDefault()
document.addEventListener('gesturestart', noZoom, { passive: false })
document.addEventListener('gesturechange', noZoom, { passive: false })
document.addEventListener('touchmove', (e) => e.touches.length > 1 && e.preventDefault(), { passive: false })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
