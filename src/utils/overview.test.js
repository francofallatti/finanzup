import { describe, expect, it } from 'vitest'
import { pastDebt, totalUsage } from './cards.js'
import { netWorth, worthHistory } from './overview.js'

const bank = { id: 'a1', name: 'Banco', currency: 'ARS', balance: 300000 }
const dollars = { id: 'a2', name: 'Dólares', currency: 'USD', balance: 200 }
const stocks = { id: 'a3', name: 'Inversiones', currency: 'USD', balance: 999, portfolio: 'stock' }
const linked = { stock: 1000, crypto: 500, rates: { ccl: 1200 } }
const owed = { pesos: 100000, usd: 50 }

describe('netWorth', () => {
  it('adds the accounts and the portfolio, and takes what the cards are owed', () => {
    expect(netWorth({ accounts: [bank, dollars], linked, owed, rate: 1000, currency: 'ARS' })).toEqual({
      total: 1850000,
      accounts: 500000,
      portfolio: 1500000,
      debt: 150000,
    })
  })

  it('gives the same worth in dollars', () => {
    expect(netWorth({ accounts: [bank, dollars], linked, owed, rate: 1000, currency: 'USD' })).toEqual({
      total: 1850,
      accounts: 500,
      portfolio: 1500,
      debt: 150,
    })
  })

  it('counts once a part of the portfolio an account is tied to', () => {
    const worth = netWorth({ accounts: [bank, stocks], linked, owed, rate: 1000, currency: 'USD' })
    expect(worth.accounts).toBe(1300)
    expect(worth.portfolio).toBe(500)
    expect(worth.total).toBe(1650)
  })

  it('counts what went through the accounts', () => {
    const entries = [{ id: 'e', date: '2026-12-01', accountId: 'a1', amount: -50000, currency: 'ARS' }]
    const none = { pesos: 0, usd: 0 }
    expect(netWorth({ accounts: [bank], entries, owed: none, rate: null, currency: 'ARS' }).total).toBe(250000)
  })

  it('has no total while a rate it needs is missing', () => {
    const worth = netWorth({ accounts: [bank], linked, owed: { pesos: 100000, usd: 0 }, rate: null, currency: 'ARS' })
    expect(worth).toEqual({ total: null, accounts: 300000, portfolio: null, debt: 100000 })
  })

  it('goes below 0 when more is owed than there is', () => {
    expect(netWorth({ accounts: [bank], owed: { pesos: 400000, usd: 0 }, rate: null, currency: 'ARS' }).total).toBe(-100000)
  })
})

describe('worthHistory', () => {
  const today = '2026-12-10'
  const entry = (date, amount) => ({ id: date, date, accountId: 'a1', amount, currency: 'ARS' })
  const history = (fields = {}) =>
    worthHistory({
      accounts: [bank], transfers: [], entries: [], cards: [], expenses: [], portfolio: {}, since: null, rates: {}, rate: 1000, currency: 'ARS', today, ...fields,
    })

  it('gives the end of each month since the first movement, with what had gone through by then', () => {
    const entries = [entry('2026-10-15', 50000), entry('2026-11-30', -20000), entry('2026-12-05', 1000)]
    expect(history({ entries }).map(({ date, total }) => [date, total])).toEqual([
      ['2026-10-31', 350000],
      ['2026-11-30', 330000],
    ])
  })

  it('goes back 12 months at most, and is empty without anything to go by', () => {
    const points = history({ entries: [entry('2020-01-01', 1)] })
    expect(points).toHaveLength(12)
    expect(points[0].date).toBe('2025-12-31')
    expect(history()).toEqual([])
    expect(history({ entries: [entry('2026-12-02', 1)] })).toEqual([])
  })

  it('values the portfolio as it was at the end of the month', () => {
    const at = (day, value) => ({ timestamp: `${day}T00:00:00.000Z`, value })
    const portfolio = { stock: [at('2026-11-30', 90), at('2026-12-01', 100), at('2026-12-02', 110)], crypto: [at('2026-12-01', 5)] }
    expect(history({ accounts: [], portfolio, since: '2026-11-20' })).toEqual([
      { date: '2026-11-30', total: 105000, accounts: 0, portfolio: 105000, debt: 0 },
    ])
    // The part an account has counts in it, and at the dollar it names.
    const tied = { id: 'a4', currency: 'ARS', balance: 0, portfolio: 'stock', dollar: 'ccl' }
    expect(history({ accounts: [tied], portfolio, since: '2026-11-20', rates: { ccl: 1200 } })[0]).toMatchObject({ accounts: 120000, portfolio: 5000 })
  })

  it('does not move when a purchase is paid from an account', () => {
    const card = { id: 'c1', closingDay: 25, dueDay: 5, payments: [{ month: '2026-10', date: '2026-11-03', accountId: 'a1' }] }
    const expenses = [{ id: 'e', cardId: 'c1', date: '2026-10-10', amount: 40000, installments: 1 }]
    const points = history({ cards: [card], expenses, entries: [entry('2026-10-01', 1000), entry('2026-11-03', -40000)] })
    expect(points.map(({ total, debt }) => [total, debt])).toEqual([[261000, 40000], [261000, 0]])
  })
})

describe('pastDebt', () => {
  const today = '2026-12-10'
  const card = { id: 'c1', limit: 1, closingDay: 25, dueDay: 5 }
  const tv = { id: 'e1', cardId: 'c1', date: '2026-10-10', amount: 300, installments: 3 }
  const book = { id: 'e2', cardId: 'c1', date: '2026-11-28', amount: 20, installments: 1, currency: 'USD' }

  it('leaves out what was settled without an account, and what was not bought yet', () => {
    // The installments of October and November fell due without a payment: only the third is left.
    expect(pastDebt([card], [tv, book], '2026-10-31', today)).toEqual({ pesos: 100, usd: 0 })
    expect(pastDebt([card], [tv, book], '2026-11-30', today)).toEqual({ pesos: 100, usd: 20 })
    const paid = { ...card, payments: [{ month: '2026-10', date: '2026-11-05', accountId: 'a1' }, { month: '2026-11', date: '2026-12-05', accountId: 'a1' }] }
    expect(pastDebt([paid], [tv], '2026-10-31', today)).toEqual({ pesos: 300, usd: 0 })
  })

  it('keeps what a payment of a part left, and is what is owed when the day is today', () => {
    const part = { ...card, payments: [{ month: '2026-11', date: '2026-12-03', accountId: 'a1', pesos: 30 }] }
    // 70 of November's 100, December's 100 and the book.
    expect(pastDebt([part], [tv, book], today, today)).toEqual({ pesos: 170, usd: 20 })
    const usage = totalUsage([part], [tv, book], today)
    expect({ pesos: usage.pesos.used, usd: usage.usd.used }).toEqual({ pesos: 170, usd: 20 })
  })
})
