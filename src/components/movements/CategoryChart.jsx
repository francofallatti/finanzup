import { useMemo } from 'react'
import { Pie, PieChart, ResponsiveContainer, Sector, Tooltip } from 'recharts'
import CategoryIcon from '../categories/CategoryIcon.jsx'
import { totalsByCategory, withCategoryChange } from '../../utils/movements.js'
import { formatChange, formatIn } from '../../utils/format.js'
import { NEUTRAL_COLOR } from '../../utils/colors.js'

// The slice of what has no category.
const NO_CATEGORY_COLOR = NEUTRAL_COLOR

function SliceTooltip({ active, payload, currency }) {
  if (!active || !payload?.length) return null
  const { name, amount, share } = payload[0].payload
  return (
    <div className="chart-tooltip">
      <strong>{name}</strong> · {formatIn(amount, currency)} · {share.toFixed(1)}%
    </div>
  )
}

// What was spent under each main category (totalsByCategory): the donut and, next to it,
// the list with the amount and the share of each. `movements` are the ones of the month in
// `currency`, and `actions` what goes next to the title (the choice of currency). With
// `previous`, the movements of the month before in that currency, each one says how much it
// moved against it ("+50%", red: spending more is the bad news), or "nuevo" when it had
// nothing then; `previousLabel` is how that month reads ("nov 26"), for the `title`. While
// that month has no expenses at all there is nothing to compare, and nothing is said.
// `emptyText` is what it says without any expense, and `title` its heading.
export default function CategoryChart({
  movements,
  previous,
  previousLabel,
  categories,
  currency = 'ARS',
  actions,
  emptyText = 'Todavía no hay gastos en este mes.',
  title = 'Gastos por categoría',
}) {
  const before = useMemo(() => totalsByCategory(previous ?? [], categories), [previous, categories])
  const compared = before.length > 0
  const data = useMemo(
    () =>
      withCategoryChange(totalsByCategory(movements, categories), before).map((item) => ({
        ...item,
        // Not `key`: Recharts spreads each item into its slice.
        id: item.category?.id ?? 'none',
        name: item.category?.name ?? 'Sin categoría',
        color: item.category?.color ?? NO_CATEGORY_COLOR,
      })),
    [movements, before, categories],
  )

  return (
    <div className="card">
      <div className="card__header">
        <h3>{title}</h3>
        {actions}
      </div>

      {data.length === 0 ? (
        <p className="chart__empty">{emptyText}</p>
      ) : (
        <div className="category-chart">
          <div className="chart category-chart__donut">
            <ResponsiveContainer width="100%" aspect={1}>
              <PieChart>
                <Pie
                  // A category that got back more than it spent has no slice.
                  data={data.filter((item) => item.amount > 0)}
                  dataKey="amount"
                  nameKey="name"
                  innerRadius="62%"
                  outerRadius="92%"
                  paddingAngle={2}
                  stroke="none"
                  isAnimationActive={false}
                  shape={(props) => <Sector {...props} fill={props.payload.color} />}
                />
                <Tooltip content={<SliceTooltip currency={currency} />} />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <ul className="category-chart__list">
            {data.map((item) => (
              <li
                key={item.id}
                title={compared ? `${previousLabel}: ${formatIn(item.previous, currency)}` : undefined}
              >
                {item.category ? (
                  <CategoryIcon icon={item.category.icon} color={item.color} small />
                ) : (
                  <span className="budget-group__none" />
                )}
                <span className="category-chart__name">{item.name}</span>
                <span className="muted">{item.share.toFixed(0)}%</span>
                <strong>{formatIn(item.amount, currency)}</strong>
                {compared && (
                  <span
                    className={`category-chart__change ${item.change === null || item.change === 0 ? 'muted' : item.change > 0 ? 'down' : 'up'}`}
                  >
                    {item.change === null ? 'nuevo' : formatChange(item.change)}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
