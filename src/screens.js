// The name of the app and its screens, in the order the menu lists them. The browser and
// the local server both read this list: a new screen is added here, with its icon in
// components/AppMenu.jsx and what it shows in main.jsx.
export const APP_NAME = 'FinanzUp'

export const SCREENS = [
  { path: '/', label: 'Portfolio' },
  { path: '/credit-card', label: 'Tarjetas de crédito' },
  { path: '/accounts', label: 'Cuentas' },
  { path: '/expenses', label: 'Gestor de gastos' },
  { path: '/budget', label: 'Presupuesto' },
  { path: '/categories', label: 'Categorías' },
  { path: '/settings', label: 'Configuración' },
]

// The public repository on GitHub: its releases carry the executable.
export const APP_REPO = 'francofallatti/finanzup'
