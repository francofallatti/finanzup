// The budget (budget.json): the income of a month split in parts ("Gastos fijos", "Ocio"),
// each with the categories that count against it, or for saving (utils/savings.js). The parts
// can change from one month to another (utils/budgetMonths.js): here `budget` is always the one
// of a month, `{ income, groups }`. Nothing derived is saved: what was spent
// comes from the expenses of the cards and the movements of the expense manager, and the
// income from those movements.
import { NEARLY_FULL, addMonths, installmentPlan, monthOf, rateOn, ratesOf, recurringDate, usedShare } from './cards.js'
import { recurringMovements } from './movements.js'

const round = (value) => Math.round(value * 100) / 100

// What a part is worth in a month: its fixed amount, or its share of the income.
export const groupAmount = (group, income) => group.amount ?? round((income * group.percent) / 100)

// What the other parts leave for the part `id` (none for a new one): `{ percent, amount }`,
// never below 0. Without an income a fixed amount can't be weighed: only the shares count,
// and `amount` is null.
export function leftFor(budget, id) {
  const others = budget.groups.filter((group) => group.id !== id)
  const shares = others.reduce((sum, group) => sum + (group.percent ?? 0), 0)
  const fixed = others.reduce((sum, group) => sum + (group.amount ?? 0), 0)
  const percent = Math.max(0, 100 - shares - (budget.income > 0 ? (fixed / budget.income) * 100 : 0))
  return {
    // Rounded down, so what it says always fits (the 1e-9 is for sums like 33.3 + 56.7).
    percent: Math.floor(percent * 100 + 1e-9 * 100) / 100,
    amount: budget.income > 0 ? Math.floor((budget.income * percent) / 100 + 1e-6) : null,
  }
}

// Whether `group` (a new part, or one as it would be saved) takes more than what is left of
// the income. One that already did can still be saved while it doesn't grow: its name can be
// changed, and it can be lowered little by little.
export function takesTooMuch(budget, group) {
  const left = leftFor(budget, group.id)
  const fits = group.percent !== undefined ? group.percent <= left.percent : left.amount === null || group.amount <= left.amount
  if (fits) return false
  const before = budget.groups.find((other) => other.id === group.id)
  if (!before) return true
  if (group.percent !== undefined && before.percent !== undefined) return group.percent > before.percent
  return groupAmount(group, budget.income) > groupAmount(before, budget.income)
}

// The pesos paid in `month` ('YYYY-MM') under each category, by its id ('' for the expenses
// without one): the installments of the card expenses that are due in it, which is the money
// that leaves the income that month. The ones in dollars count at the rate of their
// statement (`dollars`, see statementRate); without a rate they count as 0.
export function monthSpending(expenses, cards, month, today, dollars) {
  const cents = new Map()
  for (const { expense, amount } of monthInstallments(expenses, cards, month, today, dollars)) {
    const key = expense.categoryId ?? ''
    cents.set(key, (cents.get(key) ?? 0) + Math.round(amount * 100))
  }
  return new Map([...cents].map(([key, value]) => [key, value / 100]))
}

// The same money one by one: each installment of a card expense that is due in `month`, as
// `{ expense, card, number, amount }`, with `amount` in pesos (see monthSpending).
export function monthInstallments(expenses, cards, month, today, dollars) {
  const cardOf = new Map(cards.map((card) => [card.id, card]))
  return expenses.flatMap((expense) => {
    const card = cardOf.get(expense.cardId)
    return installmentPlan(expense, card, ratesOf(card, today, dollars))
      .filter(({ due }) => monthOf(due) === month)
      .map(({ number, amount }) => ({ expense, card, number, amount }))
  })
}

// The cents in pesos of a movement of the expense manager. One in dollars counts at the
// official dollar of its day, or today's when that one is not known; without any, as 0.
// `dollars` is what statementRate takes.
export const centsOf = ({ amount, currency, date }, dollars) => {
  const rate = currency === 'USD' ? (rateOn(dollars?.history?.official, date) ?? dollars?.official ?? 0) : 1
  return Math.round(amount * rate * 100)
}

// The movements of the expense manager with the ones in dollars turned into pesos, as
// monthExpenses counts them, and marked `inDollars`.
export const movementsInPesos = (movements, dollars) =>
  movements.map((movement) =>
    movement.currency === 'USD'
      ? { ...movement, amount: centsOf(movement, dollars) / 100, currency: 'ARS', inDollars: true }
      : movement,
  )

// Everything spent in `month` under each category, in pesos: what the cards took
// (`cardSpending`, from monthSpending) and the expenses of the manager dated in it. The
// statements the manager shows as expenses are not in `movements`: nothing counts twice.
export function monthExpenses(cardSpending, movements, month, dollars) {
  const cents = new Map([...cardSpending].map(([id, amount]) => [id, Math.round(amount * 100)]))
  for (const movement of movements) {
    if (movement.type !== 'expense' || monthOf(movement.date) !== month) continue
    const key = movement.categoryId ?? ''
    cents.set(key, (cents.get(key) ?? 0) + centsOf(movement, dollars))
  }
  return new Map([...cents].map(([key, value]) => [key, value / 100]))
}

// How many months back monthProjection looks at.
const PROJECTION_MONTHS = 3

// What the month of `today` will have taken by its end, by category: `{ spending, added, from, months }`,
// or null while there is no past to go by. `added` is what was summed to what it took so far, one
// by one: `{ categoryId, source, amount }`, with `source` 'card', 'repeating' or 'usual'. `spending` starts from what it took so far (from
// monthExpenses) and adds:
// - `charges`, what the cards will still charge that is due this month (monthSpending of
//   upcomingCharges); the installments due in it are already in `spending`;
// - what the `rules` of the movements that repeat will still load;
// - for the rest, what each category usually takes in the days that are left: the average of
//   those same days in the last months, up to what it usually takes in a whole month (the
//   rent paid early is not paid twice). Not the pace of the month, which a big payment on
//   the first days blows up.
// The days left start after `from`, the day of the last movement typed this month (null when
// there is none): what was not typed yet is not a day without expenses.
export function monthProjection(spending, { movements, rules, charges, today, dollars }) {
  const month = monthOf(today)
  const typed = movements.filter((movement) => !movement.recurringId)
  const from = typed.reduce((last, { date }) => (monthOf(date) === month && date > (last ?? '') ? date : last), null)
  const end = recurringDate(month, 31)
  const day = from ? Number(from.slice(8)) : 0
  // The last day of a short month leaves nothing, whatever a longer one had after it.
  const isLeft = (date) => from !== end && Number(date.slice(8)) > day

  const past = typed.filter((movement) => movement.type === 'expense')
  const months = Array.from({ length: PROJECTION_MONTHS }, (_, index) => addMonths(month, -index - 1)).filter((each) =>
    // The month it was first used in counts only if it was already in use on this day.
    past.some(({ date }) => date <= recurringDate(each, Math.max(day, 1))),
  )
  if (!months.length) return null

  const usual = new Map()
  const soFar = new Map()
  const add = (map, key, value) => map.set(key, (map.get(key) ?? 0) + value)
  for (const movement of past) {
    const key = movement.categoryId ?? ''
    const cents = centsOf(movement, dollars)
    if (monthOf(movement.date) === month) add(soFar, key, cents)
    else if (months.includes(monthOf(movement.date))) {
      const entry = usual.get(key) ?? { whole: 0, left: 0 }
      usual.set(key, { whole: entry.whole + cents, left: entry.left + (isLeft(movement.date) ? cents : 0) })
    }
  }

  const total = new Map([...spending].map(([key, amount]) => [key, Math.round(amount * 100)]))
  const added = new Map()
  const expect = (key, source, cents) => {
    add(total, key, cents)
    add(added, `${source}:${key}`, cents)
  }
  for (const [key, amount] of charges) expect(key, 'card', Math.round(amount * 100))
  for (const movement of recurringMovements(rules, movements, end).added) {
    if (movement.type === 'expense' && movement.date > today) expect(movement.categoryId ?? '', 'repeating', centsOf(movement, dollars))
  }
  for (const [key, { whole, left }] of usual) {
    const rest = Math.min(left / months.length, whole / months.length - (soFar.get(key) ?? 0))
    if (rest > 0) expect(key, 'usual', Math.round(rest))
  }
  return {
    spending: new Map([...total].map(([key, cents]) => [key, cents / 100])),
    added: [...added]
      .filter(([, cents]) => cents !== 0)
      .map(([key, cents]) => {
        const [source] = key.split(':', 1)
        return { categoryId: key.slice(source.length + 1), source, amount: cents / 100 }
      }),
    from,
    months: months.length,
  }
}

// What came in during `month`, in pesos.
export const monthIncome = (movements, month, dollars) =>
  movements
    .filter((movement) => movement.type === 'income' && monthOf(movement.date) === month)
    .reduce((sum, movement) => sum + centsOf(movement, dollars), 0) / 100

// The income the budget of `month` is split from: `{ income, received, month }`, where
// `received` is what came in that month and `month` the one `income` is from. A month that is
// over counts what came in. The one going on (or one to come) is not all in yet: until it
// goes over the last whole month, that one stands for it, so the shares of the income don't
// start the month at 0. Without any income in the manager it is the one typed by hand
// (`typed`, the `income` of budget.json), and `month` is null.
export function budgetIncome(movements, month, today, dollars, typed) {
  if (!movements.some((movement) => movement.type === 'income')) return { income: typed, received: 0, month: null }
  const received = monthIncome(movements, month, dollars)
  const current = monthOf(today)
  if (month >= current) {
    const last = addMonths(current, -1)
    const reference = monthIncome(movements, last, dollars)
    if (reference > received) return { income: reference, received, month: last }
  }
  return { income: received, received, month }
}

const reservedIds = (accounts) => new Set(accounts.filter((account) => account.reserved).map((account) => account.id))

// The movements (or the rules of the ones that repeat) that don't go through a reserved
// account: what comes into one is not there to be split, and what one pays doesn't come out
// of the income.
export function withoutReserved(movements, accounts) {
  const reserved = reservedIds(accounts)
  return movements.filter((movement) => !reserved.has(movement.accountId))
}

// What the transfers put in the reserved accounts, as `{ date, accountId, amount, currency }`:
// positive when it was set aside in `accountId` and negative when it came back. It is what the
// account that is not reserved gave or got, in its currency. Between two reserved ones, or two
// that are not, nothing changes. The ones in `saving` (the accounts the parts of the month save
// in) count as reserved too.
export function reservedMoves(transfers, accounts, saving = []) {
  const reserved = new Set([...reservedIds(accounts), ...saving])
  const byId = new Map(accounts.map((account) => [account.id, account]))
  return transfers
    .filter(({ fromId, toId }) => reserved.has(fromId) !== reserved.has(toId))
    .map(({ date, fromId, toId, amount, received }) =>
      reserved.has(toId)
        ? { date, accountId: toId, amount, currency: byId.get(fromId)?.currency }
        : { date, accountId: fromId, amount: -(received ?? amount), currency: byId.get(toId)?.currency },
    )
}

// What was set aside in `month`, in pesos, less what came back. Never below 0: taking money
// out of the reserve doesn't make the income bigger.
const monthReserved = (moves, month, dollars) =>
  Math.max(0, moves.filter(({ date }) => monthOf(date) === month).reduce((sum, move) => sum + centsOf(move, dollars), 0)) / 100

// `source` (from budgetIncome) with the money set aside (`moves`, from reservedMoves) out of
// its `income`: adds `entered`, the income before that, `reserved`, how much it was, and
// `reservedMonth`, when. While the last whole month stands for `month`, so does what was set
// aside in it, unless more was already set aside in `month`. An income typed by hand is
// taken as what there is to split.
export function availableIncome(source, moves, month, dollars) {
  const none = { ...source, entered: source.income, reserved: 0, reservedMonth: null }
  if (source.month === null) return none
  const [reserved, reservedMonth] = [source.month, month]
    .map((each) => [monthReserved(moves, each, dollars), each])
    .reduce((most, each) => (each[0] > most[0] ? each : most))
  if (!reserved) return none
  return { ...source, income: Math.max(0, round(source.income - reserved)), entered: source.income, reserved, reservedMonth }
}

const bySpent = (a, b) => b.spent - a.spent

// How `spent` stands against what there is for it: `near` from 90% of it, until it goes `over`.
const standing = (spent, worth) => {
  const over = spent > worth
  return { spent, remaining: round(worth - spent), over, near: !over && usedShare(spent, worth) >= NEARLY_FULL }
}

// How a month stands against the budget. `spending` is what monthExpenses gives and
// `categories` all of them. A category counts in the part that lists it; a subcategory that
// no part lists goes with its category. What no part takes (and the expenses without a
// category, `category: null`) ends in `unassigned`.
// Each part comes with what it is worth (`budgeted`), `spent`, `remaining` (negative when it
// went `over`), whether it is `near` that and its `items`: `{ category, spent, limit }`, the
// biggest first. `limit` is null, or how the category stands against its own one: its
// `amount` and the same fields as the part, counting also the subcategories that go with it.
// `free` is the income no part has taken.
// A part for saving is filled with `saved` (savedByGroup, by its id) or, the first one that
// saves what is left, with the income that was neither spent nor saved. It is good news when
// it gets full: it is never `near` nor `over`, but `met`. What it takes is not `spent`: the
// ones that save in an account add up in `saved`.
export function budgetSummary(budget, categories, spending, saved = new Map()) {
  const categoryOf = new Map(categories.map((category) => [category.id, category]))
  const listedIn = new Map(budget.groups.flatMap((group) => group.categoryIds.map((id) => [id, group.id])))
  const groupOf = (category) => listedIn.get(category.id) ?? listedIn.get(category.parentId) ?? null

  // The categories each part shows: the ones it lists, and whatever else was spent in it.
  const items = new Map(budget.groups.map((group) => [group.id, []]))
  const amounts = new Map(budget.groups.flatMap((group) => (group.limits ?? []).map(({ categoryId, amount }) => [categoryId, amount])))
  const limitOf = ({ id }) => {
    const amount = amounts.get(id)
    if (amount === undefined) return null
    const along = categories.filter((category) => category.parentId === id && !listedIn.has(category.id))
    const spent = [id, ...along.map((category) => category.id)].reduce((sum, each) => sum + (spending.get(each) ?? 0), 0)
    return { amount, ...standing(round(spent), amount) }
  }
  const unassigned = []
  let uncategorized = 0
  for (const category of categories) {
    const spent = spending.get(category.id) ?? 0
    const groupId = groupOf(category)
    if (groupId === null) {
      if (spent > 0) unassigned.push({ category, spent })
    } else if (spent > 0 || listedIn.has(category.id)) {
      items.get(groupId).push({ category, spent, limit: limitOf(category) })
    }
  }
  // Spent under a category that no longer exists: it counts as having none.
  for (const [id, spent] of spending) if (!categoryOf.has(id)) uncategorized += spent
  if (uncategorized > 0) unassigned.push({ category: null, spent: round(uncategorized) })

  const total = (list) => round(list.reduce((sum, item) => sum + item.spent, 0))
  const loose = { spent: total(unassigned), items: unassigned.sort(bySpent) }
  const spent = round([...items.values()].reduce((sum, own) => sum + total(own), loose.spent))
  const inAccounts = round([...saved.values()].reduce((sum, amount) => sum + amount, 0))
  const rest = budget.groups.find(({ saving }) => saving?.since)
  const filled = (group) => (group === rest ? Math.max(0, round(budget.income - spent - inAccounts)) : (saved.get(group.id) ?? 0))
  const groups = budget.groups.map((group) => {
    const own = items.get(group.id).sort(bySpent)
    const budgeted = groupAmount(group, budget.income)
    if (group.saving) {
      const amount = filled(group)
      return { ...group, budgeted, spent: amount, remaining: round(budgeted - amount), over: false, near: false, met: amount >= budgeted, items: own }
    }
    return { ...group, budgeted, ...standing(total(own), budgeted), items: own }
  })
  const budgeted = round(groups.reduce((sum, group) => sum + group.budgeted, 0))
  return {
    income: budget.income,
    budgeted,
    free: round(budget.income - budgeted),
    spent,
    saved: inAccounts,
    groups,
    unassigned: loose,
  }
}

// The part that already lists each category, by the category's id.
export const groupsByCategory = (budget) =>
  new Map(budget.groups.flatMap((group) => group.categoryIds.map((id) => [id, group])))

// `group` with `limits` as its limits by category, or without the field when there is none.
export function withLimits(group, limits) {
  const { limits: _, ...rest } = group
  return limits.length ? { ...rest, limits } : rest
}

// The parts without the categories `ids`: each one leaves its part, with its limit.
export const removeFromGroups = (groups, ids) =>
  groups.map((group) =>
    withLimits(
      { ...group, categoryIds: group.categoryIds.filter((id) => !ids.includes(id)) },
      (group.limits ?? []).filter(({ categoryId }) => !ids.includes(categoryId)),
    ),
  )

// The parts with the category `id` in the one `groupId`, and out of any other.
export const assignToGroups = (groups, id, groupId) =>
  removeFromGroups(groups, [id]).map((group) => (group.id === groupId ? { ...group, categoryIds: [...group.categoryIds, id] } : group))

// The parts after the category `fromId` was merged into `toId`: the first one is gone from
// its part. The second one stays where it was, with its own limit; if no part listed it, it
// takes the place the first one had, and its limit.
export function mergeInGroups(groups, fromId, toId) {
  const listed = groups.some((group) => group.categoryIds.includes(toId))
  if (listed) return removeFromGroups(groups, [fromId])
  const swap = (id) => (id === fromId ? toId : id)
  return groups.map((group) =>
    withLimits(
      { ...group, categoryIds: group.categoryIds.map(swap) },
      (group.limits ?? []).map((limit) => ({ ...limit, categoryId: swap(limit.categoryId) })),
    ),
  )
}

// How each part went month by month, each month against the parts it had. `months`, the
// oldest first, is `{ month, income, received, groups, spending, saved }`: what there was to
// split, what came in, the parts, what monthExpenses gives and what savedByGroup gives. The
// months before the first one with something loaded are left out, and null means there is no
// month that is over yet, or no part.
// Gives `{ months, groups }`: each month with its `open` (`current`, not over yet) and each
// part, the ones of the last month first, with a point per month: null when it was not there,
// or `{ month, open, spent, budgeted, over, met }`. `budgeted` is null in a month without an
// income to take the share of. `over` is for the parts that are spent and `met` for the ones
// for saving (`saving`), null in the others and when there is nothing to compare with; what is
// left of a month that is not over is not known (`spent` null). `count` of `compared` months
// went over (or were met) and `average` is what it took per month; the open month is in none.
// `total` is all it took against all it was worth in the compared months (null without any).
export function budgetHistory(categories, months, current) {
  const first = months.findIndex(({ received, spending }) => received > 0 || [...spending.values()].some((spent) => spent > 0))
  const used = first < 0 ? [] : months.slice(first).map((each) => ({ ...each, open: each.month >= current }))
  const parts = new Map()
  for (const { groups } of used.toReversed()) for (const group of groups) if (!parts.has(group.id)) parts.set(group.id, group)
  if (!parts.size || !used.some(({ open }) => !open)) return null

  const summaries = used.map(({ income, groups, spending, saved }) => budgetSummary({ income, groups }, categories, spending, saved))
  const groups = [...parts.values()].map(({ id, name, color, saving }) => {
    const points = used.map(({ month, open, income }, at) => {
      const group = summaries[at].groups.find((other) => other.id === id)
      if (!group) return null
      const known = group.percent === undefined || income > 0
      const unknown = open && group.saving?.since !== undefined
      return {
        month,
        open,
        spent: unknown ? null : group.spent,
        budgeted: known ? group.budgeted : null,
        over: known && !group.saving ? group.over : null,
        met: known && group.saving && !unknown ? group.met : null,
      }
    })
    const closed = points.filter((point) => point && !point.open)
    const compared = closed.filter(({ over, met }) => (saving ? met : over) !== null)
    const sum = (field) => round(compared.reduce((all, point) => all + point[field], 0))
    return {
      id,
      name,
      color,
      saving: Boolean(saving),
      points,
      total: compared.length ? { spent: sum('spent'), budgeted: sum('budgeted') } : null,
      compared: compared.length,
      count: closed.filter(({ over, met }) => (saving ? met : over)).length,
      average: closed.length ? round(closed.reduce((sum, { spent }) => sum + spent, 0) / closed.length) : null,
    }
  })
  return { months: used.map(({ month, open, income }) => ({ month, open, income })), groups }
}
