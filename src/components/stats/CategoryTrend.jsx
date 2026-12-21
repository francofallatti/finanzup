import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, Rectangle, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { seriesAverage } from '../../utils/categories.js'
import { formatAxisARS, formatAxisUSD, formatIn, formatMonth, formatPesosAndDollars } from '../../utils/format.js'
import { THEME } from '../../utils/theme.js'

const monthLabel = (month) => formatMonth(new Date(`${month}-15T12:00`))
const CURRENCIES = { ARS: 'pesos', USD: 'usd' }

function MonthTooltip({ active, payload }) {
  if (!active || !payload?.length) return null
  const { month, pesos, usd } = payload[0].payload
  return (
    <div className="chart-tooltip chart-tooltip--stacked">
      <span className="muted">{monthLabel(month)}</span>
      <strong>{pesos > 0 || usd > 0 ? formatPesosAndDollars(pesos, usd) : 'Nada'}</strong>
    </div>
  )
}

// How a category went month by month, inside its side panel: one bar per month of `series`
// (from categorySeries, oldest first), the one on screen (`month`) stronger, and a dashed
// line on the average of the months that have something. Clicking a bar picks that month
// (`onPick`). With dollars too, a toggle says which currency is drawn.
export default function CategoryTrend({ series, month, color, onPick }) {
  const currencies = Object.keys(CURRENCIES).filter((currency) => series.some((point) => point[CURRENCIES[currency]] > 0))
  const [chosen, setChosen] = useState('ARS')
  const currency = currencies.includes(chosen) ? chosen : (currencies[0] ?? 'ARS')
  const key = CURRENCIES[currency]
  const average = seriesAverage(series, key)
  const filled = series.filter((point) => point[key] > 0).length

  return (
    <section className="drawer__section">
      <div className="drawer__section-header">
        <h4>Últimos {series.length} meses</h4>
        {currencies.length > 1 && (
          <div className="segmented" role="group" aria-label="Moneda del gráfico">
            {currencies.map((each) => (
              <button key={each} type="button" aria-pressed={currency === each} onClick={() => setChosen(each)}>
                {each}
              </button>
            ))}
          </div>
        )}
      </div>

      {average === null ? (
        <p className="modal__hint">No hay nada en esta categoría en estos meses.</p>
      ) : (
        <>
          <div className="chart chart--trend">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={series} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid stroke={THEME.border} vertical={false} />
                <XAxis
                  dataKey="month"
                  stroke={THEME.muted}
                  tickLine={false}
                  axisLine={false}
                  fontSize={11}
                  minTickGap={4}
                  tickFormatter={(value) => monthLabel(value).split(' ')[0]}
                />
                <YAxis
                  stroke={THEME.muted}
                  tickLine={false}
                  axisLine={false}
                  fontSize={11}
                  width={62}
                  tickFormatter={currency === 'USD' ? formatAxisUSD : formatAxisARS}
                />
                <Tooltip content={<MonthTooltip />} cursor={{ fill: '#ffffff0d' }} />
                <ReferenceLine y={average} stroke={THEME.muted} strokeDasharray="4 4" />
                <Bar
                  dataKey={key}
                  radius={[3, 3, 0, 0]}
                  isAnimationActive={false}
                  cursor="pointer"
                  onClick={(data) => onPick(data.payload?.month ?? data.month)}
                  shape={(props) => (
                    <Rectangle {...props} fill={color} fillOpacity={props.payload.month === month ? 1 : 0.4} />
                  )}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="modal__hint">
            Promedio {formatIn(average, currency)} por mes · con algo en {filled} de {series.length} meses. Tocá un mes para verlo.
          </p>
        </>
      )}
    </section>
  )
}
