import { useMemo } from 'react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  formatDate,
  formatDateTime,
  formatDay,
  formatMonth,
  formatPercent,
  formatTime,
  trendClass,
} from '../utils/format.js'
import { useMoney } from '../hooks/useMoney.js'
import { HISTORY_RANGES, contributedUntil, periodReturn } from '../utils/history.js'
import { THEME, TOOLTIP_STYLE } from '../utils/theme.js'

const DAY = 24 * 60 * 60 * 1000

// The X axis shows hours within a day, days up to a few months and months beyond that.
const tickFormatter = (span) => {
  if (span <= DAY) return formatTime
  return span <= 120 * DAY ? formatDay : formatMonth
}

// Plots the series for the selected range (`rangeKey`, one of HISTORY_RANGES; the series
// comes with a point per hour or per day to match it), ending at the live value, next to the money
// put in up to each point (the `flows` so far, the dashed "Aportado" line). The gap
// between both is the gain, so the range's result leaves deposits and withdrawals out.
// Its % is over the average capital at work in the range (periodReturn).
// `scope` names the group being shown when it's not the whole portfolio.
// `estimated` are the stocks without past prices, valued at today's price the whole way:
// a note under the chart names them.
// 'AAPL, MSFT y 2 más'
const listSymbols = (symbols) =>
  symbols.length > 3 ? `${symbols.slice(0, 3).join(', ')} y ${symbols.length - 3} más` : symbols.join(', ')

export default function HistoryChart({
  rangeKey,
  onRangeChange,
  history,
  currentValue,
  flows,
  loading = false,
  estimated = [],
  scope,
}) {
  const money = useMoney()
  const range = HISTORY_RANGES.find((item) => item.key === rangeKey)

  const now = Date.now()
  // Only the last point follows the live value: the past ones are kept between quotes.
  const past = useMemo(() => {
    const from = Date.now() - range.duration
    return history
      .map((point) => ({ time: Date.parse(point.timestamp), value: point.value }))
      .filter((point) => point.time >= from)
      .map((point) => ({ ...point, contributed: contributedUntil(flows, point.time) }))
  }, [history, flows, range.duration])
  const data = [...past, { time: now, value: currentValue, contributed: contributedUntil(flows, now) }]
  const hasHistory = data.length > 1
  const daily = range.resolution === 'day'
  const formatTick = tickFormatter(data.at(-1).time - data[0].time)
  const gainOf = (point) => point.value - point.contributed
  const rangeResult = gainOf(data.at(-1)) - gainOf(data[0])
  const rangeReturn = hasHistory ? periodReturn(data[0], data.at(-1), flows) : null
  const isUp = rangeResult >= 0
  const color = isUp ? THEME.up : THEME.down
  const showEstimate = !loading && hasHistory && estimated.length > 0

  return (
    <div className="card">
      <div className="card__header">
        <h3>
          Historia {scope && <span className="card__scope">· {scope}</span>}
        </h3>
        <div className="segmented" role="group" aria-label="Rango temporal">
          {HISTORY_RANGES.map((item) => (
            <button
              key={item.key}
              type="button"
              aria-pressed={rangeKey === item.key}
              onClick={() => onRangeChange(item.key)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {!loading && hasHistory && (
        <p
          className="chart__summary"
          title="Cuánto cambió el valor en el rango, sin contar lo que aportaste o retiraste. El % es sobre el capital promedio invertido en el rango."
        >
          Rendimiento {range.label}:{' '}
          <strong className={trendClass(rangeResult)}>
            {money.formatSigned(rangeResult)}
            {rangeReturn !== null && ` (${formatPercent(rangeReturn)})`}
          </strong>
          <span className="chart__legend">
            <span className="chart__dash" /> Aportado
          </span>
        </p>
      )}

      <div className="chart chart--area">
        {loading ? (
          <p className="chart__empty">Cargando historial…</p>
        ) : hasHistory ? (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="historyFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={color} stopOpacity={0.35} />
                  <stop offset="100%" stopColor={color} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke={THEME.border} vertical={false} />
              <XAxis
                dataKey="time"
                type="number"
                scale="time"
                domain={['dataMin', 'dataMax']}
                tickFormatter={formatTick}
                stroke={THEME.muted}
                tickLine={false}
                axisLine={false}
                fontSize={12}
                minTickGap={32}
              />
              <YAxis
                domain={['dataMin - 50', 'dataMax + 50']}
                stroke={THEME.muted}
                tickLine={false}
                axisLine={false}
                fontSize={12}
                width={70}
                tickFormatter={money.formatAxis}
              />
              <Tooltip
                formatter={(value) => money.format(value)}
                labelFormatter={(time) => (daily && time !== now ? formatDate(time) : formatDateTime(time))}
                contentStyle={TOOLTIP_STYLE}
                labelStyle={{ color: THEME.muted }}
              />
              <Area
                name="Valor"
                type="monotone"
                dataKey="value"
                stroke={color}
                strokeWidth={2}
                fill="url(#historyFill)"
                dot={false}
              />
              {/* Money only moves on transaction days: a step, not a curve. */}
              <Area
                name="Aportado"
                type="stepAfter"
                dataKey="contributed"
                stroke={THEME.muted}
                strokeWidth={1.5}
                strokeDasharray="4 4"
                fill="none"
                dot={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <p className="chart__empty">Todavía no hay historial en este rango.</p>
        )}
      </div>

      {showEstimate && (
        <p className="chart__note">
          No se pudieron cargar los precios pasados de {listSymbols(estimated)}: esa parte del valor se calcula con el
          precio de hoy en todo el rango.
        </p>
      )}
    </div>
  )
}
