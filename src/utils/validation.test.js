import { describe, expect, it } from 'vitest'
import {
  isValidAsset,
  isValidCard,
  isValidCardExpense,
  isValidCategory,
  isValidSettings,
  isValidSnapshot,
  isValidTransaction,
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

describe('isValidSnapshot', () => {
  it('accepts a total with or without its split by type', () => {
    expect(isValidSnapshot({ timestamp: '2026-11-12T10:00:00.000Z', value: 10 })).toBe(true)
    expect(isValidSnapshot({ timestamp: '2026-11-12T10:00:00.000Z', value: 10, byType: { crypto: 4, stock: 6 } })).toBe(true)
  })

  it('rejects a bad timestamp or a value that is not a number', () => {
    expect(isValidSnapshot({ timestamp: 'ayer', value: 10 })).toBe(false)
    expect(isValidSnapshot({ timestamp: '2026-11-12T10:00:00.000Z', value: '10' })).toBe(false)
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

describe('isValidCategory', () => {
  const category = { id: 'k1', name: 'Supermercado', color: '#4ade80', icon: 'shopping-cart', kind: 'expense' }

  it('accepts a category of expenses or of income', () => {
    expect(isValidCategory(category)).toBe(true)
    expect(isValidCategory({ ...category, kind: 'income', icon: 'banknote' })).toBe(true)
    expect(isValidCategory({ ...category, parentId: 'k0' })).toBe(true)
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
