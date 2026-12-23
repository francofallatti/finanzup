import { useMemo } from 'react'
import { Bar, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { monthlySeries } from '../../utils/movements.js'
import { formatAxisARS, formatAxisUSD, formatIn, formatMonth } from '../../utils/format.js'
import { THEME } from '../../utils/theme.js'

const COLORS = { income: THEME.up, expense: THEME.accent2, balance: THEME.muted }

const monthLabel = (month) => formatMonth(new Date(`${month}-15T12:00`))

const signed = (amount, currency) => `${amount < 0 ? '−' : ''}${formatIn(Math.abs(amount), currency)}`

function MonthTooltip({ active, payload, currency }) {
  if (!active || !payload?.length) return null
  const { month, income, expense, balance } = payload[0].payload
  return (
    <div className="chart-tooltip chart-tooltip--stacked">
      <span className="muted">{monthLabel(month)}</span>
      <span className="up">Ingresos {formatIn(income, currency)}</span>
      <span>Gastos {formatIn(expense, currency)}</span>
      <strong className={balance < 0 ? 'down' : undefined}>Ahorro {signed(balance, currency)}</strong>
    </div>
  )
}

// How the last months went (monthlySeries): a bar with what came in and one with what went
// out in each, and a line with what was left, the saving (under zero when more went out).
// `movements` are all the ones in `currency`, of any month; `month` ('YYYY-MM') is the last
// one drawn, the one on screen; `actions` is what goes next to the title (the choice of
// currency). Under the chart, what was saved in those months altogether. `series`, when
// given, are the points already worked out (`{ month, income, expense, balance }`, the
// statistics pass theirs) and take the place of the movements.
export default function MonthlyChart({ movements, series, month, currency = 'ARS', actions }) {
  const data = useMemo(
    () => (series ?? monthlySeries(movements, month)).map((point) => ({ ...point, label: monthLabel(point.month) })),
    [series, movements, month],
  )
  const active = data.filter((point) => point.income > 0 || point.expense > 0)
  const saved = active.reduce((sum, point) => sum + Math.round(point.balance * 100), 0) / 100

  return (
    <div className="card">
      <div className="card__header">
        <h3>Evolución por mes</h3>
        {actions}
      </div>

      {active.length === 0 ? (
        <p className="chart__empty">Todavía no hay movimientos en estos meses.</p>
      ) : (
        <>
          <ul className="chart-legend" aria-label="Qué muestra el gráfico">
            <li>
              <span className="chart-legend__mark" style={{ background: COLORS.income }} /> Ingresos
            </li>
            <li>
              <span className="chart-legend__mark" style={{ background: COLORS.expense }} /> Gastos
            </li>
            <li>
              <span className="chart-legend__mark chart-legend__mark--line" style={{ background: COLORS.balance }} /> Ahorro
            </li>
          </ul>
          <div className="chart chart--months">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid stroke={THEME.border} vertical={false} />
                <XAxis dataKey="label" stroke={THEME.muted} tickLine={false} axisLine={false} fontSize={12} />
                <YAxis
                  stroke={THEME.muted}
                  tickLine={false}
                  axisLine={false}
                  fontSize={12}
                  width={70}
                  tickFormatter={currency === 'USD' ? formatAxisUSD : formatAxisARS}
                />
                <Tooltip content={<MonthTooltip currency={currency} />} cursor={{ fill: '#ffffff0d' }} />
                <ReferenceLine y={0} stroke={THEME.border} />
                <Bar dataKey="income" fill={COLORS.income} radius={[3, 3, 0, 0]} maxBarSize={36} isAnimationActive={false} />
                <Bar dataKey="expense" fill={COLORS.expense} radius={[3, 3, 0, 0]} maxBarSize={36} isAnimationActive={false} />
                <Line
                  dataKey="balance"
                  stroke={COLORS.balance}
                  strokeWidth={2}
                  dot={{ r: 3, fill: COLORS.balance, strokeWidth: 0 }}
                  isAnimationActive={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <p className="chart__note">
            Ahorro de {active.length === 1 ? 'este mes' : `estos ${active.length} meses`}:{' '}
            <strong className={saved < 0 ? 'down' : 'up'}>{signed(saved, currency)}</strong>
            {active.length > 1 && <> · {signed(Math.round((saved / active.length) * 100) / 100, currency)} por mes</>}
          </p>
        </>
      )}
    </div>
  )
}
