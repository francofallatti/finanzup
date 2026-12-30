import { useMemo } from 'react'
import { Bar, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useGroupHistory } from '../../hooks/useGroupHistory.js'
import { formatAxisARS, formatAxisUSD, formatIn, formatMonth } from '../../utils/format.js'
import { worthHistory } from '../../utils/overview.js'
import { THEME } from '../../utils/theme.js'

// What the net worth is made of, in the order it is stacked. The colors tell apart for a
// color-blind reader on the surface of a card.
const PARTS = [
  { key: 'accounts', label: 'Cuentas', color: '#3b82f6' },
  { key: 'portfolio', label: 'Portfolio', color: '#0d9488' },
  { key: 'debt', label: 'Deuda de las tarjetas', color: '#ef4444' },
]

const monthLabel = (date) => formatMonth(new Date(`${date}T12:00`))
const money = (amount, currency) => `${amount < 0 ? '-' : ''}${formatIn(Math.abs(amount), currency)}`

function WorthTooltip({ active, payload, parts, currency }) {
  if (!active || !payload?.length) return null
  const point = payload[0].payload
  return (
    <div className="chart-tooltip chart-tooltip--stacked">
      <span className="muted">{point.now ? 'Hoy' : `Fin de ${point.label}`}</span>
      {parts.map(({ key, label, color }) => (
        <span key={key}>
          <span className="chart-legend__mark chart-tooltip__mark" style={{ background: color }} /> {label} {money(point[key], currency)}
        </span>
      ))}
      <strong>Patrimonio {money(point.total, currency)}</strong>
    </div>
  )
}

// How much the net worth moved since `point`.
function Change({ from, to, label, currency }) {
  const change = Math.round((to.total - from.total) * 100) / 100
  return (
    <>
      {label}:{' '}
      <strong className={change < 0 ? 'down' : 'up'}>
        {change < 0 ? '-' : '+'}
        {formatIn(Math.abs(change), currency)}
      </strong>
    </>
  )
}

// How the net worth changed month by month (worthHistory): a bar per month with what it was
// made of at the end of it, the debt of the cards under zero, and a line with the total. The
// last one is `worth`, the one of now the panel shows, so the two always say the same.
// `sources` is what worthHistory takes of the accounts and the cards; `assets`, the catalog
// (`pricedAssets`, with the prices of now) and `transactions`, the portfolio. `rates` are
// today's, and `rate` the one of them everything is turned at (`rateName`). Nothing is drawn
// until there is a month that is over to compare with.
export default function WorthHistory({ sources, worth, assets, pricedAssets, transactions, rates, rate, rateName, currency, today }) {
  const series = { transactions, catalog: assets, pricedCatalog: pricedAssets, resolution: 'day' }
  const stock = useGroupHistory('stock', series)
  const crypto = useGroupHistory('crypto', series)
  const loading = stock.loading || crypto.loading

  const past = useMemo(() => {
    const since = transactions.map(({ date }) => date.slice(0, 10)).sort()[0] ?? null
    const portfolio = { stock: stock.history, crypto: crypto.history }
    return worthHistory({ ...sources, portfolio, since, rates, rate, currency, today })
  }, [sources, transactions, stock.history, crypto.history, rates, rate, currency, today])

  if (past.length === 0 || worth.total === null || past.some(({ total }) => total === null)) return null

  const points = [
    ...past.map((point) => ({ ...point, label: monthLabel(point.date) })),
    { ...worth, date: today, label: 'hoy', now: true },
  ].map((point) => ({ ...point, debt: 0 - point.debt }))
  const parts = PARTS.filter(({ key }) => points.some((point) => point[key] !== 0))
  const [first, last, now] = [points[0], points.at(-2), points.at(-1)]

  return (
    <div className="stats-totals__card stats-overview__history" role="group" aria-label="Evolución del patrimonio">
      <span className="label">Evolución del patrimonio</span>
      {loading ? (
        <p className="chart__empty">Cargando los precios pasados…</p>
      ) : (
        <>
          <ul className="chart-legend" aria-label="Qué muestra el gráfico">
            {parts.map(({ key, label, color }) => (
              <li key={key}>
                <span className="chart-legend__mark" style={{ background: color }} /> {label}
              </li>
            ))}
            <li>
              <span className="chart-legend__mark chart-legend__mark--line" style={{ background: THEME.text }} /> Patrimonio
            </li>
          </ul>
          <div className="chart chart--months">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={points} stackOffset="sign" margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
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
                <Tooltip content={<WorthTooltip parts={parts} currency={currency} />} cursor={{ fill: '#ffffff0d' }} />
                <ReferenceLine y={0} stroke={THEME.muted} />
                {parts.map(({ key, label, color }) => (
                  <Bar
                    key={key}
                    dataKey={key}
                    name={label}
                    stackId="worth"
                    fill={color}
                    stroke={THEME.surface}
                    strokeWidth={1}
                    maxBarSize={36}
                    isAnimationActive={false}
                  />
                ))}
                <Line
                  dataKey="total"
                  name="Patrimonio"
                  stroke={THEME.text}
                  strokeWidth={2}
                  dot={{ r: 4, fill: THEME.text, stroke: THEME.surface, strokeWidth: 2 }}
                  isAnimationActive={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <p className="stats-overview__changes">
            <Change from={last} to={now} label={`Desde fin de ${last.label}`} currency={currency} />
            {first !== last && (
              <>
                {' · '}
                <Change from={first} to={now} label={`desde fin de ${first.label}`} currency={currency} />
              </>
            )}
          </p>
          <p className="chart__note">
            Lo que tenías al cerrar cada mes{rate ? `, todo al dólar ${rateName} de hoy` : ''}. Un saldo corregido a mano mueve
            también los meses anteriores.
            {stock.estimated.length > 0 && ` No se pudieron cargar los precios pasados de ${stock.estimated.join(', ')}: van al de hoy.`}
          </p>
        </>
      )}
    </div>
  )
}
