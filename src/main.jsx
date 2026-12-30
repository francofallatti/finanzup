import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  loadAccountData,
  loadBudgetData,
  loadCardData,
  loadCategoryData,
  loadData,
  loadMovementData,
  loadSettingsData,
  loadStatsData,
} from './services/dataStore.js'
import { setFinnhubKey } from './services/finnhubQuotes.js'
import { APP_NAME, SCREENS } from './screens.js'
import './App.css'

const root = createRoot(document.getElementById('root'))

// The app has no router: the address picks one of SCREENS. Each is loaded on its own,
// with its own documents, so none carries the others.
const LOADERS = {
  '/credit-card': async () => {
    const [{ default: CreditCardsApp }, data] = await Promise.all([import('./CreditCardsApp.jsx'), loadCardData()])
    return <CreditCardsApp initial={data} />
  },
  '/portfolio': async () => {
    const [{ default: App }, { settings, ...data }] = await Promise.all([import('./App.jsx'), loadData()])
    setFinnhubKey(settings.finnhubKey)
    return <App initial={data} keyAsked={settings.keyAsked} />
  },
  '/': async () => {
    const [{ default: ExpensesApp }, data] = await Promise.all([import('./ExpensesApp.jsx'), loadMovementData()])
    return <ExpensesApp initial={data} />
  },
  '/accounts': async () => {
    const [{ default: AccountsApp }, { settings, ...data }] = await Promise.all([
      import('./AccountsApp.jsx'),
      loadAccountData(),
    ])
    // The accounts tied to the portfolio quote its stocks.
    setFinnhubKey(settings.finnhubKey)
    return <AccountsApp initial={data} />
  },
  '/budget': async () => {
    const [{ default: BudgetApp }, data] = await Promise.all([import('./BudgetApp.jsx'), loadBudgetData()])
    return <BudgetApp initial={data} />
  },
  '/categories': async () => {
    const [{ default: CategoriesApp }, data] = await Promise.all([import('./CategoriesApp.jsx'), loadCategoryData()])
    return <CategoriesApp initial={data} />
  },
  '/stats': async () => {
    const [{ default: StatsApp }, { settings, ...data }] = await Promise.all([import('./StatsApp.jsx'), loadStatsData()])
    // The net worth quotes the stocks of the portfolio.
    setFinnhubKey(settings.finnhubKey)
    return <StatsApp initial={data} />
  },
  '/settings': async () => {
    const [{ default: SettingsApp }, { settings, ...data }] = await Promise.all([
      import('./SettingsApp.jsx'),
      loadSettingsData(),
    ])
    setFinnhubKey(settings.finnhubKey)
    return <SettingsApp initial={data} />
  },
}
// Any other address shows the home, the expense manager ('/expenses', where it used to be, too).
const address = window.location.pathname.replace(/\/+$/, '') || '/'
const path = LOADERS[address] ? address : '/'
// The dev server marks its tabs ('CI · Categorías · FinanzUp'), to tell them from the ones of
// the executable when both are open. A build never has the mark: `DEV` is false in it.
const mark = import.meta.env.DEV ? 'CI · ' : ''
document.title = `${mark}${SCREENS.find((screen) => screen.path === path).label} · ${APP_NAME}`

// The data is read from the local server on start, not built into the app: the same
// build works for any portfolio and carries none.
;LOADERS[path]()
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
