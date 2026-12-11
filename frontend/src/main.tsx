import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { SessionProvider } from './session/SessionContext'
import { applyTheme, getTheme } from './lib/theme'
// Self-hosted typefaces (no external requests): Inter for the interface and
// JetBrains Mono for financial figures.
import '@fontsource-variable/inter'
import '@fontsource-variable/jetbrains-mono'
import './i18n'
import './index.css'

const container = document.getElementById('root')
if (container === null) {
  throw new Error('Root container element was not found.')
}

// Synchronise the document theme with the value resolved at module load time.
applyTheme(getTheme())

createRoot(container).render(
  <StrictMode>
    <BrowserRouter>
      <SessionProvider>
        <App />
      </SessionProvider>
    </BrowserRouter>
  </StrictMode>,
)
