import { useCallback, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import AppMenu, { MenuButton, useAppMenu } from './components/AppMenu.jsx'
import CategoryChart from './components/movements/CategoryChart.jsx'
import DailyChart from './components/movements/DailyChart.jsx'
import MovementModal from './components/movements/MovementModal.jsx'
import MovementsList from './components/movements/MovementsList.jsx'
import { deleteItems, saveItem, updateItem } from './services/dataStore.js'
import { addMonths, monthOf } from './utils/cards.js'
import { formatARS, formatMonth } from './utils/format.js'
import { monthMovements, movementTotals } from './utils/movements.js'
import { localDay } from './utils/validation.js'

// 'dic 26', from '2026-12'.
const monthLabel = (month) => formatMonth(new Date(`${month}-15T12:00`))

// The expense manager (/expenses): what came in and what went out in a month, day by day
// and by category. It keeps its own document (movements.json); the categories are only read.
export default function ExpensesApp({ initial }) {
  const [movements, setMovements] = useState(initial.movements)
  const { categories } = initial
  // The movements are in pesos, so they go through accounts in pesos.
  const pesoAccounts = useMemo(
    () => initial.accounts.filter((account) => account.currency === 'ARS'),
    [initial.accounts],
  )
  const today = localDay()
  const currentMonth = monthOf(today)
  // The month on screen, as 'YYYY-MM'.
  const [month, setMonth] = useState(currentMonth)
  // null when closed; `movement` is the one being edited and `type` what a new one starts as.
  const [modal, setModal] = useState(null)
  const menu = useAppMenu()
  const closeModal = useCallback(() => setModal(null), [])

  const shown = useMemo(() => monthMovements(movements, month), [movements, month])
  const totals = useMemo(() => movementTotals(shown), [shown])

  const saveMovement = async (movement) => {
    if (modal.movement) {
      const { id, ...fields } = movement
      await updateItem('/api/movements', id, {
        ...fields,
        categoryId: fields.categoryId ?? null,
        accountId: fields.accountId ?? null,
      })
      setMovements((prev) => prev.map((item) => (item.id === id ? movement : item)))
    } else {
      await saveItem('/api/movements', movement)
      setMovements((prev) => [...prev, movement])
    }
    // Dated in another month, it would not be in sight.
    setMonth(monthOf(movement.date))
    setModal(null)
  }

  const deleteMovement = async (id) => {
    await deleteItems('/api/movements', [id])
    setMovements((prev) => prev.filter((movement) => movement.id !== id))
  }

  return (
    <div className="app">
      <AppMenu menu={menu} current="/expenses" />
      <header className="header">
        <div className="header__aside">
          <MenuButton menu={menu} />
        </div>

        <div className="header__total">
          <div className="budget-month">
            <button type="button" className="icon-button" aria-label="Mes anterior" onClick={() => setMonth(addMonths(month, -1))}>
              <ChevronLeft size={18} />
            </button>
            <span className="label">Saldo de {monthLabel(month)}</span>
            <button
              type="button"
              className="icon-button"
              aria-label="Mes siguiente"
              disabled={month >= currentMonth}
              onClick={() => setMonth(addMonths(month, 1))}
            >
              <ChevronRight size={18} />
            </button>
          </div>
          <div className="header__value">
            <strong>{formatARS(totals.balance)}</strong>
          </div>
          <span className="label">
            {shown.length === 0
              ? 'Sin movimientos en el mes'
              : `Lo que entró menos lo que salió, en ${shown.length} ${shown.length === 1 ? 'movimiento' : 'movimientos'}`}
          </span>
        </div>

        <div className="gain-card gain-card--neutral">
          <span className="label">Gastos del mes</span>
          <strong>{formatARS(totals.expense)}</strong>
          <dl className="gain-card__breakdown">
            <div>
              <dt>Ingresos del mes</dt>
              <dd className="up">{formatARS(totals.income)}</dd>
            </div>
          </dl>
        </div>
      </header>

      <section className="charts">
        <DailyChart movements={shown} month={month} />
        <CategoryChart movements={shown} categories={categories} />
      </section>

      <MovementsList
        movements={shown}
        categories={categories}
        accounts={pesoAccounts}
        onAdd={(type) => setModal({ movement: null, type })}
        onEdit={(movement) => setModal({ movement })}
        onDelete={deleteMovement}
      />

      {modal && (
        <MovementModal
          categories={categories}
          accounts={pesoAccounts}
          initialType={modal.type}
          editing={modal.movement}
          today={today}
          onSubmit={saveMovement}
          onClose={closeModal}
        />
      )}
    </div>
  )
}
