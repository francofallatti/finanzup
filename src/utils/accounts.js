// The accounts (accounts.json): where the money is ("Banco", "Dólares", "Fondo de
// emergencia"), each with its balance in pesos or in dollars, and the transfers between them
// (transfers.json). Nothing derived is saved: what an account has is the balance loaded by
// hand plus what its transfers moved and what its `entries` added or took: everything else
// that goes through an account (`accountEntries`: the payments of the card statements and the
// movements of the expense manager), as `{ id, date, accountId, amount }`, with `amount` below
// 0 when it left. The total of them all, in pesos or in dollars, comes from that and a dollar
// rate.
// An account tied to the portfolio (`portfolio`) is the exception: what it has is what that
// part of the portfolio is worth now (`linked`, in dollars), whatever was loaded by hand and
// whatever its movements say. In pesos, that is at the dollar the account names (`dollar`).

import { STABLECOIN, TRANSFER_ID_PREFIX } from './portfolio.js'

export const ACCOUNT_CURRENCIES = ['ARS', 'USD']

// The parts of the portfolio an account can take its balance from (`portfolio` in the
// account): the keys are the groups of the portfolio (ASSET_GROUPS in utils/portfolio.js), so
// the cash goes with the stocks. The portfolio is in dollars: an account in pesos tied to
// it says at which dollar it counts (`dollar`, one of PORTFOLIO_DOLLARS).
export const PORTFOLIO_LINKS = [
  { key: 'stock', label: 'Acciones y efectivo' },
  { key: 'crypto', label: 'Cripto' },
]

// The dollars an account in pesos tied to the portfolio can count at: the keys are the ones
// of today's rates (fetchDollarRates). The first is the one it starts with: the CCL, the one
// the portfolio shows its pesos at.
export const PORTFOLIO_DOLLARS = [
  { key: 'ccl', label: 'CCL' },
  { key: 'mep', label: 'MEP' },
  { key: 'official', label: 'Oficial' },
  { key: 'blue', label: 'Blue' },
]

// The dollar the total of the accounts is added up at: any of the same ones. It starts at the
// official one, the one the total always used. It is chosen in the settings screen and
// remembered per browser, under TOTAL_DOLLAR_KEY.
export const TOTAL_DOLLAR_KEY = 'accounts-dollar'
export const TOTAL_DOLLARS = PORTFOLIO_DOLLARS
export const DEFAULT_TOTAL_DOLLAR = 'official'
// One of TOTAL_DOLLARS, whatever was saved: an unknown key counts as the official one.
export const totalDollar = (key) => (TOTAL_DOLLARS.some((dollar) => dollar.key === key) ? key : DEFAULT_TOTAL_DOLLAR)
// How a sentence names a dollar: "oficial", "blue", "CCL", "MEP".
export const dollarName = (key) => {
  const { label } = TOTAL_DOLLARS.find((dollar) => dollar.key === key)
  return label === label.toUpperCase() ? label : label.toLowerCase()
}

// What an account tied to the portfolio has: what its part is worth (`linked`: dollars by key
// of PORTFOLIO_LINKS, 0 for a part that is missing), in pesos at its dollar of `linked.rates`
// (today's rates) when it is in pesos: null while that rate is missing.
function linkedBalance(account, linked) {
  const usd = linked[account.portfolio] ?? 0
  if (account.currency === 'USD') return toCents(usd) / 100
  const rate = linked.rates?.[account.dollar]
  return rate ? toCents(usd * rate) / 100 : null
}

// The icon of an account that has none (one saved before accounts had icons), and the one a
// new account starts with. One of CATEGORY_ICONS, as every account icon.
export const DEFAULT_ACCOUNT_ICON = 'landmark'

// The accounts with `id` moved next to `targetId`: before it, or `after` it. The same list
// when nothing would change.
export function moveAccount(accounts, id, targetId, after = false) {
  const account = accounts.find((candidate) => candidate.id === id)
  const target = accounts.find((candidate) => candidate.id === targetId)
  if (!account || !target || account === target) return accounts

  const moved = accounts.filter((candidate) => candidate !== account)
  moved.splice(moved.indexOf(target) + (after ? 1 : 0), 0, account)
  return moved.every((candidate, index) => candidate === accounts[index]) ? accounts : moved
}

const toCents = (amount) => Math.round(amount * 100)

// What reaches the account a transfer goes into: `received` when the two accounts are in
// different currencies, and the same `amount` that left the other one when they are not.
export const transferReceived = (transfer) => transfer.received ?? transfer.amount

// What the transfers leave in an account: what came in minus what went out, in its currency.
export const transfersNet = (transfers, id) =>
  transfers.reduce((cents, transfer) => {
    if (transfer.toId === id) cents += toCents(transferReceived(transfer))
    if (transfer.fromId === id) cents -= toCents(transfer.amount)
    return cents
  }, 0) / 100

// What goes through the accounts besides their transfers, as entries: each payment of a card
// statement made from one (`payments`, accountPayments in utils/cards.js) takes its amount,
// and each movement of the expense manager that names one (`accountId`) adds it when it is
// income and takes it when it is an expense. Each entry keeps where it came from (`payment`
// or `movement`) and its `currency`: a payment's own (its dollars can come out of an account in
// dollars), a movement's, or pesos.
export const accountEntries = (payments, movements) => [
  ...payments.map((payment) => ({
    id: `payment-${payment.id}`,
    date: payment.date,
    accountId: payment.accountId,
    amount: -payment.amount,
    currency: payment.currency ?? 'ARS',
    payment,
  })),
  ...movements
    .filter((movement) => movement.accountId !== undefined)
    .map((movement) => ({
      id: `movement-${movement.id}`,
      date: movement.date,
      accountId: movement.accountId,
      amount: movement.type === 'income' ? movement.amount : -movement.amount,
      currency: movement.currency ?? 'ARS',
      movement,
    })),
]

// What the entries leave in an account: what they added minus what they took.
export const entriesNet = (entries, id) =>
  entries.reduce((cents, entry) => (entry.accountId === id ? cents + toCents(entry.amount) : cents), 0) / 100

// What an account has: the balance loaded by hand plus what its transfers and its entries
// moved. One tied to the portfolio has what its part of it is worth (`linked`, see
// linkedBalance): null when it is in pesos and its dollar has no rate.
export const currentBalance = (account, transfers, entries = [], linked = {}) =>
  account.portfolio
    ? linkedBalance(account, linked)
    : (toCents(account.balance) + toCents(transfersNet(transfers, account.id)) + toCents(entriesNet(entries, account.id))) / 100

// How far an account is from its goal (`account.goal`, in its currency), with `balance` what
// it has now: `{ goal, share, left, reached }`, `share` from 0 to 100 and `left` what is
// missing (0 once it got there). null without a goal, or while the balance is not known.
export function goalProgress(account, balance) {
  if (!(account.goal > 0) || balance === null || balance === undefined) return null
  const left = Math.max(toCents(account.goal) - toCents(balance), 0) / 100
  return {
    goal: account.goal,
    share: Math.min(Math.max((balance / account.goal) * 100, 0), 100),
    left,
    reached: left === 0,
  }
}

// The accounts money is spent from, with what each has: `{ accounts: [{ account, balance }],
// pesos, usd }`, the last two what they add up to in each currency (pesos and dollars are not
// added to each other). The ones tied to the portfolio are left out (what they have is an
// investment, and no movement names them), and so are the reserved ones: money that is not
// to be touched. `entries` have to be in the currency of their account.
export function spendingBalances(accounts, transfers = [], entries = []) {
  const list = accounts
    .filter((account) => !account.portfolio && !account.reserved)
    .map((account) => ({ account, balance: currentBalance(account, transfers, entries) }))
  const sum = (currency) =>
    list.reduce((cents, { account, balance }) => (account.currency === currency ? cents + toCents(balance) : cents), 0) / 100
  return { accounts: list, pesos: sum('ARS'), usd: sum('USD') }
}

// The movements of an account, the oldest first (the ones of a day, in the order they were
// saved, the transfers before the entries): each transfer it is part of (`transfer`) and
// each entry of it (`entry`), with what it added to it (`amount`, negative when it
// left) and the balance it left (`balanceAfter`), starting from the balance loaded by hand.
// `entered` and `left` are what came in and what went out in all, and `balance` what it has.
export function accountLedger(account, transfers, entries = []) {
  let cents = toCents(account.balance)
  let entered = 0
  let left = 0
  const movements = [
    ...transfers
      .filter((transfer) => transfer.fromId === account.id || transfer.toId === account.id)
      .map((transfer) => ({
        entry: { transfer },
        date: transfer.date,
        change: transfer.toId === account.id ? toCents(transferReceived(transfer)) : -toCents(transfer.amount),
      })),
    ...entries
      .filter((entry) => entry.accountId === account.id)
      .map((entry) => ({ entry: { entry }, date: entry.date, change: toCents(entry.amount) })),
  ]
    .map((movement, index) => ({ ...movement, index }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.index - b.index)
    .map(({ entry, change }) => {
      if (change > 0) entered += change
      else left -= change
      cents += change
      return { ...entry, amount: change / 100, balanceAfter: cents / 100 }
    })
  return { movements, entered: entered / 100, left: left / 100, balance: cents / 100 }
}

// A transfer that goes into or out of an account tied to the portfolio is also money that
// goes into or out of the portfolio, which is in dollars. `transferUsd` is how many: what left
// an account in dollars, what reached one in dollars or, between two accounts in pesos, what
// the transfer says (`usd`); null when it can't be known.
const sidesOf = (transfer, accounts) => [
  accounts.find((account) => account.id === transfer.fromId),
  accounts.find((account) => account.id === transfer.toId),
]

export const touchesPortfolio = (transfer, accounts) =>
  sidesOf(transfer, accounts).some((account) => account?.portfolio)

// Whether the transfer has to say its dollars itself (`usd`): neither side is in dollars.
export const needsUsd = (transfer, accounts) =>
  touchesPortfolio(transfer, accounts) && sidesOf(transfer, accounts).every((account) => account?.currency === 'ARS')

export function transferUsd(transfer, accounts) {
  const [from, to] = sidesOf(transfer, accounts)
  if (!from || !to) return null
  if (from.currency === 'USD') return transfer.amount
  if (to.currency === 'USD') return transfer.received ?? null
  return transfer.usd ?? null
}

// The ids of the transactions a transfer loads in the portfolio: two at most.
export const transferTransactionIds = (id) => [`${TRANSFER_ID_PREFIX}${id}`, `${TRANSFER_ID_PREFIX}${id}-2`]

// The side of a transfer in the portfolio, as its transactions, dated as the transfer:
// - into the stocks part, a deposit of cash; out of it, a withdrawal;
// - into the crypto part, a purchase of USDT at $1 with new money; out of it, a sale of
//   USDT and the withdrawal of that cash;
// - from one part to the other, a purchase of USDT paid with the cash, or its sale.
// None when no side is tied to the portfolio, or while its dollars can't be known.
export function transferTransactions(transfer, accounts) {
  const [from, to] = sidesOf(transfer, accounts)
  const usd = transferUsd(transfer, accounts)
  const leaves = from?.portfolio
  const enters = to?.portfolio
  if (usd === null || (!leaves && !enters) || leaves === enters) return []

  const [id, secondId] = transferTransactionIds(transfer.id)
  const { date } = transfer
  const usdt = (type, extra) => ({ id, date, type, symbol: STABLECOIN, quantity: usd, price: 1, fee: 0, ...extra })
  if (enters === 'crypto') return [usdt('buy', { funding: leaves ? 'cash' : 'external' })]
  if (leaves === 'crypto') {
    const sale = usdt('sell', { proceeds: 'cash' })
    return enters ? [sale] : [sale, { id: secondId, date, type: 'withdrawal', amount: usd }]
  }
  return [{ id, date, type: enters ? 'deposit' : 'withdrawal', amount: usd }]
}

// The transactions with the ones of the transfer `transferId` replaced by `linked`: where the
// old ones were, so the order of a day stays, or at the end. The same list when it had none
// and gets none.
export function withTransferTransactions(transactions, transferId, linked) {
  const ids = transferTransactionIds(transferId)
  const at = transactions.findIndex((transaction) => ids.includes(transaction.id))
  if (at === -1) return linked.length ? [...transactions, ...linked] : transactions
  const rest = transactions.filter((transaction) => !ids.includes(transaction.id))
  return [...rest.slice(0, at), ...linked, ...rest.slice(at)]
}

// Why `transfer` can't be saved among `accounts`, or null: both accounts exist, and what
// arrives is told apart (`received`) only when they are in different currencies. Its dollars
// (`usd`) go only between two accounts in pesos.
export function findTransferError(transfer, accounts) {
  const from = accounts.find((account) => account.id === transfer.fromId)
  const to = accounts.find((account) => account.id === transfer.toId)
  if (!from || !to) return 'hay una transferencia de una cuenta que no existe'
  if (transfer.usd !== undefined && (from.currency !== 'ARS' || to.currency !== 'ARS')) {
    return 'una transferencia solo dice sus dólares entre dos cuentas en pesos'
  }
  if (from.currency === to.currency) {
    return transfer.received === undefined ? null : 'entre cuentas de la misma moneda llega lo mismo que sale'
  }
  return transfer.received === undefined ? 'a una transferencia le falta cuánto llegó en la otra moneda' : null
}

// The transfers, the newest first; the ones of the same day, the last one saved first.
export const sortTransfers = (transfers) =>
  transfers
    .map((transfer, index) => ({ transfer, index }))
    .sort((a, b) => b.transfer.date.localeCompare(a.transfer.date) || b.index - a.index)
    .map(({ transfer }) => transfer)

// How the accounts add up in `currency` ('ARS' or 'USD') at `rate` (pesos per dollar; null
// when there is none), counting what the `transfers` moved between them and what their
// `entries` added or took, and the accounts tied to the portfolio at what their part of it is
// worth (`linked`). `pesos` and `usd` are the balances of each currency, as they are.
// With a rate, everything also counts in `currency`: `total`, the part of it in accounts set
// aside (`reserved`, the money that is there but is not to be spent), `available` (the rest)
// and, for each account in `items`, its `balance` (what it has, in its currency), its `value`
// and its `share` of the total, from 0 to 100.
// Without a rate those are null, unless every account is already in `currency`. They are
// also null, and so is the `balance` of that account, while an account in pesos tied to the
// portfolio has no rate for its dollar.
export function accountsSummary(saved, rate, currency = 'USD', transfers = [], entries = [], linked = {}) {
  const accounts = saved.map((account) => ({ ...account, balance: currentBalance(account, transfers, entries, linked) }))
  const sum = (list) => list.reduce((cents, account) => cents + toCents(account.balance), 0) / 100
  const pesos = sum(accounts.filter((account) => account.currency === 'ARS'))
  const usd = sum(accounts.filter((account) => account.currency === 'USD'))

  const known =
    (Boolean(rate) || accounts.every((account) => account.currency === currency)) &&
    accounts.every((account) => account.balance !== null)
  const valueOf = (account) => {
    if (account.currency === currency) return account.balance
    return currency === 'USD' ? account.balance / rate : account.balance * rate
  }
  const add = (list) => (known ? toCents(list.reduce((value, account) => value + valueOf(account), 0)) / 100 : null)
  const total = add(accounts)
  const reserved = add(accounts.filter((account) => account.reserved))

  return {
    pesos,
    usd,
    total,
    reserved,
    available: known ? toCents(total - reserved) / 100 : null,
    items: accounts.map((account, index) => {
      const value = known ? valueOf(account) : null
      return { account: saved[index], balance: account.balance, value, share: total ? (value / total) * 100 : known ? 0 : null }
    }),
  }
}

const nextDay = (date) => {
  const [year, month, day] = date.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10)
}
const daysBefore = (date, days) => {
  const [year, month, day] = date.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day - days)).toISOString().slice(0, 10)
}

// What each account had at the end of each day: `[{ date, balances: { [id]: balance } }]`, a
// point per day up to `today`, each balance in the currency of its account. It starts the
// day before the first movement of any of them (so the level they started at is there), and
// no further back than `days` ago. An account is its balance loaded by hand plus what its
// transfers and its entries moved up to each day, so a balance corrected by hand moves the
// whole line: the correction has no date. The accounts tied to the portfolio have no history
// here (what they are worth comes from prices) and are left out. Without any movement, [].
export function balanceHistory(accounts, transfers, entries, today, days = 365) {
  const own = accounts.filter((account) => !account.portfolio)
  const ids = new Set(own.map((account) => account.id))
  // What moved each account each day, in cents: `changes.get(date).get(id)`.
  const changes = new Map()
  const add = (date, id, cents) => {
    if (!ids.has(id) || date > today) return
    if (!changes.has(date)) changes.set(date, new Map())
    changes.get(date).set(id, (changes.get(date).get(id) ?? 0) + cents)
  }
  for (const transfer of transfers) {
    add(transfer.date, transfer.fromId, -toCents(transfer.amount))
    add(transfer.date, transfer.toId, toCents(transferReceived(transfer)))
  }
  for (const entry of entries) add(entry.date, entry.accountId, toCents(entry.amount))
  if (changes.size === 0) return []

  const dates = [...changes.keys()].sort()
  const earliest = daysBefore(today, days)
  const start = daysBefore(dates[0], 1) < earliest ? earliest : daysBefore(dates[0], 1)
  // Each account at the end of the day before `start`: what it has now, less what moved since.
  const cents = new Map(own.map((account) => [account.id, toCents(account.balance)]))
  for (const date of dates) {
    if (date > start) break
    for (const [id, change] of changes.get(date)) cents.set(id, cents.get(id) + change)
  }

  const points = []
  for (let date = start; date <= today; date = nextDay(date)) {
    if (date > start) for (const [id, change] of changes.get(date) ?? []) cents.set(id, cents.get(id) + change)
    points.push({ date, balances: Object.fromEntries([...cents].map(([id, value]) => [id, value / 100])) })
  }
  return points
}
