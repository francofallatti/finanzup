import { useCallback, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import AppMenu, { MenuButton, useAppMenu } from './components/AppMenu.jsx'
import BackupModal from './components/BackupModal.jsx'
import CategoryChart from './components/movements/CategoryChart.jsx'
import DailyChart from './components/movements/DailyChart.jsx'
import MovementModal from './components/movements/MovementModal.jsx'
import MovementsList from './components/movements/MovementsList.jsx'
import { deleteItems, learnKeyword, restoreBackup, saveItem, updateItem } from './services/dataStore.js'
import { useCardDollars } from './hooks/useCardDollars.js'
import { addMonths, monthOf, paymentMovements } from './utils/cards.js'
import { formatIn, formatMonth } from './utils/format.js'
import { MOVEMENT_CURRENCIES, inCurrency, monthMovements, totalsByCurrency } from './utils/movements.js'
import { localDay } from './utils/validation.js'

// 'dic 26', from '2026-12'.
const monthLabel = (month) => formatMonth(new Date(`${month}-15T12:00`))

// The expense manager (/expenses): what came in and what went out in a month, day by day
// and by category, in pesos and in dollars, each on its own. It keeps its own document
// (movements.json); the categories and the accounts are only read. The payments of card
// statements that were sent here (`expenses` in the payment) show as expenses too: they are
// not saved as movements, and are changed from the cards screen.
export default function ExpensesApp({ initial }) {
  const [movements, setMovements] = useState(initial.movements)
  const { accounts, cards, cardExpenses } = initial
  // Only read, but for the keyword a movement teaches the category it was filed under by hand.
  const [categories, setCategories] = useState(initial.categories)
  const today = localDay()
  const currentMonth = monthOf(today)
  // The month on screen, as 'YYYY-MM'.
  const [month, setMonth] = useState(currentMonth)
  // null when closed; `movement` is the one being edited and `type` what a new one starts as.
  const [modal, setModal] = useState(null)
  const menu = useAppMenu()
  const closeModal = useCallback(() => setModal(null), [])
  const [backupOpen, setBackupOpen] = useState(false)
  const closeBackup = useCallback(() => setBackupOpen(false), [])
  // The currency the charts show, when the month has movements in both.
  const [chartCurrency, setChartCurrency] = useState('ARS')

  const { dollars } = useCardDollars(cards, cardExpenses)
  const fromCards = useMemo(
    () =>
      paymentMovements(cards, cardExpenses, today, dollars).map((movement) => ({
        ...movement,
        description: movement.expense
          ? `${movement.expense.description}${
              movement.expense.installments > 1 ? ` · cuota ${movement.number}/${movement.expense.installments}` : ''
            }`
          : movement.carried
            ? `Saldo del resumen anterior de ${movement.card.name}`
            : `Pago ${movement.card.name} · resumen de ${monthLabel(movement.month)}`,
      })),
    [cards, cardExpenses, today, dollars],
  )
  const shown = useMemo(() => monthMovements([...movements, ...fromCards], month), [movements, fromCards, month])
  const totals = useMemo(() => totalsByCurrency(shown), [shown])
  // The currencies the month has movements in: pesos alone when it has none.
  const used = MOVEMENT_CURRENCIES.filter((currency) => inCurrency(shown, currency).length > 0)
  const currencies = used.length ? used : ['ARS']
  // Pesos and dollars are never added: '$ 150.000 y US$25.00'.
  const split = (field) => currencies.map((currency) => formatIn(totals[currency][field], currency)).join(' y ')
  const charted = currencies.includes(chartCurrency) ? chartCurrency : currencies[0]
  const chartMovements = useMemo(() => inCurrency(shown, charted), [shown, charted])
  const chartToggle = currencies.length > 1 && (
    <div className="segmented" role="group" aria-label="Moneda del gráfico">
      {currencies.map((currency) => (
        <button key={currency} type="button" aria-pressed={charted === currency} onClick={() => setChartCurrency(currency)}>
          {currency}
        </button>
      ))}
    </div>
  )

  // `learn` (optional) is the keyword its category keeps: saved first, so that if it can't
  // be, nothing was.
  const saveMovement = async (movement, { learn } = {}) => {
    if (learn) setCategories(await learnKeyword(categories, learn))
    if (modal.movement) {
      const { id, ...fields } = movement
      await updateItem('/api/movements', id, {
        ...fields,
        categoryId: fields.categoryId ?? null,
        accountId: fields.accountId ?? null,
        currency: fields.currency ?? null,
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

  // Replaces every movement with the ones in a backup.
  const restore = async (backup) => {
    await restoreBackup(backup)
    setMovements(backup.movements)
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
            <strong>{split('balance')}</strong>
          </div>
          <span className="label">
            {shown.length === 0
              ? 'Sin movimientos en el mes'
              : `Lo que entró menos lo que salió, en ${shown.length} ${shown.length === 1 ? 'movimiento' : 'movimientos'}`}
          </span>
        </div>

        <div className="gain-card gain-card--neutral">
          <span className="label">Gastos del mes</span>
          <strong>{split('expense')}</strong>
          <dl className="gain-card__breakdown">
            <div>
              <dt>Ingresos del mes</dt>
              <dd className="up">{split('income')}</dd>
            </div>
          </dl>
        </div>
      </header>

      <section className="charts">
        <DailyChart movements={chartMovements} month={month} currency={charted} actions={chartToggle} />
        <CategoryChart movements={chartMovements} categories={categories} currency={charted} actions={chartToggle} />
      </section>

      <MovementsList
        movements={shown}
        categories={categories}
        accounts={accounts}
        onBackup={() => setBackupOpen(true)}
        onAdd={(type) => setModal({ movement: null, type })}
        onEdit={(movement) => setModal({ movement })}
        onDelete={deleteMovement}
      />

      {backupOpen && <BackupModal movements={movements} onRestore={restore} onClose={closeBackup} />}
      {modal && (
        <MovementModal
          categories={categories}
          // One tied to the portfolio takes its balance from there: a movement wouldn't change it.
          accounts={accounts.filter((account) => !account.portfolio)}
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
