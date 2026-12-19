import { describe, expect, it } from 'vitest'
import { cardNetwork } from './cards.js'
import {
  accountPayments,
  addMonths,
  cardUsage,
  closedStatement,
  closedStatements,
  dueDate,
  estimatedStatements,
  expenseStatus,
  financedOf,
  hasDollars,
  installmentPlan,
  isLastCharge,
  isRefund,
  openMonth,
  findDuplicate,
  openStatement,
  paymentMovements,
  rateOn,
  recurringCharges,
  recurringDate,
  recurringRule,
  spendingProgress,
  spendingSeries,
  upcomingCharges,
  monthPurchases,
  statementBalance,
  statementHistory,
  statementMonth,
  statementOf,
  statementRate,
  statementRows,
  totalUsage,
  usedShare,
} from './cards.js'

const expense = (extra = {}) => ({
  id: 'e1',
  cardId: 'visa',
  date: '2026-10-15',
  description: 'Heladera',
  amount: 600,
  installments: 1,
  ...extra,
})
const CARDS = [
  { id: 'visa', name: 'Visa', limit: 1000, color: '#60a5fa' },
  { id: 'master', name: 'Master', limit: 500, color: '#f87171' },
]

describe('addMonths', () => {
  it('moves across years, forwards and backwards', () => {
    expect(addMonths('2026-10', 0)).toBe('2026-10')
    expect(addMonths('2026-10', 3)).toBe('2027-01')
    expect(addMonths('2026-01', -1)).toBe('2025-12')
    expect(addMonths('2026-12', 12)).toBe('2027-12')
  })
})

// Closes the 25th and is paid the 5th of the next month.
const CLOSING = { id: 'visa', name: 'Visa', limit: 1000, color: '#60a5fa', closingDay: 25, dueDay: 5 }

describe('statementMonth', () => {
  it('is the month of the purchase for a card without a closing day', () => {
    expect(statementMonth('2026-10-31', CARDS[0])).toBe('2026-10')
    expect(statementMonth('2026-10-31', undefined)).toBe('2026-10')
  })

  it('is the next month for a purchase made after the closing day', () => {
    expect(statementMonth('2026-10-15', CLOSING)).toBe('2026-10')
    expect(statementMonth('2026-10-25', CLOSING)).toBe('2026-10')
    expect(statementMonth('2026-10-26', CLOSING)).toBe('2026-11')
    expect(statementMonth('2026-12-30', CLOSING)).toBe('2027-01')
  })

  it('closes on the last day of a month shorter than the closing day', () => {
    expect(statementMonth('2027-02-28', { ...CLOSING, closingDay: 31 })).toBe('2027-02')
  })
})

describe('statements with their real dates', () => {
  // November really closed the 28th and is paid the 4th; December closes the 30th.
  const REAL = {
    ...CLOSING,
    statements: [
      { month: '2026-11', closing: '2026-11-28', due: '2026-12-04' },
      { month: '2026-12', closing: '2026-12-30', due: '2027-01-11' },
    ],
  }

  it('uses the saved dates of a statement and estimates the others', () => {
    expect(statementOf('2026-11', REAL)).toEqual({
      month: '2026-11',
      closing: '2026-11-28',
      due: '2026-12-04',
      estimated: false,
    })
    expect(statementOf('2026-10', REAL)).toEqual({
      month: '2026-10',
      closing: '2026-10-25',
      due: '2026-11-05',
      estimated: true,
    })
  })

  it('puts a purchase on the first statement that closes that day or later', () => {
    // The estimate (25th) would have sent these to December.
    expect(statementMonth('2026-11-26', REAL)).toBe('2026-11')
    expect(statementMonth('2026-11-28', REAL)).toBe('2026-11')
    expect(statementMonth('2026-11-29', REAL)).toBe('2026-12')
    expect(statementMonth('2026-12-30', REAL)).toBe('2026-12')
    expect(statementMonth('2026-12-31', REAL)).toBe('2027-01')
    expect(statementMonth('2026-10-26', REAL)).toBe('2026-11')
  })

  it('follows a closing that lands in the month after or before the one it is named for', () => {
    const late = { ...CLOSING, closingDay: 30, statements: [{ month: '2026-11', closing: '2026-12-01', due: '2026-12-10' }] }
    expect(statementMonth('2026-12-01', late)).toBe('2026-11')
    expect(statementMonth('2026-12-02', late)).toBe('2026-12')
    const early = { ...CLOSING, closingDay: 1, statements: [{ month: '2026-12', closing: '2026-11-30', due: '2026-12-10' }] }
    expect(statementMonth('2026-11-30', early)).toBe('2026-12')
    expect(statementMonth('2026-12-01', early)).toBe('2027-01')
  })

  it('pays each installment on the real due day of its statement', () => {
    expect(installmentPlan(expense({ date: '2026-11-27', installments: 3 }), REAL).map((item) => item.due)).toEqual([
      '2026-12-04',
      '2027-01-11',
      '2027-02-05',
    ])
  })

  it('tells which statement is open today', () => {
    expect(openStatement(REAL, '2026-11-29')).toMatchObject({ month: '2026-12', closing: '2026-12-30', estimated: false })
    expect(openStatement(REAL, '2026-12-31')).toMatchObject({ month: '2027-01', closing: '2027-01-25', estimated: true })
    expect(openStatement(CARDS[0], '2026-11-29')).toMatchObject({ month: '2026-11', closing: '2026-11-30' })
  })
})

describe('closedStatements', () => {
  const expenses = [expense({ date: '2026-09-10' }), expense({ id: 'other', cardId: 'master', date: '2026-01-01' })]

  it('lists the statements already closed since the first expense of the card, with their dates', () => {
    const card = { ...CLOSING, statements: [{ month: '2026-10', closing: '2026-10-28', due: '2026-11-06' }] }
    expect(closedStatements(card, expenses, '2026-11-25')).toEqual([
      { month: '2026-09', closing: '2026-09-25', due: '2026-10-05' },
      { month: '2026-10', closing: '2026-10-28', due: '2026-11-06' },
    ])
    // The one that closes today is still open.
    expect(closedStatements(card, expenses, '2026-11-26').at(-1).month).toBe('2026-11')
  })

  it('is empty for a card without expenses', () => {
    expect(closedStatements(CLOSING, [], '2026-11-25')).toEqual([])
  })

  it('keeps old purchases on their statement when the closing day changes', () => {
    // Bought the 20th, closing the 25th: on the September statement.
    const bought = [expense({ date: '2026-09-20', installments: 2 })]
    const before = installmentPlan(bought[0], CLOSING)
    const changed = { ...CLOSING, closingDay: 15, dueDay: 28 }
    expect(installmentPlan(bought[0], changed)).not.toEqual(before)
    const kept = { ...changed, statements: closedStatements(CLOSING, bought, '2026-11-29') }
    expect(installmentPlan(bought[0], kept)).toEqual(before)
  })
})

describe('dueDate', () => {
  it('is the end of the month for a card without a closing day', () => {
    expect(dueDate('2026-10', CARDS[0])).toBe('2026-10-31')
    expect(dueDate('2027-02', CARDS[0])).toBe('2027-02-28')
  })

  it('is the due day of the next month when it comes before the closing day', () => {
    expect(dueDate('2026-10', CLOSING)).toBe('2026-11-05')
    expect(dueDate('2026-12', CLOSING)).toBe('2027-01-05')
  })

  it('is the due day of the same month when it comes after the closing day', () => {
    expect(dueDate('2026-10', { ...CLOSING, closingDay: 5, dueDay: 20 })).toBe('2026-10-20')
  })

  it('is the last day of a month shorter than the due day', () => {
    expect(dueDate('2027-01', { ...CLOSING, dueDay: 31, closingDay: 31 })).toBe('2027-02-28')
  })
})

describe('installmentPlan', () => {
  it('is a single payment in the month of the expense by default', () => {
    expect(installmentPlan(expense())).toEqual([{ number: 1, month: '2026-10', due: '2026-10-31', amount: 600 }])
  })

  it('spreads the installments over the following months', () => {
    expect(installmentPlan(expense({ installments: 3 }))).toEqual([
      { number: 1, month: '2026-10', due: '2026-10-31', amount: 200 },
      { number: 2, month: '2026-11', due: '2026-11-30', amount: 200 },
      { number: 3, month: '2026-12', due: '2026-12-31', amount: 200 },
    ])
  })

  it('starts on the next statement for a purchase made after the closing day', () => {
    expect(installmentPlan(expense({ date: '2026-10-26', installments: 2 }), CLOSING)).toEqual([
      { number: 1, month: '2026-11', due: '2026-12-05', amount: 300 },
      { number: 2, month: '2026-12', due: '2027-01-05', amount: 300 },
    ])
  })

  it('adds up to the amount exactly: the last installment takes the remainder', () => {
    const plan = installmentPlan(expense({ amount: 100, installments: 3 }))
    expect(plan.map((installment) => installment.amount)).toEqual([33.33, 33.33, 33.34])
  })
})

describe('expenseStatus', () => {
  const inSix = expense({ installments: 6 })

  it('owes everything in the month of the expense', () => {
    expect(expenseStatus(inSix, CARDS[0], '2026-10-20')).toEqual({
      installmentAmount: 100,
      paid: 0,
      current: 1,
      remaining: 600,
      due: 100,
      dueOwed: 100,
      dueNext: 100,
      dueNextOwed: 100,
      finished: false,
      lastDue: '2027-03-31',
    })
  })

  it('counts an installment as paid once its month is over', () => {
    expect(expenseStatus(inSix, CARDS[0], '2026-12-01')).toMatchObject({ paid: 2, current: 3, remaining: 400, due: 100 })
    expect(expenseStatus(inSix, CARDS[0], '2027-03-31')).toMatchObject({
      paid: 5,
      current: 6,
      remaining: 100,
      dueNext: 0,
      finished: false,
    })
  })

  it('is finished after the last installment', () => {
    expect(expenseStatus(inSix, CARDS[0], '2027-04-01')).toMatchObject({
      paid: 6,
      current: 6,
      remaining: 0,
      due: 0,
      finished: true,
    })
  })

  describe('with a closing day', () => {
    // Bought after the closing day: paid on 05/12, 05/01 and 05/02.
    const late = expense({ date: '2026-10-26', installments: 3 })

    it('owes nothing this month for a purchase that went on the next statement', () => {
      expect(expenseStatus(late, CLOSING, '2026-11-27')).toMatchObject({
        paid: 0,
        current: 1,
        remaining: 600,
        due: 0,
        dueNext: 200,
        lastDue: '2027-02-05',
      })
    })

    it('still owes an installment on its due day, and has paid it the day after', () => {
      expect(expenseStatus(late, CLOSING, '2026-12-05')).toMatchObject({ paid: 0, remaining: 600, due: 200 })
      expect(expenseStatus(late, CLOSING, '2026-12-06')).toMatchObject({ paid: 1, current: 2, remaining: 400, due: 200 })
    })

    it('is finished once the last statement is paid', () => {
      expect(expenseStatus(late, CLOSING, '2027-02-06')).toMatchObject({ paid: 3, remaining: 0, finished: true })
    })
  })
})

describe('expenses in dollars', () => {
  const expenses = [expense(), expense({ id: 'usd', amount: 10.5, currency: 'USD', installments: 3 })]

  it('converts each installment at the rate of its statement, to the cent', () => {
    const rateOf = (month) => ({ '2026-10': 1000, '2026-11': 1500.5 })[month]
    expect(installmentPlan(expenses[1], CARDS[0], rateOf).map(({ month, amount }) => [month, amount])).toEqual([
      ['2026-10', 3500],
      ['2026-11', 5251.75],
      ['2026-12', 0],
    ])
    // One in pesos is left as it is.
    expect(installmentPlan(expenses[0], CARDS[0], rateOf)[0].amount).toBe(600)
  })

  it('counts them as 0 without a rate, and still as expenses of their card', () => {
    expect(cardUsage(CARDS, expenses, '2026-10-20')[0]).toMatchObject({ used: 600, expenseCount: 2 })
  })

  it('finds the rate of a day, or of the last day before it that has one', () => {
    const history = new Map([['2026-10-30', 1400]])
    expect(rateOn(history, '2026-10-30')).toBe(1400)
    expect(rateOn(history, '2026-11-01')).toBe(1400)
    expect(rateOn(history, '2026-11-20')).toBe(null)
    expect(rateOn(history, '2026-10-29')).toBe(null)
    expect(rateOn(null, '2026-10-30')).toBe(null)
  })

  it('takes for a statement the saved rate, then the one of the day it was paid, then the one of today', () => {
    const card = { ...CARDS[0], closingDay: 25, dueDay: 5 }
    const history = { card: new Map([['2026-11-05', 1400], ['2026-10-30', 1300]]), official: new Map([['2026-11-05', 1100]]) }
    const dollars = { card: 1500, official: 1200, history }
    // Still to be paid: today's.
    expect(statementRate(card, '2026-10', '2026-11-03', dollars)).toBe(1500)
    // Past its due day: the rate of that day.
    expect(statementRate(card, '2026-10', '2026-11-20', dollars)).toBe(1400)
    // Marked as paid before: the rate of the day it was marked.
    const early = { ...card, payments: [{ month: '2026-10', date: '2026-10-30' }] }
    expect(statementRate(early, '2026-10', '2026-11-03', dollars)).toBe(1300)
    // The one loaded from the bank's statement wins.
    const loaded = { ...card, payments: [{ month: '2026-10', date: '2026-10-30', dollar: 'other', rate: 1333.5 }] }
    expect(statementRate(loaded, '2026-10', '2026-11-20', dollars)).toBe(1333.5)
    expect(statementRate(loaded, '2026-11', '2026-11-20', dollars)).toBe(1500)
    // A card paid with dollars follows the official one.
    const official = { ...card, dollar: 'official' }
    expect(statementRate(official, '2026-10', '2026-11-03', dollars)).toBe(1200)
    expect(statementRate(official, '2026-10', '2026-11-20', dollars)).toBe(1100)
    // Without the history, or without that day in it, today's; without any, none.
    expect(statementRate(card, '2026-10', '2026-11-20', { card: 1500 })).toBe(1500)
    expect(statementRate(card, '2026-09', '2026-11-20', dollars)).toBe(1500)
    expect(statementRate(card, '2026-10', '2026-11-20', null)).toBe(null)
  })

  it('keeps a paid statement at its rate in the chart while the ones to come follow today', () => {
    const card = { ...CARDS[0], closingDay: 25, dueDay: 5, payments: [{ month: '2026-10', date: '2026-11-05', dollar: 'card', rate: 1000 }] }
    const usd = expense({ id: 'usd', amount: 30, currency: 'USD', installments: 3 })
    const series = spendingSeries([usd], 'month', '2026-11-20', [card], { card: 1500 })
    expect(series.filter((point) => point.amount > 0)).toEqual([
      { key: '2026-11', amount: 10000, upcoming: false },
      { key: '2026-12', amount: 15000, upcoming: true },
      { key: '2027-01', amount: 15000, upcoming: true },
    ])
    expect(cardUsage([card], [usd], '2026-11-20', { card: 1500 })[0]).toMatchObject({ used: 30000, due: 10000 })
  })

  it('tells whether there is any expense in dollars', () => {
    expect(hasDollars(expenses)).toBe(true)
    expect(hasDollars([expense()])).toBe(false)
  })
})

describe('usedShare', () => {
  it('is a % of the limit, kept between 0 and 100', () => {
    expect(usedShare(250, 1000)).toBe(25)
    expect(usedShare(1500, 1000)).toBe(100)
    expect(usedShare(100, 0)).toBe(0)
  })
})

describe('cardUsage and totalUsage', () => {
  const TODAY = '2026-11-15'
  const expenses = [
    expense({ id: 'a', installments: 3 }),
    expense({ id: 'b', date: '2026-08-01', amount: 300 }),
    expense({ id: 'c', cardId: 'master', date: '2026-11-02', amount: 700 }),
  ]

  it('gives each card what it has in use, what is left and what falls due in the month', () => {
    const [visa, master] = cardUsage(CARDS, expenses, TODAY)
    expect(visa).toMatchObject({ id: 'visa', used: 400, available: 600, due: 200, dueNext: 200, expenseCount: 2 })
    expect(master).toMatchObject({ id: 'master', used: 700, available: -200, due: 700, dueNext: 0, expenseCount: 1 })
  })

  it('adds every card up', () => {
    expect(totalUsage(CARDS, expenses, TODAY)).toEqual({
      limit: 1500,
      used: 1100,
      available: 400,
      due: 900,
      dueOwed: 900,
      dueNext: 200,
      dueNextOwed: 200,
      pesos: { used: 1100, due: 900, dueOwed: 900, dueNext: 200, dueNextOwed: 200 },
      usd: { used: 0, due: 0, dueOwed: 0, dueNext: 0, dueNextOwed: 0 },
      financed: { pesos: 0, usd: 0 },
    })
  })

  it('keeps pesos and dollars apart, and counts the dollars against the limit at the rate', () => {
    const mixed = [...expenses, expense({ id: 'd', date: '2026-11-10', amount: 0.3, installments: 3, currency: 'USD' })]
    const total = totalUsage(CARDS, mixed, TODAY, { card: 1000 })
    expect(total.pesos).toEqual({ used: 1100, due: 900, dueOwed: 900, dueNext: 200, dueNextOwed: 200 })
    expect(total.usd).toEqual({ used: 0.3, due: 0.1, dueOwed: 0.1, dueNext: 0.1, dueNextOwed: 0.1 })
    expect(total).toMatchObject({ used: 1400, available: 100, due: 1000, dueNext: 300 })
    const [visa] = cardUsage(CARDS, mixed, TODAY, { card: 1000 })
    expect(visa).toMatchObject({ used: 700, usd: { used: 0.3, due: 0.1, dueNext: 0.1 }, pesos: { used: 400 } })
    // Without a rate the dollars are still listed, but take nothing of the limit.
    expect(totalUsage(CARDS, mixed, TODAY)).toMatchObject({ used: 1100, usd: { used: 0.3 } })
  })

  it('leaves out the expenses of a card that is gone', () => {
    expect(totalUsage([CARDS[0]], expenses, TODAY)).toMatchObject({
      limit: 1000,
      used: 400,
      available: 600,
      due: 200,
      dueNext: 200,
    })
  })

  it('is all zeros without cards', () => {
    expect(totalUsage([], [], TODAY)).toMatchObject({ limit: 0, used: 0, available: 0, due: 0, dueNext: 0 })
  })

  it('follows the closing and due days of each card', () => {
    // Visa closes the 25th and is paid the 5th: on 15/11 the October statement is paid.
    const [visa] = cardUsage([CLOSING, CARDS[1]], expenses, TODAY)
    expect(visa).toMatchObject({ used: 400, due: 200, dueNext: 200 })
    expect(totalUsage([CLOSING, CARDS[1]], expenses, '2026-11-05')).toMatchObject({ used: 1300, due: 900 })
  })
})

describe('estimatedStatements', () => {
  const months = (card, today) => estimatedStatements(card, today).map((statement) => statement.month)

  it('lists the open statement and the closed one still to fall due, while they are estimated', () => {
    // November closed on 25/11 and is due on 05/12; December is open.
    expect(months(CLOSING, '2026-12-03')).toEqual(['2026-11', '2026-12'])
    expect(months(CLOSING, '2026-12-06')).toEqual(['2026-12'])
    expect(cardUsage([CLOSING], [], '2026-12-06')[0].toConfirm).toMatchObject([{ month: '2026-12', estimated: true }])
  })

  it('leaves out the ones with their real dates loaded', () => {
    const december = { month: '2026-12', closing: '2026-12-23', due: '2027-01-04' }
    expect(months({ ...CLOSING, statements: [december] }, '2026-12-03')).toEqual(['2026-11'])
    const november = { month: '2026-11', closing: '2026-11-26', due: '2026-12-04' }
    expect(months({ ...CLOSING, statements: [november, december] }, '2026-12-03')).toEqual([])
  })

  it('is empty for a card without a closing day', () => {
    expect(months(CARDS[0], '2026-12-03')).toEqual([])
  })
})

describe('a statement paid before it is due', () => {
  // The November statement closes on 25/11 and is due on 05/12; it is paid on 01/12.
  const PAID = { ...CLOSING, payments: [{ month: '2026-11', date: '2026-12-01' }] }
  const before = expense({ id: 'a', date: '2026-11-10', amount: 600, installments: 3 })
  const after = expense({ id: 'b', date: '2026-12-02', amount: 50 })
  const dollars = expense({ id: 'c', date: '2026-11-12', amount: 30, currency: 'USD' })

  it('stops owing its installments from the day it is paid, not before', () => {
    expect(expenseStatus(before, CLOSING, '2026-12-03')).toMatchObject({ paid: 0, remaining: 600, due: 200, dueOwed: 200 })
    expect(expenseStatus(before, PAID, '2026-11-30')).toMatchObject({ paid: 0, remaining: 600 })
    expect(expenseStatus(before, PAID, '2026-12-03')).toMatchObject({
      paid: 1,
      current: 2,
      remaining: 400,
      due: 200,
      dueOwed: 0,
    })
    // Once it falls due nothing changes: it was already paid.
    expect(expenseStatus(before, PAID, '2026-12-06')).toMatchObject({ paid: 1, remaining: 400, due: 200, dueOwed: 0 })
  })

  it('also when it is paid the month before it falls due', () => {
    const early = { ...CLOSING, payments: [{ month: '2026-11', date: '2026-11-30' }] }
    expect(expenseStatus(before, early, '2026-11-30')).toMatchObject({
      remaining: 400,
      due: 0,
      dueNext: 200,
      dueNextOwed: 0,
    })
    expect(expenseStatus(before, CLOSING, '2026-11-30')).toMatchObject({ remaining: 600, dueNext: 200, dueNextOwed: 200 })
  })

  it('keeps what was bought after the closing day on the next statement', () => {
    expect(expenseStatus(after, PAID, '2026-12-03')).toMatchObject({ paid: 0, remaining: 50, due: 0, dueNext: 50 })
    const [visa] = cardUsage([PAID], [before, after], '2026-12-03')
    expect(visa).toMatchObject({ used: 450, available: 550, due: 200, dueOwed: 0, dueNext: 250 })
  })

  it('tells the last statement that closed, what it adds up to and whether it was paid', () => {
    const expenses = [before, after, dollars]
    expect(closedStatement(CLOSING, expenses, '2026-12-03')).toEqual({
      month: '2026-11',
      closing: '2026-11-25',
      due: '2026-12-05',
      estimated: true,
      pesos: 200,
      usd: 30,
      carried: { pesos: 0, usd: 0 },
      payment: null,
      paid: null,
      unpaid: { pesos: 0, usd: 0 },
      pending: true,
      rate: null,
    })
    expect(closedStatement(CLOSING, expenses, '2026-12-03', { card: 1500 })).toMatchObject({ usd: 30, rate: 1500 })
    expect(closedStatement(PAID, expenses, '2026-12-03')).toMatchObject({ paid: '2026-12-01', pending: true })
    expect(closedStatement(PAID, expenses, '2026-12-06')).toMatchObject({ month: '2026-11', pending: false })
    // The day it closes it is still open: the one before is the last closed.
    expect(closedStatement(CLOSING, expenses, '2026-11-25')).toMatchObject({ month: '2026-10', pesos: 0, usd: 0 })
    expect(cardUsage([PAID], expenses, '2026-12-03')[0].closed).toMatchObject({ month: '2026-11', paid: '2026-12-01' })
  })

  it('splits what falls due this month into paid and still owed, per currency', () => {
    const other = expense({ id: 'd', cardId: 'master', date: '2026-12-02', amount: 70 })
    const total = totalUsage([PAID, CARDS[1]], [before, dollars, other], '2026-12-03', { card: 1000 })
    expect(total.pesos).toMatchObject({ due: 270, dueOwed: 70 })
    expect(total.usd).toMatchObject({ used: 0, due: 30, dueOwed: 0 })
    expect(total).toMatchObject({ used: 470, due: 30270, dueOwed: 70 })
  })
})

describe('a statement paid in part', () => {
  // Of the November statement ($200 and US$30), $50 and US$10 are paid on 01/12.
  const payment = { month: '2026-11', date: '2026-12-01', pesos: 50, usd: 10, dollar: 'card', rate: 1000 }
  const PART = { ...CLOSING, payments: [payment] }
  const expenses = [
    expense({ id: 'a', date: '2026-11-10', amount: 600, installments: 3 }),
    expense({ id: 'c', date: '2026-11-12', amount: 30, currency: 'USD' }),
  ]

  it('leaves the rest unpaid and carries it to the next statement', () => {
    expect(closedStatement(PART, expenses, '2026-12-03', { card: 1500 })).toMatchObject({
      pesos: 200,
      usd: 30,
      payment,
      paid: '2026-12-01',
      unpaid: { pesos: 150, usd: 20 },
      rate: 1000,
    })
    expect(statementBalance(PART, expenses, '2026-12', '2026-12-28')).toEqual({
      pesos: 350,
      usd: 20,
      carried: { pesos: 150, usd: 20 },
    })
    // Before the payment nothing is carried.
    expect(statementBalance(PART, expenses, '2026-12', '2026-11-30')).toMatchObject({ pesos: 200, usd: 0 })
  })

  it('keeps what is financed in use, falling due with the next statement', () => {
    expect(financedOf(PART, expenses, '2026-12-03')).toEqual([{ month: '2026-12', due: '2027-01-05', pesos: 150, usd: 20 }])
    const [visa] = cardUsage([PART], expenses, '2026-12-03', { card: 1500 })
    expect(visa.pesos).toMatchObject({ used: 550, due: 200, dueOwed: 0, dueNext: 350, dueNextOwed: 350 })
    expect(visa.usd).toMatchObject({ used: 20, due: 30, dueOwed: 0, dueNext: 20 })
    // The dollars left count at today's rate, not at the one of the payment.
    expect(visa).toMatchObject({ used: 30550, available: -29550, financed: { pesos: 150, usd: 20 } })
    expect(totalUsage([PART, CARDS[1]], expenses, '2026-12-03', { card: 1500 })).toMatchObject({
      used: 30550,
      financed: { pesos: 150, usd: 20 },
    })
  })

  it('stops being financed once the next statement is paid or falls due', () => {
    expect(financedOf(PART, expenses, '2027-01-10')).toEqual([])
    expect(cardUsage([PART], expenses, '2027-01-10')[0]).toMatchObject({ used: 200, financed: { pesos: 0, usd: 0 } })
    const settled = { ...CLOSING, payments: [payment, { month: '2026-12', date: '2026-12-28' }] }
    expect(financedOf(settled, expenses, '2026-12-29')).toEqual([])
    expect(cardUsage([settled], expenses, '2026-12-29')[0].pesos.used).toBe(200)
  })

  it('carries on what a second payment in part leaves, and counts a payment of nothing', () => {
    const again = { ...CLOSING, payments: [payment, { month: '2026-12', date: '2026-12-28', pesos: 100 }] }
    expect(financedOf(again, expenses, '2026-12-29')).toEqual([{ month: '2027-01', due: '2027-02-05', pesos: 250, usd: 0 }])
    const none = { ...CLOSING, payments: [{ month: '2026-11', date: '2026-12-05', pesos: 0, usd: 0 }] }
    expect(financedOf(none, expenses, '2026-12-06')).toMatchObject([{ pesos: 200, usd: 30 }])
  })

  it('lists the closed statements with their payment, the newest first', () => {
    const history = statementHistory(PART, expenses, '2026-12-28', { card: 1500 })
    expect(history.map(({ month }) => month)).toEqual(['2026-12', '2026-11'])
    expect(history[0]).toMatchObject({ pesos: 350, usd: 20, carried: { pesos: 150, usd: 20 }, payment: null, rate: 1500 })
    expect(history[1]).toMatchObject({ pesos: 200, usd: 30, unpaid: { pesos: 150, usd: 20 }, rate: 1000 })
  })
})

describe('accountPayments', () => {
  const TODAY = '2026-11-10'
  // A statement with pesos and dollars: 600 and US$10.
  const expenses = [expense(), expense({ id: 'e2', amount: 10, currency: 'USD' })]
  const payment = { month: '2026-10', date: '2026-10-31', dollar: 'other', rate: 1000, accountId: 'a1' }
  const paying = (extra) => [{ ...CARDS[0], payments: [{ ...payment, ...extra }] }, CARDS[1]]

  it('gives what each payment took out of its account, its dollars at the rate they were paid at', () => {
    expect(accountPayments(paying(), expenses, TODAY)).toEqual([
      { id: 'visa-2026-10', card: paying()[0], month: '2026-10', date: '2026-10-31', accountId: 'a1', currency: 'ARS', amount: 10600 },
    ])
  })

  it('takes its dollars out of an account in dollars, in dollars, when they were paid from one', () => {
    const { rate, dollar, ...inDollars } = payment
    const both = accountPayments(paying({ ...inDollars, dollar: undefined, rate: undefined, usdAccountId: 'u1' }), expenses, TODAY)
    expect(both.map(({ id, accountId, currency, amount }) => [id, accountId, currency, amount])).toEqual([
      ['visa-2026-10', 'a1', 'ARS', 600],
      ['visa-2026-10-usd', 'u1', 'USD', 10],
    ])
    // Paying only the dollars of a part: nothing comes out of the account in pesos.
    const onlyUsd = accountPayments(paying({ rate: undefined, usdAccountId: 'u1', pesos: 0, usd: 4 }), expenses, TODAY)
    expect(onlyUsd.map(({ accountId, amount }) => [accountId, amount])).toEqual([['u1', 4]])
  })

  it('counts only what was paid when it was a part', () => {
    expect(accountPayments(paying({ pesos: 200, usd: 4 }), expenses, TODAY)[0].amount).toBe(4200)
    expect(accountPayments(paying({ pesos: 0, usd: 0 }), expenses, TODAY)[0].amount).toBe(0)
  })

  it('leaves out the payments without an account and the ones not made yet', () => {
    expect(accountPayments(paying({ accountId: undefined }), expenses, TODAY)).toEqual([])
    expect(accountPayments(paying(), expenses, '2026-10-30')).toEqual([])
    expect(accountPayments(CARDS, expenses, TODAY)).toEqual([])
  })
})

describe('paymentMovements', () => {
  const TODAY = '2026-11-10'
  // A statement with 600 pesos in a category, and US$10.
  const expenses = [expense({ categoryId: 'c1' }), expense({ id: 'e2', amount: 10, currency: 'USD', installments: 2 })]
  const payment = { month: '2026-10', date: '2026-10-31', dollar: 'other', rate: 1000, accountId: 'a1' }
  const paying = (extra) => [{ ...CARDS[0], payments: [{ ...payment, ...extra }] }, CARDS[1]]
  const base = { date: '2026-10-31', type: 'expense', card: expect.anything(), month: '2026-10', accountId: 'a1' }

  it('leaves out the payments that were not sent to the expense manager', () => {
    expect(paymentMovements(paying(), expenses, TODAY)).toEqual([])
    expect(paymentMovements(paying({ expenses: 'total' }), expenses, '2026-10-30')).toEqual([])
  })

  it('gives one expense for everything that was paid, in pesos', () => {
    expect(paymentMovements(paying({ expenses: 'total' }), expenses, TODAY)).toEqual([
      { ...base, id: 'payment-visa-2026-10', amount: 5600 },
    ])
  })

  it('gives each installment of the statement under its category', () => {
    expect(paymentMovements(paying({ expenses: 'detail' }), expenses, TODAY)).toEqual([
      { ...base, id: 'payment-visa-2026-10-e1', amount: 600, expense: expenses[0], number: 1, categoryId: 'c1' },
      { ...base, id: 'payment-visa-2026-10-e2', amount: 5000, expense: expenses[1], number: 1 },
    ])
  })

  it('gives a payment of a part as one expense, for what was paid', () => {
    const [part] = paymentMovements(paying({ expenses: 'detail', pesos: 200, usd: 1 }), expenses, TODAY)
    expect(part).toEqual({ ...base, id: 'payment-visa-2026-10', amount: 1200 })
    expect(paymentMovements(paying({ expenses: 'total', pesos: 0, usd: 0 }), expenses, TODAY)).toEqual([])
  })

  it('keeps the dollars in dollars, out of the account in dollars, when they were paid from one', () => {
    const apart = { rate: undefined, dollar: undefined, usdAccountId: 'u1' }
    expect(paymentMovements(paying({ ...apart, expenses: 'total' }), expenses, TODAY)).toEqual([
      { ...base, id: 'payment-visa-2026-10', amount: 600 },
      { ...base, id: 'payment-visa-2026-10-usd', amount: 5, currency: 'USD', accountId: 'u1' },
    ])
    expect(paymentMovements(paying({ ...apart, expenses: 'detail' }), expenses, TODAY)).toEqual([
      { ...base, id: 'payment-visa-2026-10-e1', amount: 600, expense: expenses[0], number: 1, categoryId: 'c1' },
      { ...base, id: 'payment-visa-2026-10-e2', amount: 5, expense: expenses[1], number: 1, currency: 'USD', accountId: 'u1' },
    ])
  })

  it('adds what came from the statement before to the detail', () => {
    const card = {
      ...CARDS[0],
      payments: [
        { month: '2026-10', date: '2026-10-31', pesos: 100, usd: 5, rate: 1000 },
        { month: '2026-11', date: '2026-11-05', rate: 1000, expenses: 'detail' },
      ],
    }
    expect(paymentMovements([card], expenses, TODAY).map(({ id, amount }) => [id, amount])).toEqual([
      ['payment-visa-2026-11-e2', 5000],
      ['payment-visa-2026-11-carried', 500],
    ])
  })
})

describe('spendingSeries', () => {
  const expenses = [
    expense({ id: 'a', date: '2026-10-15', amount: 600, installments: 3 }),
    expense({ id: 'b', date: '2026-11-20', amount: 50 }),
    expense({ id: 'c', date: '2026-11-20', amount: 25 }),
  ]

  it('is empty without expenses', () => {
    expect(spendingSeries([], 'month', '2026-11-27')).toEqual([])
  })

  it('by month: the installments of each month, six months back and up to the last one committed', () => {
    const series = spendingSeries(expenses, 'month', '2026-11-27')
    expect(series.map((point) => point.key)).toEqual([
      '2026-06',
      '2026-07',
      '2026-08',
      '2026-09',
      '2026-10',
      '2026-11',
      '2026-12',
    ])
    expect(series.slice(-3)).toEqual([
      { key: '2026-10', amount: 200, upcoming: false },
      { key: '2026-11', amount: 275, upcoming: false },
      { key: '2026-12', amount: 200, upcoming: true },
    ])
  })

  it('by month: starts at the first expense when it is older than six months', () => {
    const old = [expense({ date: '2025-02-10' })]
    const series = spendingSeries(old, 'month', '2026-11-27')
    expect(series[0]).toEqual({ key: '2025-02', amount: 600, upcoming: false })
    expect(series.at(-1).key).toBe('2026-11')
  })

  it('by year: the installments that fall in each year', () => {
    const acrossYears = [expense({ date: '2026-11-05', amount: 600, installments: 6 })]
    expect(spendingSeries(acrossYears, 'year', '2026-11-27')).toEqual([
      { key: '2026', amount: 200, upcoming: false },
      { key: '2027', amount: 400, upcoming: true },
    ])
  })

  it('by month: puts each installment in the month its card is paid', () => {
    // Bought after the closing day (25th): paid the 5th of December and of January.
    const late = [expense({ date: '2026-10-26', installments: 2 })]
    const series = spendingSeries(late, 'month', '2026-11-27', [CLOSING])
    expect(series.slice(-3)).toEqual([
      { key: '2026-11', amount: 0, upcoming: false },
      { key: '2026-12', amount: 300, upcoming: true },
      { key: '2027-01', amount: 300, upcoming: true },
    ])
  })

  it('by day: what was bought each of the last 30 days, at its full amount', () => {
    const series = spendingSeries(expenses, 'day', '2026-11-27')
    expect(series).toHaveLength(30)
    expect(series[0].key).toBe('2026-10-29')
    expect(series.at(-1)).toEqual({ key: '2026-11-27', amount: 0, upcoming: false })
    expect(series.find((point) => point.key === '2026-11-20').amount).toBe(75)
    expect(series.reduce((total, point) => total + point.amount, 0)).toBe(75)
  })
})

describe('monthPurchases and spendingProgress', () => {
  const expenses = [
    expense({ id: 'a', date: '2026-10-31', amount: 900 }),
    expense({ id: 'b', date: '2026-11-01', amount: 600, installments: 3 }),
    expense({ id: 'c', date: '2026-11-20', amount: 50.1 }),
    expense({ id: 'd', date: '2026-11-21', amount: 10, currency: 'USD' }),
  ]

  it('adds up what was bought in the month, each purchase whole', () => {
    expect(monthPurchases(expenses, '2026-11', '2026-11-27', CARDS, { card: 1500 })).toBe(15650.1)
    expect(monthPurchases(expenses, '2026-10', '2026-11-27', CARDS, { card: 1500 })).toBe(900)
    expect(monthPurchases(expenses, '2026-12', '2026-11-27', CARDS, { card: 1500 })).toBe(0)
  })

  it('counts the dollars as 0 without a rate', () => {
    expect(monthPurchases(expenses, '2026-11', '2026-11-27', CARDS)).toBe(650.1)
  })

  it('says how full the limit is and what is left of it', () => {
    expect(spendingProgress(250, 1000)).toEqual({ spent: 250, limit: 1000, share: 25, left: 750, over: false })
    expect(spendingProgress(1000, 1000)).toMatchObject({ share: 100, left: 0, over: false })
    expect(spendingProgress(1200.5, 1000)).toMatchObject({ share: 100, left: -200.5, over: true })
  })
})

describe('expenses that repeat', () => {
  const visa = { id: 'c1', name: 'Visa', limit: 1000, color: '#60a5fa' }
  const rule = { id: 'r1', cardId: 'c1', description: 'Nube', amount: 4.5, currency: 'USD', categoryId: 'k1', day: 31, last: '2026-10' }

  it('charges on its day, or on the last one of a shorter month', () => {
    expect(recurringDate('2026-12', 31)).toBe('2026-12-31')
    expect(recurringDate('2026-11', 31)).toBe('2026-11-30')
    expect(recurringDate('2027-02', 30)).toBe('2027-02-28')
  })

  it('adds one expense per month whose day has come, also the ones missed', () => {
    const { added, rules, changed } = recurringCharges([rule], [], [visa], '2027-01-15')
    expect(added).toEqual([
      { id: 'r1-2026-11', cardId: 'c1', date: '2026-11-30', description: 'Nube', amount: 4.5, installments: 1, currency: 'USD', categoryId: 'k1', recurringId: 'r1' },
      { id: 'r1-2026-12', cardId: 'c1', date: '2026-12-31', description: 'Nube', amount: 4.5, installments: 1, currency: 'USD', categoryId: 'k1', recurringId: 'r1' },
    ])
    expect(rules).toEqual([{ ...rule, last: '2026-12' }])
    expect(changed).toBe(true)
  })

  it('tells the charges still to come until the end of next month, without saving them', () => {
    const closing = { ...visa, closingDay: 5, dueDay: 20 }
    const monthly = { id: 'r2', cardId: 'c1', description: 'Internet', amount: 300, day: 3, last: '2026-12' }
    // On the 10th: the one of the 31st of this month and the two of next month.
    const upcoming = upcomingCharges([{ ...rule, last: '2026-11' }, monthly], [closing], '2026-12-10')
    expect(upcoming.map((expense) => expense.id)).toEqual(['r1-2026-12', 'r1-2027-01', 'r2-2027-01'])
    expect(upcoming.every((expense) => expense.date > '2026-12-10')).toBe(true)
    expect(upcomingCharges([monthly], [], '2026-12-10')).toEqual([])

    // Dec 31 and Jan 3 go on the statement that closes Jan 5 and is paid Jan 20; Jan 31, later.
    const without = totalUsage([closing], [], '2026-12-10', { card: 1000 })
    const usage = totalUsage([closing], [], '2026-12-10', { card: 1000 }, upcoming)
    expect(without.dueNext).toBe(0)
    expect(usage).toMatchObject({ used: 0, available: 1000, due: 0, dueNext: 4800, dueNextOwed: 4800 })
    expect(usage.pesos.dueNext).toBe(300)
    expect(usage.usd.dueNext).toBe(4.5)
    expect(cardUsage([closing], [], '2026-12-10', { card: 1000 }, upcoming)[0].dueNext).toBe(4800)
  })

  it('counts this month the one still to come on a card that closes with the month', () => {
    const upcoming = upcomingCharges([{ ...rule, currency: undefined, last: '2026-11' }], [visa], '2026-12-10')
    expect(totalUsage([visa], [], '2026-12-10', null, upcoming)).toMatchObject({ used: 0, due: 4.5, dueNext: 4.5 })
  })

  it('adds nothing before the day comes, nor twice', () => {
    expect(recurringCharges([rule], [], [visa], '2026-11-29')).toEqual({ added: [], rules: [rule], changed: false })
    const first = recurringCharges([rule], [], [visa], '2026-11-30')
    expect(first.added).toHaveLength(1)
    expect(recurringCharges(first.rules, first.added, [visa], '2026-11-30').added).toEqual([])
  })

  it('does not add again a charge that is already there, and skips a rule without its card', () => {
    const there = [{ id: 'r1-2026-11' }]
    const again = recurringCharges([rule], there, [visa], '2026-11-30')
    expect(again.added).toEqual([])
    expect(again.rules[0].last).toBe('2026-11')
    expect(recurringCharges([rule], [], [], '2027-01-15').changed).toBe(false)
  })

  it('starts a rule from an expense, in pesos without a category too', () => {
    const expense = { id: 'e1', cardId: 'c1', date: '2026-10-05', description: 'Internet', amount: 25000, installments: 1 }
    expect(recurringRule('r2', expense)).toEqual({ id: 'r2', cardId: 'c1', description: 'Internet', amount: 25000, day: 5, last: '2026-10' })
  })

  it('tells the last charge of a rule from the older ones', () => {
    const charges = [
      { id: 'a', recurringId: 'r1', date: '2026-10-31' },
      { id: 'b', recurringId: 'r1', date: '2026-11-30' },
      { id: 'c', recurringId: 'r2', date: '2026-12-05' },
    ]
    expect(isLastCharge(charges[1], charges)).toBe(true)
    expect(isLastCharge(charges[0], charges)).toBe(false)
  })
})

describe('cardNetwork', () => {
  it('is the one chosen for the card, whatever its name says', () => {
    expect(cardNetwork({ name: 'Visa Banco', network: 'amex' })).toBe('amex')
  })

  it('comes from the name while none is chosen', () => {
    expect(cardNetwork({ name: 'Visa Banco' })).toBe('visa')
    expect(cardNetwork({ name: 'MASTER black' })).toBe('mastercard')
    expect(cardNetwork({ name: 'American Express' })).toBe('amex')
    expect(cardNetwork({ name: 'La del banco' })).toBeNull()
  })
})

describe('a refund', () => {
  // No closing day: each statement is its month, due on its last day.
  const card = { id: 'c1', name: 'Visa', limit: 100000, color: '#60a5fa' }
  const purchase = { id: 'e1', cardId: 'c1', date: '2026-11-03', description: 'Zapatillas', amount: 60000, installments: 1 }
  const refund = { id: 'e2', cardId: 'c1', date: '2026-11-10', description: 'Zapatillas', amount: -20000, installments: 1 }
  const today = '2026-11-15'

  it('is an expense with a negative amount', () => {
    expect(isRefund(refund)).toBe(true)
    expect(isRefund(purchase)).toBe(false)
  })

  it('takes away from its statement, from what is owed and from the limit in use', () => {
    expect(statementBalance(card, [purchase, refund], '2026-11', today)).toMatchObject({ pesos: 40000, usd: 0 })
    const [usage] = cardUsage([card], [purchase, refund], today)
    expect(usage).toMatchObject({ used: 40000, available: 60000, due: 40000 })
    expect(usage.pesos.used).toBe(40000)
  })

  it('takes away from what was bought in the month and from the chart', () => {
    expect(monthPurchases([purchase, refund], '2026-11', today, [card])).toBe(40000)
    const points = spendingSeries([purchase, refund], 'month', today, [card])
    expect(points.find((point) => point.key === '2026-11').amount).toBe(40000)
  })

  it('splits in installments that add up to it exactly', () => {
    const plan = installmentPlan({ ...refund, amount: -1000, installments: 3 }, card)
    expect(plan.map((installment) => installment.amount)).toEqual([-333.34, -333.34, -333.32])
  })

  it('goes to the expense manager with the detail of its statement, in negative', () => {
    const paid = { ...card, payments: [{ month: '2026-11', date: '2026-11-14', expenses: 'detail' }] }
    const movements = paymentMovements([paid], [purchase, refund], today)
    expect(movements.map((movement) => movement.amount)).toEqual([60000, -20000])
  })
})

describe('the statement view of the table', () => {
  // Closes the 5th, falls due the 20th.
  const visa = { id: 'visa', closingDay: 5, dueDay: 20 }
  const master = { id: 'master', closingDay: 25, dueDay: 5 }
  const cards = [visa, master]
  const list = [
    { id: 'fridge', cardId: 'visa', date: '2026-09-10', description: 'Heladera', amount: 600, installments: 6 },
    { id: 'shoes', cardId: 'visa', date: '2026-11-20', description: 'Zapatillas', amount: 100, installments: 1 },
    { id: 'netflix', cardId: 'visa', date: '2026-11-21', description: 'Netflix', amount: 15.49, installments: 1, currency: 'USD' },
    { id: 'refund', cardId: 'visa', date: '2026-11-22', description: 'Devolución', amount: -30, installments: 1 },
    { id: 'super', cardId: 'master', date: '2026-12-01', description: 'Súper', amount: 50, installments: 1 },
  ]

  it('lists the installment each expense has on a statement, the newest purchase first', () => {
    const { rows, pesos, usd } = statementRows(list, cards, '2026-12')
    expect(rows.map((row) => [row.expense.id, row.number, row.amount])).toEqual([
      ['super', 1, 50],
      ['refund', 1, -30],
      ['netflix', 1, 15.49],
      ['shoes', 1, 100],
      ['fridge', 3, 100],
    ])
    expect(rows[0].card).toBe(master)
    // What the bank's statement adds up to, each currency apart, a refund taken off.
    expect(pesos).toBe(220)
    expect(usd).toBe(15.49)
  })

  it('takes the statement of each card from a function of the card', () => {
    const { rows } = statementRows(list, cards, (card) => (card?.id === master.id ? '2026-12' : '2027-06'))
    expect(rows.every((row) => row.card === master)).toBe(true)
    expect(rows.length).toBeGreaterThan(0)
  })

  it('is empty on a statement nothing is on', () => {
    expect(statementRows(list, cards, '2027-06')).toEqual({ rows: [], pesos: 0, usd: 0 })
  })

  it('opens on the earliest open statement of the cards', () => {
    // On the 18th Visa (closes the 5th) is on January's and Master (the 25th) still on December's.
    expect(openMonth(cards, '2026-12-18')).toBe('2026-12')
    expect(openMonth([visa], '2026-12-18')).toBe('2027-01')
    expect(openMonth([], '2026-12-18')).toBe('2026-12')
  })
})

describe('a possible duplicate', () => {
  const taxi = { id: 'a', cardId: 'c1', date: '2026-12-03', description: 'Taxi', amount: 5000, installments: 1 }
  const list = [
    taxi,
    { id: 'b', cardId: 'c1', date: '2026-12-10', description: 'Remis', amount: 5000, installments: 1 },
    { id: 'c', cardId: 'c2', date: '2026-12-03', description: 'Taxi', amount: 5000, installments: 1 },
  ]
  const draft = (changes) => ({ id: 'new', cardId: 'c1', date: '2026-12-18', description: 'Otro', amount: 5000, installments: 1, ...changes })

  it('is another expense of the same card, month, amount and currency, the newest first', () => {
    expect(findDuplicate(draft(), list).id).toBe('b')
  })

  it('does not take another card, month, amount or currency', () => {
    expect(findDuplicate(draft({ cardId: 'c3' }), list)).toBeNull()
    expect(findDuplicate(draft({ date: '2026-11-30' }), list)).toBeNull()
    expect(findDuplicate(draft({ amount: 5001 }), list)).toBeNull()
    expect(findDuplicate(draft({ currency: 'USD' }), list)).toBeNull()
  })

  it('leaves out the expense being edited', () => {
    expect(findDuplicate(taxi, [taxi])).toBeNull()
  })
})
