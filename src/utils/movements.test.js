import { describe, expect, it } from 'vitest'
import {
  dailySeries,
  groupByDay,
  inCurrency,
  monthMovements,
  movementTotals,
  totalsByCategory,
  totalsByCurrency,
} from './movements.js'

const movement = (fields) => ({ id: 'm', date: '2026-11-03', type: 'expense', amount: 100, description: 'x', ...fields })

const categories = [
  { id: 'services', name: 'Servicios', kind: 'expense' },
  { id: 'power', name: 'Luz', kind: 'expense', parentId: 'services' },
  { id: 'food', name: 'Supermercado', kind: 'expense' },
  { id: 'salary', name: 'Sueldo', kind: 'income' },
]

describe('monthMovements', () => {
  it('keeps the movements dated in the month', () => {
    const inMonth = movement({ id: 'a', date: '2026-11-30' })
    const before = movement({ id: 'b', date: '2026-10-31' })
    const after = movement({ id: 'c', date: '2026-12-01' })

    expect(monthMovements([inMonth, before, after], '2026-11')).toEqual([inMonth])
  })
})

describe('movementTotals', () => {
  it('adds up what came in and what went out, without rounding errors', () => {
    const totals = movementTotals([
      movement({ amount: 0.1 }),
      movement({ amount: 0.2 }),
      movement({ type: 'income', amount: 1000 }),
    ])

    expect(totals).toEqual({ income: 1000, expense: 0.3, balance: 999.7 })
  })

  it('gives a negative balance when more went out, and zeros without movements', () => {
    expect(movementTotals([movement({ amount: 500 }), movement({ type: 'income', amount: 200 })]).balance).toBe(-300)
    expect(movementTotals([])).toEqual({ income: 0, expense: 0, balance: 0 })
  })
})

describe('totalsByCategory', () => {
  it('adds the expenses by main category, the biggest first, with their share', () => {
    const totals = totalsByCategory(
      [
        movement({ amount: 100, categoryId: 'food' }),
        movement({ amount: 200, categoryId: 'services' }),
        movement({ amount: 100, categoryId: 'power' }),
        movement({ type: 'income', amount: 5000, categoryId: 'salary' }),
      ],
      categories,
    )

    expect(totals).toEqual([
      { category: categories[0], amount: 300, share: 75 },
      { category: categories[2], amount: 100, share: 25 },
    ])
  })

  it('puts together what has no category and what has one that no longer exists', () => {
    const totals = totalsByCategory([movement({ amount: 50 }), movement({ amount: 150, categoryId: 'gone' })], categories)

    expect(totals).toEqual([{ category: null, amount: 200, share: 100 }])
  })

  it('counts the income when asked for it', () => {
    const totals = totalsByCategory(
      [movement({ amount: 100, categoryId: 'food' }), movement({ type: 'income', amount: 5000, categoryId: 'salary' })],
      categories,
      'income',
    )

    expect(totals).toEqual([{ category: categories[3], amount: 5000, share: 100 }])
  })
})

describe('dailySeries', () => {
  it('has a point for every day of the month, with what came in and went out', () => {
    const series = dailySeries(
      [
        movement({ date: '2026-02-01', amount: 100 }),
        movement({ date: '2026-02-01', amount: 50 }),
        movement({ date: '2026-02-28', type: 'income', amount: 900 }),
      ],
      '2026-02',
    )

    expect(series).toHaveLength(28)
    expect(series[0]).toEqual({ date: '2026-02-01', income: 0, expense: 150 })
    expect(series[1]).toEqual({ date: '2026-02-02', income: 0, expense: 0 })
    expect(series[27]).toEqual({ date: '2026-02-28', income: 900, expense: 0 })
  })
})

describe('totalsByCurrency', () => {
  const pesos = { id: 'a', date: '2026-11-03', type: 'expense', amount: 100.1, description: 'Super' }
  const income = { id: 'b', date: '2026-11-03', type: 'income', amount: 50, description: 'Venta', currency: 'USD' }
  const spent = { id: 'c', date: '2026-11-04', type: 'expense', amount: 20.5, description: 'Hosting', currency: 'USD' }

  it('keeps the pesos and the dollars apart', () => {
    expect(inCurrency([pesos, income, spent], 'USD')).toEqual([income, spent])
    expect(totalsByCurrency([pesos, income, spent])).toEqual({
      ARS: { income: 0, expense: 100.1, balance: -100.1 },
      USD: { income: 50, expense: 20.5, balance: 29.5 },
    })
  })

  it('gives the net of a day in each currency', () => {
    expect(groupByDay([pesos, income])[0].net).toEqual({ ARS: -100.1, USD: 50 })
  })
})

describe('groupByDay', () => {
  it('lists the newest day first and, in a day, the one loaded last first', () => {
    const first = movement({ id: 'a', date: '2026-11-03', amount: 100 })
    const second = movement({ id: 'b', date: '2026-11-05', type: 'income', amount: 1000 })
    const third = movement({ id: 'c', date: '2026-11-03', amount: 40 })

    expect(groupByDay([first, second, third])).toEqual([
      { date: '2026-11-05', movements: [second], net: { ARS: 1000, USD: 0 } },
      { date: '2026-11-03', movements: [third, first], net: { ARS: -140, USD: 0 } },
    ])
  })
})
