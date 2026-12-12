import { useMemo, useState } from 'react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { readPreference, savePreference } from '../../services/preferences.js'
import { SPENDING_VIEWS, spendingSeries } from '../../utils/cards.js'
import { formatARS, formatAxisARS, formatIsoDate, formatMonth } from '../../utils/format.js'
import { THEME } from '../../utils/theme.js'

const COLOR = THEME.accent2
// The view is remembered between visits.
const VIEW_KEY = 'spending-view'
const isView = (key) => SPENDING_VIEWS.some((view) => view.key === key)

// A point's key ('2026-11-27', '2026-11' or '2026') the way the axis shows it.
const labelOf = (key) => {
  if (key.length === 10) return formatIsoDate(key).slice(0, 5)
  return key.length === 7 ? formatMonth(new Date(`${key}-15T12:00`)) : key
}

// One amount per period, even where both lines meet.
function SpendingTooltip({ active, payload }) {
  if (!active || !payload?.length) return null
  const point = payload[0].payload
  return (
    <div className="chart-tooltip chart-tooltip--stacked">
      <span className="muted">{point.label}</span>
      <strong>{formatARS(point.amount)}</strong>
      {point.isUpcoming && <span className="muted">Cuotas por vencer</span>}
    </div>
  )
}

const SUMMARY = { day: 'Comprado en 30 días', month: 'Vencido hasta este mes', year: 'Vencido hasta este año' }

// What is spent over time (spendingSeries): per day what was bought, per month and per
// year the installments paid in each. The periods still to come are the dashed line:
// installments already committed. `cards` say when each one is paid (closing and due day)
// and `scope` names the card when it's not all of them.
export default function SpendingChart({ expenses, cards, today, dollars, scope }) {
  const [view, setView] = useState(() => readPreference(VIEW_KEY, 'month', isView))
  const changeView = (next) => {
    setView(next)
    savePreference(VIEW_KEY, next)
  }
  const data = useMemo(
    () =>
      spendingSeries(expenses, view, today, cards, dollars).map((point, index, points) => {
        // Both lines share the last period that isn't still to come, so they join.
        const joins = !point.upcoming && points[index + 1]?.upcoming
        return {
          label: labelOf(point.key),
          amount: point.amount,
          isUpcoming: point.upcoming,
          spent: point.upcoming ? null : point.amount,
          upcoming: point.upcoming || joins ? point.amount : null,
        }
      }),
    [expenses, view, today, cards, dollars],
  )
  const spent = data.reduce((sum, point) => sum + (point.spent ?? 0), 0)
  const committed = data.reduce((sum, point) => sum + (point.isUpcoming ? point.amount : 0), 0)

  return (
    <div className="card">
      <div className="card__header">
        <h3>
          Gastos {scope && <span className="card__scope">· {scope}</span>}
        </h3>
        <div className="segmented" role="group" aria-label="Agrupar los gastos">
          {SPENDING_VIEWS.map((item) => (
            <button key={item.key} type="button" aria-pressed={view === item.key} onClick={() => changeView(item.key)}>
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {data.length > 0 && (
        <p className="chart__summary">
          {SUMMARY[view]}: <strong>{formatARS(spent)}</strong>
          {committed > 0 && (
            <span className="chart__legend" title="Cuotas ya comprometidas de los próximos períodos">
              <span className="chart__dash" /> Por vencer {formatARS(committed)}
            </span>
          )}
        </p>
      )}

      <div className="chart chart--area">
        {data.length > 0 ? (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="spendingFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={COLOR} stopOpacity={0.35} />
                  <stop offset="100%" stopColor={COLOR} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke={THEME.border} vertical={false} />
              <XAxis
                dataKey="label"
                stroke={THEME.muted}
                tickLine={false}
                axisLine={false}
                fontSize={12}
                minTickGap={24}
              />
              <YAxis
                stroke={THEME.muted}
                tickLine={false}
                axisLine={false}
                fontSize={12}
                width={70}
                tickFormatter={formatAxisARS}
              />
              <Tooltip content={<SpendingTooltip />} />
              <Area
                name="Gastado"
                type="monotone"
                dataKey="spent"
                stroke={COLOR}
                strokeWidth={2}
                fill="url(#spendingFill)"
                dot={data.length <= 12}
                isAnimationActive={false}
              />
              <Area
                name="Por vencer"
                type="monotone"
                dataKey="upcoming"
                stroke={THEME.muted}
                strokeWidth={1.5}
                strokeDasharray="4 4"
                fill="none"
                dot={data.length <= 12}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <p className="chart__empty">Todavía no hay gastos. A medida que los cargues, se van a ver acá.</p>
        )}
      </div>
    </div>
  )
}
