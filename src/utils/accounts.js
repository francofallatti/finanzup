// The accounts (accounts.json): where the money is ("Banco", "Dólares", "Fondo de
// emergencia"), each with its balance in pesos or in dollars, and the transfers between them
// (transfers.json). Nothing derived is saved: what an account has is the balance loaded by
// hand plus what its transfers moved and what its `entries` added or took: everything else
// that goes through an account (`accountEntries`: the payments of the card statements and the
// movements of the expense manager), as `{ id, date, accountId, amount }`, with `amount` below
// 0 when it left. The total of them all, in pesos or in dollars, comes from that and a dollar
// rate.

export const ACCOUNT_CURRENCIES = ['ARS', 'USD']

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
// or `movement`).
export const accountEntries = (payments, movements) => [
  ...payments.map((payment) => ({
    id: `payment-${payment.id}`,
    date: payment.date,
    accountId: payment.accountId,
    amount: -payment.amount,
    payment,
  })),
  ...movements
    .filter((movement) => movement.accountId !== undefined)
    .map((movement) => ({
      id: `movement-${movement.id}`,
      date: movement.date,
      accountId: movement.accountId,
      amount: movement.type === 'income' ? movement.amount : -movement.amount,
      movement,
    })),
]

// What the entries leave in an account: what they added minus what they took.
export const entriesNet = (entries, id) =>
  entries.reduce((cents, entry) => (entry.accountId === id ? cents + toCents(entry.amount) : cents), 0) / 100

// What an account has: the balance loaded by hand plus what its transfers and its entries
// moved.
export const currentBalance = (account, transfers, entries = []) =>
  (toCents(account.balance) + toCents(transfersNet(transfers, account.id)) + toCents(entriesNet(entries, account.id))) / 100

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

// Why `transfer` can't be saved among `accounts`, or null: both accounts exist, and what
// arrives is told apart (`received`) only when they are in different currencies.
export function findTransferError(transfer, accounts) {
  const from = accounts.find((account) => account.id === transfer.fromId)
  const to = accounts.find((account) => account.id === transfer.toId)
  if (!from || !to) return 'hay una transferencia de una cuenta que no existe'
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
// `entries` added or took. `pesos` and `usd`
// are the balances of each currency, as they are.
// With a rate, everything also counts in `currency`: `total`, the part of it in accounts set
// aside (`reserved`, the money that is there but is not to be spent), `available` (the rest)
// and, for each account in `items`, its `balance` (what it has, in its currency), its `value`
// and its `share` of the total, from 0 to 100.
// Without a rate those are null, unless every account is already in `currency`.
export function accountsSummary(saved, rate, currency = 'USD', transfers = [], entries = []) {
  const accounts = saved.map((account) => ({ ...account, balance: currentBalance(account, transfers, entries) }))
  const sum = (list) => list.reduce((cents, account) => cents + toCents(account.balance), 0) / 100
  const pesos = sum(accounts.filter((account) => account.currency === 'ARS'))
  const usd = sum(accounts.filter((account) => account.currency === 'USD'))

  const known = Boolean(rate) || accounts.every((account) => account.currency === currency)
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
