import { Construction } from 'lucide-react'
import AppMenu, { MenuButton, useAppMenu } from './components/AppMenu.jsx'

// A screen that is in the menu but not built yet: `path` is its address, `title` its name
// and `description` what it is going to have.
export default function ComingSoonApp({ path, title, description }) {
  const menu = useAppMenu()

  return (
    <div className="app">
      <AppMenu menu={menu} current={path} />
      <header className="header">
        <div className="header__aside">
          <MenuButton menu={menu} />
        </div>
        <div className="header__total">
          <span className="label">{title}</span>
        </div>
      </header>

      <section className="coming-soon">
        <Construction size={36} />
        <h1>Todavía no está implementada</h1>
        <p>{description}</p>
      </section>
    </div>
  )
}
