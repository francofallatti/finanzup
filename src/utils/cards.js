// Calculations of the credit cards page. Nothing derived is saved: what is in use, what
// falls due each month and the chart series all come from the expenses (card-expenses.json)
// and the closing and due days of their cards (cards.json).
// Amounts are pesos (inPesos converts the expenses made in dollars). Months are 'YYYY-MM' and days 'YYYY-MM-DD', local, compared as text.

export const monthOf = (date) => date.slice(0, 7)

export function addMonths(month, count) {
  const [year, number] = month.split('-').map(Number)
  const index = year * 12 + (number - 1) + count
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`
}

// Day `day` of `month` as 'YYYY-MM-DD', or its last day when the month is shorter (the 31st
// of a card is the 28th in February).
const dayIn = (month, day) => {
  const [year, number] = month.split('-').map(Number)
  const last = new Date(Date.UTC(year, number, 0)).getUTCDate()
  return `${month}-${String(Math.min(day, last)).padStart(2, '0')}`
}

// The statement of `card` named `month`: the day it closes and the day it is paid.
// - With its real dates saved (`card.statements`), those: the bank moves them a few days
//   every month, so they are loaded from each statement.
// - Otherwise an estimate (`estimated`) from the card's fixed days: it closes on the closing
//   day of `month` and is paid on the due day, of that same month when it comes after the
//   closing day and of the next one otherwise (closes the 25th, due the 5th).
// - A card without those days closes and is paid at the end of the month.
// A statement keeps the name of the month its estimate closes in, even when the real
// closing lands a few days into the month before or after.
export function statementOf(month, card) {
  const saved = card?.statements?.find((statement) => statement.month === month)
  if (saved) return { month, closing: saved.closing, due: saved.due, estimated: false }
  if (!card?.closingDay) return { month, closing: dayIn(month, 31), due: dayIn(month, 31), estimated: true }
  return {
    month,
    closing: dayIn(month, card.closingDay),
    due: dayIn(card.dueDay > card.closingDay ? month : addMonths(month, 1), card.dueDay),
    estimated: true,
  }
}

// The statement a purchase made on `date` goes on: the first one that closes that day or
// later. It starts looking a month back, because a real closing can land in the next month.
export function statementMonth(date, card) {
  let month = addMonths(monthOf(date), -1)
  while (statementOf(month, card).closing < date) month = addMonths(month, 1)
  return month
}

// The day the statement named `month` is paid.
export const dueDate = (month, card) => statementOf(month, card).due

// The statement a purchase made `today` would go on.
export const openStatement = (card, today) => statementOf(statementMonth(today, card), card)

// The statements of `card` that still run on estimated dates and matter on `today`: the
// last one that closed, while it is not due, and the open one, oldest first. Their real
// dates are worth loading: a purchase made around the closing day can be on the wrong one.
// Empty for a card without a closing day, which has nothing to estimate.
export function estimatedStatements(card, today) {
  if (!card.closingDay) return []
  const open = openStatement(card, today)
  const closed = statementOf(addMonths(open.month, -1), card)
  return [...(closed.due >= today ? [closed] : []), open].filter((statement) => statement.estimated)
}

// The day the statement named `month` of `card` was marked as paid (`card.payments`), or
// null when it wasn't by `today`. A statement can be paid before it is due.
export const paidOn = (card, month, today) => {
  const date = card?.payments?.find((payment) => payment.month === month)?.date
  return date && date <= today ? date : null
}

// The statements of `card` that closed before `today`, from the one of its first expense,
// as `{ month, closing, due }` with the dates they have now (real or estimated). Saving them
// in the card before its closing or due day changes keeps the past as it was: an estimate
// follows the card's days, so otherwise old purchases would move to another statement.
export function closedStatements(card, expenses, today) {
  const own = expenses.filter((expense) => expense.cardId === card.id)
  if (!own.length) return []
  const first = own.map((expense) => statementMonth(expense.date, card)).sort()[0]
  const closed = []
  for (let month = first; statementOf(month, card).closing < today; month = addMonths(month, 1)) {
    const { closing, due } = statementOf(month, card)
    closed.push({ month, closing, due })
  }
  return closed
}

// The installments of an expense: one per statement of its card, from the one the purchase
// goes on. `month` is the statement's and `due` the day it is paid. They are worked out in
// cents and the last one takes what the division leaves, so they add up to the amount exactly.
export function installmentPlan({ date, amount, installments = 1 }, card) {
  const cents = Math.round(amount * 100)
  const each = Math.floor(cents / installments)
  const first = statementMonth(date, card)
  return Array.from({ length: installments }, (_, index) => {
    const month = addMonths(first, index)
    return {
      number: index + 1,
      month,
      due: dueDate(month, card),
      amount: (index === installments - 1 ? cents - each * (installments - 1) : each) / 100,
    }
  })
}

const sum = (amounts) => Math.round(amounts.reduce((total, amount) => total + amount * 100, 0)) / 100

// Where an expense of `card` stands on the day `today`: an installment counts as paid once
// its due day is past, or from the day its statement was marked as paid, so the others are
// still owed (`remaining`, what it takes of the card's limit). `due` is what is paid this
// calendar month (already or not) and `dueNext` the next one; `dueOwed` and `dueNextOwed`
// are the part of each still owed. `current` is the number of the first installment still owed
// (the last one once it's all paid) and `lastDue` the day the last one is paid.
export function expenseStatus(expense, card, today) {
  const plan = installmentPlan(expense, card)
  const owed = plan.filter((installment) => installment.due >= today && !paidOn(card, installment.month, today))
  const month = monthOf(today)
  const dueIn = (target, list = plan) =>
    sum(list.filter((installment) => monthOf(installment.due) === target).map((installment) => installment.amount))
  return {
    installmentAmount: plan[0].amount,
    paid: plan.length - owed.length,
    current: Math.min(plan.length - owed.length + 1, plan.length),
    remaining: sum(owed.map((installment) => installment.amount)),
    due: dueIn(month),
    dueOwed: dueIn(month, owed),
    dueNext: dueIn(addMonths(month, 1)),
    dueNextOwed: dueIn(addMonths(month, 1), owed),
    finished: owed.length === 0,
    lastDue: plan.at(-1).due,
  }
}

// The expenses with their amount in pesos: one in dollars (`currency: 'USD'`) is converted
// at `rate` (pesos per dollar), to the cent. Everything here that adds amounts up takes
// them like this. Without a rate (null) a dollar expense counts as 0 until there is one.
export const inPesos = (expenses, rate) =>
  expenses.map((expense) =>
    expense.currency === 'USD' ? { ...expense, amount: Math.round(expense.amount * (rate ?? 0) * 100) / 100 } : expense,
  )

export const hasDollars = (expenses) => expenses.some((expense) => expense.currency === 'USD')

// How full something is, as a % between 0 and 100 (a card over its limit shows full).
export const usedShare = (used, limit) => (limit > 0 ? Math.min(Math.max((used / limit) * 100, 0), 100) : 0)

const byId = (cards) => new Map(cards.map((card) => [card.id, card]))

// What a list of expenses adds up to: still owed, and paid this month and the next one,
// each with the part of it still owed.
const owedOf = (expenses, cardOf, today) => {
  const statuses = expenses.map((expense) => expenseStatus(expense, cardOf.get(expense.cardId), today))
  return {
    used: sum(statuses.map((status) => status.remaining)),
    due: sum(statuses.map((status) => status.due)),
    dueOwed: sum(statuses.map((status) => status.dueOwed)),
    dueNext: sum(statuses.map((status) => status.dueNext)),
    dueNextOwed: sum(statuses.map((status) => status.dueNextOwed)),
  }
}

// The last statement of `card` that closed before `today`, the one that is paid next:
// its dates, what it adds up to in each currency (`pesos`, `usd`), the day it was marked
// as paid (`paid`, or null) and whether it is still to fall due (`pending`: once its due
// day is past it counts as paid anyway). `expenses` are the ones of the card.
export function closedStatement(card, expenses, today) {
  const statement = statementOf(addMonths(statementMonth(today, card), -1), card)
  const total = (list) =>
    sum(
      list.flatMap((expense) =>
        installmentPlan(expense, card)
          .filter((installment) => installment.month === statement.month)
          .map((installment) => installment.amount),
      ),
    )
  const inDollars = (expense) => expense.currency === 'USD'
  return {
    ...statement,
    pesos: total(expenses.filter((expense) => !inDollars(expense))),
    usd: total(expenses.filter(inDollars)),
    paid: paidOn(card, statement.month, today),
    pending: statement.due >= today,
  }
}

// `cardOf` is a Map of the cards by id; the expenses must all be of one of them.
// The limit is one, in pesos: `used`, `due` and `dueNext` have the dollars converted at
// `rate`. What is owed in each currency, the way the bank's statement lists it, is in
// `pesos` and `usd`.
const usageOf = (limit, expenses, cardOf, today, rate) => {
  const inDollars = (expense) => expense.currency === 'USD'
  const all = owedOf(inPesos(expenses, rate), cardOf, today)
  return {
    limit,
    ...all,
    available: limit - all.used,
    pesos: owedOf(expenses.filter((expense) => !inDollars(expense)), cardOf, today),
    usd: owedOf(expenses.filter(inDollars), cardOf, today),
  }
}

// Each card with what it has in use on `today` (`used`), what is left of its limit
// (`available`, negative when over it), what is paid this month and the next one (`due`,
// `dueNext`), all in pesos with the dollars at `rate` (null: they count as 0); the same
// three per currency (`pesos`, `usd`), how many expenses it has, the statement that is
// open (`statement`), the last one that closed (`closed`, see closedStatement) and the ones
// whose dates are still an estimate (`toConfirm`, see estimatedStatements).
export function cardUsage(cards, expenses, today, rate = null) {
  const cardOf = byId(cards)
  return cards.map((card) => {
    const own = expenses.filter((expense) => expense.cardId === card.id)
    return {
      ...card,
      ...usageOf(card.limit, own, cardOf, today, rate),
      expenseCount: own.length,
      statement: openStatement(card, today),
      closed: closedStatement(card, own, today),
      toConfirm: estimatedStatements(card, today),
    }
  })
}

// The same, for every card together. Expenses of a card that no longer exists don't count.
export function totalUsage(cards, expenses, today, rate = null) {
  const cardOf = byId(cards)
  const limit = sum(cards.map((card) => card.limit))
  return usageOf(limit, expenses.filter((expense) => cardOf.has(expense.cardId)), cardOf, today, rate)
}

const addTo = (totals, key, amount) => totals.set(key, (totals.get(key) ?? 0) + amount)

// 'YYYY-MM-DD' moved `count` days, on the calendar (no time zone involved).
const addDays = (day, count) => {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + count)
  return date.toISOString().slice(0, 10)
}

export const SPENDING_VIEWS = [
  { key: 'day', label: 'Día' },
  { key: 'month', label: 'Mes' },
  { key: 'year', label: 'Año' },
]
const DAYS_SHOWN = 30
const MONTHS_SHOWN = 6

// The points of the spending chart, `{ key, amount, upcoming }`, oldest first:
// - 'day': what was bought each day of the last 30, at its full amount.
// - 'month': the installments paid in each month (by their due day), from the first one (or
//   six months back) to the last one already committed. Months after the current one are
//   `upcoming`.
// - 'year': the same, per year.
// `cards` give each expense its closing and due days. Empty without expenses.
export function spendingSeries(expenses, view, today, cards = []) {
  if (!expenses.length) return []
  const totals = new Map()

  if (view === 'day') {
    for (const expense of expenses) addTo(totals, expense.date.slice(0, 10), expense.amount)
    return Array.from({ length: DAYS_SHOWN }, (_, index) => {
      const key = addDays(today, index - DAYS_SHOWN + 1)
      return { key, amount: sum([totals.get(key) ?? 0]), upcoming: false }
    })
  }

  const current = view === 'year' ? today.slice(0, 4) : monthOf(today)
  const cardOf = byId(cards)
  for (const expense of expenses) {
    for (const { due, amount } of installmentPlan(expense, cardOf.get(expense.cardId))) {
      addTo(totals, view === 'year' ? due.slice(0, 4) : monthOf(due), amount)
    }
  }
  const keys = [...totals.keys()].sort()
  const next = (key) => (view === 'year' ? String(Number(key) + 1) : addMonths(key, 1))
  const earliest = view === 'year' ? current : addMonths(current, 1 - MONTHS_SHOWN)
  const first = keys[0] < earliest ? keys[0] : earliest
  const last = keys.at(-1) > current ? keys.at(-1) : current

  const points = []
  for (let key = first; key <= last; key = next(key)) {
    points.push({ key, amount: sum([totals.get(key) ?? 0]), upcoming: key > current })
  }
  return points
}
