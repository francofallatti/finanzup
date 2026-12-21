import { useCallback, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import AppMenu, { MenuButton, useAppMenu } from './components/AppMenu.jsx'
import BackupModal from './components/BackupModal.jsx'
import CategoryChart from './components/movements/CategoryChart.jsx'
import MonthlyChart from './components/movements/MonthlyChart.jsx'
import DailyChart from './components/movements/DailyChart.jsx'
import MovementModal from './components/movements/MovementModal.jsx'
import MovementsList from './components/movements/MovementsList.jsx'
import RecurringDeleteModal from './components/cards/RecurringDeleteModal.jsx'
import { deleteItems, learnKeyword, loadMovements, restoreBackup, saveItem, updateItem } from './services/dataStore.js'
import { useCardDollars } from './hooks/useCardDollars.js'
import { accountEntries, spendingBalances } from './utils/accounts.js'
import { accountPayments, addMonths, monthOf, paymentMovements } from './utils/cards.js'
import { formatIn, formatMonth } from './utils/format.js'
import {
  MOVEMENT_CURRENCIES,
  inCurrency,
  isLastOfRule,
  monthMovements,
  movementRule,
  nowTime,
  totalsByCurrency,
  withPayments,
} from './utils/movements.js'
import { localDay } from './utils/validation.js'

// 'dic 26', from '2026-12'.
const monthLabel = (month) => formatMonth(new Date(`${month}-15T12:00`))

// The expense manager, the home of the app (/): what came in and what went out in a month, day by day
// and by category, in pesos and in dollars, each on its own. It keeps its own document
// (movements.json); the categories and the accounts are only read. The payments of card
// statements that were sent here (`expenses` in the payment) show as expenses too: they are
// not saved as movements, and are changed from the cards screen. The movements that repeat
// (movement-recurring.json) are loaded by the server every month, as plain movements.
// Over the balance of the month goes what the accounts to spend from have (spendingBalances;
// the ones tied to the portfolio and the reserved ones are not there), with a choice: all of them, or one. One
// account narrows everything below to what went through it: the totals, the charts and the list.
export default function ExpensesApp({ initial }) {
  const [movements, setMovements] = useState(initial.movements)
  // The rules of the movements that repeat.
  const [rules, setRules] = useState(initial.repeating)
  const repeatingIds = useMemo(() => new Set(rules.map((rule) => rule.id)), [rules])
  // The movement of a rule that is about to be deleted: it asks whether the rule stops too.
  const [deleting, setDeleting] = useState(null)
  const closeDeleting = useCallback(() => setDeleting(null), [])
  const { accounts, cards, cardExpenses, transfers } = initial
  // 'all', or the id of the account everything on screen is narrowed to.
  const [accountFilter, setAccountFilter] = useState('all')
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
  // What the accounts to spend from have today: their balance, their transfers, the payments
  // of card statements made from them (in pesos) and the movements, each in its currency.
  const balances = useMemo(() => {
    const currencyOf = new Map(accounts.map((account) => [account.id, account.currency]))
    const payments = accountPayments(cards, cardExpenses, today, dollars)
    const entries = accountEntries(payments, movements).filter(
      (entry) => currencyOf.get(entry.accountId) === entry.currency,
    )
    return spendingBalances(accounts, transfers, entries)
  }, [accounts, transfers, cards, cardExpenses, today, dollars, movements])
  const chosen = balances.accounts.find(({ account }) => account.id === accountFilter) ?? null
  // What the accounts have, each currency on its own: of the chosen one, or of all of them.
  const held = chosen
    ? formatIn(chosen.balance, chosen.account.currency)
    : ['ARS', 'USD']
        .filter((currency) => balances.accounts.some(({ account }) => account.currency === currency))
        .map((currency) => formatIn(currency === 'USD' ? balances.usd : balances.pesos, currency))
        .join(' y ')
  // Everything on screen: the movements and the payments of statements, of the chosen account.
  const scoped = useMemo(() => {
    const all = withPayments(movements, fromCards)
    return chosen ? all.filter((movement) => movement.accountId === chosen.account.id) : all
  }, [movements, fromCards, chosen])
  const shown = useMemo(() => monthMovements(scoped, month), [scoped, month])
  const totals = useMemo(() => totalsByCurrency(shown), [shown])
  // The currencies the month has movements in: pesos alone when it has none.
  const used = MOVEMENT_CURRENCIES.filter((currency) => inCurrency(shown, currency).length > 0)
  const currencies = used.length ? used : ['ARS']
  // Pesos and dollars are never added: '$ 150.000 y US$25.00'.
  const split = (field) => currencies.map((currency) => formatIn(totals[currency][field], currency)).join(' y ')
  const charted = currencies.includes(chartCurrency) ? chartCurrency : currencies[0]
  const chartMovements = useMemo(() => inCurrency(shown, charted), [shown, charted])
  // The month before, in the currency of the charts: what each category is compared with.
  const previousMonth = addMonths(month, -1)
  // Every movement in that currency, of any month: the chart of the months and the month before.
  const allCharted = useMemo(() => inCurrency(scoped, charted), [scoped, charted])
  const previousMovements = useMemo(() => monthMovements(allCharted, previousMonth), [allCharted, previousMonth])
  const chartToggle = currencies.length > 1 && (
    <div className="segmented" role="group" aria-label="Moneda del gráfico">
      {currencies.map((currency) => (
        <button key={currency} type="button" aria-pressed={charted === currency} onClick={() => setChartCurrency(currency)}>
          {currency}
        </button>
      ))}
    </div>
  )

  // `repeats`: whether it is loaded again every month. Marking it starts a rule from the
  // movement; unmarking it deletes the rule, and the ones already loaded stay. Editing the
  // last one of a rule changes the rule too, so the next ones follow; an older one doesn't.
  // `learn` (optional) is the keyword its category keeps: saved first, so that if it can't
  // be, nothing was.
  const saveMovement = async (fields, { learn, repeats } = {}) => {
    if (learn) setCategories(await learnKeyword(categories, learn))
    const old = modal.movement
    const rule = old && rules.find((item) => item.id === old.recurringId)
    const starts = repeats && !rule
    const recurringId = starts ? `rec-${crypto.randomUUID()}` : old?.recurringId
    // A new one keeps the time it was loaded at; editing never changes it.
    const time = old ? old.time : nowTime()
    const movement = { ...fields, ...(time && { time }), ...(recurringId && { recurringId }) }
    await storeMovement(movement)

    if (starts) {
      await saveItem('/api/movement-recurring', movementRule(recurringId, movement))
      // Started in a past month, the ones since then are loaded right away.
      const fresh = await loadMovements()
      setMovements(fresh.movements)
      setRules(fresh.repeating)
    } else if (rule && !repeats) {
      await stopRepeating(rule.id)
    } else if (rule && isLastOfRule(movement, movements)) {
      const { id, last, ...changes } = movementRule(rule.id, movement)
      await updateItem('/api/movement-recurring', id, {
        ...changes,
        currency: changes.currency ?? null,
        categoryId: changes.categoryId ?? null,
        accountId: changes.accountId ?? null,
      })
      setRules((prev) => prev.map((item) => (item.id === id ? { ...changes, id, last: item.last } : item)))
    }
    // Dated in another month, it would not be in sight.
    setMonth(monthOf(movement.date))
    setModal(null)
  }

  const stopRepeating = async (id) => {
    await deleteItems('/api/movement-recurring', [id])
    setRules((prev) => prev.filter((rule) => rule.id !== id))
  }

  const storeMovement = async (movement) => {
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
  }

  const deleteMovement = async (id) => {
    await deleteItems('/api/movements', [id])
    setMovements((prev) => prev.filter((movement) => movement.id !== id))
  }

  // Replaces every movement with the ones in a backup.
  const restore = async (backup) => {
    await restoreBackup(backup)
    setMovements(backup.movements)
    setRules(backup.repeating ?? [])
  }

  return (
    <div className="app">
      <AppMenu menu={menu} current="/" />
      <header className="header">
        <div className="header__aside">
          <MenuButton menu={menu} />
        </div>

        <div className="header__total">
          {balances.accounts.length > 0 && (
            <div className="header__accounts">
              {balances.accounts.length > 1 && (
                <select
                  className="settings__select"
                  aria-label="Cuenta"
                  value={chosen ? chosen.account.id : 'all'}
                  onChange={(event) => setAccountFilter(event.target.value)}
                >
                  <option value="all">Total</option>
                  {balances.accounts.map(({ account }) => (
                    <option key={account.id} value={account.id}>
                      {account.name}
                    </option>
                  ))}
                </select>
              )}
              <a
                className="header__held"
                href="/accounts"
                title={
                  chosen
                    ? `Lo que tiene ${chosen.account.name} hoy. Abajo se ve solo lo que pasó por ella.`
                    : 'Lo que tienen hoy las cuentas de las que se gasta, sin las reservadas ni las atadas al portfolio. El total completo está en Cuentas.'
                }
              >
                <span className="label">{chosen ? `En ${chosen.account.name}` : 'Disponible en tus cuentas'}</span>
                <strong>{held}</strong>
              </a>
            </div>
          )}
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
        <CategoryChart
          movements={chartMovements}
          previous={previousMovements}
          previousLabel={monthLabel(previousMonth)}
          categories={categories}
          currency={charted}
          actions={chartToggle}
        />
      </section>

      <MonthlyChart movements={allCharted} month={month} currency={charted} actions={chartToggle} />

      <MovementsList
        movements={shown}
        categories={categories}
        accounts={accounts}
        repeatingIds={repeatingIds}
        onDeleteRepeating={setDeleting}
        onBackup={() => setBackupOpen(true)}
        onAdd={(type) => setModal({ movement: null, type })}
        onEdit={(movement) => setModal({ movement })}
        onCopy={(movement) => setModal({ movement: null, copy: movement })}
        onDelete={deleteMovement}
      />

      {backupOpen && <BackupModal movements={movements} repeating={rules} existingCategories={categories} onRestore={restore} onClose={closeBackup} />}
      {modal && (
        <MovementModal
          categories={categories}
          // One tied to the portfolio takes its balance from there: a movement wouldn't change it.
          accounts={accounts.filter((account) => !account.portfolio)}
          initialType={modal.type}
          editing={modal.movement}
          copying={modal.copy}
          repeating={repeatingIds.has(modal.movement?.recurringId)}
          today={today}
          onSubmit={saveMovement}
          onClose={closeModal}
        />
      )}
      {deleting && (
        <RecurringDeleteModal
          expense={deleting}
          noun={deleting.type === 'income' ? 'ingreso' : 'gasto'}
          onDelete={async () => {
            await deleteMovement(deleting.id)
            setDeleting(null)
          }}
          onStop={async () => {
            await stopRepeating(deleting.recurringId)
            await deleteMovement(deleting.id)
            setDeleting(null)
          }}
          onClose={closeDeleting}
        />
      )}
    </div>
  )
}
