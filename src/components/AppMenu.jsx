import { useCallback, useEffect, useState } from 'react'
import { ChartColumn, ChartPie, ChartSpline, CreditCard, Landmark, PanelLeft, Settings, Tags, Target, Wallet, X } from 'lucide-react'
import { APP_NAME, SCREENS } from '../screens.js'

// The icon of each screen (SCREENS, in screens.js) in the menu.
export const SCREEN_ICONS = {
  '/': Wallet,
  '/credit-card': CreditCard,
  '/accounts': Landmark,
  '/portfolio': ChartPie,
  '/budget': Target,
  '/categories': Tags,
  '/stats': ChartColumn,
  '/settings': Settings,
}

export const STATUS_LABELS = {
  live: 'En vivo',
  connecting: 'Conectando…',
  idle: 'Sin activos',
  offline: 'Sin conexión',
  partial: 'Parcial',
  error: 'Error',
  disabled: 'Sin key',
}

export const STATUS_COLORS = {
  live: 'var(--up)',
  connecting: 'var(--accent)',
  idle: 'var(--muted)',
  offline: 'var(--down)',
  partial: 'var(--accent)',
  error: 'var(--down)',
  disabled: 'var(--muted)',
}

// The color of the mark on the menu button while the menu is closed: red when a connection
// is down, amber when it works in part, none (null) while all is well.
const alertColor = (connections) => {
  const statuses = connections.map((connection) => connection.status)
  if (statuses.some((status) => status === 'error' || status === 'offline')) return STATUS_COLORS.error
  return statuses.includes('partial') ? STATUS_COLORS.partial : null
}

// In a wide window the menu pushes the page aside; in a narrow one it opens over it.
const isWide = () => window.matchMedia('(min-width: 1100px)').matches

const MENU_KEY = 'menu-open'
const savedOpen = () => {
  try {
    return localStorage.getItem(MENU_KEY) === 'true'
  } catch {
    return false
  }
}

// Whether the side menu is open, for the MenuButton and the AppMenu of a screen:
// `{ open, toggle, close }`. It starts closed and remembers how it was left, except in a
// narrow window, where it covers the screen and always starts closed.
// The page makes room for it through a class on <body>.
export function useAppMenu() {
  const [open, setOpen] = useState(() => savedOpen() && isWide())

  useEffect(() => {
    document.body.classList.toggle('menu-open', open)
    return () => document.body.classList.remove('menu-open')
  }, [open])

  const change = useCallback((next) => {
    setOpen(next)
    try {
      localStorage.setItem(MENU_KEY, String(next))
    } catch {
      // Without storage it just starts closed next time.
    }
  }, [])
  const toggle = useCallback(() => change(!open), [change, open])
  const close = useCallback(() => change(false), [change])

  return { open, toggle, close }
}

// The button that opens and closes the menu. While it is closed, a mark tells that one of
// the `connections` has a problem.
export function MenuButton({ menu, connections = [] }) {
  const alert = menu.open ? null : alertColor(connections)
  const label = menu.open ? 'Ocultar el menú' : 'Mostrar el menú'
  return (
    <button
      type="button"
      className="menu-button"
      aria-label={label}
      aria-expanded={menu.open}
      aria-controls="app-menu"
      title={alert ? `${label} (hay una conexión con problemas)` : label}
      onClick={menu.toggle}
    >
      <PanelLeft size={18} />
      {alert && <span className="menu-button__alert" style={{ background: alert }} />}
    </button>
  )
}

// One of the services the screen talks to, with how it is doing.
// `label` replaces the usual text of the status, `detail` goes under it and `hint` is the
// tooltip. `action` (`{ label, icon, onClick }`) adds a button, as the one for the key.
function Connection({ name, source, status, label, detail, hint, action }) {
  const Icon = action?.icon
  return (
    <li className="connection" title={hint}>
      <span className="connection__dot" style={{ background: STATUS_COLORS[status] }} />
      <span className="connection__name">
        {name} <span className="muted">· {source}</span>
      </span>
      <span className="connection__status">{label ?? STATUS_LABELS[status]}</span>
      {detail && <span className="connection__detail">{detail}</span>}
      {action && (
        <button type="button" className="connection__action" onClick={action.onClick}>
          {Icon && <Icon size={13} />} {action.label}
        </button>
      )}
    </li>
  )
}

// The side menu of every screen: the screens to go to (`current` is the path of this one)
// and, at the bottom, the `connections` of this screen:
// `[{ name, source, status, label?, detail?, hint?, action? }]`, with `status` one of STATUS_LABELS.
// `menu` comes from useAppMenu.
export default function AppMenu({ menu, current, connections = [] }) {
  return (
    <>
      <aside id="app-menu" className={`app-menu${menu.open ? ' is-open' : ''}`} aria-label="Menú">
        <div className="app-menu__brand">
          <span className="app-menu__name">
            <ChartSpline size={20} />
            <strong>{APP_NAME}</strong>
          </span>
          <button type="button" className="icon-button" aria-label="Ocultar el menú" onClick={menu.close}>
            <X size={18} />
          </button>
        </div>

        <nav className="app-menu__nav" aria-label="Pantallas">
          {SCREENS.map(({ path, label }) => {
            const Icon = SCREEN_ICONS[path]
            return (
              <a
                key={path}
                href={path}
                className={`app-menu__link${path === current ? ' is-current' : ''}`}
                aria-current={path === current ? 'page' : undefined}
              >
                <Icon size={16} /> {label}
              </a>
            )
          })}
        </nav>

        {connections.length > 0 && (
          <div className="app-menu__foot">
            <span className="app-menu__label">Conexiones</span>
            <ul className="app-menu__connections">
              {connections.map((connection) => (
                <Connection key={connection.name} {...connection} />
              ))}
            </ul>
          </div>
        )}
      </aside>
      {/* Only shown in a narrow window, where the menu covers the screen. */}
      {menu.open && <div className="app-menu__backdrop" onClick={menu.close} />}
    </>
  )
}
