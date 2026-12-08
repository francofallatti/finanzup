import { describe, expect, it } from 'vitest'
import { accountsSummary, moveAccount } from './accounts.js'

const bank = { id: 'a1', name: 'Banco', color: '#60a5fa', currency: 'ARS', balance: 300000 }
const dollars = { id: 'a2', name: 'Dólares', color: '#34d399', currency: 'USD', balance: 500 }
const emergency = { id: 'a3', name: 'Fondo de emergencia', color: '#f87171', currency: 'USD', balance: 200, reserved: true }

describe('accountsSummary', () => {
  it('adds every account in dollars at the rate, apart from what is set aside', () => {
    const summary = accountsSummary([bank, dollars, emergency], 1500)

    expect(summary).toMatchObject({ pesos: 300000, usd: 700, total: 900, reserved: 200, available: 700 })
    expect(summary.items.map((item) => item.value)).toEqual([200, 500, 200])
    expect(summary.items.map((item) => Math.round(item.share))).toEqual([22, 56, 22])
  })

  it('counts a reserved account in pesos at the rate too', () => {
    const summary = accountsSummary([{ ...bank, reserved: true }, dollars], 1000)

    expect(summary).toMatchObject({ total: 800, reserved: 300, available: 500 })
  })

  it('has no total without a rate, only the balances of each currency', () => {
    const summary = accountsSummary([bank, dollars], null)

    expect(summary).toMatchObject({ pesos: 300000, usd: 500, total: null, reserved: null, available: null })
    expect(summary.items[0]).toEqual({ account: bank, value: null, share: null })
  })

  it('adds everything in pesos when asked to', () => {
    const summary = accountsSummary([bank, dollars, emergency], 1500, 'ARS')

    expect(summary).toMatchObject({ pesos: 300000, usd: 700, total: 1350000, reserved: 300000, available: 1050000 })
    expect(summary.items.map((item) => item.value)).toEqual([300000, 750000, 300000])
    expect(summary.items.map((item) => Math.round(item.share))).toEqual([22, 56, 22])
  })

  it('needs no rate when every account is in the currency of the total', () => {
    expect(accountsSummary([dollars, emergency], null)).toMatchObject({ total: 700, reserved: 200, available: 500 })
    expect(accountsSummary([bank], null, 'ARS')).toMatchObject({ total: 300000, reserved: 0, available: 300000 })
    expect(accountsSummary([bank], null).total).toBe(null)
  })

  it('adds cents without rounding errors, and gives zeros without accounts', () => {
    const cents = [{ ...dollars, balance: 0.1 }, { ...dollars, id: 'a4', balance: 0.2 }]

    expect(accountsSummary(cents, 1500).total).toBe(0.3)
    expect(accountsSummary([], 1500)).toEqual({ pesos: 0, usd: 0, total: 0, reserved: 0, available: 0, items: [] })
    expect(accountsSummary([{ ...dollars, balance: 0 }], 1500).items[0].share).toBe(0)
  })
})

describe('moveAccount', () => {
  const accounts = [bank, dollars, emergency]
  const order = (list) => list.map((account) => account.id)

  it('puts an account before another one, or after it', () => {
    expect(order(moveAccount(accounts, 'a3', 'a1'))).toEqual(['a3', 'a1', 'a2'])
    expect(order(moveAccount(accounts, 'a1', 'a3', true))).toEqual(['a2', 'a3', 'a1'])
    expect(order(moveAccount(accounts, 'a1', 'a3'))).toEqual(['a2', 'a1', 'a3'])
  })

  it('gives the same list back when nothing moves', () => {
    expect(moveAccount(accounts, 'a1', 'a2')).toBe(accounts)
    expect(moveAccount(accounts, 'a2', 'a1', true)).toBe(accounts)
    expect(moveAccount(accounts, 'a1', 'a1')).toBe(accounts)
    expect(moveAccount(accounts, 'a1', 'nope')).toBe(accounts)
  })
})
