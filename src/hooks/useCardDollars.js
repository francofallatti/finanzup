import { useEffect, useMemo, useState } from 'react'
import { useDollarHistory, useDollarRates } from './useMoney.js'
import { dollarKind, hasDollars } from '../utils/cards.js'

// The last dollars that were fetched (`{ card, official }`), kept in the browser to start
// with them next time and for when the rates don't load.
const RATES_KEY = 'card-dollars'
const savedRates = () => {
  const rate = (value) => (Number(value) > 0 ? Number(value) : null)
  try {
    const saved = JSON.parse(localStorage.getItem(RATES_KEY)) ?? {}
    // 'card-dollar' is where the card dollar was kept before there were two.
    return { card: rate(saved.card) ?? rate(localStorage.getItem('card-dollar')), official: rate(saved.official) }
  } catch {
    return { card: null, official: null }
  }
}

// The past rates are asked for of both dollars: a payment can be at either.
const HISTORY_KINDS = ['card', 'official']
const NO_KINDS = []

// The dollars the card expenses count at (`dollars`, as statementRate takes them: today's
// card and official ones, and their `history`). Pesos and dollars are owed apart, but
// against a limit, a budget or in a chart the dollars count in pesos. Asked for only when
// there are expenses in dollars (`withDollars`). `dollarKinds` are the dollars in use: the
// ones of the cards that have expenses in dollars. `movements` (optional) are the ones of the
// expense manager that count with them: theirs in dollars go at the official one.
const NO_MOVEMENTS = []
export function useCardDollars(cards, expenses, movements = NO_MOVEMENTS) {
  const movedDollars = useMemo(() => hasDollars(movements), [movements])
  const withDollars = hasDollars(expenses) || movedDollars
  const { rates, failed: rateFailed } = useDollarRates(withDollars)
  const [lastRates, setLastRates] = useState(savedRates)
  useEffect(() => {
    if (!rates) return
    setLastRates((prev) => {
      const next = { card: rates.card ?? prev.card, official: rates.official ?? prev.official }
      try {
        localStorage.setItem(RATES_KEY, JSON.stringify(next))
      } catch {
        // Without storage the rates are just fetched again next time.
      }
      return next
    })
  }, [rates])
  const dollarKinds = useMemo(() => {
    const inDollars = new Set(expenses.filter((expense) => expense.currency === 'USD').map((expense) => expense.cardId))
    const kinds = cards.filter((card) => inDollars.has(card.id)).map(dollarKind)
    return [...new Set(movedDollars ? [...kinds, 'official'] : kinds)].sort()
  }, [cards, expenses, movedDollars])
  const { history, failed: historyFailed } = useDollarHistory(withDollars ? HISTORY_KINDS : NO_KINDS)
  const dollars = useMemo(
    () => ({ card: rates?.card ?? lastRates.card, official: rates?.official ?? lastRates.official, history }),
    [rates, lastRates, history],
  )
  return { withDollars, rates, rateFailed, history, historyFailed, dollarKinds, dollars }
}

// What the menu lists under "Conexiones" on a screen that only asks for these dollars:
// today's and the one of the days the statements were paid. It takes what useCardDollars gives.
export function cardDollarConnections({ withDollars, rates, rateFailed, history, historyFailed }) {
  const paused = { status: 'idle', label: 'En pausa', hint: 'Se pide solo si hay montos en dólares' }
  return [
    {
      name: 'Dólar de hoy',
      source: 'dolarapi',
      ...(withDollars ? { status: rateFailed ? 'error' : rates ? 'live' : 'connecting' } : paused),
    },
    {
      name: 'Dólar histórico',
      source: 'argentinadatos',
      ...(withDollars
        ? {
            status: historyFailed ? 'error' : history ? 'live' : 'connecting',
            label: history && !historyFailed ? 'Cargado' : undefined,
            hint: 'El dólar de cada día pasado. Si falla, se usa el de hoy.',
          }
        : paused),
    },
  ]
}
