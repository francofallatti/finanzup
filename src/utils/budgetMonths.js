// The budget can be different every month. `groups` of budget.json are its parts from the last
// change on, and `past` (optional, the oldest first) the ones before: `{ until, groups }`, all
// the parts that counted up to the month `until` ('YYYY-MM'), since the change before that.
import { addMonths } from './cards.js'
import { assignToGroups, mergeInGroups, removeFromGroups } from './budget.js'

// The same as a list: the parts and the month they count `from` ('' is the start).
const plansOf = ({ groups, past = [] }) =>
  [...past.map((each) => each.groups), groups].map((each, index) => ({
    from: index ? addMonths(past[index - 1].until, 1) : '',
    groups: each,
  }))
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

// The parts of `month`. The months from before there was any part go against the first ones,
// so whoever starts a budget today can see how the past ones would have gone.
export function groupsOf(budget, month) {
  const plans = plansOf(budget)
  const first = plans.find(({ groups }) => groups.length > 0)
  if (!first) return []
  return first.from > month ? first.groups : plans.findLast(({ from }) => from <= month).groups
}

// The budget after `change` (it gets the parts of a month and gives them changed) in `month`:
// from it on, also over what changes later, or, with `only`, in that month alone.
export function changeMonth(budget, month, change, { only = false } = {}) {
  const [start, ...changes] = plansOf(budget)
  const at = new Map(changes.map(({ from, groups }) => [from, groups]))
  const next = addMonths(month, 1)
  const before = groupsOf(budget, month)
  if (only) at.set(next, groupsOf(budget, next))
  at.set(month, before)
  const changed = [...at]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([from, groups]) => ({ from, groups: from === month || (!only && from > month) ? change(groups) : groups }))
  // A change that leaves everything as it was the month before is not one.
  const plans = [start]
  for (const plan of changed) if (!same(plan.groups, plans.at(-1).groups)) plans.push(plan)
  const past = plans.slice(0, -1).map(({ groups }, index) => ({ until: addMonths(plans[index + 1].from, -1), groups }))
  return { income: budget.income, groups: plans.at(-1).groups, ...(past.length > 0 && { past }) }
}

// Whether the parts changed in `month`, against the ones of the month before.
export const changedIn = (budget, month) => !same(groupsOf(budget, month), groupsOf(budget, addMonths(month, -1)))

// Changes for changeMonth. Each one fits the parts of any month: a later one can have others.

// `group` as it is now. With `isNew` it is added; if not, it changes only where it is. The
// categories it takes leave the other parts.
export const putGroup = (group, { isNew = false } = {}) => (groups) => {
  const exists = groups.some(({ id }) => id === group.id)
  if (!exists && !isNew) return groups
  const others = groups.map((other) => (other.id === group.id ? group : removeFromGroups([other], group.categoryIds)[0]))
  return exists ? others : [...others, group]
}
export const dropGroup = (id) => (groups) => groups.filter((group) => group.id !== id)
export const assignCategory = (id, groupId) => (groups) =>
  groups.some((group) => group.id === groupId) ? assignToGroups(groups, id, groupId) : groups

// What a change in the categories does to the parts of every month.
const inEvery = (budget, change) => ({
  ...budget,
  groups: change(budget.groups),
  ...(budget.past && { past: budget.past.map(({ until, groups }) => ({ until, groups: change(groups) })) }),
})

// The budget without the categories `ids`, which are being deleted.
export const removeFromBudget = (budget, ids) => inEvery(budget, (groups) => removeFromGroups(groups, ids))
// The budget after the category `fromId` was merged into `toId`.
export const mergeInBudget = (budget, fromId, toId) => inEvery(budget, (groups) => mergeInGroups(groups, fromId, toId))
// Whether some part, of any month, has one of the categories `ids`.
export const budgetHas = (budget, ids) =>
  plansOf(budget).some(({ groups }) => groups.some(({ categoryIds }) => categoryIds.some((id) => ids.includes(id))))
