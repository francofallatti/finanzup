import { describe, expect, it } from 'vitest'
import {
  BACKUP_KINDS,
  backupFileName,
  backupFingerprint,
  backupKind,
  backupToBudget,
  budgetToBackup,
  findBackupError,
  parseAnyBackupCsv,
  parseBackupCsv,
  parseFullBackupCsv,
  summarizeFullRestore,
  summarizeRestore,
  toBackupCsv,
  toFullBackupCsv,
} from './backup.js'

const TODAY = '2026-11-12'

const assets = [
  { symbol: 'USDT', name: 'Tether', type: 'crypto', category: 'Stablecoin', color: '#2dd4bf', price: 1, change24h: 0.01 },
  { symbol: 'ETH', name: 'Ethereum', type: 'crypto', category: '', color: '#818cf8', price: 2000, change24h: -1.5 },
  { symbol: 'NEXO', name: 'Nexo', type: 'crypto', color: '#60a5fa', price: 1.25, change24h: 0 },
  {
    symbol: 'YPF',
    name: 'YPF S.A., "la petrolera"',
    type: 'stock',
    category: 'Energy',
    color: '#38bdf8',
    price: 30,
    change24h: 2,
    ratio: 10,
    localSymbol: 'YPFD',
  },
]

// One of every shape a transaction can have.
const transactions = [
  { id: 'dep-1', date: '2026-01-05', type: 'deposit', amount: 5000 },
  { id: 'buy-1', date: '2026-01-06', type: 'buy', symbol: 'ETH', quantity: 0.12345678, price: 2500, fee: 0.5, funding: 'cash' },
  { id: 'buy-2', date: '2026-01-07T14:30', type: 'buy', symbol: 'YPF', quantity: 15, price: 28.5, fee: 0, funding: 'external' },
  { id: 'split-1', date: '2026-02-01', type: 'split', symbol: 'YPF', newShares: 4, oldShares: 1 },
  { id: 'sell-1', date: '2026-03-01', type: 'sell', symbol: 'ETH', quantity: 0.1, price: 3600, fee: 0.1, proceeds: 'usdt' },
  { id: 'buy-3', date: '2026-03-02', type: 'buy', symbol: 'NEXO', quantity: 100, price: 1.2, fee: 0, funding: 'usdt' },
  { id: 'inc-1', date: '2026-04-01', type: 'income', symbol: 'YPF', amount: 3.5 },
  { id: 'inc-2', date: '2026-04-02', type: 'income', symbol: 'NEXO', quantity: 0.00000012, source: 'ETH' },
  { id: 'wd-1', date: '2026-05-01', type: 'withdrawal', amount: 100 },
]

const targets = [
  { kind: 'type', key: 'stock', percent: 62.5 },
  { kind: 'type', key: 'crypto', percent: 37.5 },
]

const data = { assets, transactions, targets }

const cards = [
  { id: 'c1', name: 'Visa "oro", banco', limit: 1500000, color: '#60a5fa', last4: '0042' },
  {
    id: 'c2',
    name: 'Master',
    limit: 800000.5,
    color: '#f87171',
    closingDay: 25,
    dueDay: 5,
    statements: [{ month: '2026-10', closing: '2026-10-28', due: '2026-11-06' }],
    payments: [{ month: '2026-10', date: '2026-11-02', pesos: 1000.5, usd: 0, dollar: 'other', rate: 1480.5 }],
    dollar: 'official',
  },
]
const expenses = [
  { id: 'e1', cardId: 'c1', date: '2026-10-15', description: 'Super', amount: 1200.5, installments: 1, categoryId: 'cat-supermercado' },
  { id: 'e2', cardId: 'c2', date: '2026-10-20', description: 'Pasajes, ida y vuelta', amount: 300, installments: 6, currency: 'USD' },
]
// A subscription in dollars and its last charge.
const recurring = [
  { id: 'r1', cardId: 'c2', description: 'Nube, "plan familiar"', amount: 4.5, currency: 'USD', categoryId: 'cat-servicios', day: 31, last: '2026-10' },
  { id: 'r2', cardId: 'c1', description: 'Internet', amount: 25000, day: 5, last: '2026-09' },
]
const cardData = {
  cards,
  expenses: [
    ...expenses,
    { ...expenses[1], id: 'r1-2026-10', installments: 1, recurringId: 'r1' },
    // One imported from a statement.
    { ...expenses[1], id: 'imp-1', statementText: 'PAYU*AR*TAXI', voucher: '004411' },
  ],
  recurring,
  spending: [{ monthly: 400000 }],
}

describe('the backup of the cards', () => {
  it('rebuilds exactly the cards and their expenses', () => {
    expect(parseBackupCsv(toBackupCsv(cardData))).toEqual(cardData)
    expect(parseBackupCsv(toBackupCsv({ cards: [], expenses: [] }))).toEqual({ cards: [], expenses: [], recurring: [], spending: [] })
  })

  it('is a file apart from the portfolio one: neither carries the other', () => {
    expect(backupKind(cardData)).toBe('cards')
    expect(backupKind(data)).toBe('portfolio')
    expect(toBackupCsv(cardData)).not.toMatch(/symbol|asset/)
    expect(toBackupCsv(data).split('\r\n')[0]).not.toMatch(/cardId|statements/)
    expect(backupKind(parseBackupCsv(toBackupCsv(data)))).toBe('portfolio')
    expect(backupFileName(new Date(2026, 10, 5), 'cards')).toBe('cards-backup-2026-11-05.csv')
  })

  it('rejects a row of the portfolio in a file of the cards', () => {
    const lines = toBackupCsv(cardData).trimEnd().split('\r\n')
    lines[1] = lines[1].replace('card', 'asset')
    expect(() => parseBackupCsv(lines.join('\r\n'))).toThrow(/no es un tipo de registro conocido/)
  })

  it('accepts consistent cards and rejects the ones that are not', () => {
    expect(findBackupError(cardData, TODAY)).toBeNull()
    expect(findBackupError({ cards }, TODAY)).toMatch(/tarjetas con sus gastos/)
    expect(findBackupError({ ...data, ...cardData }, TODAY)).toMatch(/mezcla/)
    expect(findBackupError({ ...cardData, cards: [{ ...cards[0], limit: 0 }, cards[1]] }, TODAY)).toMatch(/datos inválidos/)
    expect(findBackupError({ ...cardData, expenses: [{ ...expenses[0], installments: 0 }] }, TODAY)).toMatch(
      /datos inválidos/,
    )
    expect(findBackupError({ ...cardData, cards: [cards[0], cards[0], cards[1]] }, TODAY)).toMatch(/tarjeta repetida/)
    expect(findBackupError({ ...cardData, expenses: [expenses[0], expenses[0]] }, TODAY)).toMatch(/gasto repetido/)
    expect(findBackupError({ ...cardData, cards: [cards[0]] }, TODAY)).toMatch(/tarjeta que no está/)
    expect(findBackupError({ ...cardData, recurring: [{ ...recurring[0], day: 32 }] }, TODAY)).toMatch(/se repite/)
    expect(findBackupError({ ...cardData, recurring: [{ ...recurring[0], cardId: 'gone' }] }, TODAY)).toMatch(/se repite/)
    expect(findBackupError({ ...cardData, spending: [{ monthly: 0 }] }, TODAY)).toMatch(/límite de gasto/)
    expect(findBackupError({ ...cardData, spending: [{ monthly: 1 }, { monthly: 2 }] }, TODAY)).toMatch(/límite de gasto/)
  })

  it('compares the cards and the expenses with the ones there are', () => {
    const summary = summarizeRestore({ cards: [cards[0]], expenses: [] }, cardData)
    expect(summary).toEqual({
      cards: { total: 2, added: 1, changed: 0, removed: 0 },
      expenses: { total: 4, added: 4, changed: 0, removed: 0 },
      recurring: { total: 2, added: 2, changed: 0, removed: 0 },
      spending: { total: 1, added: 1, changed: 0, removed: 0 },
    })
  })
})

const categories = [
  { id: 'k1', name: 'Supermercado', color: '#4ade80', icon: 'shopping-cart', kind: 'expense', keywords: ['Coto', 'Día, "el chino"'] },
  { id: 'k2', name: 'Sueldo, "el fijo"', color: '#60a5fa', icon: 'banknote', kind: 'income', archived: true },
  { id: 'k3', name: 'Verdulería', color: '#4ade80', icon: 'shopping-cart', kind: 'expense', parentId: 'k1' },
]

// The names of the shops go in the backup of the categories.
const merchants = [
  { id: 'm1', name: 'Uber', patterns: ['UBER', 'PAYU*AR*UBER, "SA"'] },
  { id: 'm2', name: 'Bazar casa', patterns: ['Bazar del Centro'] },
]

describe('the backup of the categories', () => {
  it('rebuilds exactly the categories and the names of the shops, in a file of its own', () => {
    const csv = toBackupCsv({ categories, merchants })
    expect(csv.split('\r\n')[0]).toBe('record,id,name,color,icon,kind,parentId,keywords,archived,patterns')
    expect(parseBackupCsv(csv)).toEqual({ categories, merchants })
    expect(parseBackupCsv(toBackupCsv({ categories }))).toEqual({ categories, merchants: [] })
    expect(parseBackupCsv(toBackupCsv({ categories: [] }))).toEqual({ categories: [], merchants: [] })
    expect(backupKind({ merchants })).toBe('categories')
    expect(backupKind({ categories })).toBe('categories')
    expect(backupFileName(new Date(2026, 10, 5), 'categories')).toBe('categories-backup-2026-11-05.csv')
    // The other files are still told apart from it.
    expect(backupKind(parseBackupCsv(toBackupCsv(cardData)))).toBe('cards')
    expect(backupKind(parseBackupCsv(toBackupCsv(data)))).toBe('portfolio')
  })

  it('reads a file exported before there were subcategories, keywords or archived ones', () => {
    const [{ keywords, ...main }] = categories
    const old = ['record,id,name,color,icon,kind', 'category,k1,Supermercado,#4ade80,shopping-cart,expense', 'end,1,,,,', '']
    expect(parseBackupCsv(old.join('\n'))).toEqual({ categories: [main], merchants: [] })
  })

  it('accepts valid categories and rejects the ones that are not', () => {
    expect(findBackupError({ categories }, TODAY)).toBeNull()
    expect(findBackupError({ categories: [] }, TODAY)).toBeNull()
    expect(findBackupError({ categories: [...categories, { ...categories[2], id: 'k9', name: 'Almacén', keywords: ['coto'] }] }, TODAY)).toMatch(
      /"coto" ya es una palabra clave de Supermercado/i,
    )
    expect(findBackupError({ categories: [{ ...categories[0], icon: 'not-an-icon' }] }, TODAY)).toMatch(/Supermercado/)
    expect(findBackupError({ categories: [categories[0], categories[0]] }, TODAY)).toMatch(/repetida/)
    expect(findBackupError({ categories: [categories[1], categories[2]] }, TODAY)).toMatch(/Verdulería.*no existe/)
    expect(findBackupError({ ...cardData, categories }, TODAY)).toMatch(/mezcla/)
  })

  it('accepts valid names of shops and rejects the ones that are not', () => {
    expect(findBackupError({ categories, merchants }, TODAY)).toBeNull()
    expect(findBackupError({ categories, merchants: [{ ...merchants[0], patterns: [] }] }, TODAY)).toMatch(/comercio Uber/)
    expect(findBackupError({ categories, merchants: [merchants[0], merchants[0]] }, TODAY)).toMatch(/comercio repetido/)
    expect(findBackupError({ categories, merchants: [...merchants, { id: 'm3', name: 'Viajes', patterns: ['uber'] }] }, TODAY)).toMatch(
      /"uber" ya es un texto de Viajes/,
    )
    expect(findBackupError({ categories, merchants: [...merchants, { id: 'm3', name: 'uber', patterns: ['DIDI'] }] }, TODAY)).toMatch(/se llama uber/i)
  })

  it('compares the categories with the ones there are', () => {
    const current = { categories: [{ ...categories[0], name: 'Súper' }, { ...categories[1], id: 'k9' }] }
    expect(summarizeRestore(current, { categories })).toEqual({
      categories: { total: 3, added: 2, changed: 1, removed: 1 },
      merchants: { total: 0, added: 0, changed: 0, removed: 0 },
    })
  })
})

const accounts = [
  { id: 'a1', name: 'Banco', color: '#60a5fa', currency: 'ARS', balance: 300000.5, icon: 'landmark', portfolio: 'stock', dollar: 'ccl' },
  { id: 'a2', name: 'Fondo, "el intocable"', color: '#f87171', currency: 'USD', balance: 0, reserved: true, goal: 2500.5 },
]

// Pesos that bought dollars, and a transfer between two accounts in the same currency.
const transfers = [
  { id: 't1', date: '2026-11-03', fromId: 'a1', toId: 'a2', amount: 150000, received: 100.5 },
  { id: 't2', date: '2026-11-05', fromId: 'a2', toId: 'a3', amount: 40 },
]
const accountData = {
  accounts: [...accounts, { id: 'a3', name: 'Cripto', color: '#34d399', currency: 'USD', balance: -10, portfolio: 'crypto' }],
  transfers,
}

describe('the backup of the expense manager', () => {
  const movements = [
    { id: 'm1', date: '2026-11-03', type: 'expense', amount: 1200.5, description: 'Verdulería, "la de la esquina"', categoryId: 'c1', accountId: 'a1' },
    { id: 'm2', date: '2026-11-05', type: 'income', amount: 50, description: 'Venta', accountId: 'a2', currency: 'USD' },
    { id: 'm3', date: '2026-11-06', type: 'expense', amount: 300, description: 'Café' },
  ]

  it('rebuilds exactly the movements, in a file of its own', () => {
    expect(parseBackupCsv(toBackupCsv({ movements }))).toEqual({ movements, repeating: [] })
    expect(parseBackupCsv(toBackupCsv({ movements: [] }))).toEqual({ movements: [], repeating: [] })
    expect(backupKind({ movements })).toBe('movements')
    expect(backupFileName(new Date(2026, 10, 5), 'movements')).toBe('expenses-backup-2026-11-05.csv')
  })

  const repeating = [
    { id: 'r1', type: 'expense', description: 'Alquiler', amount: 400000, categoryId: 'c1', accountId: 'a1', day: 5, last: '2026-11' },
    { id: 'r2', type: 'income', description: 'Renta', amount: 80, currency: 'USD', day: 31, last: '2026-10' },
  ]

  it('keeps the time a movement was loaded at', () => {
    const timed = [{ ...movements[0], time: '09:30' }, movements[1]]
    expect(parseBackupCsv(toBackupCsv({ movements: timed }))).toEqual({ movements: timed, repeating: [] })
  })

  it('rebuilds the movements that repeat with them, and reads a file from before them', () => {
    const loaded = [...movements, { ...movements[2], id: 'r1-2026-11', recurringId: 'r1' }]
    expect(parseBackupCsv(toBackupCsv({ movements: loaded, repeating }))).toEqual({ movements: loaded, repeating })
    const old = toBackupCsv({ movements })
      // Without the time either: the fourth column of every row.
      .replace(/^([^,\r\n]*,[^,\r\n]*,[^,\r\n]*),[^,\r\n]*,/gm, '$1,')
      .replaceAll(',recurringId,day,last', '').replace(/,,,(\r\n)/g, '$1')
    expect(old.split('\r\n')[0]).toBe('record,id,date,type,amount,description,categoryId,accountId,currency')
    expect(parseBackupCsv(old)).toEqual({ movements, repeating: [] })
    expect(findBackupError({ movements, repeating }, TODAY)).toBeNull()
    expect(findBackupError({ movements, repeating: [{ ...repeating[0], day: 32 }] }, TODAY)).toMatch(/se repite/)
    expect(findBackupError({ movements, repeating: [repeating[0], repeating[0]] }, TODAY)).toMatch(/dos veces/)
  })

  it('accepts valid movements and rejects the ones that are not', () => {
    expect(findBackupError({ movements }, TODAY)).toBeNull()
    expect(findBackupError({ movements: [{ ...movements[0], amount: 0 }] }, TODAY)).toMatch(/Verdulería/)
    expect(findBackupError({ movements: [{ ...movements[1], currency: 'EUR' }] }, TODAY)).toMatch(/Venta/)
    expect(findBackupError({ movements: [movements[0], movements[0]] }, TODAY)).toMatch(/repetido/)
    expect(findBackupError({ movements, categories: [] }, TODAY)).toMatch(/mezcla/)
  })

  it('compares the movements with the ones there are', () => {
    const current = { movements: [{ ...movements[0], amount: 1 }, { ...movements[1], id: 'm9' }] }
    expect(summarizeRestore(current, { movements })).toEqual({
      movements: { total: 3, added: 2, changed: 1, removed: 1 },
      repeating: { total: 0, added: 0, changed: 0, removed: 0 },
    })
  })
})

describe('a backup of the cards exported by an older version', () => {
  it('is read without the columns that came later: payments, the dollar of the card and the category', () => {
    const first = [
      'record,id,cardId,date,description,amount,installments,currency,name,limit,color,last4,closingDay,dueDay,statements',
      'card,c1,,,,,,,Visa,1000000,#f87171,1234,25,5,',
      'expense,e1,c1,2026-10-10,Súper,30000.5,3,,,,,,,,',
      'end,2,,,,,,,,,,,,,',
      '',
    ].join('\r\n')
    const backup = parseBackupCsv(first)
    expect(backup).toEqual({
      cards: [{ id: 'c1', name: 'Visa', limit: 1000000, color: '#f87171', last4: '1234', closingDay: 25, dueDay: 5 }],
      expenses: [{ id: 'e1', cardId: 'c1', date: '2026-10-10', description: 'Súper', amount: 30000.5, installments: 3 }],
      recurring: [],
      spending: [],
    })
    expect(findBackupError(backup, '2026-11-12')).toBeNull()

    // With the payments and the dollar, from before the categories.
    const header = 'record,id,cardId,date,description,amount,installments,currency,name,limit,color,last4,closingDay,dueDay,statements,payments,dollar'
    const later = [header, 'card,c1,,,,,,,Visa,1000000,#f87171,,,,,,official', 'end,1,,,,,,,,,,,,,,,', ''].join('\r\n')
    expect(parseBackupCsv(later).cards[0].dollar).toBe('official')
  })
})

describe('the backup of the accounts', () => {
  it('rebuilds exactly the accounts and their transfers, in a file of its own', () => {
    const csv = toBackupCsv(accountData)
    expect(csv.split('\r\n')[0]).toBe('record,id,name,color,currency,balance,reserved,icon,portfolio,dollar,goal,date,fromId,toId,amount,received,usd')
    expect(parseBackupCsv(csv)).toEqual(accountData)
    expect(parseBackupCsv(toBackupCsv({ accounts: [], transfers: [] }))).toEqual({ accounts: [], transfers: [] })
    expect(backupKind(accountData)).toBe('accounts')
    expect(backupFileName(new Date(2026, 10, 5), 'accounts')).toBe('accounts-backup-2026-11-05.csv')
    // The other files are still told apart from it.
    expect(backupKind(parseBackupCsv(toBackupCsv(cardData)))).toBe('cards')
    expect(backupKind(parseBackupCsv(toBackupCsv({ categories })))).toBe('categories')
    expect(backupKind(parseBackupCsv(toBackupCsv(data)))).toBe('portfolio')
  })

  it('reads a file exported before the accounts had an icon or transfers', () => {
    const old = 'record,id,name,color,currency,balance,reserved\r\naccount,a1,Banco,#60a5fa,ARS,1500,\r\nend,1,,,,,\r\n'
    expect(parseBackupCsv(old)).toEqual({
      accounts: [{ id: 'a1', name: 'Banco', color: '#60a5fa', currency: 'ARS', balance: 1500 }],
      transfers: [],
    })
  })

  it('only writes and reads `reserved` as true', () => {
    expect(() => toBackupCsv({ accounts: [{ ...accounts[0], reserved: false }], transfers: [] })).toThrow(/reserved/)
    const edited = toBackupCsv(accountData).replace(',true', ',yes')
    expect(() => parseBackupCsv(edited)).toThrow(/Línea 3.*reserved/)
  })

  it('accepts valid accounts and rejects the ones that are not', () => {
    expect(findBackupError(accountData, TODAY)).toBeNull()
    expect(findBackupError({ accounts: [], transfers: [] }, TODAY)).toBeNull()
    expect(findBackupError({ accounts }, TODAY)).toMatch(/transferencias/)
    expect(findBackupError({ accounts: [{ ...accounts[0], currency: 'EUR' }], transfers: [] }, TODAY)).toMatch(/Banco/)
    expect(findBackupError({ accounts: [accounts[0], accounts[0]], transfers: [] }, TODAY)).toMatch(/repetida/)
    expect(findBackupError({ ...accountData, categories }, TODAY)).toMatch(/mezcla/)
  })

  it('rejects transfers that are wrong, repeated or of an account that is not in the backup', () => {
    const withTransfers = (list) => findBackupError({ ...accountData, transfers: list }, TODAY)

    expect(withTransfers([{ ...transfers[0], amount: 0 }])).toMatch(/inválidos/)
    expect(withTransfers([{ ...transfers[0], date: '2026-11-13' }])).toMatch(/inválidos/)
    expect(withTransfers([transfers[0], transfers[0]])).toMatch(/repetida/)
    expect(withTransfers([{ ...transfers[0], toId: 'a9' }])).toMatch(/no existe/)
    // Pesos into dollars need what arrived; dollars into dollars can't have it.
    expect(withTransfers([{ ...transfers[0], received: undefined }])).toMatch(/otra moneda/)
    expect(withTransfers([{ ...transfers[1], received: 40 }])).toMatch(/misma moneda/)
  })

  it('compares the accounts with the ones there are', () => {
    const current = { accounts: [{ ...accounts[0], balance: 100 }, { ...accounts[1], id: 'a9' }], transfers: [transfers[1]] }
    expect(summarizeRestore(current, accountData)).toEqual({
      accounts: { total: 3, added: 2, changed: 1, removed: 1 },
      transfers: { total: 2, added: 1, changed: 0, removed: 0 },
    })
  })
})

describe('toBackupCsv / parseBackupCsv', () => {
  it('rebuilds exactly what was exported', () => {
    expect(parseBackupCsv(toBackupCsv(data))).toEqual(data)
  })

  it('keeps the order of the items and of their fields', () => {
    const restored = parseBackupCsv(toBackupCsv(data))
    expect(JSON.stringify(restored)).toBe(JSON.stringify(data))
  })

  it('tells an empty text from a missing field', () => {
    const [, eth, nexo] = parseBackupCsv(toBackupCsv(data)).assets
    expect(eth.category).toBe('')
    expect('category' in nexo).toBe(false)
  })

  it('keeps numbers as numbers, with every decimal', () => {
    const restored = parseBackupCsv(toBackupCsv(data)).transactions
    expect(restored[1].quantity).toBe(0.12345678)
    expect(restored[2].fee).toBe(0)
    expect(restored[7].quantity).toBe(0.00000012)
  })

  it('reads a file with a BOM, Unix line endings and no final line break', () => {
    const csv = String.fromCharCode(0xfeff) + toBackupCsv(data).replaceAll('\r\n', '\n').trimEnd()
    expect(parseBackupCsv(csv)).toEqual(data)
  })

  it('exports nothing but the header for an empty portfolio', () => {
    const empty = { assets: [], transactions: [], targets: [] }
    expect(toBackupCsv(empty).trim().split('\r\n')).toHaveLength(2)
    expect(parseBackupCsv(toBackupCsv(empty))).toEqual(empty)
  })

  it('refuses to export a field or a value it would lose', () => {
    const withNote = { assets, transactions: [{ ...transactions[0], note: 'x' }] }
    expect(() => toBackupCsv(withNote)).toThrow('note')
    const withText = { assets, transactions: [{ ...transactions[0], amount: '5000' }] }
    expect(() => toBackupCsv(withText)).toThrow('amount')
  })

  it('rejects a file that is not a backup', () => {
    expect(() => parseBackupCsv('')).toThrow('No es un backup')
    expect(() => parseBackupCsv('fecha;monto\n2026-01-01;10')).toThrow('No es un backup')
  })

  it('says which line is wrong', () => {
    const lines = toBackupCsv(data).split('\r\n')
    const badNumber = [...lines]
    badNumber[5] = badNumber[5].replace('5000', '5.000,00')
    expect(() => parseBackupCsv(badNumber.join('\r\n'))).toThrow('Línea 6')

    const badRecord = [...lines]
    badRecord[1] = badRecord[1].replace(/^asset/, 'activo')
    expect(() => parseBackupCsv(badRecord.join('\r\n'))).toThrow('Línea 2')
  })

  it('rejects a file that was cut short', () => {
    const csv = toBackupCsv(data)
    const lines = csv.trimEnd().split('\r\n')
    // Cut between two rows, in the middle of the last row and inside a quoted name.
    expect(() => parseBackupCsv(lines.slice(0, -1).join('\r\n'))).toThrow('incompleto')
    expect(() => parseBackupCsv(lines.slice(0, 8).join('\r\n'))).toThrow('incompleto')
    expect(() => parseBackupCsv(csv.slice(0, -25))).toThrow('incompleto')
    expect(() => parseBackupCsv(csv.slice(0, csv.indexOf('la petrolera')))).toThrow('incompleto')
  })

  it('rejects a file with a row removed by hand', () => {
    const lines = toBackupCsv(data).trimEnd().split('\r\n')
    lines.splice(6, 1)
    expect(() => parseBackupCsv(lines.join('\r\n'))).toThrow('incompleto')
  })

  it('rejects a value under a column of the other kind of record', () => {
    const lines = toBackupCsv(data).split('\r\n')
    // An asset row with an id.
    lines[1] = lines[1].replace('asset,', 'asset,abc')
    expect(() => parseBackupCsv(lines.join('\r\n'))).toThrow('"id" no va en un registro "asset"')
  })

  it('ignores columns it does not know', () => {
    const lines = toBackupCsv(data).trimEnd().split('\r\n')
    const csv = lines.map((line, index) => `${line},${index ? 'x' : 'note'}`).join('\r\n')
    expect(parseBackupCsv(csv)).toEqual(data)
  })
})

describe('findBackupError', () => {
  const error = (backup) => findBackupError(backup, TODAY)

  it('accepts a consistent backup', () => {
    expect(error(data)).toBeNull()
    expect(error({ assets: [], transactions: [] })).toBeNull()
  })

  it('rejects invalid items', () => {
    expect(error({ assets: [{ ...assets[0], color: 'red' }], transactions: [] })).toContain('USDT')
    expect(error({ assets, transactions: [{ ...transactions[0], amount: -1 }] })).toContain('dep-1')
    expect(error({ assets, transactions: [{ ...transactions[0], date: '2026-12-01' }] })).toContain('dep-1')
  })

  it('rejects repeated assets and transactions', () => {
    expect(error({ assets: [...assets, assets[1]], transactions })).toContain('ETH está repetido')
    expect(error({ assets, transactions: [...transactions, transactions[0]] })).toContain('dep-1 está repetida')
  })

  it('rejects a transaction whose asset or source is not in the backup', () => {
    const withoutEth = assets.filter((asset) => asset.symbol !== 'ETH')
    expect(error({ assets: withoutEth, transactions: [transactions[0], transactions[1]] })).toContain('ETH')
    expect(error({ assets: withoutEth, transactions: [transactions[7]] })).toContain('ETH')
  })

  it('rejects a history that does not add up', () => {
    const oversold = [{ id: 's', date: '2026-01-01', type: 'sell', symbol: 'ETH', quantity: 1, price: 10, fee: 0 }]
    expect(error({ assets, transactions: oversold })).toContain('ETH')
  })
})

describe('a backup of the portfolio exported before the target allocation', () => {
  it('is still read, with no target', () => {
    const old = toBackupCsv({ assets, transactions })
      .split('\r\n')
      .map((row) => row.replace(/(,kind,key,percent|,,,)$/, ''))
      .join('\r\n')
    expect(old).not.toContain('percent')
    const restored = parseBackupCsv(old)
    expect(restored).toEqual({ assets, transactions, targets: [] })
    expect(findBackupError(restored)).toBeNull()
  })

  it('rejects a target that does not add up', () => {
    expect(findBackupError({ ...data, targets: [targets[0]] })).toMatch(/objetivo/)
  })
})

describe('summarizeRestore', () => {
  it('counts what a restore adds, changes and removes', () => {
    const current = {
      assets: [assets[0], { ...assets[1], color: '#000000' }, { ...assets[2], symbol: 'SOL' }],
      transactions: [transactions[0], { ...transactions[1], price: 1 }, { ...transactions[8], id: 'new' }],
    }
    expect(summarizeRestore(current, data)).toEqual({
      assets: { total: 4, added: 2, changed: 1, removed: 1 },
      transactions: { total: 9, added: 7, changed: 1, removed: 1 },
      targets: { total: 2, added: 2, changed: 0, removed: 0 },
    })
  })

  it('finds nothing to do when the backup matches, whatever the order of the fields', () => {
    const { id, ...rest } = transactions[1]
    const current = { assets, transactions: transactions.map((item) => (item.id === id ? { ...rest, id } : item)) }
    const { transactions: summary } = summarizeRestore(current, data)
    expect(summary).toEqual({ total: 9, added: 0, changed: 0, removed: 0 })
  })
})

describe('backupFileName', () => {
  it('carries the local day', () => {
    expect(backupFileName(new Date(2026, 10, 5, 23, 59))).toBe('portfolio-backup-2026-11-05.csv')
  })
})

describe('backupFingerprint', () => {
  const movement = { id: 'mov-1', date: '2026-11-03', type: 'expense', amount: 1200, description: 'Verdulería' }

  it('is the same for the same data and changes with it', () => {
    const mark = backupFingerprint({ movements: [movement] })
    expect(mark).toMatch(/^[0-9a-f]{8}$/)
    expect(backupFingerprint({ movements: [{ ...movement }] })).toBe(mark)
    expect(backupFingerprint({ movements: [{ ...movement, amount: 1300 }] })).not.toBe(mark)
    expect(backupFingerprint({ movements: [] })).not.toBe(mark)
  })

  it('lists the six kinds', () => {
    expect(BACKUP_KINDS).toEqual(['portfolio', 'cards', 'categories', 'accounts', 'movements', 'budget'])
  })
})

describe('the backup of the budget', () => {
  const budget = {
    income: 900000,
    groups: [
      { id: 'g1', name: 'Gastos fijos', color: '#60a5fa', percent: 50, categoryIds: ['cat-a', 'cat-b'], limits: [{ categoryId: 'cat-b', amount: 80000 }] },
      { id: 'g2', name: 'Ocio, salidas', color: '#f472b6', amount: 120000, categoryIds: [] },
      { id: 'g3', name: 'Vacaciones', color: '#4ade80', percent: 10, categoryIds: [], saving: { accountId: 'a1', goal: 2000, by: '2027-07' } },
    ],
    past: [{ until: '2026-09', groups: [{ id: 'g2', name: 'Ocio, salidas', color: '#f472b6', amount: 90000, categoryIds: ['cat-a'] }] }],
  }
  const backup = budgetToBackup(budget)

  it('goes to its file and comes back the same', () => {
    expect(backupKind(backup)).toBe('budget')
    expect(backupFileName(new Date(2026, 10, 5), 'budget')).toBe('budget-backup-2026-11-05.csv')
    const restored = parseBackupCsv(toBackupCsv(backup))
    expect(restored).toEqual(backup)
    expect(backupToBudget(restored)).toEqual(budget)
    expect(findBackupError(restored)).toBeNull()
  })

  it('reads a file from before the limits by category', () => {
    const old = 'record,id,name,color,amount,percent,categoryIds,income\r\nbudget,,,,,,,1000\r\ngroup,g1,Ocio,#f472b6,500,,[],\r\nend,2,,,,,,\r\n'
    expect(backupToBudget(parseBackupCsv(old))).toEqual({
      income: 1000,
      groups: [{ id: 'g1', name: 'Ocio', color: '#f472b6', amount: 500, categoryIds: [] }],
    })
  })

  it('is rejected without its income or with a part that is not valid', () => {
    expect(findBackupError({ budget: [], groups: [] })).toMatch(/ingreso/)
    expect(findBackupError({ budget: [{ income: -1 }], groups: [] })).toMatch(/inválidos/)
    expect(findBackupError({ ...backup, groups: [{ ...budget.groups[0], amount: 10 }] })).toMatch(/inválidos/)
  })

  it('tells a change of the income from a change of a part', () => {
    const changed = { budget: [{ income: 950000 }], groups: [budget.groups[0]] }
    expect(summarizeRestore(backup, changed)).toEqual({
      budget: { total: 1, added: 0, changed: 1, removed: 0 },
      groups: { total: 1, added: 0, changed: 0, removed: 2 },
    })
  })
})

describe('the backup of the whole app', () => {
  const card = { id: 'c1', name: 'Visa', limit: 1000, color: '#60a5fa' }
  const expense = { id: 'e1', cardId: 'c1', date: '2026-01-06', description: 'backup,end', amount: 300, installments: 3 }
  const backups = {
    portfolio: { assets: [{ symbol: 'USDT', name: 'Tether', type: 'crypto', color: '#26a17b', price: 1 }], transactions: [], targets: [] },
    cards: { cards: [card], expenses: [expense], recurring: [], spending: [] },
    categories: { categories: [], merchants: [] },
    accounts: { accounts: [], transfers: [] },
    movements: { movements: [], repeating: [] },
    budget: budgetToBackup({ income: 1000, groups: [] }),
  }
  const csv = toFullBackupCsv(backups)

  it('holds every kind in one file and comes back the same', () => {
    expect(backupFileName(new Date(2026, 10, 5), 'full')).toBe('finanzup-backup-2026-11-05.csv')
    expect(parseFullBackupCsv(csv)).toEqual({ full: backups })
    expect(parseAnyBackupCsv(csv)).toEqual({ full: backups })
    expect(parseAnyBackupCsv(toBackupCsv(backups.cards))).toEqual(backups.cards)
    expect(findBackupError({ full: backups })).toBeNull()
  })

  it('is not read as the backup of one screen', () => {
    expect(() => parseBackupCsv(csv)).toThrow(/toda la app/)
  })

  it('is rejected when it was cut short', () => {
    expect(() => parseFullBackupCsv(csv.slice(0, csv.lastIndexOf('backup,end')))).toThrow(/incompleto/)
    expect(() => parseFullBackupCsv(csv.slice(0, csv.indexOf('backup,cards') + 40))).toThrow()
  })

  it('leaves out a part of a kind it does not know, and restores the rest', () => {
    const newer = csv.replace('backup,end,6', 'backup,later\r\nrecord,id\r\nend,0\r\nbackup,end,7')
    expect(parseFullBackupCsv(newer)).toEqual({ full: backups })
  })

  it('is rejected when one of its parts is', () => {
    expect(findBackupError({ full: {} })).toMatch(/no tiene datos/)
    expect(findBackupError({ full: { cards: { cards: [], expenses: [expense] } } })).toMatch(/tarjeta/)
    expect(findBackupError({ full: { cards: backups.categories } })).toMatch(/no trae sus datos/)
    expect(findBackupError({ full: { cards: { ...backups.cards, categories: [] } } })).toMatch(/no trae sus datos/)
  })

  it('says what restoring it changes, kind by kind', () => {
    const current = { ...backups, cards: { cards: [], expenses: [] } }
    const summary = summarizeFullRestore(current, { full: { cards: backups.cards, movements: backups.movements } })
    expect(Object.keys(summary)).toEqual(['cards', 'movements'])
    expect(summary.cards.cards).toEqual({ total: 1, added: 1, changed: 0, removed: 0 })
  })
})
