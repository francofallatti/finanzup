// The panel with everything together (the top of /stats): what the person has in all, minus
// what the cards are owed. Nothing is saved: it comes from the accounts, the portfolio and
// the card expenses.

import { PORTFOLIO_LINKS, accountsSummary } from './accounts.js'
import { addMonths, monthOf, pastDebt } from './cards.js'

const toCents = (amount) => Math.round(amount * 100)

// The net worth in `currency` ('ARS' or 'USD') at `rate` (pesos per dollar, null when there is
// none): `{ total, accounts, portfolio, debt }`.
// - `accounts` is the total of the accounts (accountsSummary), the ones tied to the portfolio
//   included, at what their part of it is worth.
// - `portfolio` is what the parts of the portfolio no account is tied to are worth, so none
//   counts twice. `linked` is what each part is worth, in dollars, with today's `rates`.
// - `debt` is every installment still to be paid, of every month (`owed`: `{ pesos, usd }`).
// Whatever needs a rate that is missing is null, and `total` with it.
export function netWorth({ accounts, transfers = [], entries = [], linked = {}, owed, rate, currency }) {
  const convert = (pesos, usd) => {
    const [same, other] = currency === 'USD' ? [usd, pesos] : [pesos, usd]
    if (!other) return toCents(same) / 100
    if (!rate) return null
    return toCents(same + (currency === 'USD' ? other / rate : other * rate)) / 100
  }
  const untied = PORTFOLIO_LINKS.filter(({ key }) => !accounts.some((account) => account.portfolio === key))
  const inAccounts = accountsSummary(accounts, rate, currency, transfers, entries, linked).total
  const portfolio = convert(0, untied.reduce((sum, { key }) => sum + (linked[key] ?? 0), 0))
  const debt = convert(owed.pesos, owed.usd)
  const known = inAccounts !== null && portfolio !== null && debt !== null
  return {
    total: known ? (toCents(inAccounts) + toCents(portfolio) - toCents(debt)) / 100 : null,
    accounts: inAccounts,
    portfolio,
    debt,
  }
}

// How many months back the history of the net worth goes.
export const WORTH_MONTHS = 12

const dayAfter = (day, count = 1) => {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + count)
  return date.toISOString().slice(0, 10)
}

// The net worth at the end of each of the last months that are over, the oldest first:
// `{ date, total, accounts, portfolio, debt }`, as netWorth gives them, with `date` the last day
// of the month. Every month is turned at today's `rate` (and `rates`, the ones of the accounts
// tied to the portfolio), so it moves with the money and not with the dollar.
// `portfolio` is what each part of it was worth (`{ stock, crypto }`: the daily series of
// useGroupHistory, `{ timestamp, value }` at 00:00 UTC; the end of a day is the point of the next).
// It starts with the first thing that went through an account: before that, what they had is
// not known. With no account of its own to go by, with the first transaction (`since`).
export function worthHistory({ accounts, transfers, entries, cards, expenses, portfolio, since, rates, rate, currency, today }) {
  const moved = [...transfers, ...entries].map(({ date }) => date).sort()[0]
  const start = moved ?? (accounts.every((account) => account.portfolio) ? since : null)
  if (!start) return []

  const valueOn = Object.fromEntries(
    PORTFOLIO_LINKS.map(({ key }) => [key, new Map((portfolio[key] ?? []).map(({ timestamp, value }) => [timestamp.slice(0, 10), value]))]),
  )
  const upTo = (list, day) => list.filter(({ date }) => date <= day)
  return Array.from({ length: WORTH_MONTHS }, (_, index) => dayAfter(`${addMonths(monthOf(today), index - WORTH_MONTHS + 1)}-01`, -1))
    .filter((day) => day >= start)
    .map((date) => ({
      date,
      ...netWorth({
        accounts,
        transfers: upTo(transfers, date),
        entries: upTo(entries, date),
        linked: { ...Object.fromEntries(PORTFOLIO_LINKS.map(({ key }) => [key, valueOn[key].get(dayAfter(date)) ?? 0])), rates },
        owed: pastDebt(cards, expenses, date, today),
        rate,
        currency,
      }),
    }))
}
