import { useCallback, useMemo, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import CardModal from './components/cards/CardModal.jsx'
import CardsPanel from './components/cards/CardsPanel.jsx'
import ExpenseModal from './components/cards/ExpenseModal.jsx'
import ExpensesTable from './components/cards/ExpensesTable.jsx'
import SpendingChart from './components/cards/SpendingChart.jsx'
import { deleteItems, saveItem, updateItem } from './services/dataStore.js'
import { cardUsage, totalUsage } from './utils/cards.js'
import { formatARS } from './utils/format.js'
import { localDay } from './utils/validation.js'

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

  const today = localDay()
  const usage = useMemo(() => cardUsage(cards, expenses, today), [cards, expenses, today])
  const total = useMemo(() => totalUsage(cards, expenses, today), [cards, expenses, today])
  const selectedCard = cards.find((card) => card.id === cardFilter) ?? null
  const shownExpenses = useMemo(
    () => (selectedCard ? expenses.filter((expense) => expense.cardId === selectedCard.id) : expenses),
    [expenses, selectedCard],
  )

  const closeCardModal = useCallback(() => setCardModal(null), [])
  const closeExpenseModal = useCallback(() => setExpenseModal(null), [])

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
      const { id, ...changes } = expense
      await updateItem('/api/card-expenses', id, changes)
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

  return (
    <div className="app">
      <header className="header">
        <div className="header__aside">
          <a className="nav-link" href="/">
            <ArrowLeft size={14} /> Portfolio
          </a>
        </div>

        <div className="header__total">
          <span className="label">Panel de mis tarjetas</span>
          <div className="header__value">
            <strong>{formatARS(total.used)}</strong>
          </div>
          <span className="label">en uso de {formatARS(total.limit)} de límite</span>
        </div>

        <div className="gain-card gain-card--neutral">
          <span className="label">Vence este mes</span>
          <strong>{formatARS(total.due)}</strong>
          <dl className="gain-card__breakdown">
            <div>
              <dt>Disponible</dt>
              <dd className={total.available < 0 ? 'down' : undefined}>{formatARS(total.available)}</dd>
            </div>
            <div>
              <dt>Vence el mes que viene</dt>
              <dd>{formatARS(total.dueNext)}</dd>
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
        />
        <SpendingChart expenses={shownExpenses} cards={cards} today={today} scope={selectedCard?.name} />
      </section>

      <ExpensesTable
        expenses={shownExpenses}
        cards={cards}
        today={today}
        cardFilter={selectedCard?.id ?? 'all'}
        onFilterChange={setCardFilter}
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
