// The parts of the budget that are for saving. One has `saving` instead of categories, which
// says what fills it: `accountId`, what is moved to that account, or `since` ('YYYY-MM'), what
// is left unspent every month from that one on. `goal` (optional) is how much to get to, in the
// currency of the account (pesos for what is left), and `by` (optional), the month it is for.
import { addMonths, monthOf } from './cards.js'
import { centsOf } from './budget.js'
import { getContributions, isFromTransfer } from './portfolio.js'

// The accounts the parts save in.
export const savingAccounts = (groups) => new Set(groups.map(({ saving }) => saving?.accountId).filter(Boolean))

// What was put straight in the portfolio, without a transfer from an account, for the accounts
// that are tied to it: `{ date, accountId, amount, currency }`, in dollars. The cash goes with
// the stocks; a buy with new money, with what it bought.
export function directContributions(transactions, assets, accounts) {
  const typeOf = new Map(assets.map(({ symbol, type }) => [symbol, type]))
  const tied = new Map(accounts.filter(({ portfolio }) => portfolio).map(({ id, portfolio }) => [portfolio, id]))
  return transactions
    .filter((transaction) => !isFromTransfer(transaction))
    .map((transaction) => ({
      date: transaction.date.slice(0, 10),
      accountId: tied.get(typeOf.get(transaction.symbol) === 'crypto' ? 'crypto' : 'stock'),
      amount: getContributions([transaction]),
      currency: 'USD',
    }))
    .filter(({ accountId, amount }) => accountId && amount !== 0)
}

// What went into the account `accountId` in `month`, in pesos, less what came back; never
// below 0. `moves` is what reservedMoves gives (with it among the accounts to save in) and
// what directContributions gives.
export const savedIn = (accountId, moves, month, dollars) =>
  Math.max(0, moves.filter((move) => move.accountId === accountId && monthOf(move.date) === month).reduce((sum, move) => sum + centsOf(move, dollars), 0)) / 100

// The same for each part of `groups` that saves in an account, by the part's id.
export const savedByGroup = (groups, moves, month, dollars) =>
  new Map(groups.filter(({ saving }) => saving?.accountId).map(({ id, saving }) => [id, savedIn(saving.accountId, moves, month, dollars)]))

const monthsUntil = (from, to) => {
  const [a, b] = [from, to].map((month) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5)))
  return b - a
}

// How far a part is from its goal, or null without one:
// `{ goal, by, saved, left, share, reached, late, needed, arrives }`.
// `saved` is what there is, in the currency of the goal, and `filled` how much of it came in
// `month`, the one going on, in pesos. `rate` is how many pesos one of that currency is (null
// when it is not known) and `budgeted` what the part is worth per month.
// - `needed`: the pesos per month to get there by `by`, this month included; `late` when that
//   month is here. Money for July has to be there when it starts: June is the last to save in.
// - `arrives`: the first month it is all there, saving `budgeted` every month.
export function savingProgress({ goal, by }, { saved, filled, rate, budgeted, month }) {
  if (!(goal > 0) || saved === null) return null
  const left = Math.max(0, Math.round((goal - saved) * 100) / 100)
  const reached = left === 0
  // In pesos, as of the start of the month: what came in during it is part of its share.
  const missing = rate ? left * rate + filled : null
  const months = by ? monthsUntil(month, by) : null
  const count = missing !== null && budgeted > 0 ? Math.ceil(Math.round((missing / budgeted) * 1e6) / 1e6) : null
  return {
    goal,
    by: by ?? null,
    saved,
    left,
    share: Math.min(Math.max((saved / goal) * 100, 0), 100),
    reached,
    late: !reached && months !== null && months <= 0,
    needed: !reached && missing !== null && months > 0 ? Math.ceil(missing / months) : null,
    arrives: !reached && count !== null && count <= 600 ? addMonths(month, count) : null,
  }
}
