import { describe, expect, it } from 'vitest'
import { assignCategory, budgetHas, changeMonth, changedIn, dropGroup, groupsOf, mergeInBudget, putGroup, removeFromBudget } from './budgetMonths.js'
import { isValidBudget } from './validation.js'

const fun = { id: 'g1', name: 'Ocio', color: '#f87171', percent: 10, categoryIds: ['fun'] }
const fixed = { id: 'g2', name: 'Fijos', color: '#60a5fa', amount: 500, categoryIds: ['home'] }
const worth = (percent) => ({ ...fun, percent })
const budget = { income: 0, groups: [fun, fixed] }
const shares = (saved, months) => months.map((month) => groupsOf(saved, month)[0]?.percent)

describe('the parts of each month', () => {
  it('changes a month and the ones after it, and leaves the ones before as they were', () => {
    const saved = changeMonth(budget, '2026-12', putGroup(worth(20)))
    expect(saved).toEqual({ income: 0, groups: [worth(20), fixed], past: [{ until: '2026-11', groups: [fun, fixed] }] })
    expect(shares(saved, ['2026-01', '2026-11', '2026-12', '2027-05'])).toEqual([10, 10, 20, 20])
    expect([changedIn(saved, '2026-11'), changedIn(saved, '2026-12'), changedIn(saved, '2027-01')]).toEqual([false, true, false])
    // Again in the same month: it is the same change.
    expect(changeMonth(saved, '2026-12', putGroup(worth(30))).past).toHaveLength(1)
    expect(isValidBudget(saved)).toBe(true)
  })

  it('changes one month alone', () => {
    const saved = changeMonth(budget, '2026-12', putGroup(worth(20)), { only: true })
    expect(shares(saved, ['2026-11', '2026-12', '2027-01'])).toEqual([10, 20, 10])
    // Back as it was: nothing is left of it.
    expect(changeMonth(saved, '2026-12', () => budget.groups, { only: true })).toEqual(budget)
  })

  it('keeps what else is different in a later month', () => {
    const february = changeMonth(budget, '2027-02', putGroup({ ...fixed, amount: 900 }), { only: true })
    const saved = changeMonth(february, '2026-12', putGroup(worth(20)))
    expect(shares(saved, ['2026-11', '2026-12', '2027-02', '2027-03'])).toEqual([10, 20, 20, 20])
    expect(groupsOf(saved, '2027-02')[1].amount).toBe(900)
    expect(groupsOf(saved, '2027-03')[1].amount).toBe(500)
  })

  it('measures the months from before there was a budget against the first one', () => {
    const one = changeMonth({ income: 0, groups: [] }, '2026-12', putGroup(fun, { isNew: true }))
    const two = changeMonth(one, '2026-12', putGroup(fixed, { isNew: true }))
    expect(groupsOf(two, '2026-08')).toEqual([fun, fixed])
    expect(changedIn(two, '2026-12')).toBe(false)
    expect(groupsOf({ income: 0, groups: [] }, '2026-08')).toEqual([])
    // Taking every part out later is not the same as not having any yet.
    const none = changeMonth(budget, '2026-12', () => [])
    expect(groupsOf(none, '2026-12')).toEqual([])
    expect(groupsOf(none, '2026-11')).toEqual(budget.groups)
  })

  it('fits a change to the parts another month has', () => {
    const later = changeMonth(budget, '2027-01', assignCategory('food', 'g2'))
    // In December the part takes a category that another one has from January on.
    const saved = changeMonth(later, '2026-12', putGroup({ ...fun, categoryIds: ['fun', 'food'] }))
    expect(groupsOf(saved, '2027-01').map(({ categoryIds }) => categoryIds)).toEqual([['fun', 'food'], ['home']])
    expect(isValidBudget(saved)).toBe(true)
    // A part that is gone in January doesn't come back when it is edited in December.
    const gone = changeMonth(budget, '2027-01', dropGroup('g1'))
    expect(groupsOf(changeMonth(gone, '2026-12', putGroup(worth(20))), '2027-01')).toEqual([fixed])
    expect(groupsOf(changeMonth(gone, '2026-12', assignCategory('home', 'g1')), '2027-01')).toEqual([fixed])
  })

  it('takes a category that is deleted or merged out of every month', () => {
    const saved = changeMonth(budget, '2026-12', dropGroup('g1'))
    expect(budgetHas(saved, ['fun'])).toBe(true)
    expect(budgetHas(saved, ['food'])).toBe(false)
    expect(groupsOf(removeFromBudget(saved, ['fun']), '2026-11')[0].categoryIds).toEqual([])
    expect(groupsOf(mergeInBudget(saved, 'fun', 'food'), '2026-11')[0].categoryIds).toEqual(['food'])
    expect(removeFromBudget(budget, ['x'])).toEqual(budget)
  })
})
