// The expense manager (movements.json): what came in and what went out, each movement in
// pesos or, with `currency: 'USD'`, in dollars. The two are never added together. Nothing
// derived is saved: the totals of a month, what was spent under each category and the days
// of the list all come from the movements.

import { addMonths, recurringDate } from './cards.js'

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

// The movements by day, the newest day first: `{ date, movements, net }`. In a day, the one
// loaded last goes first. `net` is what came in minus what went out that day, in each
// currency: `{ ARS, USD }`.
export function groupByDay(movements) {
  const days = new Map()
  for (const movement of [...movements].reverse()) {
    if (!days.has(movement.date)) days.set(movement.date, [])
    days.get(movement.date).push(movement)
  }
  return [...days]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([date, list]) => {
      const totals = totalsByCurrency(list)
      return { date, movements: list, net: { ARS: totals.ARS.balance, USD: totals.USD.balance } }
    })
}
