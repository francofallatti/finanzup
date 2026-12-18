// The expense manager (movements.json): what came in and what went out, each movement in
// pesos or, with `currency: 'USD'`, in dollars. The two are never added together. Nothing
// derived is saved: the totals of a month, what was spent under each category and the days
// of the list all come from the movements.

import { addMonths, recurringDate } from './cards.js'
import { normalizeText } from './categories.js'

const toCents = (amount) => Math.round(amount * 100)

// Movements that repeat (movement-recurring.json): the rent, the salary, a subscription. Each
// rule is `{ id, type, description, amount, currency?, categoryId?, accountId?, day, last }`:
// what is loaded every month on `day` (the last day of a month that doesn't have it), and
// `last`, the month ('YYYY-MM') of the last one loaded. Each one is a plain movement of its
// own, with `recurringId` pointing at its rule, so changing the rule never changes the past.

// The movements the rules owe up to `today`: one per month after each rule's `last` whose day
// has come, also the ones of the months the app was closed. `added` are the new movements and
// `rules` the rules with their `last` moved; `changed` says whether any moved. The id of a
// movement is fixed by its rule and month, so one that is already there (after a restore) is
// not added twice.
export function recurringMovements(rules, movements, today) {
  const taken = new Set(movements.map((movement) => movement.id))
  const added = []
  const next = rules.map((rule) => {
    let { last } = rule
    for (let month = addMonths(last, 1); recurringDate(month, rule.day) <= today; month = addMonths(month, 1)) {
      const id = `${rule.id}-${month}`
      if (!taken.has(id)) {
        added.push({
          id,
          date: recurringDate(month, rule.day),
          type: rule.type,
          amount: rule.amount,
          description: rule.description,
          ...(rule.categoryId && { categoryId: rule.categoryId }),
          ...(rule.accountId && { accountId: rule.accountId }),
          ...(rule.currency && { currency: rule.currency }),
          recurringId: rule.id,
        })
      }
      last = month
    }
    return last === rule.last ? rule : { ...rule, last }
  })
  return { added, rules: next, changed: next.some((rule, index) => rule !== rules[index]) }
}

// The rule a movement starts when it is marked as one that repeats: loaded on its day, from
// the month after its own.
export const movementRule = (id, movement) => ({
  id,
  type: movement.type,
  description: movement.description,
  amount: movement.amount,
  ...(movement.currency && { currency: movement.currency }),
  ...(movement.categoryId && { categoryId: movement.categoryId }),
  ...(movement.accountId && { accountId: movement.accountId }),
  day: Number(movement.date.slice(8)),
  last: movement.date.slice(0, 7),
})

// Whether `movement` is the last one its rule loaded: editing that one changes what comes.
export const isLastOfRule = (movement, movements) =>
  movements.every(
    (other) => other.id === movement.id || other.recurringId !== movement.recurringId || other.date <= movement.date,
  )

// The movements dated in `month` ('YYYY-MM').
export const monthMovements = (movements, month) => movements.filter((movement) => movement.date.startsWith(month))

export const MOVEMENT_CURRENCIES = ['ARS', 'USD']

// The currency of a movement: pesos unless it says dollars.
export const currencyOf = (movement) => (movement.currency === 'USD' ? 'USD' : 'ARS')

// The movements in `currency` ('ARS' or 'USD').
export const inCurrency = (movements, currency) => movements.filter((movement) => currencyOf(movement) === currency)

// The totals of each currency: `{ ARS, USD }`, each as movementTotals gives them.
export const totalsByCurrency = (movements) =>
  Object.fromEntries(MOVEMENT_CURRENCIES.map((currency) => [currency, movementTotals(inCurrency(movements, currency))]))

// What came in, what went out and what is left (negative when more went out), of movements
// in one currency.
export function movementTotals(movements) {
  let income = 0
  let expense = 0
  for (const movement of movements) {
    if (movement.type === 'income') income += toCents(movement.amount)
    else expense += toCents(movement.amount)
  }
  return { income: income / 100, expense: expense / 100, balance: (income - expense) / 100 }
}

// The movements of one `type` added up by category, the biggest first: `{ category, amount,
// share }`, with `share` from 0 to 100. They have to be in one currency. A subcategory counts under its main category.
// Without a category, or with one that no longer exists, they go together as `category: null`.
export function totalsByCategory(movements, categories, type = 'expense') {
  const byId = new Map(categories.map((category) => [category.id, category]))
  const mainOf = (id) => {
    const category = byId.get(id)
    return byId.get(category?.parentId) ?? category ?? null
  }

  const cents = new Map()
  for (const movement of movements) {
    if (movement.type !== type) continue
    const category = mainOf(movement.categoryId)
    cents.set(category, (cents.get(category) ?? 0) + toCents(movement.amount))
  }
  const total = [...cents.values()].reduce((sum, value) => sum + value, 0)
  return [...cents]
    .map(([category, value]) => ({ category, amount: value / 100, share: (value / total) * 100 }))
    .sort((a, b) => b.amount - a.amount)
}

// The totals by category of a month (totalsByCategory) with what each one was the month
// before: `previous`, its amount then (0 when it had none), and `change`, how much it moved
// in percent (null when there was nothing to compare with). `before` are the totals of that
// other month, in the same currency. A category with nothing this month is not listed.
export function withCategoryChange(totals, before) {
  const amounts = new Map(before.map(({ category, amount }) => [category?.id ?? null, amount]))
  return totals.map((item) => {
    const previous = amounts.get(item.category?.id ?? null) ?? 0
    return { ...item, previous, change: previous > 0 ? ((item.amount - previous) / previous) * 100 : null }
  })
}

// One point per day of `month` ('YYYY-MM'), with what came in and what went out in it:
// `{ date, income, expense }`. They have to be in one currency.
export function dailySeries(movements, month) {
  const [year, monthNumber] = month.split('-').map(Number)
  const days = new Date(year, monthNumber, 0).getDate()
  return Array.from({ length: days }, (_, index) => {
    const date = `${month}-${String(index + 1).padStart(2, '0')}`
    const { income, expense } = movementTotals(movements.filter((movement) => movement.date === date))
    return { date, income, expense }
  })
}

// One point per month, the `count` that end in `month` ('YYYY-MM'), the oldest first: `{ month,
// income, expense, balance }`, as movementTotals gives them (`balance` is what was saved,
// negative when more went out). They have to be in one currency.
export function monthlySeries(movements, month, count = 6) {
  return Array.from({ length: count }, (_, index) => {
    const at = addMonths(month, index - count + 1)
    return { month: at, ...movementTotals(monthMovements(movements, at)) }
  })
}

// The movements by day, the newest day first: `{ date, movements, net }`. In a day, the one
// loaded last goes first. `net` is what came in minus what went out that day, in each
// currency: `{ ARS, USD }`.
// The time a movement was loaded at (`time`, HH:mm, local), which orders it in its day. The
// ones from before the field have none and count as loaded at noon (NO_TIME): among them the
// order of the array still decides.
export const NO_TIME = '12:00'
export const timeOf = (movement) => movement.time ?? NO_TIME
export const nowTime = (date = new Date()) =>
  `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`

// The movements loaded by hand together with the payments of card statements shown as
// movements (paymentMovements), as groupByDay is to list them. A day goes by the time each was
// loaded (the payment's for its expenses); at the same time, first what was loaded by hand,
// the last one on top, and after it the payments, in their own order.
export const withPayments = (movements, payments) => [...[...payments].reverse(), ...movements]

export function groupByDay(movements) {
  const days = new Map()
  for (const movement of [...movements].reverse()) {
    if (!days.has(movement.date)) days.set(movement.date, [])
    days.get(movement.date).push(movement)
  }
  return [...days]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([date, unsorted]) => {
      // The last loaded on top; the sort keeps the order of the ones loaded at the same time.
      const list = unsorted.sort((a, b) => timeOf(b).localeCompare(timeOf(a)))
      const totals = totalsByCurrency(list)
      return { date, movements: list, net: { ARS: totals.ARS.balance, USD: totals.USD.balance } }
    })
}

// What the list of movements can be narrowed by: a text of the description, a category, an
// account and the amount (`min` and `max`, as typed). Empty is "any"; 'none' in `categoryId`
// or `accountId` asks for the ones without.
export const NO_FILTERS = { text: '', categoryId: '', accountId: '', min: '', max: '' }

export const hasFilters = (filters) => Object.keys(NO_FILTERS).some((key) => filters[key] !== '')

const typedAmount = (text) => (text === '' || Number.isNaN(Number(text)) ? null : Number(text))

// The movements that pass `filters`. The description is compared without minding capitals
// or accents (normalizeText). A main category takes the ones of its subcategories too. A
// movement whose category or account no longer exists counts as without it, as the list
// shows it. The amount is compared as it is, whichever the currency and the type.
export function filterMovements(movements, filters, { categories = [], accounts = [] } = {}) {
  const text = normalizeText(filters.text ?? '')
  const categoryById = new Map(categories.map((category) => [category.id, category]))
  const accountIds = new Set(accounts.map((account) => account.id))
  const min = typedAmount(filters.min ?? '')
  const max = typedAmount(filters.max ?? '')

  const inCategory = (movement) => {
    const category = categoryById.get(movement.categoryId)
    if (!filters.categoryId) return true
    if (filters.categoryId === 'none') return !category
    return category?.id === filters.categoryId || category?.parentId === filters.categoryId
  }
  const inAccount = (movement) => {
    if (!filters.accountId) return true
    if (filters.accountId === 'none') return !accountIds.has(movement.accountId)
    return movement.accountId === filters.accountId
  }

  return movements.filter(
    (movement) =>
      (!text || normalizeText(movement.description).includes(text)) &&
      inCategory(movement) &&
      inAccount(movement) &&
      (min === null || movement.amount >= min) &&
      (max === null || movement.amount <= max),
  )
}
