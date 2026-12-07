import { describe, expect, it } from 'vitest'
import { formatARS } from './format.js'
import {
  ARS_TRADE,
  availableHint,
  derivedField,
  emptyForm,
  setTradeField,
  toForm,
  transactionHint,
} from './transactionForm.js'

const blank = emptyForm({ type: 'buy', date: '2026-11-05', time: '14:30', funding: 'cash' })

describe('the tied fields of a trade', () => {
  it('starts calculating the total from the quantity and the price', () => {
    expect(derivedField(blank)).toBe('total')
    const form = setTradeField(setTradeField(blank, 'quantity', '2'), 'price', '150')
    expect(form.total).toBe('300')
  })

  it('calculates the price from the quantity and what was paid', () => {
    const form = setTradeField(setTradeField(blank, 'quantity', '4'), 'total', '1000')
    expect(derivedField(form)).toBe('price')
    expect(form.price).toBe('250')
  })

  it('calculates the quantity from the price and what was paid', () => {
    const form = setTradeField(setTradeField(blank, 'price', '50'), 'total', '125')
    expect(derivedField(form)).toBe('quantity')
    expect(form.quantity).toBe('2.5')
  })

  it('leaves the calculated field empty until the other two are valid', () => {
    expect(setTradeField(blank, 'quantity', '2').total).toBe('')
    const form = setTradeField(setTradeField(blank, 'quantity', '2'), 'price', '150')
    expect(setTradeField(form, 'price', '').total).toBe('')
  })

  it('ties the fields in pesos on their own, without touching the ones in dollars', () => {
    const form = setTradeField(setTradeField(blank, 'quantity', '120', ARS_TRADE), 'total', '2400000', ARS_TRADE)
    expect(derivedField(form, ARS_TRADE)).toBe('price')
    expect(form.arsPrice).toBe('20000')
    expect(form).toMatchObject({ quantity: '', price: '', total: '' })
  })
})

describe('emptyForm / toForm', () => {
  it('starts a new transaction on the price of its asset', () => {
    const form = emptyForm({ type: 'sell', date: '2026-11-05', time: '09:00', price: '42.5', funding: 'external' })
    expect(form).toMatchObject({ type: 'sell', date: '2026-11-05', time: '09:00', price: '42.5', funding: 'external' })
    expect(form).toMatchObject({ proceeds: 'cash', payout: null, priceIn: null, oldShares: '1', quantity: '' })
  })

  it('fills the form with a saved trade, in dollars and with its total', () => {
    const form = toForm({
      id: 'a',
      date: '2026-01-07T14:30',
      type: 'buy',
      symbol: 'YPF',
      quantity: 15,
      price: 20,
      fee: 0,
      funding: 'cash',
    })
    expect(form).toMatchObject({ date: '2026-01-07', time: '14:30', quantity: '15', price: '20', total: '300', fee: '' })
    expect(form).toMatchObject({ funding: 'cash', proceeds: 'cash', priceIn: 'usd' })
  })

  it('fills the form with a transaction without a time, and tells how an income was paid', () => {
    expect(toForm({ id: 'a', date: '2026-01-07', type: 'deposit', amount: 500 })).toMatchObject({ time: '', amount: '500' })
    expect(toForm({ id: 'b', date: '2026-01-07', type: 'income', symbol: 'SPY', amount: 3.5 }).payout).toBe('cash')
    expect(toForm({ id: 'c', date: '2026-01-07', type: 'income', symbol: 'ETH', quantity: 0.01 }).payout).toBe('asset')
    expect(toForm({ id: 'd', date: '2026-01-07', type: 'split', symbol: 'AAPL', newShares: 4, oldShares: 1 })).toMatchObject({
      newShares: '4',
      oldShares: '1',
    })
  })
})

describe('transactionHint', () => {
  it('says where the money of a sale goes', () => {
    expect(transactionHint({ type: 'sell', gross: 1000, fee: 2.5, proceeds: 'cash' })).toBe(
      'Se acreditan $997.50 en tu efectivo USD.',
    )
    expect(transactionHint({ type: 'sell', gross: 1000, fee: 2.5, proceeds: 'usdt' })).toBe(
      'Recibís 997.5 USDT; tu efectivo no cambia.',
    )
    expect(transactionHint({ type: 'sell', gross: 0, proceeds: 'cash' })).toBe('')
  })

  it('says what a buy is paid with', () => {
    expect(transactionHint({ type: 'buy', funding: 'external' })).toBe('Cuenta como plata nueva que entra al portfolio.')
    expect(transactionHint({ type: 'buy', gross: 0, funding: 'cash' })).toBe('')
    expect(transactionHint({ type: 'buy', gross: 300, fee: 1, funding: 'cash', cashBalance: 500 })).toBe(
      'Se descuentan $301.00 de tu efectivo ($500.00 disponible).',
    )
    expect(transactionHint({ type: 'buy', gross: 300, fee: 1, funding: 'usdt', usdtHeld: 1250.5 })).toBe(
      'Se descuentan 301 USDT (1,250.5 disponibles); tu efectivo no cambia.',
    )
  })

  it('warns when the cash is not enough, but not over a cent of rounding', () => {
    expect(transactionHint({ type: 'buy', gross: 600, fee: 0, funding: 'cash', cashBalance: 500 })).toBe(
      'Se descuentan $600.00 de tu efectivo ($500.00 disponible). No alcanza: faltan $100.00.',
    )
    expect(transactionHint({ type: 'buy', gross: 500.004, fee: 0, funding: 'cash', cashBalance: 500 })).not.toMatch(/No alcanza/)
  })

  it('shows the cash in pesos too for an order entered in pesos', () => {
    const hint = transactionHint({ type: 'buy', gross: 100, fee: 0, funding: 'cash', cashBalance: 40, ccl: 1500 })
    expect(hint).toBe(
      `Se descuentan $100.00 (≈ ${formatARS(150000)}) de tu efectivo ($40.00 (≈ ${formatARS(60000)}) disponible).` +
        ` No alcanza: faltan $60.00 (≈ ${formatARS(90000)}).`,
    )
  })

  it('tells an income in cash from one in kind', () => {
    expect(transactionHint({ type: 'income' })).toMatch(/^Dividendos o intereses: suman a tu efectivo/)
    expect(transactionHint({ type: 'income', paidInKind: true, receivedSymbol: 'NEXO' })).toMatch(/suman NEXO con costo 0/)
    expect(transactionHint({ type: 'income', paidInKind: true })).toMatch(/suman unidades del activo con costo 0/)
  })

  it('says how a split leaves the holding', () => {
    const holding = { quantity: 10, avgCost: 200 }
    const split = { newShares: 4, oldShares: 1 }
    expect(transactionHint({ type: 'split', split, symbol: 'AAPL', holding })).toBe(
      'Pasás de 10 a 40 AAPL, y el PPC de $200.00 a $50.00. No mueve plata.',
    )
    // A reverse split.
    expect(transactionHint({ type: 'split', split: { newShares: 1, oldShares: 10 }, symbol: 'AAPL', holding })).toBe(
      'Pasás de 10 a 1 AAPL, y el PPC de $200.00 a $2,000.00. No mueve plata.',
    )
  })

  it('shows only the ratio of a split without a holding or while editing it', () => {
    const split = { newShares: 4, oldShares: 1 }
    const ratioOnly = 'La cantidad se multiplica por 4 y el PPC se divide por lo mismo. No mueve plata.'
    expect(transactionHint({ type: 'split', split, symbol: 'AAPL' })).toBe(ratioOnly)
    expect(transactionHint({ type: 'split', split, symbol: 'AAPL', holding: { quantity: 10, avgCost: 200 }, editing: true })).toBe(
      ratioOnly,
    )
  })

  it('explains a split while its numbers are not there yet', () => {
    const general = 'Cambia la cantidad y el PPC en la misma proporción. No mueve plata.'
    expect(transactionHint({ type: 'split', split: { newShares: 0, oldShares: 1 } })).toBe(general)
    expect(transactionHint({ type: 'split', split: { newShares: 2, oldShares: 2 } })).toBe(general)
  })

  it('says what a deposit and a withdrawal do to the cash', () => {
    expect(transactionHint({ type: 'deposit' })).toBe('Suma a tu efectivo y cuenta como plata nueva que entra al portfolio.')
    expect(transactionHint({ type: 'withdrawal', cashBalance: 1234.5 })).toBe('Resta de tu efectivo ($1,234.50 disponible).')
  })
})

describe('availableHint', () => {
  it('says how much there is to use', () => {
    expect(availableHint({ symbol: 'ETH', held: 1.5 })).toBe('Tenés 1.5 ETH disponibles.')
    expect(availableHint({ symbol: 'ETH' })).toBe('Tenés 0 ETH disponibles.')
  })

  it('adds the Argentine units for an order in pesos, once the ratio is known', () => {
    expect(availableHint({ symbol: 'MELI', held: 0.5, local: { ratio: 120, label: 'CEDEARs' } })).toBe(
      'Tenés 0.5 MELI disponibles (60 CEDEARs).',
    )
    expect(availableHint({ symbol: 'MELI', held: 0.5, local: { ratio: 0, label: 'CEDEARs' } })).toBe('Tenés 0.5 MELI disponibles.')
  })

  it('says that an asset is new to the catalog', () => {
    expect(availableHint({ symbol: 'NVDA', isNew: true })).toBe('NVDA es nuevo: se va a agregar a tu catálogo de activos.')
  })
})
