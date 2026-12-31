import { useCallback, useMemo } from 'react'
import { useCardDollars } from './useCardDollars.js'
import { availableIncome, budgetIncome, monthExpenses, monthSpending, reservedMoves, withoutReserved } from '../utils/budget.js'
import { groupsOf } from '../utils/budgetMonths.js'
import { directContributions, savedByGroup, savingAccounts } from '../utils/savings.js'

// What the budget is measured against in any month, for the screens that show it: the budget
// and the statistics. It takes the whole `budget` and the documents as they are saved, and gives
// the `movements` that count (without the ones of the reserved accounts: neither what goes
// through them nor what was moved to them counts, unless a part saves in them), `movesOf`,
// `incomeOf` and `monthData` (below), and the `cardDollars` everything is turned at.
export function useBudgetMonths({ budget, cards, expenses, movements: allMovements, accounts, transfers, assets, transactions, today, anyGoal = false }) {
  const movements = useMemo(() => withoutReserved(allMovements, accounts), [allMovements, accounts])
  const direct = useMemo(() => directContributions(transactions, assets, accounts), [transactions, assets, accounts])
  // What counts at the official dollar: the movements, what was set aside and, with a goal in
  // dollars (or with `anyGoal`, while a form can set one), what is missing for it.
  const inOfficial = useMemo(() => {
    const saving = new Set([budget, ...(budget.past ?? [])].flatMap((plan) => [...savingAccounts(plan.groups)]))
    const goals = accounts.filter(({ id, currency }) => currency === 'USD' && (anyGoal || saving.has(id)))
    return [...movements, ...reservedMoves(transfers, accounts, saving), ...direct.filter(({ accountId }) => saving.has(accountId)), ...goals]
  }, [movements, transfers, accounts, direct, budget, anyGoal])
  const cardDollars = useCardDollars(cards, expenses, inOfficial)
  const { dollars } = cardDollars
  // What was moved to the reserved accounts and to the ones the parts of a month save in: the
  // first is out of the income and the second fills those parts.
  const movesOf = useCallback(
    (saving) => {
      const all = reservedMoves(transfers, accounts, saving)
      return { aside: all.filter(({ accountId }) => !saving.has(accountId)), saved: [...all.filter(({ accountId }) => saving.has(accountId)), ...direct] }
    },
    [transfers, accounts, direct],
  )
  const incomeOf = useCallback(
    (each) => {
      const { aside } = movesOf(savingAccounts(groupsOf(budget, each)))
      return availableIncome(budgetIncome(movements, each, today, dollars, budget.income), aside, each, dollars)
    },
    [movements, movesOf, today, dollars, budget],
  )
  // Everything of a month: what there was, its parts, what was spent and what was saved.
  const monthData = useCallback(
    (each) => {
      const { income, received } = incomeOf(each)
      const parts = groupsOf(budget, each)
      return {
        month: each,
        income,
        received,
        groups: parts,
        spending: monthExpenses(monthSpending(expenses, cards, each, today, dollars), movements, each, dollars),
        saved: savedByGroup(parts, movesOf(savingAccounts(parts)).saved, each, dollars),
      }
    },
    [incomeOf, budget, expenses, cards, today, dollars, movements, movesOf],
  )

  return { movements, cardDollars, movesOf, incomeOf, monthData }
}
