import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'

// Ask the browser not to clear the saved workouts when the phone runs low on space.
void navigator.storage?.persist?.()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
