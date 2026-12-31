import { describe, expect, it } from 'vitest'
import { availableIncome, budgetHistory, budgetSummary, reservedMoves } from './budget.js'
import { directContributions, savedByGroup, savedIn, savingAccounts, savingProgress } from './savings.js'

const accounts = [
  { id: 'bank', currency: 'ARS' },
  { id: 'trip', currency: 'USD', reserved: true },
  { id: 'fund', currency: 'ARS', reserved: true },
  { id: 'stocks', currency: 'USD', portfolio: 'stock' },
]
const dollars = { official: 1000 }
const trip = { id: 'g1', name: 'Vacaciones', color: '#60a5fa', percent: 10, categoryIds: [], saving: { accountId: 'trip', goal: 2000 } }
const rest = { id: 'g2', name: 'Lo que sobra', color: '#4ade80', amount: 100, categoryIds: [], saving: { since: '2026-10' } }
const fun = { id: 'g3', name: 'Ocio', color: '#f87171', percent: 50, categoryIds: ['fun'] }
const categories = [{ id: 'fun', name: 'Salidas', kind: 'expense' }]

describe('what fills a part for saving', () => {
  const transfers = [
    { id: 't1', date: '2026-11-03', fromId: 'bank', toId: 'trip', amount: 90000, received: 90 },
    { id: 't2', date: '2026-11-04', fromId: 'bank', toId: 'fund', amount: 5000 },
    // From one reserve to another: it doesn't come out of the income.
    { id: 't3', date: '2026-11-05', fromId: 'fund', toId: 'trip', amount: 7000, received: 7 },
    { id: 't4', date: '2026-11-20', fromId: 'trip', toId: 'bank', amount: 10, received: 10000 },
    { id: 't5', date: '2026-12-01', fromId: 'trip', toId: 'bank', amount: 10, received: 10000 },
  ]
  const moves = reservedMoves(transfers, accounts, savingAccounts([trip, fun]))

  it('is what was moved to its account in the month, less what came back', () => {
    expect(savedIn('trip', moves, '2026-11', dollars)).toBe(80000)
    expect(savedIn('trip', moves, '2026-12', dollars)).toBe(0)
    expect(savedByGroup([trip, rest, fun], moves, '2026-11', dollars)).toEqual(new Map([['g1', 80000]]))
  })

  it('stays in the income that is split, unlike the other reserves', () => {
    const source = { income: 200000, received: 200000, month: '2026-11' }
    const saving = savingAccounts([trip])
    expect(availableIncome(source, moves.filter(({ accountId }) => !saving.has(accountId)), '2026-11', dollars)).toMatchObject({ income: 195000, reserved: 5000 })
  })

  it('counts an account that is not reserved only for the part that saves in it', () => {
    const plain = accounts.map(({ reserved: _, ...account }) => account)
    expect(reservedMoves(transfers.slice(0, 1), plain)).toEqual([])
    expect(savedIn('trip', reservedMoves(transfers.slice(0, 1), plain, ['trip']), '2026-11', dollars)).toBe(90000)
  })

  it('is what was put straight in the portfolio too, for an account tied to it', () => {
    const assets = [{ symbol: 'SPY', type: 'stock' }, { symbol: 'BTC', type: 'crypto' }]
    const transactions = [
      { id: 'a', date: '2026-11-02T10:00', type: 'deposit', amount: 100 },
      { id: 'b', date: '2026-11-03', type: 'buy', symbol: 'SPY', quantity: 2, price: 20, fee: 1 },
      { id: 'c', date: '2026-11-04', type: 'buy', symbol: 'SPY', quantity: 1, price: 20, funding: 'cash' },
      // No account is tied to the crypto, and the transfer is already in the moves.
      { id: 'd', date: '2026-11-05', type: 'buy', symbol: 'BTC', quantity: 1, price: 30 },
      { id: 'transfer-t9', date: '2026-11-06', type: 'deposit', amount: 500 },
    ]
    const direct = directContributions(transactions, assets, accounts)
    expect(direct).toEqual([
      { date: '2026-11-02', accountId: 'stocks', amount: 100, currency: 'USD' },
      { date: '2026-11-03', accountId: 'stocks', amount: 41, currency: 'USD' },
    ])
    expect(savedIn('stocks', direct, '2026-11', dollars)).toBe(141000)
  })
})

describe('a part for saving in the month', () => {
  const summary = (spent, saved = 0) => budgetSummary({ income: 1000, groups: [trip, rest, fun] }, categories, new Map([['fun', spent]]), new Map([['g1', saved]]))

  it('is met when it is full, and is not spent', () => {
    const { groups, spent, saved, free } = summary(400, 150)
    expect(groups[0]).toMatchObject({ budgeted: 100, spent: 150, remaining: -50, over: false, near: false, met: true })
    expect([spent, saved, free]).toEqual([400, 150, 300])
    expect(summary(400, 99).groups[0].met).toBe(false)
  })

  it('takes what was neither spent nor saved, never below 0', () => {
    expect(summary(400, 150).groups[1]).toMatchObject({ spent: 450, met: true })
    expect(summary(1200).groups[1]).toMatchObject({ spent: 0, met: false })
  })

  it('counts in how many months it was met, against the parts each month had', () => {
    const at = (month, groups, spent, saved) => ({ month, income: 1000, received: 1000, groups, spending: new Map([['fun', spent]]), saved: new Map([['g1', saved]]) })
    const { groups } = budgetHistory(categories, [at('2026-09', [fun], 600, 0), at('2026-10', [trip, rest, fun], 100, 100), at('2026-11', [trip, rest, fun], 950, 20), at('2026-12', [trip, rest], 0, 30)], '2026-12')
    expect(groups.map(({ name }) => name)).toEqual(['Vacaciones', 'Lo que sobra', 'Ocio'])
    expect(groups[0]).toMatchObject({ saving: true, compared: 2, count: 1, average: 60 })
    expect(groups[0].points[0]).toBeNull()
    expect(groups[1].points.map((point) => point?.spent)).toEqual([undefined, 800, 30, null])
    expect(groups[2]).toMatchObject({ saving: false, compared: 3, count: 2, average: 550 })
    expect(groups[2].points[3]).toBeNull()
  })
})

describe('savingProgress', () => {
  const state = { saved: 500, filled: 100000, rate: 1000, budgeted: 200000, month: '2026-12' }

  it('says how much per month it takes to get there in time, this month included', () => {
    // US$1,500 left and US$100 of this month: 1,600 in the 8 months before August.
    expect(savingProgress({ goal: 2000, by: '2027-08' }, state)).toEqual({
      goal: 2000, by: '2027-08', saved: 500, left: 1500, share: 25, reached: false, late: false, needed: 200000, arrives: '2027-08',
    })
    expect(savingProgress({ goal: 2000, by: '2027-04' }, state)).toMatchObject({ needed: 400000, arrives: '2027-08' })
  })

  it('knows when it got there, and when it is late', () => {
    expect(savingProgress({ goal: 500, by: '2026-12' }, state)).toMatchObject({ reached: true, late: false, left: 0, share: 100, needed: null, arrives: null })
    expect(savingProgress({ goal: 2000, by: '2026-12' }, state)).toMatchObject({ late: true, needed: null })
  })

  it('gives no pesos without a rate, and nothing without a goal or a balance', () => {
    expect(savingProgress({ goal: 2000, by: '2027-08' }, { ...state, rate: null })).toMatchObject({ left: 1500, needed: null, arrives: null })
    expect(savingProgress({}, state)).toBeNull()
    expect(savingProgress({ goal: 10 }, { ...state, saved: null })).toBeNull()
    expect(savingProgress({ goal: 2000 }, { ...state, budgeted: 0 })).toMatchObject({ by: null, needed: null, arrives: null })
  })
})
