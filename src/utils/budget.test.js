import { describe, expect, it } from 'vitest'
import { assignToGroups, availableIncome, budgetHistory, budgetIncome, budgetSummary, groupAmount, groupsByCategory, leftFor, monthExpenses, monthIncome, monthInstallments, monthProjection, monthSpending, reservedMoves, takesTooMuch, withoutReserved } from './budget.js'
import { mergeInBudget, removeFromBudget } from './budgetMonths.js'

const TODAY = '2026-11-12'
// Closes on the 25th and is paid on the 5th of the next month.
const visa = { id: 'c1', name: 'Visa', limit: 1000000, color: '#60a5fa', closingDay: 25, dueDay: 5 }
// Without days: each installment is due in the month of the purchase and the next ones.
const plain = { id: 'c2', name: 'Master', limit: 1000000, color: '#f87171' }

const categories = [
  { id: 'services', name: 'Servicios', kind: 'expense' },
  { id: 'power', name: 'Luz', kind: 'expense', parentId: 'services' },
  { id: 'gas', name: 'Gas', kind: 'expense', parentId: 'services' },
  { id: 'fun', name: 'Salidas', kind: 'expense' },
  { id: 'food', name: 'Supermercado', kind: 'expense' },
]

describe('groupAmount', () => {
  it('is the fixed amount, or the share of the income', () => {
    expect(groupAmount({ amount: 250000 }, 1000000)).toBe(250000)
    expect(groupAmount({ percent: 30 }, 1000000)).toBe(300000)
    expect(groupAmount({ percent: 33.3 }, 1000.55)).toBe(333.18)
    expect(groupAmount({ percent: 30 }, 0)).toBe(0)
  })
})

describe('what is left to split', () => {
  const part = (id, fields) => ({ id, name: id, color: '#60a5fa', categoryIds: [], ...fields })
  const budget = { income: 10000000, groups: [part('fun', { percent: 10 })] }

  it('is the income the other parts do not take, in % and in pesos', () => {
    expect(leftFor(budget)).toEqual({ percent: 90, amount: 9000000 })
    expect(leftFor(budget, 'fun')).toEqual({ percent: 100, amount: 10000000 })
    expect(leftFor({ ...budget, groups: [...budget.groups, part('fixed', { amount: 2500000 })] })).toEqual({ percent: 65, amount: 6500000 })
    // Shares that don't add up exactly in floating point.
    expect(leftFor({ income: 1000, groups: [part('a', { percent: 33.3 }), part('b', { percent: 56.7 })] }).percent).toBe(10)
    expect(leftFor({ ...budget, groups: [part('a', { percent: 90 }), part('b', { percent: 99 })] })).toEqual({ percent: 0, amount: 0 })
    expect(leftFor({ income: 0, groups: [part('a', { percent: 40 }), part('b', { amount: 500 })] })).toEqual({ percent: 60, amount: null })
  })

  it('stops a part that takes more than that', () => {
    expect(takesTooMuch(budget, { percent: 90 })).toBe(false)
    expect(takesTooMuch(budget, { percent: 95 })).toBe(true)
    expect(takesTooMuch(budget, { amount: 9000000 })).toBe(false)
    expect(takesTooMuch(budget, { amount: 9500000 })).toBe(true)
    expect(takesTooMuch(budget, { id: 'fun', percent: 100 })).toBe(false)
    expect(takesTooMuch({ ...budget, income: 0 }, { amount: 9500000 })).toBe(false)
    expect(takesTooMuch({ ...budget, income: 0 }, { percent: 95 })).toBe(true)
  })

  it('lets a budget that is already over be lowered, not raised', () => {
    const over = { income: 1000, groups: [part('a', { percent: 90 }), part('b', { percent: 99 })] }
    expect(takesTooMuch(over, { id: 'b', percent: 99 })).toBe(false)
    expect(takesTooMuch(over, { id: 'b', percent: 50 })).toBe(false)
    expect(takesTooMuch(over, { id: 'b', percent: 99.5 })).toBe(true)
    expect(takesTooMuch(over, { id: 'b', amount: 991 })).toBe(true)
    expect(takesTooMuch(over, { id: 'b', amount: 500 })).toBe(false)
  })
})

describe('monthSpending', () => {
  const expense = (fields) => ({ id: 'e', cardId: 'c2', date: '2026-11-03', description: 'x', amount: 300, installments: 1, ...fields })

  it('counts each installment in the month it is due, by category', () => {
    const expenses = [
      expense({ id: 'e1', amount: 300, installments: 3, categoryId: 'fun' }),
      expense({ id: 'e2', amount: 50.5, categoryId: 'fun' }),
      expense({ id: 'e3', amount: 80 }),
    ]
    expect([...monthSpending(expenses, [plain], '2026-11', TODAY)]).toEqual([['fun', 150.5], ['', 80]])
    expect([...monthSpending(expenses, [plain], '2026-12', TODAY)]).toEqual([['fun', 100]])
    expect(monthSpending(expenses, [plain], '2026-10', TODAY).size).toBe(0)
  })

  it('follows the due day of the card, not the day of the purchase', () => {
    // Bought on Nov 3, on the statement that closes on Nov 25 and is paid on Dec 5.
    const expenses = [expense({ cardId: 'c1', categoryId: 'food' })]
    expect(monthSpending(expenses, [visa], '2026-11', TODAY).size).toBe(0)
    expect(monthSpending(expenses, [visa], '2026-12', TODAY).get('food')).toBe(300)
  })

  it('counts dollars at the rate of the card, and as nothing without one', () => {
    const expenses = [expense({ amount: 10, currency: 'USD', categoryId: 'fun' })]
    expect(monthSpending(expenses, [plain], '2026-11', TODAY, { card: 1500 }).get('fun')).toBe(15000)
    expect(monthSpending(expenses, [plain], '2026-11', TODAY, {}).get('fun')).toBe(0)
  })
})

describe('the movements of the expense manager', () => {
  const move = (fields) => ({ id: 'm', date: '2026-11-03', type: 'expense', amount: 100, description: 'x', categoryId: 'fun', ...fields })
  const dollars = { card: 1900, official: 1500, history: { official: new Map([['2026-10-30', 1400]]), card: new Map() } }

  it('adds the expenses of the month to what the cards took', () => {
    const movements = [
      move({ amount: 0.1 }),
      move({ amount: 0.2, date: '2026-11-30' }),
      move({ amount: 70, categoryId: 'food' }),
      move({ amount: 40, categoryId: undefined }),
      move({ amount: 999, date: '2026-10-31' }),
      move({ amount: 5000, type: 'income', categoryId: 'salary' }),
    ]
    const cards = new Map([['fun', 1000], ['power', 50]])
    expect([...monthExpenses(cards, movements, '2026-11', dollars)]).toEqual([['fun', 1000.3], ['power', 50], ['food', 70], ['', 40]])
    expect([...cards]).toEqual([['fun', 1000], ['power', 50]])
  })

  it('counts dollars at the official one of their day, then at the one of today, then as nothing', () => {
    // A Sunday: the rate is Friday's.
    const sunday = move({ date: '2026-11-01', amount: 10, currency: 'USD' })
    expect(monthExpenses(new Map(), [sunday], '2026-11', dollars).get('fun')).toBe(14000)
    expect(monthExpenses(new Map(), [sunday], '2026-11', { ...dollars, history: null }).get('fun')).toBe(15000)
    expect(monthExpenses(new Map(), [sunday], '2026-11', {}).get('fun')).toBe(0)
    expect(monthIncome([{ ...sunday, type: 'income' }, move({ type: 'income', amount: 500 })], '2026-11', dollars)).toBe(14500)
  })

  it('splits what came in: a month that is over counts its own, and the one going on the last whole one until it goes over it', () => {
    const income = (date, amount) => move({ type: 'income', date, amount })
    const movements = [income('2026-09-20', 900), income('2026-10-20', 700), income('2026-11-02', 50)]
    const of = (month, list = movements) => budgetIncome(list, month, TODAY, dollars, 333)

    expect(of('2026-10')).toEqual({ income: 700, received: 700, month: '2026-10' })
    expect(of('2026-08')).toEqual({ income: 0, received: 0, month: '2026-08' })
    expect(of('2026-11')).toEqual({ income: 700, received: 50, month: '2026-10' })
    expect(of('2026-12')).toEqual({ income: 700, received: 0, month: '2026-10' })
    expect(of('2026-11', [...movements, income('2026-11-10', 800)])).toEqual({ income: 850, received: 850, month: '2026-11' })
    // Nothing the month before: what came in, however little.
    expect(of('2026-11', [income('2026-11-02', 50)])).toEqual({ income: 50, received: 50, month: '2026-11' })
  })

  it('goes by the income typed by hand only without any in the manager', () => {
    expect(budgetIncome([move({})], '2026-11', TODAY, dollars, 333)).toEqual({ income: 333, received: 0, month: null })
  })
})

describe('the money of the reserved accounts', () => {
  const accounts = [
    { id: 'bank', currency: 'ARS' },
    { id: 'usd', currency: 'USD' },
    { id: 'fund', currency: 'USD', reserved: true },
    { id: 'stocks', currency: 'ARS', reserved: true },
  ]
  const move = (date, fromId, toId, amount, received) => ({ id: date, date, fromId, toId, amount, ...(received && { received }) })
  const dollars = { official: 1000 }

  it('leaves out what goes through them', () => {
    const list = [{ id: 'a', accountId: 'bank' }, { id: 'b', accountId: 'fund' }, { id: 'c' }]
    expect(withoutReserved(list, accounts).map(({ id }) => id)).toEqual(['a', 'c'])
  })

  it('counts a transfer by what the other account gave or got', () => {
    const transfers = [
      move('2026-10-01', 'usd', 'stocks', 100, 120000),
      move('2026-10-02', 'fund', 'bank', 50, 60000),
      move('2026-10-03', 'bank', 'usd', 1000, 1),
      move('2026-10-04', 'fund', 'stocks', 1, 1000),
    ]
    expect(reservedMoves(transfers, accounts)).toEqual([
      { date: '2026-10-01', accountId: 'stocks', amount: 100, currency: 'USD' },
      { date: '2026-10-02', accountId: 'fund', amount: -60000, currency: 'ARS' },
    ])
  })

  it('takes what was set aside out of the income, less what came back', () => {
    const source = { income: 500000, received: 500000, month: '2026-10' }
    const of = (transfers, from = source, month = '2026-10') => availableIncome(from, reservedMoves(transfers, accounts), month, dollars)
    const saved = move('2026-10-01', 'usd', 'fund', 100)

    expect(of([saved, move('2026-10-20', 'fund', 'bank', 30, 30000), move('2026-09-20', 'bank', 'stocks', 9)])).toMatchObject({
      income: 430000, entered: 500000, reserved: 70000, reservedMonth: '2026-10',
    })
    // Taking money out doesn't make the income bigger, and it never goes below 0.
    expect(of([move('2026-10-20', 'fund', 'usd', 30)])).toMatchObject({ income: 500000, reserved: 0 })
    expect(of([move('2026-10-20', 'usd', 'fund', 900)])).toMatchObject({ income: 0, reserved: 900000 })

    // The last whole month stands for the one going on, unless more was already set aside.
    expect(of([saved, move('2026-11-02', 'usd', 'fund', 40)], source, '2026-11')).toMatchObject({ income: 400000, reservedMonth: '2026-10' })
    expect(of([saved, move('2026-11-02', 'usd', 'fund', 150)], source, '2026-11')).toMatchObject({ income: 350000, reservedMonth: '2026-11' })
    // The one typed by hand is what there is to split.
    expect(of([saved], { income: 500000, received: 0, month: null })).toMatchObject({ income: 500000, reserved: 0 })
  })
})

describe('monthProjection', () => {
  const move = (date, amount, categoryId = 'food', fields = {}) => ({ id: `${date}-${amount}`, date, type: 'expense', amount, description: 'x', categoryId, ...fields })
  const project = (movements, fields = {}) => {
    const today = fields.today ?? TODAY
    const spending = fields.spending ?? monthExpenses(new Map(), movements, today.slice(0, 7), {})
    const result = monthProjection(spending, { movements, rules: [], charges: new Map(), today, dollars: {}, ...fields })
    return result && { ...result, spending: Object.fromEntries(result.spending) }
  }

  it('adds what each category usually takes in the days left, not the pace of the month', () => {
    const movements = [
      move('2026-08-05', 100), move('2026-08-20', 300),
      move('2026-09-05', 100), move('2026-09-20', 600),
      move('2026-10-05', 100), move('2026-10-13', 300, 'fun'),
      // Too old to count.
      move('2026-07-20', 9000),
      move('2026-11-12', 200),
    ]
    expect(project(movements)).toEqual({ spending: { food: 400, fun: 100 }, added: [{ categoryId: 'food', source: 'usual', amount: 200 }, { categoryId: 'fun', source: 'usual', amount: 100 }], from: '2026-11-12', months: 3 })
    // Income is not spending.
    expect(project([...movements, move('2026-10-25', 5000, 'salary', { type: 'income' })]).spending).toEqual({ food: 400, fun: 100 })
  })

  it('does not add again what was paid earlier than usual', () => {
    const rent = ['2026-08-20', '2026-09-20', '2026-10-20'].map((date) => move(date, 900, 'services'))
    expect(project([...rent, move('2026-11-12', 1000, 'services')]).spending).toEqual({ services: 1000 })
    expect(project([...rent, move('2026-11-12', 600, 'services')]).spending).toEqual({ services: 900 })
  })

  it('counts the days left from the last movement typed', () => {
    const movements = [move('2026-10-08', 50), move('2026-10-01', 10), move('2026-11-05', 20)]
    expect(project(movements)).toEqual({ spending: { food: 60 }, added: [{ categoryId: 'food', source: 'usual', amount: 40 }], from: '2026-11-05', months: 1 })
    expect(project(movements.slice(0, 2))).toEqual({ spending: { food: 60 }, added: [{ categoryId: 'food', source: 'usual', amount: 60 }], from: null, months: 1 })
  })

  it('adds what repeats and is still to come, once', () => {
    const rule = { id: 'r1', type: 'expense', description: 'Gimnasio', amount: 80, categoryId: 'fun', day: 20, last: '2026-10' }
    const done = { ...rule, id: 'r2', day: 3, last: '2026-11' }
    const movements = [move('2026-10-05', 10), move('2026-10-20', 80, 'fun', { recurringId: 'r1' }), move('2026-11-12', 10)]
    const result = project(movements, { rules: [rule, done, { ...rule, id: 'r3', type: 'income' }], charges: new Map([['services', 30]]) })
    expect(result.spending).toEqual({ food: 10, fun: 80, services: 30 })
    expect(result.added).toEqual([{ categoryId: 'services', source: 'card', amount: 30 }, { categoryId: 'fun', source: 'repeating', amount: 80 }])
  })

  it('leaves nothing for after the last day, even of a short month', () => {
    const movements = [move('2027-01-05', 10), move('2027-01-30', 500), move('2027-02-28', 10)]
    expect(project(movements, { today: '2027-02-28' }).spending).toEqual({ food: 10 })
  })

  it('is null without a past to go by', () => {
    expect(project([move('2026-11-02', 100)])).toBeNull()
    // Started on the 25th: on the 12th of the next month that says nothing.
    expect(project([move('2026-10-25', 100), move('2026-11-12', 100)])).toBeNull()
  })
})

describe('budgetSummary', () => {
  const budget = {
    income: 1000000,
    groups: [
      { id: 'g1', name: 'Fijos', color: '#60a5fa', amount: 400000, categoryIds: ['services', 'food'] },
      { id: 'g2', name: 'Ocio', color: '#f87171', percent: 20, categoryIds: ['fun', 'gas'] },
    ],
  }

  it('fills each part with its categories, and a subcategory goes with its category unless listed apart', () => {
    const spending = new Map([['services', 1000], ['power', 500], ['gas', 300], ['fun', 250000], ['food', 20000.5]])
    const summary = budgetSummary(budget, categories, spending)

    expect(summary).toMatchObject({ income: 1000000, budgeted: 600000, free: 400000, spent: 271800.5 })
    const [fixed, fun] = summary.groups
    expect(fixed).toMatchObject({ budgeted: 400000, spent: 21500.5, remaining: 378499.5 })
    expect(fixed.items.map(({ category, spent }) => [category.id, spent])).toEqual([
      ['food', 20000.5],
      ['services', 1000],
      ['power', 500],
    ])
    // Over its 20% of the income.
    expect(fun).toMatchObject({ budgeted: 200000, spent: 250300, remaining: -50300 })
    expect(fun.items.map(({ category }) => category.id)).toEqual(['fun', 'gas'])
    expect(summary.unassigned).toEqual({ spent: 0, items: [] })
  })

  it('shows the listed categories with nothing spent, but not the subcategories that only tag along', () => {
    const [fixed] = budgetSummary(budget, categories, new Map()).groups
    expect(fixed.items.map(({ category, spent }) => [category.id, spent])).toEqual([['services', 0], ['food', 0]])
  })

  it('leaves apart what no part takes: other categories, deleted ones and expenses without one', () => {
    const lone = { ...budget, groups: [budget.groups[1]] }
    const spending = new Map([['food', 700], ['power', 50], ['', 200], ['deleted', 100.25], ['fun', 10]])
    const summary = budgetSummary(lone, categories, spending)

    expect(summary.unassigned.spent).toBe(1050.25)
    expect(summary.unassigned.items.map(({ category, spent }) => [category?.id ?? null, spent])).toEqual([
      ['food', 700],
      [null, 300.25],
      ['power', 50],
    ])
    expect(summary.spent).toBe(1060.25)
  })

  it('says when a part is near what it is worth, from 90%, and when it goes over', () => {
    const fun = (spent) => budgetSummary(budget, categories, new Map([['fun', spent]])).groups[1]
    expect(fun(179999)).toMatchObject({ near: false, over: false })
    expect(fun(180000)).toMatchObject({ near: true, over: false, remaining: 20000 })
    expect(fun(200000)).toMatchObject({ near: true, over: false, remaining: 0 })
    expect(fun(200001)).toMatchObject({ near: false, over: true, remaining: -1 })
    // Without an income there is nothing to be near to.
    expect(budgetSummary({ ...budget, income: 0 }, categories, new Map()).groups[1]).toMatchObject({ near: false, over: false })
  })

  it('weighs a category with a limit, with the subcategories that go with it', () => {
    const limits = [{ categoryId: 'services', amount: 1000 }]
    const limited = { ...budget, groups: [{ ...budget.groups[0], limits }, budget.groups[1]] }
    const spending = new Map([['services', 600], ['power', 350], ['gas', 5000], ['food', 10]])
    const { items } = budgetSummary(limited, categories, spending).groups[0]
    // The gas is in the other part: it is not in this limit.
    expect(items.map(({ category, spent, limit }) => [category.id, spent, limit])).toEqual([
      ['services', 600, { amount: 1000, spent: 950, remaining: 50, near: true, over: false }],
      ['power', 350, null],
      ['food', 10, null],
    ])
  })

  it('says which part has each category', () => {
    const taken = groupsByCategory(budget)
    expect(taken.get('gas').name).toBe('Ocio')
    expect(taken.has('power')).toBe(false)
  })
})

describe('budgetHistory', () => {
  const budget = {
    income: 0,
    groups: [
      { id: 'g1', name: 'Ocio', color: '#f87171', percent: 10, categoryIds: ['fun'] },
      { id: 'g2', name: 'Fijos', color: '#60a5fa', amount: 500, categoryIds: ['services'] },
    ],
  }
  const at = (month, income, spent = {}) => ({ month, income, received: income, groups: budget.groups, spending: new Map(Object.entries(spent)) })

  it('compares each month with what the part was worth in it, and leaves the open one out of the count', () => {
    const { months, groups } = budgetHistory(
      categories,
      [at('2026-09', 1000, { fun: 150, power: 500 }), at('2026-10', 2000, { fun: 50 }), at('2026-11', 1000, { fun: 900 })],
      '2026-11',
    )
    expect(months.map(({ month, open }) => [month, open])).toEqual([['2026-09', false], ['2026-10', false], ['2026-11', true]])
    expect(groups[0]).toMatchObject({ name: 'Ocio', compared: 2, count: 1, average: 100, total: { spent: 200, budgeted: 300 } })
    expect(groups[0].points.map(({ spent, budgeted, over }) => [spent, budgeted, over])).toEqual([
      [150, 100, true],
      [50, 200, false],
      [900, 100, true],
    ])
    // Taking exactly what it is worth is not going over.
    expect(groups[1]).toMatchObject({ compared: 2, count: 0, average: 250 })
  })

  it('starts on the first month with something loaded', () => {
    const history = budgetHistory(categories, [at('2026-08', 0), at('2026-09', 0, { fun: 30 }), at('2026-10', 0)], '2026-11')
    expect(history.months.map(({ month }) => month)).toEqual(['2026-09', '2026-10'])
    expect(history.groups[0].average).toBe(15)
  })

  it('does not say a share went over in a month without an income', () => {
    const { groups } = budgetHistory(categories, [at('2026-10', 0, { fun: 30, gas: 600 })], '2026-11')
    expect(groups[0]).toMatchObject({ compared: 0, count: 0, total: null, points: [{ budgeted: null, over: null, spent: 30 }] })
    expect(groups[1]).toMatchObject({ compared: 1, count: 1 })
  })

  it('is null without a month that is over, or without parts', () => {
    expect(budgetHistory(categories, [at('2026-10', 0), at('2026-11', 1000, { fun: 1 })], '2026-11')).toBeNull()
    expect(budgetHistory(categories, [{ ...at('2026-10', 1000), groups: [] }], '2026-11')).toBeNull()
  })
})

describe('mergeInBudget', () => {
  const budget = {
    income: 1000,
    groups: [
      { id: 'g1', name: 'Fijos', color: '#60a5fa', percent: 50, categoryIds: ['services', 'gas'] },
      { id: 'g2', name: 'Ocio', color: '#f87171', amount: 200, categoryIds: ['fun'] },
    ],
  }

  it('gives the place of the merged category to the one that stays, if it had none', () => {
    expect(mergeInBudget(budget, 'gas', 'food').groups.map((group) => group.categoryIds)).toEqual([['services', 'food'], ['fun']])
  })

  it('leaves the one that stays where it was, and takes the merged one out', () => {
    expect(mergeInBudget(budget, 'gas', 'fun').groups.map((group) => group.categoryIds)).toEqual([['services'], ['fun']])
    expect(mergeInBudget(budget, 'gas', 'services').groups.map((group) => group.categoryIds)).toEqual([['services'], ['fun']])
    expect(mergeInBudget(budget, 'food', 'fun')).toEqual(budget)
  })

  it('hands the limit over with the place, and drops it when the other one had a place', () => {
    const limited = { ...budget, groups: [{ ...budget.groups[0], limits: [{ categoryId: 'gas', amount: 50 }] }, budget.groups[1]] }
    expect(mergeInBudget(limited, 'gas', 'food').groups[0].limits).toEqual([{ categoryId: 'food', amount: 50 }])
    expect(mergeInBudget(limited, 'gas', 'fun').groups[0]).not.toHaveProperty('limits')
  })
})

describe('assignToGroups', () => {
  it('puts a category in a part, taking it out of the one that had it', () => {
    const fixed = { id: 'g1', name: 'Fijos', color: '#60a5fa', percent: 50, categoryIds: ['services'] }
    const fun = { id: 'g2', name: 'Ocio', color: '#f87171', amount: 200, categoryIds: ['fun'] }
    const lists = (groups) => groups.map((group) => group.categoryIds)
    const groups = [fixed, fun]
    expect(assignToGroups(groups, 'food', 'g2')).toEqual([fixed, { ...fun, categoryIds: ['fun', 'food'] }])
    expect(lists(assignToGroups(groups, 'services', 'g2'))).toEqual([[], ['fun', 'services']])
    expect(lists(assignToGroups(groups, 'fun', 'g2'))).toEqual([['services'], ['fun']])
  })
})

describe('removeFromBudget', () => {
  it('takes the deleted categories out of their parts, and changes nothing else', () => {
    const fixed = { id: 'g1', name: 'Fijos', color: '#60a5fa', percent: 50, categoryIds: ['services', 'gas'] }
    const fun = { id: 'g2', name: 'Ocio', color: '#f87171', amount: 200, categoryIds: ['fun'] }
    const budget = { income: 1000, groups: [fixed, fun] }
    expect(removeFromBudget(budget, ['gas', 'fun'])).toEqual({
      income: 1000,
      groups: [{ ...fixed, categoryIds: ['services'] }, { ...fun, categoryIds: [] }],
    })
    expect(removeFromBudget(budget, ['food'])).toEqual(budget)
  })

  it('takes their limits out too', () => {
    const limits = [{ categoryId: 'services', amount: 100 }, { categoryId: 'gas', amount: 50 }]
    const fixed = { id: 'g1', name: 'Fijos', color: '#60a5fa', percent: 50, categoryIds: ['services', 'gas'], limits }
    const [group] = removeFromBudget({ income: 1000, groups: [fixed] }, ['gas']).groups
    expect(group.limits).toEqual([limits[0]])
    expect(removeFromBudget({ income: 1000, groups: [group] }, ['services']).groups[0]).not.toHaveProperty('limits')
  })
})

describe('monthInstallments', () => {
  it('gives each installment due in the month with its expense, its card and its number', () => {
    const card = { id: 'c1', name: 'Plain', limit: 1000 }
    const fridge = { id: 'e1', cardId: 'c1', date: '2026-10-10', description: 'Heladera', amount: 300, installments: 3, categoryId: 'home' }
    const bread = { id: 'e2', cardId: 'c1', date: '2026-11-02', description: 'Pan', amount: 40, installments: 1 }
    expect(monthInstallments([fridge, bread], [card], '2026-11', '2026-11-20')).toEqual([
      { expense: fridge, card, number: 2, amount: 100 },
      { expense: bread, card, number: 1, amount: 40 },
    ])
  })
})
