import { describe, expect, it } from 'vitest'
import {
  balanceHistory,
  goalProgress,
  spendingBalances,
  accountEntries,
  accountLedger,
  accountsSummary,
  currentBalance,
  entriesNet,
  findTransferError,
  moveAccount,
  sortTransfers,
  transfersNet,
  needsUsd,
  touchesPortfolio,
  transferTransactions,
  transferUsd,
  withTransferTransactions,
  dollarName,
  totalDollar,
} from './accounts.js'

describe('the dollar of the total', () => {
  it('is the one saved, or the official one when it is not one of them', () => {
    expect(totalDollar('blue')).toBe('blue')
    expect(totalDollar('ccl')).toBe('ccl')
    expect(totalDollar('card')).toBe('official')
    expect(totalDollar(undefined)).toBe('official')
  })

  it('is named the way a sentence writes it', () => {
    expect(['official', 'blue', 'ccl', 'mep'].map(dollarName)).toEqual(['oficial', 'blue', 'CCL', 'MEP'])
  })
})

const bank = { id: 'a1', name: 'Banco', color: '#60a5fa', currency: 'ARS', balance: 300000 }
const dollars = { id: 'a2', name: 'Dólares', color: '#34d399', currency: 'USD', balance: 500 }
const emergency = { id: 'a3', name: 'Fondo de emergencia', color: '#f87171', currency: 'USD', balance: 200, reserved: true }

describe('accountsSummary', () => {
  it('adds every account in dollars at the rate, apart from what is set aside', () => {
    const summary = accountsSummary([bank, dollars, emergency], 1500)

    expect(summary).toMatchObject({ pesos: 300000, usd: 700, total: 900, reserved: 200, available: 700 })
    expect(summary.items.map((item) => item.value)).toEqual([200, 500, 200])
    expect(summary.items.map((item) => Math.round(item.share))).toEqual([22, 56, 22])
  })

  it('counts a reserved account in pesos at the rate too', () => {
    const summary = accountsSummary([{ ...bank, reserved: true }, dollars], 1000)

    expect(summary).toMatchObject({ total: 800, reserved: 300, available: 500 })
  })

  it('has no total without a rate, only the balances of each currency', () => {
    const summary = accountsSummary([bank, dollars], null)

    expect(summary).toMatchObject({ pesos: 300000, usd: 500, total: null, reserved: null, available: null })
    expect(summary.items[0]).toEqual({ account: bank, balance: 300000, value: null, share: null })
  })

  it('adds everything in pesos when asked to', () => {
    const summary = accountsSummary([bank, dollars, emergency], 1500, 'ARS')

    expect(summary).toMatchObject({ pesos: 300000, usd: 700, total: 1350000, reserved: 300000, available: 1050000 })
    expect(summary.items.map((item) => item.value)).toEqual([300000, 750000, 300000])
    expect(summary.items.map((item) => Math.round(item.share))).toEqual([22, 56, 22])
  })

  it('needs no rate when every account is in the currency of the total', () => {
    expect(accountsSummary([dollars, emergency], null)).toMatchObject({ total: 700, reserved: 200, available: 500 })
    expect(accountsSummary([bank], null, 'ARS')).toMatchObject({ total: 300000, reserved: 0, available: 300000 })
    expect(accountsSummary([bank], null).total).toBe(null)
  })

  it('adds cents without rounding errors, and gives zeros without accounts', () => {
    const cents = [{ ...dollars, balance: 0.1 }, { ...dollars, id: 'a4', balance: 0.2 }]

    expect(accountsSummary(cents, 1500).total).toBe(0.3)
    expect(accountsSummary([], 1500)).toEqual({ pesos: 0, usd: 0, total: 0, reserved: 0, available: 0, items: [] })
    expect(accountsSummary([{ ...dollars, balance: 0 }], 1500).items[0].share).toBe(0)
  })
})

describe('moveAccount', () => {
  const accounts = [bank, dollars, emergency]
  const order = (list) => list.map((account) => account.id)

  it('puts an account before another one, or after it', () => {
    expect(order(moveAccount(accounts, 'a3', 'a1'))).toEqual(['a3', 'a1', 'a2'])
    expect(order(moveAccount(accounts, 'a1', 'a3', true))).toEqual(['a2', 'a3', 'a1'])
    expect(order(moveAccount(accounts, 'a1', 'a3'))).toEqual(['a2', 'a1', 'a3'])
  })

  it('gives the same list back when nothing moves', () => {
    expect(moveAccount(accounts, 'a1', 'a2')).toBe(accounts)
    expect(moveAccount(accounts, 'a2', 'a1', true)).toBe(accounts)
    expect(moveAccount(accounts, 'a1', 'a1')).toBe(accounts)
    expect(moveAccount(accounts, 'a1', 'nope')).toBe(accounts)
  })
})

describe('transfers', () => {
  // Pesos that bought dollars, and dollars put aside.
  const bought = { id: 't1', date: '2026-11-03', fromId: 'a1', toId: 'a2', amount: 150000, received: 100 }
  const saved = { id: 't2', date: '2026-11-05', fromId: 'a2', toId: 'a3', amount: 250.5 }
  const transfers = [bought, saved]

  it('take from one account what they put in the other, each in its currency', () => {
    expect(transfersNet(transfers, 'a1')).toBe(-150000)
    expect(transfersNet(transfers, 'a2')).toBe(-150.5)
    expect(transfersNet(transfers, 'a3')).toBe(250.5)
    expect(currentBalance(bank, transfers)).toBe(150000)
    expect(currentBalance(dollars, transfers)).toBe(349.5)
    expect(currentBalance(emergency, [])).toBe(200)
  })

  it('move money between the accounts without changing what there is in each currency by more than that', () => {
    const summary = accountsSummary([bank, dollars, emergency], 1500, 'USD', transfers)

    expect(summary).toMatchObject({ pesos: 150000, usd: 800, total: 900, reserved: 450.5, available: 449.5 })
    expect(summary.items.map((item) => item.balance)).toEqual([150000, 349.5, 450.5])
    // The saved account comes back as it is, with the balance loaded by hand.
    expect(summary.items[0].account).toBe(bank)
  })

  it('need both accounts, and what arrives only between currencies', () => {
    const accounts = [bank, dollars, emergency]

    expect(findTransferError(bought, accounts)).toBeNull()
    expect(findTransferError(saved, accounts)).toBeNull()
    expect(findTransferError({ ...bought, toId: 'nope' }, accounts)).toMatch(/no existe/)
    expect(findTransferError({ ...bought, received: undefined }, accounts)).toMatch(/otra moneda/)
    expect(findTransferError({ ...saved, received: 250 }, accounts)).toMatch(/misma moneda/)
  })

  it('are listed the newest first, and the last one saved first within a day', () => {
    const sameDay = { ...saved, id: 't3' }
    expect(sortTransfers([bought, saved, sameDay]).map((transfer) => transfer.id)).toEqual(['t3', 't2', 't1'])
  })
})

describe('accountLedger', () => {
  const bought = { id: 't1', date: '2026-11-03', fromId: 'a1', toId: 'a2', amount: 150000, received: 100 }
  const saved = { id: 't2', date: '2026-11-05', fromId: 'a2', toId: 'a3', amount: 250.5 }
  // Saved last, but dated before the others.
  const earlier = { id: 't3', date: '2026-11-01', fromId: 'a3', toId: 'a2', amount: 50 }
  const transfers = [bought, saved, earlier]

  it('lists what came into the account and what left, in order, with the balance each left', () => {
    const ledger = accountLedger(dollars, transfers)

    expect(ledger.movements).toEqual([
      { transfer: earlier, amount: 50, balanceAfter: 550 },
      { transfer: bought, amount: 100, balanceAfter: 650 },
      { transfer: saved, amount: -250.5, balanceAfter: 399.5 },
    ])
    expect(ledger).toMatchObject({ entered: 150, left: 250.5, balance: 399.5 })
    expect(ledger.balance).toBe(currentBalance(dollars, transfers))
  })

  it('counts what left in the currency of the account, and leaves out the transfers of the others', () => {
    expect(accountLedger(bank, transfers)).toEqual({
      movements: [{ transfer: bought, amount: -150000, balanceAfter: 150000 }],
      entered: 0,
      left: 150000,
      balance: 150000,
    })
    expect(accountLedger(bank, [saved])).toEqual({ movements: [], entered: 0, left: 0, balance: 300000 })
  })
})

describe('what goes through an account besides its transfers', () => {
  const transfer = { id: 't1', date: '2026-11-03', fromId: 'a2', toId: 'a1', amount: 10, received: 15000 }
  const payment = { id: 'visa-2026-10', date: '2026-11-02', accountId: 'a1', amount: 120000.5 }
  const expense = { id: 'm1', date: '2026-11-03', type: 'expense', amount: 30000, description: 'Super', accountId: 'a1' }
  const income = { id: 'm2', date: '2026-11-04', type: 'income', amount: 500, description: 'Venta', accountId: 'a1' }
  const loose = { id: 'm3', date: '2026-11-04', type: 'expense', amount: 999, description: 'Kiosco' }
  const entries = accountEntries([payment], [expense, income, loose])

  it('turns payments and movements into entries, leaving out the movements without an account', () => {
    expect(entries).toEqual([
      { id: 'payment-visa-2026-10', date: '2026-11-02', accountId: 'a1', amount: -120000.5, currency: 'ARS', payment },
      { id: 'movement-m1', date: '2026-11-03', accountId: 'a1', amount: -30000, currency: 'ARS', movement: expense },
      { id: 'movement-m2', date: '2026-11-04', accountId: 'a1', amount: 500, currency: 'ARS', movement: income },
    ])
  })

  it('keeps the currency of a payment made in dollars', () => {
    const [entry] = accountEntries([{ ...payment, id: 'visa-2026-10-usd', accountId: 'u1', currency: 'USD', amount: 10 }], [])
    expect(entry).toMatchObject({ accountId: 'u1', amount: -10, currency: 'USD' })
  })

  it('moves the balance of its account, and of no other', () => {
    expect(entriesNet(entries, 'a1')).toBe(-149500.5)
    expect(entriesNet(entries, 'a2')).toBe(0)
    expect(currentBalance(bank, [transfer], entries)).toBe(165499.5)
    expect(currentBalance(dollars, [transfer], entries)).toBe(490)
    expect(accountsSummary([bank, dollars], 1500, 'ARS', [transfer], entries)).toMatchObject({
      pesos: 165499.5,
      usd: 490,
    })
  })

  it('is listed among its movements, after the transfers of the same day', () => {
    expect(accountLedger(bank, [transfer], entries)).toEqual({
      movements: [
        { entry: entries[0], amount: -120000.5, balanceAfter: 179999.5 },
        { transfer, amount: 15000, balanceAfter: 194999.5 },
        { entry: entries[1], amount: -30000, balanceAfter: 164999.5 },
        { entry: entries[2], amount: 500, balanceAfter: 165499.5 },
      ],
      entered: 15500,
      left: 150000.5,
      balance: 165499.5,
    })
  })
})

describe('an account tied to the portfolio', () => {
  const crypto = { id: 'a4', name: 'Cripto', color: '#fbbf24', currency: 'USD', balance: 50, portfolio: 'crypto' }
  const transfer = { id: 't1', date: '2026-11-03', fromId: 'a2', toId: 'a4', amount: 100 }
  const linked = { stock: 1000, crypto: 250.456 }

  it('has what its part of the portfolio is worth, whatever was loaded and whatever moved', () => {
    expect(currentBalance(crypto, [transfer], [], linked)).toBe(250.46)
    expect(currentBalance({ ...crypto, portfolio: 'stock' }, [], [], linked)).toBe(1000)
    // The account the money left does go down.
    expect(currentBalance(dollars, [transfer], [], linked)).toBe(400)
  })

  it('has 0 while the value of the portfolio is not known', () => {
    expect(currentBalance(crypto, [transfer])).toBe(0)
  })

  it('in pesos, has that value at the dollar it names, and nothing known without its rate', () => {
    const pesos = { ...crypto, currency: 'ARS', dollar: 'ccl' }
    const rates = { ccl: 1200, official: 1000, mep: null }
    expect(currentBalance(pesos, [], [], { ...linked, rates })).toBe(300547.2)
    expect(currentBalance({ ...pesos, dollar: 'official' }, [], [], { ...linked, rates })).toBe(250456)
    expect(currentBalance({ ...pesos, dollar: 'mep' }, [], [], { ...linked, rates })).toBe(null)
    expect(currentBalance(pesos, [], [], linked)).toBe(null)

    // The total turns its pesos into dollars at the rate of the total, as any account in pesos.
    const summary = accountsSummary([dollars, pesos], 1000, 'USD', [], [], { ...linked, rates })
    expect(summary).toMatchObject({ pesos: 300547.2, usd: 500, total: 800.55 })
    const unknown = accountsSummary([dollars, pesos], 1000, 'USD', [], [], linked)
    expect(unknown).toMatchObject({ pesos: 0, usd: 500, total: null, available: null })
    expect(unknown.items[1]).toMatchObject({ balance: null, value: null, share: null })
  })

  it('counts in the total with that value', () => {
    const summary = accountsSummary([dollars, crypto], null, 'USD', [transfer], [], linked)
    expect(summary).toMatchObject({ usd: 650.46, total: 650.46 })
    expect(summary.items[1]).toMatchObject({ account: crypto, balance: 250.46, value: 250.46 })
  })
})

describe('the side of a transfer in the portfolio', () => {
  const pesos = { id: 'p', name: 'Banco', color: '#60a5fa', currency: 'ARS', balance: 0 }
  const usd = { id: 'u', name: 'Dólares', color: '#60a5fa', currency: 'USD', balance: 0 }
  // The stocks part in pesos, at the CCL, and the crypto part in dollars.
  const stocks = { id: 's', name: 'Inversiones', color: '#60a5fa', currency: 'ARS', balance: 0, portfolio: 'stock', dollar: 'ccl' }
  const crypto = { id: 'c', name: 'Cripto', color: '#60a5fa', currency: 'USD', balance: 0, portfolio: 'crypto' }
  const all = [pesos, usd, stocks, crypto]
  const transfer = (fields) => ({ id: 't1', date: '2026-11-10', amount: 100, ...fields })

  it('knows its dollars: what left or reached an account in dollars, or what it says', () => {
    expect(transferUsd(transfer({ fromId: 'u', toId: 'c', amount: 2300 }), all)).toBe(2300)
    expect(transferUsd(transfer({ fromId: 'p', toId: 'c', amount: 150000, received: 100 }), all)).toBe(100)
    expect(transferUsd(transfer({ fromId: 'p', toId: 's', amount: 150000, usd: 98.5 }), all)).toBe(98.5)
    expect(transferUsd(transfer({ fromId: 'p', toId: 's', amount: 150000 }), all)).toBeNull()
    expect(transferUsd(transfer({ fromId: 'gone', toId: 's' }), all)).toBeNull()
  })

  it('asks for its dollars only between two accounts in pesos, one of them tied', () => {
    expect(needsUsd(transfer({ fromId: 'p', toId: 's' }), all)).toBe(true)
    expect(needsUsd(transfer({ fromId: 's', toId: 'p' }), all)).toBe(true)
    expect(needsUsd(transfer({ fromId: 'u', toId: 's' }), all)).toBe(false)
    expect(needsUsd(transfer({ fromId: 'p', toId: 'u' }), all)).toBe(false)
    expect(touchesPortfolio(transfer({ fromId: 'p', toId: 'u' }), all)).toBe(false)
    expect(touchesPortfolio(transfer({ fromId: 'u', toId: 'c' }), all)).toBe(true)
  })

  it('loads a purchase of USDT with new money when it goes into the crypto part', () => {
    expect(transferTransactions(transfer({ fromId: 'u', toId: 'c', amount: 2300 }), all)).toEqual([
      { id: 'transfer-t1', date: '2026-11-10', type: 'buy', symbol: 'USDT', quantity: 2300, price: 1, fee: 0, funding: 'external' },
    ])
  })

  it('loads a deposit when it goes into the stocks part, and a withdrawal when it leaves it', () => {
    expect(transferTransactions(transfer({ fromId: 'p', toId: 's', amount: 150000, usd: 98.5 }), all)).toEqual([
      { id: 'transfer-t1', date: '2026-11-10', type: 'deposit', amount: 98.5 },
    ])
    expect(transferTransactions(transfer({ fromId: 's', toId: 'u', amount: 150000, received: 100 }), all)).toEqual([
      { id: 'transfer-t1', date: '2026-11-10', type: 'withdrawal', amount: 100 },
    ])
  })

  it('sells the USDT and withdraws the cash when it leaves the crypto part', () => {
    expect(transferTransactions(transfer({ fromId: 'c', toId: 'u', amount: 40 }), all)).toEqual([
      { id: 'transfer-t1', date: '2026-11-10', type: 'sell', symbol: 'USDT', quantity: 40, price: 1, fee: 0, proceeds: 'cash' },
      { id: 'transfer-t1-2', date: '2026-11-10', type: 'withdrawal', amount: 40 },
    ])
  })

  it('moves the money inside the portfolio from one part to the other', () => {
    expect(transferTransactions(transfer({ fromId: 's', toId: 'c', amount: 150000, received: 100 }), all)).toEqual([
      { id: 'transfer-t1', date: '2026-11-10', type: 'buy', symbol: 'USDT', quantity: 100, price: 1, fee: 0, funding: 'cash' },
    ])
    expect(transferTransactions(transfer({ fromId: 'c', toId: 's', amount: 100, received: 150000 }), all)).toEqual([
      { id: 'transfer-t1', date: '2026-11-10', type: 'sell', symbol: 'USDT', quantity: 100, price: 1, fee: 0, proceeds: 'cash' },
    ])
  })

  it('loads nothing outside the portfolio, or while its dollars are missing', () => {
    expect(transferTransactions(transfer({ fromId: 'p', toId: 'u', received: 1 }), all)).toEqual([])
    expect(transferTransactions(transfer({ fromId: 'p', toId: 's' }), all)).toEqual([])
  })

  it('puts the transactions of a transfer where the old ones were, or at the end', () => {
    const other = { id: 'x', date: '2026-11-10', type: 'deposit', amount: 5 }
    const last = { id: 'y', date: '2026-11-10', type: 'deposit', amount: 7 }
    const sale = { id: 'transfer-t1', type: 'sell' }
    const out = { id: 'transfer-t1-2', type: 'withdrawal' }
    const deposit = { id: 'transfer-t1', type: 'deposit' }
    expect(withTransferTransactions([other], 't1', [deposit])).toEqual([other, deposit])
    expect(withTransferTransactions([other, sale, out, last], 't1', [deposit])).toEqual([other, deposit, last])
    expect(withTransferTransactions([other, deposit, last], 't1', [])).toEqual([other, last])
    // One of another transfer whose id starts the same is not touched.
    const longer = { id: 'transfer-t12', type: 'deposit' }
    expect(withTransferTransactions([longer], 't1', [])).toEqual([longer])
    const untouched = [other]
    expect(withTransferTransactions(untouched, 't1', [])).toBe(untouched)
  })

  it('lets a transfer say its dollars only between two accounts in pesos', () => {
    expect(findTransferError(transfer({ fromId: 'p', toId: 's', usd: 98.5 }), all)).toBeNull()
    expect(findTransferError(transfer({ fromId: 'u', toId: 'c', usd: 100 }), all)).toMatch(/dólares/)
  })
})

describe('spendingBalances', () => {
  it('gives what each account to spend from has, and what they add up to in each currency', () => {
    const broker = { id: 'a9', name: 'Broker', color: '#a78bfa', currency: 'USD', balance: 9999, portfolio: 'stock' }
    const transfers = [{ id: 't1', date: '2026-11-02', fromId: 'a1', toId: 'a2', amount: 150000, received: 100 }]
    const entries = [
      { id: 'movement-m1', date: '2026-11-03', accountId: 'a1', amount: -20000.5 },
      { id: 'movement-m2', date: '2026-11-04', accountId: 'a3', amount: 50 },
    ]

    const result = spendingBalances([bank, dollars, emergency, broker], transfers, entries)

    expect(result.accounts.map(({ account, balance }) => [account.id, balance])).toEqual([
      ['a1', 129999.5],
      ['a2', 600],
    ])
    expect(result.pesos).toBe(129999.5)
    expect(result.usd).toBe(600)
  })

  it('adds up to nothing without accounts', () => {
    expect(spendingBalances([])).toEqual({ accounts: [], pesos: 0, usd: 0 })
  })
})

describe('goalProgress', () => {
  const fund = { ...emergency, goal: 1000 }

  it('says how much of the goal the account has, and what is missing', () => {
    expect(goalProgress(fund, 250.5)).toEqual({ goal: 1000, share: 25.05, left: 749.5, reached: false })
  })

  it('stops at the goal once it got there, and at 0 below it', () => {
    expect(goalProgress(fund, 1200)).toEqual({ goal: 1000, share: 100, left: 0, reached: true })
    expect(goalProgress(fund, -50)).toMatchObject({ share: 0, left: 1050, reached: false })
  })

  it('has nothing to say without a goal, or without a balance', () => {
    expect(goalProgress(emergency, 250)).toBeNull()
    expect(goalProgress(fund, null)).toBeNull()
  })
})

describe('balanceHistory', () => {
  const transfers = [{ id: 't1', date: '2026-11-03', fromId: 'a1', toId: 'a2', amount: 150000, received: 100 }]
  const entries = [
    { id: 'movement-m1', date: '2026-11-03', accountId: 'a1', amount: -20000.5 },
    { id: 'movement-m2', date: '2026-11-05', accountId: 'a1', amount: 1000 },
  ]

  it('gives what each account had each day, from the day before its first movement', () => {
    expect(balanceHistory([bank, dollars], transfers, entries, '2026-11-05')).toEqual([
      { date: '2026-11-02', balances: { a1: 300000, a2: 500 } },
      { date: '2026-11-03', balances: { a1: 129999.5, a2: 600 } },
      { date: '2026-11-04', balances: { a1: 129999.5, a2: 600 } },
      { date: '2026-11-05', balances: { a1: 130999.5, a2: 600 } },
    ])
  })

  it('ends at what each account has today', () => {
    const history = balanceHistory([bank, dollars], transfers, entries, '2026-12-01')
    const last = history.at(-1)
    expect(last.date).toBe('2026-12-01')
    expect(last.balances.a1).toBe(currentBalance(bank, transfers, entries))
    expect(last.balances.a2).toBe(currentBalance(dollars, transfers, entries))
  })

  it('goes no further back than the days asked, with what moved before already in', () => {
    const history = balanceHistory([bank, dollars], transfers, entries, '2026-11-05', 1)
    expect(history).toEqual([
      { date: '2026-11-04', balances: { a1: 129999.5, a2: 600 } },
      { date: '2026-11-05', balances: { a1: 130999.5, a2: 600 } },
    ])
  })

  it('leaves out the accounts tied to the portfolio, and has nothing without movements', () => {
    const broker = { id: 'a9', name: 'Broker', color: '#a78bfa', currency: 'USD', balance: 0, portfolio: 'stock' }
    const toBroker = [{ id: 't2', date: '2026-11-03', fromId: 'a2', toId: 'a9', amount: 100 }]
    expect(balanceHistory([dollars, broker], toBroker, [], '2026-11-03')).toEqual([
      { date: '2026-11-02', balances: { a2: 500 } },
      { date: '2026-11-03', balances: { a2: 400 } },
    ])
    expect(balanceHistory([bank, dollars], [], [], '2026-11-05')).toEqual([])
  })
})
