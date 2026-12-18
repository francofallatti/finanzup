import { describe, expect, it } from 'vitest'
import {
  dailySeries,
  groupByDay,
  inCurrency,
  monthMovements,
  filterMovements,
  hasFilters,
  NO_FILTERS,
  monthlySeries,
  movementTotals,
  totalsByCategory,
  totalsByCurrency,
  withCategoryChange,
  isLastOfRule,
  movementRule,
  nowTime,
  recurringMovements,
  withPayments,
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

describe('the time a movement was loaded at', () => {
  it('orders each day by it, the last loaded on top, and counts the ones without it at noon', () => {
    const payment = [movement({ id: 'p1', time: '14:00' }), movement({ id: 'p2', time: '14:00' })]
    const water = movement({ id: 'water', time: '14:05' })
    const early = movement({ id: 'early', time: '08:00' })
    const old = movement({ id: 'old' })
    const [day] = groupByDay(withPayments([water, early, old], payment))
    expect(day.movements.map((item) => item.id)).toEqual(['water', 'p1', 'p2', 'old', 'early'])
  })

  it('is the local hour and minute', () => {
    expect(nowTime(new Date(2026, 11, 17, 9, 5))).toBe('09:05')
  })
})

describe('withPayments', () => {
  it('lists first in a day what was loaded by hand, and the payments of statements after it', () => {
    const rent = movement({ id: 'rent', description: 'Alquiler' })
    const water = movement({ id: 'water', description: 'Agua' })
    const payment = [movement({ id: 'p1', description: 'Heladera' }), movement({ id: 'p2', description: 'Nafta' })]
    const [day] = groupByDay(withPayments([rent, water], payment))
    expect(day.movements.map((item) => item.id)).toEqual(['water', 'rent', 'p1', 'p2'])
  })
})

describe('the movements that repeat', () => {
  const rule = { id: 'r1', type: 'expense', description: 'Alquiler', amount: 400000, categoryId: 'k1', accountId: 'a1', day: 31, last: '2026-10' }

  it('loads one per month whose day has come, on the last day of a shorter month', () => {
    const { added, rules, changed } = recurringMovements([rule], [], '2027-01-15')
    expect(added).toEqual([
      { id: 'r1-2026-11', date: '2026-11-30', type: 'expense', amount: 400000, description: 'Alquiler', categoryId: 'k1', accountId: 'a1', recurringId: 'r1' },
      { id: 'r1-2026-12', date: '2026-12-31', type: 'expense', amount: 400000, description: 'Alquiler', categoryId: 'k1', accountId: 'a1', recurringId: 'r1' },
    ])
    expect(rules).toEqual([{ ...rule, last: '2026-12' }])
    expect(changed).toBe(true)
  })

  it('keeps the currency, and leaves out what the rule does not have', () => {
    const salary = { id: 'r2', type: 'income', description: 'Renta', amount: 80, currency: 'USD', day: 1, last: '2026-11' }
    expect(recurringMovements([salary], [], '2026-12-01').added).toEqual([
      { id: 'r2-2026-12', date: '2026-12-01', type: 'income', amount: 80, description: 'Renta', currency: 'USD', recurringId: 'r2' },
    ])
  })

  it('loads nothing before the day, nor twice, nor one that is already there', () => {
    expect(recurringMovements([rule], [], '2026-11-29')).toEqual({ added: [], rules: [rule], changed: false })
    const first = recurringMovements([rule], [], '2026-11-30')
    expect(first.added).toHaveLength(1)
    expect(recurringMovements(first.rules, first.added, '2026-11-30').added).toEqual([])
    // After a restore the movement is there and the rule is behind: only the rule moves.
    const again = recurringMovements([rule], first.added, '2026-11-30')
    expect(again.added).toEqual([])
    expect(again.rules[0].last).toBe('2026-11')
  })

  it('starts a rule from a movement: its day, from the month after its own', () => {
    const started = movement({ id: 'm1', date: '2026-10-05', description: 'Internet', amount: 25000, accountId: 'a1' })
    expect(movementRule('r3', started)).toEqual({ id: 'r3', type: 'expense', description: 'Internet', amount: 25000, accountId: 'a1', day: 5, last: '2026-10' })
    expect(movementRule('r3', { ...started, type: 'income', currency: 'USD', categoryId: 'k2' })).toMatchObject({ type: 'income', currency: 'USD', categoryId: 'k2' })
  })

  it('tells the last movement of a rule from the older ones', () => {
    const loaded = [
      { id: 'a', recurringId: 'r1', date: '2026-10-31' },
      { id: 'b', recurringId: 'r1', date: '2026-11-30' },
      { id: 'c', recurringId: 'r2', date: '2026-12-05' },
    ]
    expect(isLastOfRule(loaded[1], loaded)).toBe(true)
    expect(isLastOfRule(loaded[0], loaded)).toBe(false)
  })
})

describe('withCategoryChange', () => {
  it('says how much each category moved against the month before', () => {
    const now = totalsByCategory(
      [
        movement({ amount: 300, categoryId: 'food' }),
        movement({ amount: 100, categoryId: 'power' }),
        movement({ amount: 50 }),
      ],
      categories,
    )
    const before = totalsByCategory(
      [
        movement({ amount: 200, categoryId: 'food' }),
        movement({ amount: 100, categoryId: 'services' }),
        movement({ amount: 100, categoryId: 'power' }),
      ],
      categories,
    )

    expect(withCategoryChange(now, before).map(({ category, previous, change }) => [category?.id ?? null, previous, change])).toEqual([
      ['food', 200, 50],
      ['services', 200, -50],
      [null, 0, null],
    ])
  })

  it('has nothing to compare with when the month before is empty', () => {
    const now = totalsByCategory([movement({ amount: 300, categoryId: 'food' })], categories)
    expect(withCategoryChange(now, [])).toEqual([{ ...now[0], previous: 0, change: null }])
  })
})

describe('monthlySeries', () => {
  it('gives the months that end in the one asked, the oldest first, with what was saved in each', () => {
    const series = monthlySeries(
      [
        movement({ date: '2026-11-03', type: 'income', amount: 1000 }),
        movement({ date: '2026-11-20', amount: 250.5 }),
        movement({ date: '2027-01-10', amount: 400 }),
        movement({ date: '2026-10-31', amount: 999 }),
      ],
      '2027-01',
      3,
    )

    expect(series).toEqual([
      { month: '2026-11', income: 1000, expense: 250.5, balance: 749.5 },
      { month: '2026-12', income: 0, expense: 0, balance: 0 },
      { month: '2027-01', income: 0, expense: 400, balance: -400 },
    ])
  })

  it('covers six months unless told otherwise', () => {
    expect(monthlySeries([], '2026-12').map((point) => point.month)).toEqual([
      '2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12',
    ])
  })
})

describe('filterMovements', () => {
  const accounts = [{ id: 'bank' }, { id: 'cash' }]
  const list = [
    movement({ id: 'a', description: 'Verdulería del barrio', amount: 1500, categoryId: 'food', accountId: 'cash' }),
    movement({ id: 'b', description: 'Factura de luz', amount: 20000, categoryId: 'power', accountId: 'bank' }),
    movement({ id: 'c', description: 'Internet', amount: 15000, categoryId: 'services', accountId: 'bank' }),
    movement({ id: 'd', description: 'Sueldo', type: 'income', amount: 900000, categoryId: 'salary', accountId: 'bank' }),
    movement({ id: 'e', description: 'Varios', amount: 300, categoryId: 'gone', accountId: 'gone' }),
  ]
  const ids = (filters) =>
    filterMovements(list, { ...NO_FILTERS, ...filters }, { categories, accounts }).map(({ id }) => id)

  it('leaves everything while nothing is asked', () => {
    expect(hasFilters(NO_FILTERS)).toBe(false)
    expect(ids({})).toEqual(['a', 'b', 'c', 'd', 'e'])
  })

  it('searches the description without minding capitals or accents', () => {
    expect(hasFilters({ ...NO_FILTERS, text: 'x' })).toBe(true)
    expect(ids({ text: 'VERDULERIA' })).toEqual(['a'])
    expect(ids({ text: '  luz ' })).toEqual(['b'])
  })

  it('takes the subcategories with their main category, and the ones without any', () => {
    expect(ids({ categoryId: 'services' })).toEqual(['b', 'c'])
    expect(ids({ categoryId: 'power' })).toEqual(['b'])
    expect(ids({ categoryId: 'none' })).toEqual(['e'])
  })

  it('narrows by account, and by the ones without it', () => {
    expect(ids({ accountId: 'bank' })).toEqual(['b', 'c', 'd'])
    expect(ids({ accountId: 'none' })).toEqual(['e'])
  })

  it('narrows by amount, from one, up to one or between two', () => {
    expect(ids({ min: '15000' })).toEqual(['b', 'c', 'd'])
    expect(ids({ max: '1500' })).toEqual(['a', 'e'])
    expect(ids({ min: '1000', max: '20000' })).toEqual(['a', 'b', 'c'])
    expect(ids({ min: 'abc' })).toEqual(['a', 'b', 'c', 'd', 'e'])
  })

  it('adds up the filters', () => {
    expect(ids({ accountId: 'bank', categoryId: 'services', max: '15000' })).toEqual(['c'])
  })
})
