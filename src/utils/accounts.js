// The accounts (accounts.json): where the money is ("Banco", "Dólares", "Fondo de
// emergencia"), each with its balance in pesos or in dollars. Nothing derived is saved: the
// total of them all, in pesos or in dollars, comes from the balances and a dollar rate.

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

// How the accounts add up in `currency` ('ARS' or 'USD') at `rate` (pesos per dollar; null
// when there is none). `pesos` and `usd` are the balances of each currency, as they are.
// With a rate, everything also counts in `currency`: `total`, the part of it in accounts set
// aside (`reserved`, the money that is there but is not to be spent), `available` (the rest)
// and, for each account in `items`, its `value` and its `share` of the total, from 0 to 100.
// Without a rate those are null, unless every account is already in `currency`.
export function accountsSummary(accounts, rate, currency = 'USD') {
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
    items: accounts.map((account) => {
      const value = known ? valueOf(account) : null
      return { account, value, share: total ? (value / total) * 100 : known ? 0 : null }
    }),
  }
}
