import { useCallback, useEffect, useMemo, useState } from 'react'
import AppMenu, { MenuButton, useAppMenu } from './components/AppMenu.jsx'
import BackupModal from './components/BackupModal.jsx'
import CardModal from './components/cards/CardModal.jsx'
import CardsPanel, { DueNote } from './components/cards/CardsPanel.jsx'
import ExpenseModal from './components/cards/ExpenseModal.jsx'
import ExpensesTable from './components/cards/ExpensesTable.jsx'
import PaymentModal from './components/cards/PaymentModal.jsx'
import StatementsModal from './components/cards/StatementsModal.jsx'
import SpendingChart from './components/cards/SpendingChart.jsx'
import { deleteItems, restoreBackup, saveItem, updateItem } from './services/dataStore.js'
import { useDollarHistory, useDollarRates } from './hooks/useMoney.js'
import { DOLLAR_NAMES, cardUsage, dollarKind, hasDollars, statementSummary, totalUsage } from './utils/cards.js'
import { formatARS, formatPesosAndDollars } from './utils/format.js'
import { localDay } from './utils/validation.js'

// The last dollars that were fetched (`{ card, official }`), kept in the browser to start
// with them next time and for when the rates don't load.
const RATES_KEY = 'card-dollars'
const savedRates = () => {
  const rate = (value) => (Number(value) > 0 ? Number(value) : null)
  try {
    const saved = JSON.parse(localStorage.getItem(RATES_KEY)) ?? {}
    // 'card-dollar' is where the card dollar was kept before there were two.
    return { card: rate(saved.card) ?? rate(localStorage.getItem('card-dollar')), official: rate(saved.official) }
  } catch {
    return { card: null, official: null }
  }
}

// The past rates are asked for of both dollars: a payment can be at either.
const HISTORY_KINDS = ['card', 'official']
const NO_KINDS = []

// The credit cards screen (/credit-card): the cards with how much of their limit is in
// use, what is spent over time and every expense. It keeps its own documents (cards.json
// and card-expenses.json) and shares nothing with the portfolio but the looks.
export default function CreditCardsApp({ initial }) {
  const [cards, setCards] = useState(initial.cards)
  const [expenses, setExpenses] = useState(initial.expenses)
  // The categories are edited in their own screen; here they are only read.
  const { categories } = initial
  const expenseCategories = useMemo(() => categories.filter((category) => category.kind === 'expense'), [categories])
  // 'all', or the id of the card the chart and the table are narrowed to.
  const [cardFilter, setCardFilter] = useState('all')
  // null when closed; `card` or `expense` is the one being edited.
  const [cardModal, setCardModal] = useState(null)
  const [expenseModal, setExpenseModal] = useState(null)
  const [backupOpen, setBackupOpen] = useState(false)
  // The statement whose payment is being loaded (`{ cardId, month }`), and whether the
  // list of past statements is open: it hides while a payment is.
  const [paymentModal, setPaymentModal] = useState(null)
  const [historyOpen, setHistoryOpen] = useState(false)

  // Pesos and dollars are owed apart, but the limit is one: against it, and in the chart, the
  // dollars count in pesos. Each card says at which dollar (the card one or the official
  // one); a statement already paid keeps the rate it was paid at. Asked for only when
  // there are expenses in dollars.
  const withDollars = hasDollars(expenses)
  const { rates, failed: rateFailed } = useDollarRates(withDollars)
  const [lastRates, setLastRates] = useState(savedRates)
  useEffect(() => {
    if (!rates) return
    setLastRates((prev) => {
      const next = { card: rates.card ?? prev.card, official: rates.official ?? prev.official }
      try {
        localStorage.setItem(RATES_KEY, JSON.stringify(next))
      } catch {
        // Without storage the rates are just fetched again next time.
      }
      return next
    })
  }, [rates])
  // The dollars in use: the ones of the cards that have expenses in dollars.
  const dollarKinds = useMemo(() => {
    const inDollars = new Set(expenses.filter((expense) => expense.currency === 'USD').map((expense) => expense.cardId))
    return [...new Set(cards.filter((card) => inDollars.has(card.id)).map(dollarKind))].sort()
  }, [cards, expenses])
  const { history, failed: historyFailed } = useDollarHistory(withDollars ? HISTORY_KINDS : NO_KINDS)
  const dollars = useMemo(
    () => ({ card: rates?.card ?? lastRates.card, official: rates?.official ?? lastRates.official, history }),
    [rates, lastRates, history],
  )
  const knownKinds = dollarKinds.filter((kind) => dollars[kind])

  const today = localDay()
  const usage = useMemo(() => cardUsage(cards, expenses, today, dollars), [cards, expenses, today, dollars])
  const total = useMemo(() => totalUsage(cards, expenses, today, dollars), [cards, expenses, today, dollars])
  const selectedCard = cards.find((card) => card.id === cardFilter) ?? null
  const ofSelected = useCallback(
    (list) => (selectedCard ? list.filter((expense) => expense.cardId === selectedCard.id) : list),
    [selectedCard],
  )
  // The table shows each expense in its own currency; the chart adds them up in pesos.
  const shownExpenses = useMemo(() => ofSelected(expenses), [ofSelected, expenses])

  const closeCardModal = useCallback(() => setCardModal(null), [])
  const closeExpenseModal = useCallback(() => setExpenseModal(null), [])
  const closeBackup = useCallback(() => setBackupOpen(false), [])
  const closePaymentModal = useCallback(() => setPaymentModal(null), [])
  const closeHistory = useCallback(() => setHistoryOpen(false), [])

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
        dollar: fields.dollar ?? null,
      }
      await updateItem('/api/cards', id, changes)
      setCards((prev) => prev.map((item) => (item.id === id ? card : item)))
    } else {
      await saveItem('/api/cards', card)
      setCards((prev) => [...prev, card])
    }
    setCardModal(null)
  }

  // Saves the payment of the statement `month` of a card, or takes it back (null).
  const savePayment = async (id, month, payment) => {
    const card = cards.find((item) => item.id === id)
    const others = (card.payments ?? []).filter((item) => item.month !== month)
    const payments = (payment ? [...others, payment] : others).sort((a, b) => a.month.localeCompare(b.month))
    await updateItem('/api/cards', id, { payments: payments.length ? payments : null })
    setCards((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item
        const rest = { ...item }
        delete rest.payments
        return payments.length ? { ...rest, payments } : rest
      }),
    )
    setPaymentModal(null)
  }
  const payingCard = paymentModal && cards.find((card) => card.id === paymentModal.cardId)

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
      await updateItem('/api/card-expenses', id, {
        ...fields,
        currency: fields.currency ?? null,
        categoryId: fields.categoryId ?? null,
      })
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

  // What the menu lists under "Conexiones": this screen only asks for the dollar, today's
  // and the one of the days the statements were paid.
  const menu = useAppMenu()
  const paused = { status: 'idle', label: 'En pausa', hint: 'Se pide solo si hay gastos en dólares' }
  const connections = [
    {
      name: 'Dólar de hoy',
      source: 'dolarapi',
      ...(withDollars ? { status: rateFailed ? 'error' : rates ? 'live' : 'connecting' } : paused),
    },
    {
      name: 'Dólar histórico',
      source: 'argentinadatos',
      ...(withDollars
        ? {
            status: historyFailed ? 'error' : history ? 'live' : 'connecting',
            label: history && !historyFailed ? 'Cargado' : undefined,
            hint: 'El dólar del día en que se pagó cada resumen. Si falla, cuentan al de hoy.',
          }
        : paused),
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
            (knownKinds.length > 0 ? (
              <span
                className="label"
                title="El límite es uno solo, en pesos: los dólares lo ocupan al dólar de hoy que usa cada tarjeta"
              >
                Contra el límite: {formatARS(total.used)}, con los US$ al dólar{' '}
                {knownKinds.map((kind) => `${DOLLAR_NAMES[kind]} (${formatARS(dollars[kind])})`).join(' u ')}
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
          onPay={(card, month) => setPaymentModal({ cardId: card.id, month })}
          onOpenHistory={() => setHistoryOpen(true)}
        />
        <SpendingChart
          expenses={shownExpenses}
          cards={cards}
          today={today}
          dollars={dollars}
          scope={selectedCard?.name}
        />
      </section>

      <ExpensesTable
        expenses={shownExpenses}
        cards={cards}
        categories={categories}
        today={today}
        dollars={dollars}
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

      {historyOpen && !paymentModal && (
        <StatementsModal
          cards={selectedCard ? [selectedCard] : cards}
          expenses={expenses}
          today={today}
          dollars={dollars}
          onPay={(card, month) => setPaymentModal({ cardId: card.id, month })}
          onClose={closeHistory}
        />
      )}

      {payingCard && (
        <PaymentModal
          card={payingCard}
          statement={statementSummary(payingCard, expenses, paymentModal.month, today, dollars)}
          dollars={dollars}
          today={today}
          onSubmit={(payment) => savePayment(payingCard.id, paymentModal.month, payment)}
          onClose={closePaymentModal}
        />
      )}

      {backupOpen && <BackupModal cards={cards} expenses={expenses} onRestore={restore} onClose={closeBackup} />}

      {expenseModal && (
        <ExpenseModal
          cards={cards}
          categories={expenseCategories}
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
