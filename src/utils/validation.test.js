import { describe, expect, it } from 'vitest'
import {
  isValidAccount,
  isValidAsset,
  isValidCard,
  isValidCardExpense,
  isValidBudget,
  isValidMovementRule,
  isValidRecurring,
  isValidTargets,
  isValidSpending,
  isValidCategory,
  isValidMerchant,
  isValidMovement,
  isValidSettings,
  isValidAutoBackup,
  isValidTransaction,
  isValidTransfer,
  localDay,
} from './validation.js'

const TODAY = '2026-11-12'
const valid = (transaction) => isValidTransaction(transaction, TODAY)
const buy = { id: 'a', date: '2026-11-10', type: 'buy', symbol: 'BTC', quantity: 1, price: 100, fee: 0 }

describe('localDay', () => {
  it('gives the local day as YYYY-MM-DD', () => {
    expect(localDay(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
  })
})

describe('isValidTransaction', () => {
  it('accepts every kind of transaction', () => {
    expect(valid(buy)).toBe(true)
    expect(valid({ ...buy, type: 'sell', proceeds: 'usdt', date: '2026-11-10T14:30' })).toBe(true)
    expect(valid({ id: 'b', date: TODAY, type: 'deposit', amount: 50 })).toBe(true)
    expect(valid({ id: 'c', date: TODAY, type: 'income', symbol: 'SPY', amount: 3 })).toBe(true)
    expect(valid({ id: 'd', date: TODAY, type: 'income', symbol: 'NEXO', quantity: 2, source: 'BTC' })).toBe(true)
    expect(valid({ id: 'e', date: TODAY, type: 'split', symbol: 'AAPL', newShares: 4, oldShares: 1 })).toBe(true)
  })

  it('rejects numbers saved as text', () => {
    expect(valid({ ...buy, quantity: '1' })).toBe(false)
    expect(valid({ ...buy, price: '100' })).toBe(false)
    expect(valid({ id: 'b', date: TODAY, type: 'deposit', amount: '50' })).toBe(false)
  })

  it('rejects a fee that is negative or not a number, and accepts none', () => {
    expect(valid({ ...buy, fee: -1 })).toBe(false)
    expect(valid({ ...buy, fee: '1' })).toBe(false)
    expect(valid({ ...buy, fee: undefined })).toBe(true)
  })

  it('rejects a date in the future, in another format or that does not exist', () => {
    expect(valid({ ...buy, date: '2026-11-13' })).toBe(false)
    expect(valid({ ...buy, date: '2026-11-12T23:59' })).toBe(true)
    expect(valid({ ...buy, date: '12/11/2026' })).toBe(false)
    expect(valid({ ...buy, date: '2026-13-01' })).toBe(false)
  })

  it('requires an id and a known type', () => {
    expect(valid({ ...buy, id: undefined })).toBe(false)
    expect(valid({ ...buy, type: 'transfer' })).toBe(false)
  })

  it('rejects income paid both ways, or neither', () => {
    const income = { id: 'c', date: TODAY, type: 'income', symbol: 'SPY' }
    expect(valid({ ...income, amount: 3, quantity: 1 })).toBe(false)
    expect(valid(income)).toBe(false)
  })

  it('rejects a split that changes nothing', () => {
    expect(valid({ id: 'e', date: TODAY, type: 'split', symbol: 'AAPL', newShares: 2, oldShares: 2 })).toBe(false)
  })
})

describe('isValidAsset', () => {
  const asset = { symbol: 'MELI', name: 'MercadoLibre', type: 'stock', price: 2000, color: '#facc15' }

  it('accepts an asset, with or without its Argentine ratio', () => {
    expect(isValidAsset(asset)).toBe(true)
    expect(isValidAsset({ ...asset, ratio: 120, localSymbol: 'MELI' })).toBe(true)
  })

  it('rejects an unknown type, a color that is not #rrggbb or a ratio that is not positive', () => {
    expect(isValidAsset({ ...asset, type: 'cash' })).toBe(false)
    expect(isValidAsset({ ...asset, color: 'red' })).toBe(false)
    expect(isValidAsset({ ...asset, ratio: 0 })).toBe(false)
  })

  it('rejects an empty name, a category that is not text, a ratio saved as text or a crypto with ratio', () => {
    expect(isValidAsset({ ...asset, name: '' })).toBe(false)
    expect(isValidAsset({ ...asset, category: 5 })).toBe(false)
    expect(isValidAsset({ ...asset, category: '' })).toBe(true)
    expect(isValidAsset({ ...asset, ratio: '120' })).toBe(false)
    expect(isValidAsset({ ...asset, type: 'crypto', ratio: 120 })).toBe(false)
  })
})

describe('isValidAutoBackup', () => {
  it('takes a folder and how many files to keep, nothing else', () => {
    expect(isValidAutoBackup({ dir: 'G:\\Mi unidad\\FinanzUp', keep: 10 })).toBe(true)
    expect(isValidAutoBackup({ dir: '  ', keep: 10 })).toBe(false)
    expect(isValidAutoBackup({ dir: 'x', keep: 0 })).toBe(false)
    expect(isValidAutoBackup({ dir: 'x', keep: '10' })).toBe(false)
    expect(isValidAutoBackup({ dir: 'x', keep: 10, extra: 1 })).toBe(false)
    expect(isValidAutoBackup(null)).toBe(false)
  })
})

describe('isValidSettings', () => {
  it('accepts a key, or an empty one when there is none', () => {
    expect(isValidSettings({ finnhubKey: 'abc123_DEF-456' })).toBe(true)
    expect(isValidSettings({ finnhubKey: '' })).toBe(true)
  })

  it('rejects a key that is not text, one with odd characters, or any other field', () => {
    expect(isValidSettings({ finnhubKey: 123 })).toBe(false)
    expect(isValidSettings({ finnhubKey: 'abc def' })).toBe(false)
    expect(isValidSettings({ finnhubKey: 'abc', other: true })).toBe(false)
    expect(isValidSettings({})).toBe(false)
    expect(isValidSettings(null)).toBe(false)
  })
})

describe('isValidCard', () => {
  const card = { id: 'c1', name: 'Visa', limit: 500000, color: '#60a5fa' }

  it('accepts the network drawn on it, one of the known ones', () => {
    expect(isValidCard({ ...card, network: 'amex' })).toBe(true)
    expect(isValidCard({ ...card, network: 'diners' })).toBe(false)
  })

  it('accepts a card, with or without its last four digits', () => {
    expect(isValidCard(card)).toBe(true)
    expect(isValidCard({ ...card, last4: '0042' })).toBe(true)
  })

  it('accepts a closing day and a due day, only together and between 1 and 31', () => {
    expect(isValidCard({ ...card, closingDay: 25, dueDay: 5 })).toBe(true)
    expect(isValidCard({ ...card, closingDay: 25 })).toBe(false)
    expect(isValidCard({ ...card, dueDay: 5 })).toBe(false)
    expect(isValidCard({ ...card, closingDay: 32, dueDay: 5 })).toBe(false)
    expect(isValidCard({ ...card, closingDay: 25, dueDay: 0 })).toBe(false)
    expect(isValidCard({ ...card, closingDay: '25', dueDay: 5 })).toBe(false)
    expect(isValidCard({ ...card, closingDay: 2.5, dueDay: 5 })).toBe(false)
  })

  it('accepts the dollar of the card, and a payment in part or with the dollar it was paid at', () => {
    expect(isValidCard({ ...card, dollar: 'official' })).toBe(true)
    expect(isValidCard({ ...card, dollar: 'card' })).toBe(false)
    const payment = { month: '2026-10', date: '2026-11-01' }
    const paid = (extra) => isValidCard({ ...card, payments: [{ ...payment, ...extra }] })
    expect(paid({ pesos: 50000, usd: 0, dollar: 'other', rate: 1480.5 })).toBe(true)
    expect(paid({ dollar: 'card', rate: 1480 })).toBe(true)
    expect(paid({ pesos: -1 })).toBe(false)
    expect(paid({ usd: '10' })).toBe(false)
    expect(paid({ rate: 0 })).toBe(false)
    expect(paid({ dollar: 'blue' })).toBe(false)
  })

  it('accepts the statements marked as paid, one per month and never in the future', () => {
    const payment = { month: '2026-10', date: '2026-11-01' }
    expect(isValidCard({ ...card, payments: [payment] })).toBe(true)
    expect(isValidCard({ ...card, payments: [] })).toBe(true)
    expect(isValidCard({ ...card, payments: [payment, payment] })).toBe(false)
    // The account it was paid from.
    expect(isValidCard({ ...card, payments: [{ ...payment, accountId: 'a1' }] })).toBe(true)
    expect(isValidCard({ ...card, payments: [{ ...payment, accountId: '' }] })).toBe(false)
    // Its dollars out of an account in dollars: then they have no rate.
    expect(isValidCard({ ...card, payments: [{ ...payment, accountId: 'a1', usdAccountId: 'u1' }] })).toBe(true)
    expect(isValidCard({ ...card, payments: [{ ...payment, usdAccountId: '' }] })).toBe(false)
    expect(isValidCard({ ...card, payments: [{ ...payment, usdAccountId: 'u1', rate: 1000 }] })).toBe(false)
    expect(isValidCard({ ...card, payments: [{ ...payment, expenses: 'detail' }] })).toBe(true)
    expect(isValidCard({ ...card, payments: [{ ...payment, expenses: 'all' }] })).toBe(false)
    expect(isValidCard({ ...card, payments: [{ ...payment, date: '2999-01-01' }] })).toBe(false)
    expect(isValidCard({ ...card, payments: [{ ...payment, date: '2026-11-31' }] })).toBe(false)
    expect(isValidCard({ ...card, payments: [{ ...payment, month: '2026-13' }] })).toBe(false)
    expect(isValidCard({ ...card, payments: [{ month: '2026-10' }] })).toBe(false)
    expect(isValidCard({ ...card, payments: 'all' })).toBe(false)
  })

  it('accepts the real dates of its statements, one per month and due after closing', () => {
    const statement = { month: '2026-11', closing: '2026-11-28', due: '2026-12-04' }
    expect(isValidCard({ ...card, statements: [statement] })).toBe(true)
    expect(isValidCard({ ...card, statements: [{ ...statement, closing: '2026-12-01' }] })).toBe(true)
    expect(isValidCard({ ...card, statements: [statement, statement] })).toBe(false)
    expect(isValidCard({ ...card, statements: [{ ...statement, due: '2026-11-28' }] })).toBe(false)
    expect(isValidCard({ ...card, statements: [{ ...statement, closing: '2026-11-31' }] })).toBe(false)
    expect(isValidCard({ ...card, statements: [{ ...statement, closing: '2026-13-01' }] })).toBe(false)
    expect(isValidCard({ ...card, statements: [{ ...statement, closing: '2026-09-28' }] })).toBe(false)
    expect(isValidCard({ ...card, statements: [{ ...statement, month: '2026-11-01' }] })).toBe(false)
    expect(isValidCard({ ...card, statements: [{ closing: '2026-11-28', due: '2026-12-04' }] })).toBe(false)
    expect(isValidCard({ ...card, statements: 'none' })).toBe(false)
  })

  it('rejects a limit that is not a positive number, a bad color and anything but four digits', () => {
    expect(isValidCard({ ...card, limit: '500000' })).toBe(false)
    expect(isValidCard({ ...card, limit: 0 })).toBe(false)
    expect(isValidCard({ ...card, color: 'blue' })).toBe(false)
    expect(isValidCard({ ...card, name: '' })).toBe(false)
    expect(isValidCard({ ...card, last4: '42' })).toBe(false)
    expect(isValidCard({ ...card, last4: 1234 })).toBe(false)
  })
})

describe('isValidCardExpense', () => {
  const expense = { id: 'e1', cardId: 'c1', date: '2026-11-10', description: 'Super', amount: 1200.5, installments: 3 }
  const validExpense = (item) => isValidCardExpense(item, TODAY)

  it('accepts an expense in one payment or in installments', () => {
    expect(validExpense(expense)).toBe(true)
    expect(validExpense({ ...expense, installments: 1, date: TODAY })).toBe(true)
  })

  it('accepts what an imported one keeps from its statement, as text', () => {
    expect(validExpense({ ...expense, statementText: 'PAYU*AR*TAXI', voucher: '004411' })).toBe(true)
    expect(validExpense({ ...expense, voucher: 3027 })).toBe(false)
    expect(validExpense({ ...expense, statementText: '' })).toBe(false)
  })

  it('accepts a refund: an amount in negative', () => {
    expect(validExpense({ ...expense, amount: -1200.5, installments: 1 })).toBe(true)
  })

  it('accepts a category id, and rejects one that is not text', () => {
    expect(validExpense({ ...expense, categoryId: 'cat-supermercado' })).toBe(true)
    expect(validExpense({ ...expense, categoryId: '' })).toBe(false)
    expect(validExpense({ ...expense, categoryId: 5 })).toBe(false)
  })

  it('rejects a future date, a date with time and one that does not exist', () => {
    expect(validExpense({ ...expense, date: '2026-11-13' })).toBe(false)
    expect(validExpense({ ...expense, date: '2026-11-10T10:00' })).toBe(false)
    expect(validExpense({ ...expense, date: '2026-13-01' })).toBe(false)
  })

  it('rejects amounts and installments that are not whole positive numbers of the right kind', () => {
    expect(validExpense({ ...expense, amount: '1200' })).toBe(false)
    expect(validExpense({ ...expense, amount: 0 })).toBe(false)
    expect(validExpense({ ...expense, amount: Infinity })).toBe(false)
    expect(validExpense({ ...expense, installments: 0 })).toBe(false)
    expect(validExpense({ ...expense, installments: 2.5 })).toBe(false)
    expect(validExpense({ ...expense, installments: 121 })).toBe(false)
    expect(validExpense({ ...expense, installments: undefined })).toBe(false)
  })

  it('accepts dollars as the only other currency', () => {
    expect(validExpense({ ...expense, currency: 'USD' })).toBe(true)
    expect(validExpense({ ...expense, currency: 'ARS' })).toBe(false)
    expect(validExpense({ ...expense, currency: 'EUR' })).toBe(false)
  })

  it('needs a card and a description', () => {
    expect(validExpense({ ...expense, cardId: '' })).toBe(false)
    expect(validExpense({ ...expense, description: '' })).toBe(false)
  })
})

describe('isValidMovement', () => {
  it('takes the time it was loaded at, as HH:mm', () => {
    const base = { id: 'm1', date: '2026-11-03', type: 'expense', amount: 10, description: 'Agua' }
    expect(isValidMovement({ ...base, time: '09:30' }, '2026-12-17')).toBe(true)
    expect(isValidMovement({ ...base, time: '9:30' }, '2026-12-17')).toBe(false)
    expect(isValidMovement({ ...base, time: '24:00' }, '2026-12-17')).toBe(false)
  })

  it('accepts the account it went through, as text', () => {
    const movement = { id: 'm1', date: '2026-01-10', type: 'expense', amount: 300, description: 'Super' }
    expect(isValidMovement({ ...movement, accountId: 'a1' }, '2026-12-01')).toBe(true)
    expect(isValidMovement({ ...movement, accountId: '' }, '2026-12-01')).toBe(false)
    expect(isValidMovement({ ...movement, accountId: 1 }, '2026-12-01')).toBe(false)
  })

  const movement = { id: 'm1', date: '2026-11-10', type: 'expense', amount: 1200.5, description: 'Verdulería' }
  const validMovement = (item) => isValidMovement(item, TODAY)

  it('accepts an expense and an income, with a category or without one', () => {
    expect(validMovement(movement)).toBe(true)
    expect(validMovement({ ...movement, type: 'income', date: TODAY, categoryId: 'cat-sueldo' })).toBe(true)
  })

  it('accepts dollars as the currency, and nothing else', () => {
    expect(validMovement({ ...movement, currency: 'USD' })).toBe(true)
    expect(validMovement({ ...movement, currency: 'ARS' })).toBe(false)
    expect(validMovement({ ...movement, currency: 'EUR' })).toBe(false)
  })

  it('rejects another type, and a missing one', () => {
    expect(validMovement({ ...movement, type: 'transfer' })).toBe(false)
    expect(validMovement({ ...movement, type: undefined })).toBe(false)
  })

  it('rejects a future date, a date with time and one that does not exist', () => {
    expect(validMovement({ ...movement, date: '2026-11-13' })).toBe(false)
    expect(validMovement({ ...movement, date: '2026-11-10T10:00' })).toBe(false)
    expect(validMovement({ ...movement, date: '2026-13-01' })).toBe(false)
  })

  it('rejects an amount that is not a positive number, and empty texts', () => {
    expect(validMovement({ ...movement, amount: '1200' })).toBe(false)
    expect(validMovement({ ...movement, amount: 0 })).toBe(false)
    expect(validMovement({ ...movement, amount: -5 })).toBe(false)
    expect(validMovement({ ...movement, description: '' })).toBe(false)
    expect(validMovement({ ...movement, id: '' })).toBe(false)
    expect(validMovement({ ...movement, categoryId: '' })).toBe(false)
  })
})

describe('isValidAccount', () => {
  const account = { id: 'a1', name: 'Banco', color: '#60a5fa', currency: 'ARS', balance: 1500.5 }

  it('accepts an account in pesos or in dollars, empty or set aside', () => {
    expect(isValidAccount(account)).toBe(true)
    expect(isValidAccount({ ...account, currency: 'USD', balance: 0, reserved: true })).toBe(true)
  })

  it('takes a goal, when it has one, only above 0', () => {
    expect(isValidAccount({ ...account, goal: 500000 })).toBe(true)
    expect(isValidAccount({ ...account, goal: 0 })).toBe(false)
    expect(isValidAccount({ ...account, goal: '500000' })).toBe(false)
  })

  it('takes a balance below 0: it is what was loaded by hand, without the transfers', () => {
    expect(isValidAccount({ ...account, balance: -50 })).toBe(true)
  })

  it('rejects another currency, a balance that is not a number, and a bad color', () => {
    expect(isValidAccount({ ...account, currency: 'EUR' })).toBe(false)
    expect(isValidAccount({ ...account, currency: undefined })).toBe(false)
    expect(isValidAccount({ ...account, balance: '1500' })).toBe(false)
    expect(isValidAccount({ ...account, balance: Infinity })).toBe(false)
    expect(isValidAccount({ ...account, color: 'azul' })).toBe(false)
    expect(isValidAccount({ ...account, name: '' })).toBe(false)
  })

  it('takes an icon, when it has one, only from the ones there are', () => {
    expect(isValidAccount({ ...account, icon: 'landmark' })).toBe(true)
    expect(isValidAccount({ ...account, icon: 'nope' })).toBe(false)
    expect(isValidAccount({ ...account, icon: '' })).toBe(false)
  })

  it('only takes `reserved` as true: without it, the account is not set aside', () => {
    expect(isValidAccount({ ...account, reserved: false })).toBe(false)
    expect(isValidAccount({ ...account, reserved: 'yes' })).toBe(false)
  })

  it('ties an account to a part of the portfolio, in pesos only with the dollar it counts at', () => {
    expect(isValidAccount({ ...account, currency: 'USD', portfolio: 'stock' })).toBe(true)
    expect(isValidAccount({ ...account, currency: 'USD', portfolio: 'crypto' })).toBe(true)
    expect(isValidAccount({ ...account, portfolio: 'crypto', dollar: 'ccl' })).toBe(true)
    expect(isValidAccount({ ...account, portfolio: 'crypto' })).toBe(false)
    expect(isValidAccount({ ...account, portfolio: 'crypto', dollar: 'card' })).toBe(false)
    expect(isValidAccount({ ...account, currency: 'USD', portfolio: 'crypto', dollar: 'ccl' })).toBe(false)
    expect(isValidAccount({ ...account, dollar: 'ccl' })).toBe(false)
    expect(isValidAccount({ ...account, currency: 'USD', portfolio: 'all' })).toBe(false)
    expect(isValidAccount({ ...account, currency: 'USD', portfolio: true })).toBe(false)
  })
})

describe('isValidTransfer', () => {
  const transfer = { id: 't1', date: '2026-11-10', fromId: 'a1', toId: 'a2', amount: 150000 }

  it('accepts a transfer between two accounts, with what arrived when it is told apart', () => {
    expect(isValidTransfer(transfer, TODAY)).toBe(true)
    expect(isValidTransfer({ ...transfer, received: 100.5 }, TODAY)).toBe(true)
    expect(isValidTransfer({ ...transfer, usd: 98.5 }, TODAY)).toBe(true)
    expect(isValidTransfer({ ...transfer, usd: 0 }, TODAY)).toBe(false)
    expect(isValidTransfer({ ...transfer, date: TODAY }, TODAY)).toBe(true)
  })

  it('rejects one to the same account, without an amount, or dated in the future', () => {
    expect(isValidTransfer({ ...transfer, toId: 'a1' }, TODAY)).toBe(false)
    expect(isValidTransfer({ ...transfer, toId: undefined }, TODAY)).toBe(false)
    expect(isValidTransfer({ ...transfer, amount: 0 }, TODAY)).toBe(false)
    expect(isValidTransfer({ ...transfer, amount: '150000' }, TODAY)).toBe(false)
    expect(isValidTransfer({ ...transfer, received: 0 }, TODAY)).toBe(false)
    expect(isValidTransfer({ ...transfer, date: '2026-11-13' }, TODAY)).toBe(false)
    expect(isValidTransfer({ ...transfer, date: '2026-11-10T10:00' }, TODAY)).toBe(false)
  })
})

describe('isValidBudget', () => {
  const group = { id: 'g1', name: 'Fijos', color: '#60a5fa', amount: 400000, categoryIds: ['k1', 'k2'] }
  const budget = { income: 1000000, groups: [group, { ...group, id: 'g2', amount: undefined, percent: 20, categoryIds: [] }] }

  it('accepts an empty budget and one with parts by amount or by percent', () => {
    expect(isValidBudget({ income: 0, groups: [] })).toBe(true)
    expect(isValidBudget(budget)).toBe(true)
  })

  it('rejects a part with both or neither, or with numbers out of range', () => {
    const withGroup = (changes) => isValidBudget({ income: 1000, groups: [{ ...group, ...changes }] })
    expect(withGroup({ percent: 10 })).toBe(false)
    expect(withGroup({ amount: undefined })).toBe(false)
    expect(withGroup({ amount: 0 })).toBe(false)
    expect(withGroup({ amount: '400000' })).toBe(false)
    expect(withGroup({ amount: undefined, percent: 101 })).toBe(false)
    expect(withGroup({ name: '' })).toBe(false)
    expect(withGroup({ color: 'blue' })).toBe(false)
    expect(withGroup({ categoryIds: ['k1', 5] })).toBe(false)
  })

  it('takes parts for saving, without categories', () => {
    const { limits: _, ...rest } = group
    const saves = (saving, changes = {}) => isValidBudget({ income: 0, groups: [{ ...rest, categoryIds: [], saving, ...changes }] })
    expect(saves({ accountId: 'a1' })).toBe(true)
    expect(saves({ since: '2026-12', goal: 100, by: '2027-07' })).toBe(true)
    expect(saves({ accountId: 'a1' }, { categoryIds: ['k1'] })).toBe(false)
    for (const wrong of [null, {}, { accountId: 'a1', since: '2026-12' }, { since: '2026-13' }, { accountId: 'a1', goal: 0 }, { accountId: 'a1', by: '2027-07' }, { accountId: 'a1', other: 1 }]) {
      expect(saves(wrong)).toBe(false)
    }
  })

  it('takes the parts of the past months, in order', () => {
    const past = (...list) => isValidBudget({ income: 0, groups: [], past: list })
    expect(past({ until: '2026-10', groups: [group] }, { until: '2026-11', groups: [] })).toBe(true)
    expect(past()).toBe(false)
    expect(past({ until: '2026-11', groups: [] }, { until: '2026-11', groups: [] })).toBe(false)
    expect(past({ until: '2026-1', groups: [] })).toBe(false)
    expect(past({ until: '2026-11', groups: [group, group] })).toBe(false)
    expect(past(null)).toBe(false)
  })

  it('takes limits for the categories of the part, one each', () => {
    const withLimits = (limits) => isValidBudget({ income: 1000, groups: [{ ...group, limits }] })
    expect(withLimits([{ categoryId: 'k1', amount: 5000 }, { categoryId: 'k2', amount: 10 }])).toBe(true)
    expect(withLimits([])).toBe(false)
    expect(withLimits([{ categoryId: 'k9', amount: 5000 }])).toBe(false)
    expect(withLimits([{ categoryId: 'k1', amount: 0 }])).toBe(false)
    expect(withLimits([{ categoryId: 'k1', amount: '5000' }])).toBe(false)
    expect(withLimits([{ categoryId: 'k1', amount: 1 }, { categoryId: 'k1', amount: 2 }])).toBe(false)
    expect(withLimits([null])).toBe(false)
  })

  it('rejects a repeated part, a category in two parts and anything else in the document', () => {
    expect(isValidBudget({ income: 1000, groups: [group, group] })).toBe(false)
    expect(isValidBudget({ income: 1000, groups: [group, { ...group, id: 'g2', categoryIds: ['k2'] }] })).toBe(false)
    expect(isValidBudget({ income: -1, groups: [] })).toBe(false)
    expect(isValidBudget({ income: '1000', groups: [] })).toBe(false)
    expect(isValidBudget({ income: 1000, groups: [], extra: true })).toBe(false)
    expect(isValidBudget({ income: 1000 })).toBe(false)
    expect(isValidBudget(null)).toBe(false)
  })
})

describe('isValidMerchant', () => {
  const merchant = { id: 'm1', name: 'Uber', patterns: ['UBER', 'UBR PENDING'] }

  it('accepts a name with its patterns', () => {
    expect(isValidMerchant(merchant)).toBe(true)
  })

  it('rejects a missing name or id, and patterns that are empty, repeated or not a list', () => {
    expect(isValidMerchant({ ...merchant, name: '' })).toBe(false)
    expect(isValidMerchant({ ...merchant, name: ' Uber' })).toBe(false)
    expect(isValidMerchant({ ...merchant, id: undefined })).toBe(false)
    expect(isValidMerchant({ ...merchant, patterns: [] })).toBe(false)
    expect(isValidMerchant({ ...merchant, patterns: ['UBER', 'uber'] })).toBe(false)
    expect(isValidMerchant({ ...merchant, patterns: 'UBER' })).toBe(false)
    expect(isValidMerchant({ id: 'm1', name: 'Uber' })).toBe(false)
  })
})

describe('isValidCategory', () => {
  const category = { id: 'k1', name: 'Supermercado', color: '#4ade80', icon: 'shopping-cart', kind: 'expense' }

  it('accepts a category of expenses or of income', () => {
    expect(isValidCategory(category)).toBe(true)
    expect(isValidCategory({ ...category, kind: 'income', icon: 'banknote' })).toBe(true)
    expect(isValidCategory({ ...category, parentId: 'k0' })).toBe(true)
    expect(isValidCategory({ ...category, keywords: ['YPF', 'Shell'] })).toBe(true)
    expect(isValidCategory({ ...category, keywords: [] })).toBe(false)
    expect(isValidCategory({ ...category, keywords: ['YPF', 'ypf'] })).toBe(false)
    expect(isValidCategory({ ...category, keywords: 'YPF' })).toBe(false)
    // Archived is a mark: it is there, as true, or it is not.
    expect(isValidCategory({ ...category, archived: true })).toBe(true)
    expect(isValidCategory({ ...category, archived: false })).toBe(false)
    expect(isValidCategory({ ...category, archived: 'yes' })).toBe(false)
    expect(isValidCategory({ ...category, parentId: '' })).toBe(false)
  })

  it('rejects a missing name, a bad color, an unknown icon or an unknown kind', () => {
    expect(isValidCategory({ ...category, name: '' })).toBe(false)
    expect(isValidCategory({ ...category, color: 'green' })).toBe(false)
    expect(isValidCategory({ ...category, icon: 'not-an-icon' })).toBe(false)
    expect(isValidCategory({ ...category, kind: 'transfer' })).toBe(false)
    expect(isValidCategory({ ...category, id: undefined })).toBe(false)
  })
})

describe('isValidTargets', () => {
  const byType = [
    { kind: 'type', key: 'stock', percent: 60 },
    { kind: 'type', key: 'crypto', percent: 40 },
  ]

  it('accepts none, by type or by asset, adding up to 100', () => {
    expect(isValidTargets([])).toBe(true)
    expect(isValidTargets(byType)).toBe(true)
    expect(isValidTargets([{ kind: 'asset', key: 'SPY', percent: 33.3 }, { kind: 'asset', key: 'USD', percent: 66.7 }])).toBe(true)
  })

  it('rejects a mix, a repeated part, an unknown type or a sum that is not 100', () => {
    expect(isValidTargets([byType[0], { kind: 'asset', key: 'BTC', percent: 40 }])).toBe(false)
    expect(isValidTargets([byType[0], { ...byType[0], percent: 40 }])).toBe(false)
    expect(isValidTargets([byType[0], { kind: 'type', key: 'bonds', percent: 40 }])).toBe(false)
    expect(isValidTargets([byType[0]])).toBe(false)
    expect(isValidTargets([byType[0], { ...byType[1], percent: '40' }])).toBe(false)
    expect(isValidTargets([{ ...byType[0], percent: 100, note: 'x' }])).toBe(false)
    expect(isValidTargets({ kind: 'type' })).toBe(false)
  })
})

describe('isValidSpending', () => {
  it('accepts no limit or one, in pesos', () => {
    expect(isValidSpending([])).toBe(true)
    expect(isValidSpending([{ monthly: 400000 }])).toBe(true)
  })

  it('rejects more than one, an amount that is not above 0 and a field it does not know', () => {
    expect(isValidSpending([{ monthly: 1 }, { monthly: 2 }])).toBe(false)
    expect(isValidSpending([{ monthly: 0 }])).toBe(false)
    expect(isValidSpending([{ monthly: '400000' }])).toBe(false)
    expect(isValidSpending([{ monthly: 400000, cardId: 'c1' }])).toBe(false)
    expect(isValidSpending({ monthly: 400000 })).toBe(false)
  })
})

describe('isValidRecurring', () => {
  const rule = { id: 'r1', cardId: 'c1', description: 'Nube', amount: 4.5, currency: 'USD', day: 31, last: '2026-10' }

  it('accepts a rule in pesos or in dollars, with or without a category', () => {
    expect(isValidRecurring(rule)).toBe(true)
    expect(isValidRecurring({ ...rule, currency: undefined, categoryId: 'k1' })).toBe(true)
  })

  it('rejects a day or a month that is not one, and an amount of 0', () => {
    expect(isValidRecurring({ ...rule, day: 0 })).toBe(false)
    expect(isValidRecurring({ ...rule, day: 1.5 })).toBe(false)
    expect(isValidRecurring({ ...rule, last: '2026-13' })).toBe(false)
    expect(isValidRecurring({ ...rule, last: '2026-10-01' })).toBe(false)
    expect(isValidRecurring({ ...rule, amount: 0 })).toBe(false)
    expect(isValidRecurring({ ...rule, currency: 'EUR' })).toBe(false)
  })
})

describe('isValidMovementRule', () => {
  const rule = { id: 'r1', type: 'expense', description: 'Alquiler', amount: 400000, day: 5, last: '2026-10' }

  it('accepts a rule, with its category, its account and its currency or without them', () => {
    expect(isValidMovementRule(rule)).toBe(true)
    expect(isValidMovementRule({ ...rule, type: 'income', categoryId: 'k1', accountId: 'a1', currency: 'USD' })).toBe(true)
  })

  it('rejects another type, a day the months do not have and a month that is not one', () => {
    expect(isValidMovementRule({ ...rule, type: 'transfer' })).toBe(false)
    expect(isValidMovementRule({ ...rule, day: 0 })).toBe(false)
    expect(isValidMovementRule({ ...rule, day: 32 })).toBe(false)
    expect(isValidMovementRule({ ...rule, last: '2026-13' })).toBe(false)
    expect(isValidMovementRule({ ...rule, amount: 0 })).toBe(false)
    expect(isValidMovementRule({ ...rule, currency: 'EUR' })).toBe(false)
    expect(isValidMovementRule({ ...rule, accountId: '' })).toBe(false)
  })
})
