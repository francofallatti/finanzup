import { memo, useMemo, useState } from 'react'
import { Area, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { readPreference, savePreference } from '../../services/preferences.js'
import { balanceHistory } from '../../utils/accounts.js'
import { formatARS, formatAxisARS, formatAxisUSD, formatIsoDate, formatUSD } from '../../utils/format.js'
import { THEME } from '../../utils/theme.js'

// How far back the whole version can look, in days, and the one picked the last time.
const RANGES = [
  { key: '3m', label: '3 meses', days: 91 },
  { key: '6m', label: '6 meses', days: 182 },
  { key: '1y', label: '1 año', days: 365 },
]
const ALL = { key: 'all', label: 'Todo', days: Infinity }
const RANGE_KEY = 'accounts-history-range'
// Days enough for any history: a hundred years.
const EVERY_DAY = 36500

const moneyIn = (currency) => (currency === 'USD' ? (value) => `US${formatUSD(value)}` : formatARS)

// How much something moved between the first day drawn and the last one.
function Change({ amount, money }) {
  if (amount === 0) return <span className="muted">sin cambios</span>
  return (
    <strong className={amount < 0 ? 'down' : 'up'}>
      {amount < 0 ? '-' : '+'}
      {money(Math.abs(amount))}
    </strong>
  )
}

function DayTooltip({ active, payload, money }) {
  if (!active || !payload?.length) return null
  const { date, total } = payload[0].payload
  return (
    <div className="chart-tooltip chart-tooltip--stacked">
      <span className="muted">{formatIsoDate(date)}</span>
      {payload
        .filter(({ dataKey }) => dataKey !== 'total')
        .reverse()
        .map(({ dataKey, name, value, color }) => (
          <span key={dataKey}>
            <span className="chart-legend__mark chart-tooltip__mark" style={{ background: color }} /> {name} {money(value)}
          </span>
        ))}
      <strong>Total {money(total)}</strong>
    </div>
  )
}

// How the total changed, account by account: a layer per account with what it had each day
// (balanceHistory), one on top of the other (the ones below zero, under it), and a line
// with the total of them. `accounts`,
// `transfers` and `entries` are the ones of the screen; `currency` is the one the total
// shows in and `rate` today's dollar: the whole history is turned at today's rate, so the
// curve only moves with the money, not with the dollar. The accounts tied to the portfolio
// are not drawn (their history is the one of the portfolio), and neither is one in the
// other currency while there is no rate; both are said under the chart. Nothing is drawn
// until some account has a movement: there is no history to tell.
// `whole` is the version of the statistics: it goes back to the first movement (not only a
// year), lets the range be picked and says how much each account moved in it.
function AccountsHistory({ accounts, transfers, entries, today, currency, rate, rateName, whole = false }) {
  const [rangeKey, setRangeKey] = useState(() => readPreference(RANGE_KEY, '1y'))
  const pickRange = (key) => {
    savePreference(RANGE_KEY, key)
    setRangeKey(key)
  }
  const { drawn, history, linked, unrated } = useMemo(() => {
    const own = accounts.filter((account) => !account.portfolio)
    const drawn = own.filter((account) => account.currency === currency || rate)
    const toShown = (account, balance) =>
      account.currency === currency ? balance : currency === 'USD' ? balance / rate : balance * rate
    const history = balanceHistory(drawn, transfers, entries, today, whole ? EVERY_DAY : undefined).map(({ date, balances }) => {
      const point = { date }
      let total = 0
      for (const account of drawn) {
        point[account.id] = Math.round(toShown(account, balances[account.id]) * 100) / 100
        total += point[account.id]
      }
      return { ...point, total: Math.round(total * 100) / 100 }
    })
    return {
      drawn,
      history,
      linked: accounts.filter((account) => account.portfolio),
      unrated: own.filter((account) => !drawn.includes(account)),
    }
  }, [accounts, transfers, entries, today, currency, rate, whole])

  if (history.length === 0) return null
  // Only the ranges shorter than the history: the others would show the same as all of it.
  const ranges = whole ? [...RANGES.filter(({ days }) => days + 1 < history.length), ALL] : [ALL]
  const range = ranges.find(({ key }) => key === rangeKey) ?? ALL
  const data = range === ALL ? history : history.slice(-(range.days + 1))
  const changeOf = (key) => Math.round((data.at(-1)[key] - data[0][key]) * 100) / 100
  const money = moneyIn(currency)
  const converted = drawn.some((account) => account.currency !== currency)
  const names = (list) => list.map((account) => account.name).join(', ')

  return (
    <section className="card">
      <div className="card__header accounts-history__header">
        <h3>{whole ? 'Historia de las cuentas' : 'Historia del total'}</h3>
        {ranges.length > 1 && (
          <div className="segmented" role="group" aria-label="Desde cuándo">
            {ranges.map(({ key, label }) => (
              <button key={key} type="button" aria-pressed={key === range.key} onClick={() => pickRange(key)}>
                {label}
              </button>
            ))}
          </div>
        )}
        <span className="label">Desde el {formatIsoDate(data[0].date)}</span>
      </div>
      <div className="chart chart--months">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} stackOffset="sign" margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
            <CartesianGrid stroke={THEME.border} vertical={false} />
            <XAxis
              dataKey="date"
              stroke={THEME.muted}
              tickLine={false}
              axisLine={false}
              fontSize={12}
              minTickGap={40}
              tickFormatter={(date) => (data.length > 366 ? formatIsoDate(date).slice(3) : formatIsoDate(date).slice(0, 5))}
            />
            <YAxis
              stroke={THEME.muted}
              tickLine={false}
              axisLine={false}
              fontSize={12}
              width={70}
              tickFormatter={currency === 'USD' ? formatAxisUSD : formatAxisARS}
            />
            <Tooltip content={<DayTooltip money={money} />} />
            <ReferenceLine y={0} stroke={THEME.muted} />
            {drawn.map((account) => (
              <Area
                key={account.id}
                type="stepAfter"
                dataKey={account.id}
                name={account.name}
                stackId="total"
                stroke={account.color}
                fill={account.color}
                fillOpacity={0.35}
                isAnimationActive={false}
              />
            ))}
            <Line type="stepAfter" dataKey="total" name="Total" stroke={THEME.text} strokeWidth={2} dot={false} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <ul className="chart-legend" aria-label="Las cuentas del gráfico">
        {drawn.map((account) => (
          <li key={account.id}>
            <span className="chart-legend__mark" style={{ background: account.color }} /> {account.name}
            {whole && (
              <>
                {' '}
                <Change amount={changeOf(account.id)} money={money} />
              </>
            )}
          </li>
        ))}
        <li>
          <span className="chart-legend__mark chart-legend__mark--line" style={{ background: THEME.text }} /> Total
          {whole && (
            <>
              {' '}
              <Change amount={changeOf('total')} money={money} />
            </>
          )}
        </li>
      </ul>
      <p className="chart__note">
        Lo que tuvo cada cuenta cada día, según sus transferencias, pagos y movimientos.
        {whole && ' Al lado de cada una, cuánto cambió en ese tiempo.'}
        {converted && ` Todo al dólar ${rateName} de hoy.`}
        {linked.length > 0 && ` Sin ${names(linked)}: la historia de lo atado al portfolio está en Portfolio.`}
        {unrated.length > 0 && ` Sin ${names(unrated)}: todavía no hay cotización del dólar.`}
      </p>
    </section>
  )
}

// The statistics draw it again with every live quote, which changes nothing here.
export default memo(AccountsHistory)
