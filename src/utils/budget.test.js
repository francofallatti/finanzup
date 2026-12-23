import { describe, expect, it } from 'vitest'
import { budgetIncome, budgetSummary, groupAmount, groupsByCategory, mergeInBudget, monthExpenses, monthIncome, monthInstallments, monthSpending, removeFromBudget } from './budget.js'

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

  it('says which part has each category', () => {
    const taken = groupsByCategory(budget)
    expect(taken.get('gas').name).toBe('Ocio')
    expect(taken.has('power')).toBe(false)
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
