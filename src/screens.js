// The name of the app and its screens, in the order the menu lists them. The browser and
// the local server both read this list: a new screen is added here, with its icon in
// components/AppMenu.jsx and what it shows in main.jsx. The first one is the home ('/'),
// which is also what any address that isn't a screen shows.
export const APP_NAME = 'FinanzUp'

export const SCREENS = [
  { path: '/', label: 'Gestor de gastos' },
  { path: '/accounts', label: 'Cuentas' },
  { path: '/credit-card', label: 'Tarjetas de crédito' },
  { path: '/budget', label: 'Presupuesto' },
  { path: '/categories', label: 'Categorías' },
  { path: '/stats', label: 'Estadísticas' },
  { path: '/portfolio', label: 'Portfolio' },
  { path: '/settings', label: 'Configuración' },
]

// The public repository on GitHub: its releases carry the executable.
export const APP_REPO = 'francofallatti/finanzup'
