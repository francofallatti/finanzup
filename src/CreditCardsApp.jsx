import { useCallback, useEffect, useMemo, useState } from 'react'
import AppMenu, { MenuButton, useAppMenu } from './components/AppMenu.jsx'
import BackupModal from './components/BackupModal.jsx'
import CardModal from './components/cards/CardModal.jsx'
import CardsPanel, { DueNote } from './components/cards/CardsPanel.jsx'
import ExpenseModal from './components/cards/ExpenseModal.jsx'
import ExpensesTable from './components/cards/ExpensesTable.jsx'
import SpendingChart from './components/cards/SpendingChart.jsx'
import { deleteItems, restoreBackup, saveItem, updateItem } from './services/dataStore.js'
import { useDollarRates } from './hooks/useMoney.js'
import { cardUsage, hasDollars, inPesos, totalUsage } from './utils/cards.js'
import { formatARS, formatPesosAndDollars } from './utils/format.js'
import { localDay } from './utils/validation.js'

// The last card dollar that was fetched, kept in the browser to start with it next time
// and for when the rates don't load.
const RATE_KEY = 'card-dollar'
const savedRate = () => {
  try {
    const rate = Number(localStorage.getItem(RATE_KEY))
    return rate > 0 ? rate : null
  } catch {
    return null
  }
}

// The credit cards screen (/credit-card): the cards with how much of their limit is in
// use, what is spent over time and every expense. It keeps its own documents (cards.json
// and card-expenses.json) and shares nothing with the portfolio but the looks.
export default function CreditCardsApp({ initial }) {
  const [cards, setCards] = useState(initial.cards)
  const [expenses, setExpenses] = useState(initial.expenses)
  // 'all', or the id of the card the chart and the table are narrowed to.
  const [cardFilter, setCardFilter] = useState('all')
  // null when closed; `card` or `expense` is the one being edited.
  const [cardModal, setCardModal] = useState(null)
  const [expenseModal, setExpenseModal] = useState(null)
  const [backupOpen, setBackupOpen] = useState(false)

  // Pesos and dollars are owed apart, but the limit is one: against it, and in the chart, the
  // dollars count in pesos at today's card dollar, asked for only when there are any.
  const withDollars = hasDollars(expenses)
  const { rates, failed: rateFailed } = useDollarRates(withDollars)
  const [lastRate, setLastRate] = useState(savedRate)
  const usdRate = rates?.card ?? lastRate
  useEffect(() => {
    if (!rates?.card) return
    setLastRate(rates.card)
    try {
      localStorage.setItem(RATE_KEY, String(rates.card))
    } catch {
      // Without storage the rate is just fetched again next time.
    }
  }, [rates])

  const today = localDay()
  const pesoExpenses = useMemo(() => inPesos(expenses, usdRate), [expenses, usdRate])
  const usage = useMemo(() => cardUsage(cards, expenses, today, usdRate), [cards, expenses, today, usdRate])
  const total = useMemo(() => totalUsage(cards, expenses, today, usdRate), [cards, expenses, today, usdRate])
  const selectedCard = cards.find((card) => card.id === cardFilter) ?? null
  const ofSelected = useCallback(
    (list) => (selectedCard ? list.filter((expense) => expense.cardId === selectedCard.id) : list),
    [selectedCard],
  )
  // The table shows each expense in its own currency; the chart adds them up in pesos.
  const shownExpenses = useMemo(() => ofSelected(expenses), [ofSelected, expenses])
  const chartExpenses = useMemo(() => ofSelected(pesoExpenses), [ofSelected, pesoExpenses])

  const closeCardModal = useCallback(() => setCardModal(null), [])
  const closeExpenseModal = useCallback(() => setExpenseModal(null), [])
  const closeBackup = useCallback(() => setBackupOpen(false), [])

  const saveCard = async (card) => {
    if (cardModal.card) {
      // An emptied field is removed from the card.
      const { id, ...fields } = card
      const changes = {
        ...fields,
        last4: fields.last4 ?? null,
        closingDay: fields.closingDay ?? null,
        dueDay: fields.dueDay ?? null,
        statements: fields.statements ?? null,
      }
      await updateItem('/api/cards', id, changes)
      setCards((prev) => prev.map((item) => (item.id === id ? card : item)))
    } else {
      await saveItem('/api/cards', card)
      setCards((prev) => [...prev, card])
    }
    setCardModal(null)
  }

  // Marks the statement `month` of a card as paid today, or takes the mark back.
  const setStatementPaid = async (id, month, paid) => {
    const card = cards.find((item) => item.id === id)
    const others = (card.payments ?? []).filter((payment) => payment.month !== month)
    const payments = paid
      ? [...others, { month, date: today }].sort((a, b) => a.month.localeCompare(b.month))
      : others
    await updateItem('/api/cards', id, { payments: payments.length ? payments : null })
    setCards((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item
        const rest = { ...item }
        delete rest.payments
        return payments.length ? { ...rest, payments } : rest
      }),
    )
  }

  // A card goes with its expenses: the server won't delete one that still has them.
  const deleteCard = async (id) => {
    const own = expenses.filter((expense) => expense.cardId === id).map((expense) => expense.id)
    if (own.length) await deleteItems('/api/card-expenses', own)
    setExpenses((prev) => prev.filter((expense) => expense.cardId !== id))
    await deleteItems('/api/cards', [id])
    setCards((prev) => prev.filter((card) => card.id !== id))
  }

  const saveExpense = async (expense) => {
    if (expenseModal.expense) {
      const { id, ...fields } = expense
      // Back in pesos, the currency is removed from the expense.
      await updateItem('/api/card-expenses', id, { ...fields, currency: fields.currency ?? null })
      setExpenses((prev) => prev.map((item) => (item.id === id ? expense : item)))
    } else {
      await saveItem('/api/card-expenses', expense)
      setExpenses((prev) => [...prev, expense])
    }
    setExpenseModal(null)
  }

  const deleteExpense = async (id) => {
    await deleteItems('/api/card-expenses', [id])
    setExpenses((prev) => prev.filter((expense) => expense.id !== id))
  }

  // Replaces the cards and every expense with the ones in a backup.
  const restore = async (backup) => {
    await restoreBackup(backup)
    setCards(backup.cards)
    setExpenses(backup.expenses)
    setCardFilter('all')
  }

  // What the menu lists under "Conexiones": this screen only asks for the card dollar.
  const menu = useAppMenu()
  const connections = [
    withDollars
      ? { name: 'Dólar tarjeta', source: 'dolarapi', status: rateFailed ? 'error' : rates ? 'live' : 'connecting' }
      : {
          name: 'Dólar tarjeta',
          source: 'dolarapi',
          status: 'idle',
          label: 'En pausa',
          hint: 'Se pide solo si hay gastos en dólares',
        },
  ]

  return (
    <div className="app">
      <AppMenu menu={menu} current="/credit-card" connections={connections} />
      <header className="header">
        <div className="header__aside">
          <MenuButton menu={menu} connections={connections} />
        </div>

        <div className="header__total">
          <span className="label">Panel de mis tarjetas</span>
          <div className="header__value">
            <strong>{formatPesosAndDollars(total.pesos.used, total.usd.used)}</strong>
          </div>
          <span className="label">en uso de {formatARS(total.limit)} de límite</span>
          {withDollars &&
            (usdRate ? (
              <span
                className="label"
                title="El límite es uno solo, en pesos: los dólares lo ocupan al dólar tarjeta de hoy"
              >
                Contra el límite: {formatARS(total.used)}, con los US$ al dólar tarjeta ({formatARS(usdRate)})
              </span>
            ) : (
              <span className="label down">Sin cotización del dólar: los US$ no cuentan contra el límite</span>
            ))}
        </div>

        <div className="gain-card gain-card--neutral">
          <span className="label">Vence este mes</span>
          <strong>{formatPesosAndDollars(total.pesos.due, total.usd.due)}</strong>
          <DueNote usage={total} />
          <dl className="gain-card__breakdown">
            <div>
              <dt>Disponible</dt>
              <dd className={total.available < 0 ? 'down' : undefined}>{formatARS(total.available)}</dd>
            </div>
            <div>
              <dt>Vence el mes que viene</dt>
              <dd>
                {formatPesosAndDollars(total.pesos.dueNext, total.usd.dueNext)}
                <DueNote usage={total} field="dueNext" />
              </dd>
            </div>
          </dl>
        </div>
      </header>

      <section className="charts charts--cards">
        <CardsPanel
          cards={usage}
          total={total}
          selectedId={selectedCard?.id ?? null}
          onSelect={setCardFilter}
          onAdd={() => setCardModal({ card: null })}
          onEdit={(card) => setCardModal({ card })}
          onDelete={deleteCard}
          onSetPaid={setStatementPaid}
        />
        <SpendingChart expenses={chartExpenses} cards={cards} today={today} scope={selectedCard?.name} />
      </section>

      <ExpensesTable
        expenses={shownExpenses}
        cards={cards}
        today={today}
        usdRate={usdRate}
        cardFilter={selectedCard?.id ?? 'all'}
        onFilterChange={setCardFilter}
        onOpenBackup={() => setBackupOpen(true)}
        onAdd={() => setExpenseModal({ expense: null })}
        onEdit={(expense) => setExpenseModal({ expense })}
        onDelete={deleteExpense}
      />

      {cardModal && (
        <CardModal
          editing={cardModal.card}
          usedColors={cards.map((card) => card.color)}
          expenses={expenses}
          today={today}
          onSubmit={saveCard}
          onClose={closeCardModal}
        />
      )}

      {backupOpen && <BackupModal cards={cards} expenses={expenses} onRestore={restore} onClose={closeBackup} />}

      {expenseModal && (
        <ExpenseModal
          cards={cards}
          initialCardId={selectedCard?.id ?? cards[0]?.id}
          editing={expenseModal.expense}
          today={today}
          onSubmit={saveExpense}
          onClose={closeExpenseModal}
        />
      )}
    </div>
  )
}
