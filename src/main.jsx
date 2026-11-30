import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { loadCardData, loadData } from './services/dataStore.js'
import { setFinnhubKey } from './services/finnhubQuotes.js'
import './App.css'

const root = createRoot(document.getElementById('root'))

// The app has two screens and no router: the address picks one. Each is loaded on its
// own, with its own documents, so neither carries the other.
const SCREENS = {
  '/credit-card': async () => {
    const [{ default: CreditCardsApp }, data] = await Promise.all([import('./CreditCardsApp.jsx'), loadCardData()])
    document.title = 'Tarjetas · Portfolio Tracker'
    return <CreditCardsApp initial={data} />
  },
  '/': async () => {
    const [{ default: App }, { settings, ...data }] = await Promise.all([import('./App.jsx'), loadData()])
    setFinnhubKey(settings.finnhubKey)
    return <App initial={data} keyAsked={settings.keyAsked} />
  },
}
const path = window.location.pathname.replace(/\/+$/, '') || '/'

// The data is read from the local server on start, not built into the app: the same
// build works for any portfolio and carries none.
;(SCREENS[path] ?? SCREENS['/'])()
  .then((screen) => root.render(<StrictMode>{screen}</StrictMode>))
  .catch((error) => {
    root.render(
      <div className="load-error">
        <h1>No se pudieron cargar tus datos</h1>
        <p>{error.message}</p>
        <p>Si un archivo de datos quedó roto, restaurá un backup (ver README).</p>
      </div>,
    )
  })
