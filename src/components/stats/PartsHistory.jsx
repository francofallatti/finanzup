import { useMemo, useState } from 'react'
import BudgetHistory from '../budget/BudgetHistory.jsx'
import { useBudgetMonths } from '../../hooks/useBudgetMonths.js'
import { readPreference, savePreference } from '../../services/preferences.js'
import { budgetHistory } from '../../utils/budget.js'
import { addMonths, monthOf } from '../../utils/cards.js'
import { categoriesOfKind, monthsBetween } from '../../utils/categories.js'

// How many months back it can look, and where the one picked the last time is kept.
const RANGES = [
  { key: '12', label: '12 meses', months: 12 },
  { key: '24', label: '24 meses', months: 24 },
]
const ALL = { key: 'all', label: 'Todo', months: Infinity }
const RANGE_KEY = 'parts-history-range'

// How each part of the budget went, month by month up to the one going on: the long version of
// what the budget screen shows of the last six. Like there, each month goes against the parts
// it had. `data` is what the screen starts with (loadStatsData); clicking a month shows it on the
// screen (`onPick`, `month`). Nothing without a part or a month that is over.
export default function PartsHistory({ data, today, month, onPick }) {
  const { budget, cards, cardExpenses, movements, accounts, transfers, assets, transactions } = data
  const { monthData } = useBudgetMonths({ budget, cards, expenses: cardExpenses, movements, accounts, transfers, assets, transactions, today })
  const categories = useMemo(() => categoriesOfKind(data.categories, 'expense'), [data.categories])
  const [rangeKey, setRangeKey] = useState(() => readPreference(RANGE_KEY, '12'))
  const pickRange = (key) => {
    savePreference(RANGE_KEY, key)
    setRangeKey(key)
  }

  const current = monthOf(today)
  // Every month there is something of, the oldest first.
  const all = useMemo(() => {
    const first = [...cardExpenses, ...movements].reduce((min, { date }) => (date < min ? date : min), today)
    return monthsBetween(monthOf(first), current).map(monthData)
  }, [cardExpenses, movements, today, current, monthData])
  const whole = useMemo(() => budgetHistory(categories, all, current), [categories, all, current])

  // Only the ranges shorter than the history: the others would show the same as all of it.
  const ranges = [...RANGES.filter(({ months }) => months < (whole?.months.length ?? 0)), ALL]
  const range = ranges.find(({ key }) => key === rangeKey) ?? ALL
  const history = useMemo(() => {
    if (!whole || range === ALL) return whole
    const start = addMonths(current, 1 - range.months)
    return budgetHistory(categories, all.filter((each) => each.month >= start), current)
  }, [whole, range, categories, all, current])

  if (!history) return null
  return (
    <BudgetHistory
      history={history}
      month={month}
      onPick={onPick}
      whole
      actions={
        ranges.length > 1 && (
          <div className="segmented" role="group" aria-label="Cuántos meses de historia">
            {ranges.map(({ key, label }) => (
              <button key={key} type="button" aria-pressed={key === range.key} onClick={() => pickRange(key)}>
                {label}
              </button>
            ))}
          </div>
        )
      }
    />
  )
}
