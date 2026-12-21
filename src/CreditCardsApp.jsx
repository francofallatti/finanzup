import { useCallback, useEffect, useMemo, useState } from 'react'
import AppMenu, { MenuButton, useAppMenu } from './components/AppMenu.jsx'
import BackupModal from './components/BackupModal.jsx'
import CardModal from './components/cards/CardModal.jsx'
import CardsPanel, { DueNote } from './components/cards/CardsPanel.jsx'
import ExpenseModal from './components/cards/ExpenseModal.jsx'
import ExpensesTable from './components/cards/ExpensesTable.jsx'
import RecurringDeleteModal from './components/cards/RecurringDeleteModal.jsx'
import PaymentModal from './components/cards/PaymentModal.jsx'
import StatementImportModal from './components/cards/StatementImportModal.jsx'
import StatementsModal from './components/cards/StatementsModal.jsx'
import ManageCardsModal from './components/cards/ManageCardsModal.jsx'
import SpendingChart from './components/cards/SpendingChart.jsx'
import SpendingLimit from './components/cards/SpendingLimit.jsx'
import SpendingLimitModal from './components/cards/SpendingLimitModal.jsx'
import StatementsToPay from './components/cards/StatementsToPay.jsx'
import {
  deleteItems,
  learnKeyword,
  loadCardExpenses,
  restoreBackup,
  saveItem,
  saveSpending,
  updateItem,
} from './services/dataStore.js'
import { readPdfText } from './services/pdfText.js'
import { readPreference, savePreference } from './services/preferences.js'
import { useCardDollars } from './hooks/useCardDollars.js'
import {
  DOLLAR_NAMES,
  cardUsage,
  isLastCharge,
  monthOf,
  monthPurchases,
  recurringRule,
  spendingProgress,
  statementSummary,
  totalUsage,
  upcomingCharges,
} from './utils/cards.js'
import { formatARS, formatMonth, formatPesosAndDollars } from './utils/format.js'
import { learnPattern } from './utils/merchants.js'
import { useMerchantEditor } from './hooks/useMerchantEditor.jsx'
import { localDay } from './utils/validation.js'

// Where the card the screen is narrowed to is remembered.
const FILTER_KEY = 'card-filter'

// The credit cards screen (/credit-card): the cards with how much of their limit is in
// use, what is spent over time and every expense. It keeps its own documents (cards.json
// and card-expenses.json) and shares nothing with the portfolio but the looks.
export default function CreditCardsApp({ initial }) {
  const [cards, setCards] = useState(initial.cards)
  const [expenses, setExpenses] = useState(initial.expenses)
  // The rules of the expenses that repeat: the server charges them every month.
  const [recurring, setRecurring] = useState(initial.recurring)
  const repeatingIds = useMemo(() => new Set(recurring.map((rule) => rule.id)), [recurring])
  // The charge of one that repeats being deleted: it asks whether to stop it.
  const [deletingCharge, setDeletingCharge] = useState(null)
  // The categories are edited in their own screen; here they are only read, but for the
  // keyword an expense teaches the one it was filed under by hand.
  const [categories, setCategories] = useState(initial.categories)
  const expenseCategories = useMemo(() => categories.filter((category) => category.kind === 'expense'), [categories])
  // 'all', or the id of the card the chart and the table are narrowed to.
  // Remembered between visits; a card that is gone counts as all of them.
  // A link can open a statement of a card (?card=<id>&statement=YYYY-MM, from the payment of a
  // statement in the expense manager): that card, that statement, and the table in sight.
  const [linked] = useState(() => {
    const params = new URLSearchParams(window.location.search)
    const card = initial.cards.find((item) => item.id === params.get('card'))
    const month = params.get('statement')
    return card ? { cardId: card.id, month: /^\d{4}-\d{2}$/.test(month ?? '') ? month : null } : null
  })
  const [cardFilter, setFilter] = useState(() => linked?.cardId ?? readPreference(FILTER_KEY, 'all'))
  // The statement the table shows when it is not the open one ('YYYY-MM'), picked with the eye
  // of a statement in "Resúmenes". Another card goes back to the open one.
  const [viewedMonth, setViewedMonth] = useState(linked?.month ?? null)
  useEffect(() => {
    if (!linked) return
    savePreference(FILTER_KEY, linked.cardId)
    // The address goes back to plain /credit-card, so a reload opens it as usual.
    window.history.replaceState(null, '', window.location.pathname)
    requestAnimationFrame(() => document.getElementById('card-expenses')?.scrollIntoView())
  }, [linked])
  const setCardFilter = useCallback((next) => {
    setFilter(next)
    savePreference(FILTER_KEY, next)
    setViewedMonth(null)
  }, [])
  // Shows a statement of a card in the table: that card, that month, and the table in sight.
  const viewStatement = (card, month) => {
    setCardFilter(card.id)
    setViewedMonth(month)
    setHistoryOpen(false)
    requestAnimationFrame(() => document.getElementById('card-expenses')?.scrollIntoView({ behavior: 'smooth' }))
  }
  // null when closed; `card` or `expense` is the one being edited (`only: 'dates'` opens
  // the card's form with just its dates).
  const [cardModal, setCardModal] = useState(null)
  const [expenseModal, setExpenseModal] = useState(null)
  const [backupOpen, setBackupOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  // The names of the shops are edited in the settings; here an import reads them, and adds
  // the descriptions typed over a text of the statement.
  const [merchants, setMerchants] = useState(initial.merchants ?? [])
  // The names of the shops can be edited from the settings of the cards too.
  const merchantEditor = useMerchantEditor(merchants, setMerchants)
  // The movements of the expense manager: an import compares against them, and may replace some.
  const [movements, setMovements] = useState(initial.movements ?? [])
  // The statement whose payment is being loaded (`{ cardId, month }`), and whether the
  // list of past statements is open: it hides while a payment is.
  const [paymentModal, setPaymentModal] = useState(null)
  const [historyOpen, setHistoryOpen] = useState(false)
  // The list where the cards are edited, deleted and added: it hides while a card's form is open.
  const [manageOpen, setManageOpen] = useState(false)
  // The monthly spending limit, the user's own: `[{ monthly }]`, or `[]` without one.
  const [spending, setSpending] = useState(initial.spending)
  const [limitOpen, setLimitOpen] = useState(false)

  // Pesos and dollars are owed apart, but the limit is one: against it, and in the chart, the
  // dollars count in pesos. Each card says at which dollar (the card one or the official
  // one); a statement already paid keeps the rate it was paid at. Asked for only when
  // there are expenses in dollars (useCardDollars).
  const { withDollars, rates, rateFailed, history, historyFailed, dollarKinds, dollars } = useCardDollars(
    cards,
    expenses,
  )
  const knownKinds = dollarKinds.filter((kind) => dollars[kind])

  const today = localDay()
  // What the expenses that repeat will charge until the end of next month: not expenses yet,
  // but they count in what is paid this month and the next one.
  const upcoming = useMemo(() => upcomingCharges(recurring, cards, today), [recurring, cards, today])
  const usage = useMemo(
    () => cardUsage(cards, expenses, today, dollars, upcoming),
    [cards, expenses, today, dollars, upcoming],
  )
  const total = useMemo(
    () => totalUsage(cards, expenses, today, dollars, upcoming),
    [cards, expenses, today, dollars, upcoming],
  )
  // Against the spending limit goes what was bought this month with every card, whichever
  // one the screen is narrowed to.
  const monthlyLimit = spending[0]?.monthly ?? null
  const progress = useMemo(
    () =>
      monthlyLimit && spendingProgress(monthPurchases(expenses, monthOf(today), today, cards, dollars), monthlyLimit),
    [monthlyLimit, expenses, today, cards, dollars],
  )
  const selectedCard = cards.find((card) => card.id === cardFilter) ?? null
  const ofSelected = useCallback(
    (list) => (selectedCard ? list.filter((expense) => expense.cardId === selectedCard.id) : list),
    [selectedCard],
  )
  // The table shows each expense in its own currency; the chart adds them up in pesos.
  const shownExpenses = useMemo(() => ofSelected(expenses), [ofSelected, expenses])

  const closeCardModal = useCallback(() => setCardModal(null), [])
  const closeExpenseModal = useCallback(() => setExpenseModal(null), [])
  const closeDeletingCharge = useCallback(() => setDeletingCharge(null), [])
  const closeBackup = useCallback(() => setBackupOpen(false), [])
  const closeImport = useCallback(() => setImportOpen(false), [])
  const closePaymentModal = useCallback(() => setPaymentModal(null), [])
  const closeHistory = useCallback(() => setHistoryOpen(false), [])
  const closeLimit = useCallback(() => setLimitOpen(false), [])

  // Sets the monthly spending limit, or removes it (null).
  const saveLimit = async (monthly) => {
    const next = monthly ? [{ monthly }] : []
    await saveSpending(next)
    setSpending(next)
    setLimitOpen(false)
  }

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
        network: fields.network ?? null,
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
  // A statement is paid in pesos, so only from an account in pesos.
  // The accounts in dollars the dollars of a statement can be paid from, in dollars.
  const dollarAccounts = useMemo(
    () => initial.accounts.filter((account) => account.currency === 'USD' && !account.portfolio),
    [initial.accounts],
  )
  const pesoAccounts = useMemo(
    // Not one tied to the portfolio: it takes its balance from there, a payment wouldn't change it.
    () => initial.accounts.filter((account) => account.currency === 'ARS' && !account.portfolio),
    [initial.accounts],
  )

  // A card goes with its expenses: the server won't delete one that still has them.
  const deleteCard = async (id) => {
    const rules = recurring.filter((rule) => rule.cardId === id).map((rule) => rule.id)
    if (rules.length) await deleteItems('/api/card-recurring', rules)
    setRecurring((prev) => prev.filter((rule) => rule.cardId !== id))
    const own = expenses.filter((expense) => expense.cardId === id).map((expense) => expense.id)
    if (own.length) await deleteItems('/api/card-expenses', own)
    setExpenses((prev) => prev.filter((expense) => expense.cardId !== id))
    await deleteItems('/api/cards', [id])
    setCards((prev) => prev.filter((card) => card.id !== id))
  }

  // `repeats`: whether it is charged again every month. Marking it starts a rule from the
  // expense; unmarking it deletes the rule, and the charges already made stay. Editing the
  // last charge of a rule changes the rule too, so the next ones follow; an older one doesn't.
  // `learn` (optional) is the keyword its category keeps: saved first, so that if it can't
  // be, nothing was.
  const saveExpense = async (fields, { repeats, learn }) => {
    if (learn) setCategories(await learnKeyword(categories, learn))
    const old = expenseModal.expense
    const rule = old && recurring.find((item) => item.id === old.recurringId)
    const starts = repeats && !rule
    const recurringId = starts ? `rec-${crypto.randomUUID()}` : old?.recurringId
    // One imported from a statement keeps what tells it apart on the next import.
    const imported = old && {
      ...(old.statementText && { statementText: old.statementText }),
      ...(old.voucher && { voucher: old.voucher }),
    }
    const expense = { ...fields, ...(recurringId && { recurringId }), ...imported }
    await storeExpense(expense)

    if (starts) {
      await saveItem('/api/card-recurring', recurringRule(recurringId, expense))
      // Started in a past month, the ones since then are charged right away.
      const fresh = await loadCardExpenses()
      setExpenses(fresh.expenses)
      setRecurring(fresh.recurring)
    } else if (rule && !repeats) {
      await stopRepeating(rule.id)
    } else if (rule && isLastCharge(expense, expenses)) {
      const { id, last, ...changes } = recurringRule(rule.id, expense)
      await updateItem('/api/card-recurring', id, {
        ...changes,
        currency: changes.currency ?? null,
        categoryId: changes.categoryId ?? null,
      })
      setRecurring((prev) => prev.map((item) => (item.id === id ? { ...changes, id, last: item.last } : item)))
    }
    setExpenseModal(null)
  }

  const stopRepeating = async (id) => {
    await deleteItems('/api/card-recurring', [id])
    setRecurring((prev) => prev.filter((rule) => rule.id !== id))
  }

  const storeExpense = async (expense) => {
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
  }

  const deleteExpense = async (id) => {
    await deleteItems('/api/card-expenses', [id])
    setExpenses((prev) => prev.filter((expense) => expense.id !== id))
  }

  // Loads what an imported statement brings. First the descriptions to remember and the
  // dates of the statement, then each expense: if one can't be saved, the ones before it
  // stay, and importing the file again skips them.
  // What the import replaces goes after what it brings: if a save fails, nothing was lost.
  const importStatement = async ({ card, expenses: imported, statements, learned, replaced = {} }) => {
    let known = merchants
    for (const { name, pattern } of learned) {
      const result = learnPattern(known, { id: `mer-${crypto.randomUUID()}`, name, pattern })
      if (!result) continue
      if (result.isNew) await saveItem('/api/merchants', result.merchant)
      else await updateItem('/api/merchants', result.merchant.id, { patterns: result.merchant.patterns })
      known = result.merchants
      setMerchants(known)
    }
    if (statements.length > 0) {
      const merged = [...(card.statements ?? []), ...statements].sort((a, b) => a.month.localeCompare(b.month))
      await updateItem('/api/cards', card.id, { statements: merged })
      setCards((prev) => prev.map((item) => (item.id === card.id ? { ...item, statements: merged } : item)))
    }
    for (const expense of imported) {
      await saveItem('/api/card-expenses', expense)
      setExpenses((prev) => [...prev, expense])
    }
    const { expenses: oldExpenses = [], movements: oldMovements = [] } = replaced
    if (oldExpenses.length > 0) {
      await deleteItems('/api/card-expenses', oldExpenses)
      setExpenses((prev) => prev.filter((expense) => !oldExpenses.includes(expense.id)))
    }
    if (oldMovements.length > 0) {
      await deleteItems('/api/movements', oldMovements)
      setMovements((prev) => prev.filter((movement) => !oldMovements.includes(movement.id)))
    }
    setImportOpen(false)
  }

  // Replaces the cards and every expense with the ones in a backup.
  const restore = async (backup) => {
    await restoreBackup(backup)
    setCards(backup.cards)
    setExpenses(backup.expenses)
    setRecurring(backup.recurring ?? [])
    setSpending(backup.spending ?? spending)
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

        {/* What matters first is what falls due this month, not everything owed: the
            installments of a year from now are in "Total a pagar", to the side. */}
        <div className="header__total">
          <span className="label">Vence este mes</span>
          <div className="header__value">
            <strong>{formatPesosAndDollars(total.pesos.due, total.usd.due)}</strong>
          </div>
          <DueNote usage={total} />
          {withDollars && knownKinds.length === 0 && (
            <span className="label down">Sin cotización del dólar: los US$ no cuentan contra el límite</span>
          )}
        </div>

        <div className="gain-card gain-card--neutral">
          <span className="label">Vence el mes que viene</span>
          <strong>{formatPesosAndDollars(total.pesos.dueNext, total.usd.dueNext)}</strong>
          <DueNote usage={total} field="dueNext" />
          <dl className="gain-card__breakdown">
            <div>
              <dt title="Todo lo que falta pagar para dejar las tarjetas en cero: las cuotas de todos los meses que vienen">
                Total a pagar
              </dt>
              <dd>{formatPesosAndDollars(total.pesos.used, total.usd.used)}</dd>
            </div>
            <div>
              <dt title={`De ${formatARS(total.limit)} de límite`}>Disponible</dt>
              <dd className={total.available < 0 ? 'down' : undefined}>{formatARS(total.available)}</dd>
            </div>
          </dl>
        </div>
      </header>

      <SpendingLimit
        progress={progress}
        month={formatMonth(new Date(`${monthOf(today)}-15T12:00`))}
      />

      <StatementsToPay cards={usage} financed={total.financed} onPay={(card, month) => setPaymentModal({ cardId: card.id, month })} />

      <section className="charts charts--cards">
        <CardsPanel
          cards={usage}
          total={total}
          selectedId={selectedCard?.id ?? null}
          onSelect={setCardFilter}
          onAdd={() => setCardModal({ card: null })}
          onManage={() => setManageOpen(true)}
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
        month={viewedMonth}
        onBackToOpen={() => setViewedMonth(null)}
        onOpenBackup={() => setBackupOpen(true)}
        onOpenImport={() => setImportOpen(true)}
        onAdd={() => setExpenseModal({ expense: null })}
        onEdit={(expense) => setExpenseModal({ expense })}
        onDelete={deleteExpense}
        repeatingIds={repeatingIds}
        onDeleteRepeating={setDeletingCharge}
      />

      {cardModal && (
        <CardModal
          editing={cardModal.card}
          only={cardModal.only}
          usedColors={cards.map((card) => card.color)}
          expenses={expenses}
          today={today}
          onSubmit={saveCard}
          onClose={closeCardModal}
        />
      )}

      {manageOpen && !cardModal && !limitOpen && !merchantEditor.isOpen && cards.length > 0 && (
        <ManageCardsModal
          cards={usage}
          merchants={merchants}
          merchantEditor={merchantEditor}
          selectedId={selectedCard?.id ?? null}
          onSelect={setCardFilter}
          onAdd={() => setCardModal({ card: null })}
          onEdit={(card) => setCardModal({ card })}
          onDates={(card) => setCardModal({ card, only: 'dates' })}
          onDelete={deleteCard}
          monthlyLimit={monthlyLimit}
          onEditLimit={() => setLimitOpen(true)}
          onClose={() => setManageOpen(false)}
        />
      )}

      {historyOpen && !paymentModal && (
        <StatementsModal
          cards={selectedCard ? [selectedCard] : cards}
          expenses={expenses}
          today={today}
          dollars={dollars}
          onPay={(card, month) => setPaymentModal({ cardId: card.id, month })}
          onView={viewStatement}
          onClose={closeHistory}
        />
      )}

      {payingCard && (
        <PaymentModal
          card={payingCard}
          statement={statementSummary(payingCard, expenses, paymentModal.month, today, dollars)}
          dollars={dollars}
          accounts={pesoAccounts}
          usdAccounts={dollarAccounts}
          today={today}
          onSubmit={(payment) => savePayment(payingCard.id, paymentModal.month, payment)}
          onClose={closePaymentModal}
        />
      )}

      {backupOpen && (
        <BackupModal
          cards={cards}
          expenses={expenses}
          recurring={recurring}
          spending={spending}
          existingCategories={categories}
          onRestore={restore}
          onClose={closeBackup}
        />
      )}

      {importOpen && (
        <StatementImportModal
          cards={cards}
          expenses={expenses}
          movements={movements}
          merchants={merchants}
          categories={categories}
          today={today}
          initialCardId={selectedCard?.id}
          readFile={readPdfText}
          onImport={importStatement}
          onClose={closeImport}
        />
      )}

      {merchantEditor.modals}

      {limitOpen && <SpendingLimitModal current={monthlyLimit} onSave={saveLimit} onClose={closeLimit} />}

      {deletingCharge && (
        <RecurringDeleteModal
          expense={deletingCharge}
          onDelete={async () => {
            await deleteExpense(deletingCharge.id)
            setDeletingCharge(null)
          }}
          onStop={async () => {
            await stopRepeating(deletingCharge.recurringId)
            await deleteExpense(deletingCharge.id)
            setDeletingCharge(null)
          }}
          onClose={closeDeletingCharge}
        />
      )}

      {expenseModal && (
        <ExpenseModal
          cards={cards}
          categories={expenseCategories}
          initialCardId={selectedCard?.id ?? cards[0]?.id}
          editing={expenseModal.expense}
          repeating={repeatingIds.has(expenseModal.expense?.recurringId)}
          expenses={expenses}
          today={today}
          onSubmit={saveExpense}
          onClose={closeExpenseModal}
        />
      )}
    </div>
  )
}
