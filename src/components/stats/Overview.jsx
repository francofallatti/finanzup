import { useEffect, useMemo, useState } from 'react'
import AccountsHistory from '../accounts/AccountsHistory.jsx'
import CurrencyToggle from '../CurrencyToggle.jsx'
import WorthHistory from './WorthHistory.jsx'
import { useLiveQuotes } from '../../hooks/useLiveQuotes.js'
import { useDollarRates } from '../../hooks/useMoney.js'
import { getFinnhubKey } from '../../services/finnhubQuotes.js'
import { readPreference, savePreference } from '../../services/preferences.js'
import {
  DEFAULT_TOTAL_DOLLAR,
  PORTFOLIO_LINKS,
  TOTAL_DOLLAR_KEY,
  accountEntries,
  dollarName,
  totalDollar,
} from '../../utils/accounts.js'
import { accountPayments, totalUsage, upcomingCharges } from '../../utils/cards.js'
import { formatIn, formatPesosAndDollars } from '../../utils/format.js'
import { netWorth } from '../../utils/overview.js'
import { applyQuotes, buildHoldings, filterByGroup, getAssetsWithMetrics, quotedAssets, sumValues } from '../../utils/portfolio.js'

// The currency of the total: the same one the accounts screen remembers.
const CURRENCY_KEY = 'accounts-currency'
const NO_ASSETS = []

// One month of what the cards are owed: what is left to pay of it, or that it is all paid.
function DueRow({ label, usage, field }) {
  const total = [usage.pesos[field], usage.usd[field]]
  const owed = [usage.pesos[`${field}Owed`], usage.usd[`${field}Owed`]]
  const paid = owed.every((amount) => amount === 0) && total.some((amount) => amount !== 0)
  return (
    <div>
      <dt>{label}</dt>
      <dd>{paid ? 'Ya pagado' : formatPesosAndDollars(...owed)}</dd>
    </div>
  )
}

// The panel with everything together, as of today whatever month the screen is on: the net
// worth (the accounts and the portfolio minus what the cards are owed), what falls due and,
// under them, how the net worth changed (WorthHistory) and the accounts one by one (AccountsHistory).
// What came in and went out in the month is right below it (MonthTotals).
// It is on its own so that the live quotes draw only this again, not the charts of the
// screen. `dollars` are the ones of the card expenses (useCardDollars) and `onConnections`
// takes what the menu lists.
export default function Overview({ data, today, dollars, onConnections }) {
  const { accounts, transfers, cards, cardExpenses, recurring, movements, assets, transactions } = data
  const hasWorth = accounts.length > 0 || transactions.length > 0
  const [currency, setCurrency] = useState(() => (readPreference(CURRENCY_KEY, 'ARS') === 'USD' ? 'USD' : 'ARS'))
  const changeCurrency = (next) => {
    savePreference(CURRENCY_KEY, next)
    setCurrency(next)
  }
  const [dollarKind] = useState(() => totalDollar(readPreference(TOTAL_DOLLAR_KEY, DEFAULT_TOTAL_DOLLAR)))
  const { rates, failed } = useDollarRates(hasWorth)

  const quotedCatalog = useMemo(
    () => (transactions.length > 0 ? quotedAssets(assets, transactions) : NO_ASSETS),
    [assets, transactions],
  )
  const { quotes, cryptoStatus, stockStatus, failedStocks } = useLiveQuotes(quotedCatalog, getFinnhubKey())
  const pricedAssets = useMemo(() => applyQuotes(assets, quotes), [assets, quotes])
  const linked = useMemo(() => {
    const held = getAssetsWithMetrics(buildHoldings(pricedAssets, transactions))
    return { ...Object.fromEntries(PORTFOLIO_LINKS.map(({ key }) => [key, sumValues(filterByGroup(held, key))])), rates }
  }, [pricedAssets, transactions, rates])

  // What went through the accounts, as the accounts screen counts it.
  const entries = useMemo(() => {
    const currencyOf = new Map(accounts.map((account) => [account.id, account.currency]))
    return accountEntries(accountPayments(cards, cardExpenses, today, dollars), movements).filter(
      (entry) => currencyOf.get(entry.accountId) === entry.currency,
    )
  }, [accounts, cards, cardExpenses, movements, today, dollars])
  const usage = useMemo(
    () => totalUsage(cards, cardExpenses, today, dollars, upcomingCharges(recurring, cards, today)),
    [cards, cardExpenses, recurring, today, dollars],
  )
  const worth = useMemo(
    () =>
      netWorth({
        accounts,
        transfers,
        entries,
        linked,
        owed: { pesos: usage.pesos.used, usd: usage.usd.used },
        rate: rates?.[dollarKind] ?? null,
        currency,
      }),
    [accounts, transfers, entries, linked, usage, rates, dollarKind, currency],
  )

  const sources = useMemo(
    () => ({ accounts, transfers, entries, cards, expenses: cardExpenses }),
    [accounts, transfers, entries, cards, cardExpenses],
  )

  const hasCrypto = quotedCatalog.some((asset) => asset.type === 'crypto')
  const hasStocks = quotedCatalog.some((asset) => asset.type === 'stock')
  const connections = useMemo(
    () => [
      ...(hasWorth
        ? [{ name: 'Dólar de hoy', source: 'dolarapi', status: failed ? 'error' : rates ? 'live' : 'connecting' }]
        : []),
      ...(hasCrypto ? [{ name: 'Cripto', source: 'Binance', status: cryptoStatus }] : []),
      ...(hasStocks
        ? [
            {
              name: 'Acciones',
              source: 'Finnhub',
              status: stockStatus,
              detail: failedStocks.length ? `sin ${failedStocks.slice(0, 3).join(', ')}` : null,
              hint:
                stockStatus === 'disabled'
                  ? 'Sin key de Finnhub (se carga desde el portfolio): las acciones van a su último precio'
                  : undefined,
            },
          ]
        : []),
    ],
    [hasWorth, failed, rates, hasCrypto, cryptoStatus, hasStocks, stockStatus, failedStocks],
  )
  useEffect(() => onConnections(connections), [onConnections, connections])

  const hasCards = cardExpenses.length > 0 || recurring.length > 0
  if (!hasWorth && !hasCards) return null

  const money = (value) => (value === null ? '—' : formatIn(value, currency))
  return (
    <section className="stats-totals stats-overview" aria-label="Tu plata hoy">
      {hasWorth && (
        <div className="stats-totals__card stats-overview__worth">
          <div className="stats-overview__head">
            <span className="label">Patrimonio hoy</span>
            <CurrencyToggle
              currency={currency}
              rates={rates}
              failed={failed}
              onChange={changeCurrency}
              kind={dollarKind}
              name={dollarName(dollarKind)}
            />
          </div>
          <strong className={worth.total < 0 ? 'down' : undefined}>{money(worth.total)}</strong>
          {worth.total === null && (
            <span className={failed || rates ? 'down' : 'muted'}>
              {failed || rates ? 'Falta la cotización del dólar: no se puede sumar todo junto' : 'Cargando el dólar…'}
            </span>
          )}
          <dl className="gain-card__breakdown">
            {accounts.length > 0 && (
              <div>
                <dt>
                  <a href="/accounts">Cuentas</a>
                </dt>
                <dd>{money(worth.accounts)}</dd>
              </div>
            )}
            {transactions.length > 0 && worth.portfolio !== 0 && (
              <div>
                <dt title="Lo que ninguna cuenta toma del portfolio. Si una cuenta tiene ese saldo cargado a mano, atala al portfolio desde Cuentas: si no, cuenta dos veces.">
                  <a href="/portfolio">Portfolio</a>
                  {accounts.some((account) => account.portfolio) && ' (lo que no está en Cuentas)'}
                </dt>
                <dd>{money(worth.portfolio)}</dd>
              </div>
            )}
            {hasCards && (
              <div>
                <dt title="Todas las cuotas que faltan pagar, también las de los meses que vienen">
                  <a href="/credit-card">Deuda de las tarjetas</a>
                </dt>
                <dd>{money(worth.debt === null ? null : 0 - worth.debt)}</dd>
              </div>
            )}
          </dl>
        </div>
      )}
      {hasCards && (
        <div className="stats-totals__card">
          <span className="label">Falta pagar de las tarjetas</span>
          <dl className="gain-card__breakdown">
            <DueRow label="Este mes" usage={usage} field="due" />
            <DueRow label="El mes que viene" usage={usage} field="dueNext" />
          </dl>
        </div>
      )}
      {hasWorth && (
        <WorthHistory
          sources={sources}
          worth={worth}
          assets={assets}
          pricedAssets={pricedAssets}
          transactions={transactions}
          rates={rates}
          rate={rates?.[dollarKind] ?? null}
          rateName={dollarName(dollarKind)}
          currency={currency}
          today={today}
        />
      )}
      {accounts.length > 0 && (
        <AccountsHistory
          accounts={accounts}
          transfers={transfers}
          entries={entries}
          today={today}
          currency={currency}
          rate={rates?.[dollarKind] ?? null}
          rateName={dollarName(dollarKind)}
          whole
        />
      )}
    </section>
  )
}
