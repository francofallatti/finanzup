// The budget (budget.json): the income of a month split in parts ("Gastos fijos", "Ocio"),
// each with the categories that count against it. Nothing derived is saved: what was spent
// comes from the expenses of the cards.
import { installmentPlan, monthOf, ratesOf } from './cards.js'

const round = (value) => Math.round(value * 100) / 100

// What a part is worth in a month: its fixed amount, or its share of the income.
export const groupAmount = (group, income) => group.amount ?? round((income * group.percent) / 100)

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

const bySpent = (a, b) => b.spent - a.spent

// How a month stands against the budget. `spending` is what monthSpending gives and
// `categories` all of them. A category counts in the part that lists it; a subcategory that
// no part lists goes with its category. What no part takes (and the expenses without a
// category, `category: null`) ends in `unassigned`.
// Each part comes with what it is worth (`budgeted`), `spent`, `remaining` (negative when it
// went over) and its `items`: `{ category, spent }`, the biggest first. `free` is the income
// no part has taken.
export function budgetSummary(budget, categories, spending) {
  const categoryOf = new Map(categories.map((category) => [category.id, category]))
  const listedIn = new Map(budget.groups.flatMap((group) => group.categoryIds.map((id) => [id, group.id])))
  const groupOf = (category) => listedIn.get(category.id) ?? listedIn.get(category.parentId) ?? null

  // The categories each part shows: the ones it lists, and whatever else was spent in it.
  const items = new Map(budget.groups.map((group) => [group.id, []]))
  const unassigned = []
  let uncategorized = 0
  for (const category of categories) {
    const spent = spending.get(category.id) ?? 0
    const groupId = groupOf(category)
    if (groupId === null) {
      if (spent > 0) unassigned.push({ category, spent })
    } else if (spent > 0 || listedIn.has(category.id)) {
      items.get(groupId).push({ category, spent })
    }
  }
  // Spent under a category that no longer exists: it counts as having none.
  for (const [id, spent] of spending) if (!categoryOf.has(id)) uncategorized += spent
  if (uncategorized > 0) unassigned.push({ category: null, spent: round(uncategorized) })

  const total = (list) => round(list.reduce((sum, item) => sum + item.spent, 0))
  const groups = budget.groups.map((group) => {
    const own = items.get(group.id).sort(bySpent)
    const budgeted = groupAmount(group, budget.income)
    const spent = total(own)
    return { ...group, budgeted, spent, remaining: round(budgeted - spent), items: own }
  })
  const budgeted = round(groups.reduce((sum, group) => sum + group.budgeted, 0))
  const loose = { spent: total(unassigned), items: unassigned.sort(bySpent) }
  return {
    income: budget.income,
    budgeted,
    free: round(budget.income - budgeted),
    spent: round(groups.reduce((sum, group) => sum + group.spent, loose.spent)),
    groups,
    unassigned: loose,
  }
}

// The part that already lists each category, by the category's id.
export const groupsByCategory = (budget) =>
  new Map(budget.groups.flatMap((group) => group.categoryIds.map((id) => [id, group])))

// The budget without the categories `ids`, which are being deleted: each one leaves its part.
export const removeFromBudget = (budget, ids) => ({
  ...budget,
  groups: budget.groups.map((group) => ({ ...group, categoryIds: group.categoryIds.filter((id) => !ids.includes(id)) })),
})

// The budget after the category `fromId` was merged into `toId`: the first one is gone from
// its part. The second one stays where it was; if no part listed it, it takes the place the
// first one had.
export function mergeInBudget(budget, fromId, toId) {
  const listed = budget.groups.some((group) => group.categoryIds.includes(toId))
  return {
    ...budget,
    groups: budget.groups.map((group) =>
      group.categoryIds.includes(fromId)
        ? { ...group, categoryIds: group.categoryIds.flatMap((id) => (id !== fromId ? [id] : listed ? [] : [toId])) }
        : group,
    ),
  }
}
