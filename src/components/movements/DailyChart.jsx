import { useMemo } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { dailySeries } from '../../utils/movements.js'
import { formatAxisARS, formatAxisUSD, formatIn, formatIsoDate } from '../../utils/format.js'
import { THEME } from '../../utils/theme.js'

const COLOR = THEME.accent2

function DayTooltip({ active, payload, currency }) {
  if (!active || !payload?.length) return null
  const { date, income, expense } = payload[0].payload
  return (
    <div className="chart-tooltip chart-tooltip--stacked">
      <span className="muted">{formatIsoDate(date)}</span>
      {expense > 0 && <strong>Gastos {formatIn(expense, currency)}</strong>}
      {income > 0 && <span className="up">Ingresos {formatIn(income, currency)}</span>}
      {income === 0 && expense === 0 && <span>Sin movimientos</span>}
    </div>
  )
}

// What went out each day of `month` ('YYYY-MM'). The income is left to the tooltip: one
// salary would flatten every other bar. `movements` are the ones of that month in
// `currency`, and `actions` what goes next to the title (the choice of currency).
export default function DailyChart({ movements, month, currency = 'ARS', actions }) {
  const data = useMemo(
    () => dailySeries(movements, month).map((point) => ({ ...point, day: Number(point.date.slice(8)) })),
    [movements, month],
  )

  return (
    <div className="card">
      <div className="card__header">
        <h3>Gastos por día</h3>
        {actions}
      </div>

      <div className="chart chart--area">
        {data.some((point) => point.expense > 0) ? (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
              <CartesianGrid stroke={THEME.border} vertical={false} />
              <XAxis dataKey="day" stroke={THEME.muted} tickLine={false} axisLine={false} fontSize={12} minTickGap={12} />
              <YAxis
                stroke={THEME.muted}
                tickLine={false}
                axisLine={false}
                fontSize={12}
                width={70}
                tickFormatter={currency === 'USD' ? formatAxisUSD : formatAxisARS}
              />
              <Tooltip content={<DayTooltip currency={currency} />} cursor={{ fill: '#ffffff0d' }} />
              <Bar dataKey="expense" fill={COLOR} radius={[3, 3, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <p className="chart__empty">Todavía no hay gastos en este mes.</p>
        )}
      </div>
    </div>
  )
}
