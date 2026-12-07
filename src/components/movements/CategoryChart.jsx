import { useMemo } from 'react'
import { Pie, PieChart, ResponsiveContainer, Sector, Tooltip } from 'recharts'
import CategoryIcon from '../categories/CategoryIcon.jsx'
import { totalsByCategory } from '../../utils/movements.js'
import { formatARS } from '../../utils/format.js'

// The slice of what has no category.
const NO_CATEGORY_COLOR = '#6b7280'

function SliceTooltip({ active, payload }) {
  if (!active || !payload?.length) return null
  const { name, amount, share } = payload[0].payload
  return (
    <div className="chart-tooltip">
      <strong>{name}</strong> · {formatARS(amount)} · {share.toFixed(1)}%
    </div>
  )
}

// What was spent under each main category (totalsByCategory): the donut and, next to it,
// the list with the amount and the share of each. `movements` are the ones of the month.
export default function CategoryChart({ movements, categories }) {
  const data = useMemo(
    () =>
      totalsByCategory(movements, categories).map((item) => ({
        ...item,
        // Not `key`: Recharts spreads each item into its slice.
        id: item.category?.id ?? 'none',
        name: item.category?.name ?? 'Sin categoría',
        color: item.category?.color ?? NO_CATEGORY_COLOR,
      })),
    [movements, categories],
  )

  return (
    <div className="card">
      <div className="card__header">
        <h3>Gastos por categoría</h3>
      </div>

      {data.length === 0 ? (
        <p className="chart__empty">Todavía no hay gastos en este mes.</p>
      ) : (
        <div className="category-chart">
          <div className="chart category-chart__donut">
            <ResponsiveContainer width="100%" aspect={1}>
              <PieChart>
                <Pie
                  data={data}
                  dataKey="amount"
                  nameKey="name"
                  innerRadius="62%"
                  outerRadius="92%"
                  paddingAngle={2}
                  stroke="none"
                  isAnimationActive={false}
                  shape={(props) => <Sector {...props} fill={props.payload.color} />}
                />
                <Tooltip content={<SliceTooltip />} />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <ul className="category-chart__list">
            {data.map((item) => (
              <li key={item.id}>
                {item.category ? (
                  <CategoryIcon icon={item.category.icon} color={item.color} small />
                ) : (
                  <span className="budget-group__none" />
                )}
                <span className="category-chart__name">{item.name}</span>
                <span className="muted">{item.share.toFixed(0)}%</span>
                <strong>{formatARS(item.amount)}</strong>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
