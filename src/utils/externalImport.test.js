import { describe, expect, it } from 'vitest'
import { findBackupError } from './backup.js'
import {
  IGNORE,
  NEW,
  buildImport,
  countByStatus,
  exportSpan,
  importDrafts,
  importNet,
  inRange,
  missingMapping,
  readExport,
  suggestMapping,
  tagKey,
  toDay,
} from './externalImport.js'

const TODAY = '2026-03-20'
const DEPTO = tagKey('expense', 'Servicios/Impuestos', 'Depto')
const DEPTO_AT_HOME = tagKey('expense', 'Casa', 'Depto')
const MOVEMENT_HEADER = ['Date and time', 'Category', 'Account', 'Amount in default currency', 'Default currency', 'Amount in account currency', 'Account currency', 'Transaction amount in transaction currency', 'Transaction currency', 'Tags', 'Comment']
const TRANSFER_HEADER = ['Date and time', 'Outgoing', 'Incoming', 'Amount in outgoing currency', 'Outgoing currency', 'Amount in incoming currency', 'Incoming currency', 'Comment']

// The number Excel keeps for a day.
const serial = (day) => Date.parse(day) / 86400000 + 25569
const movementRow = (day, category, account, amount, currency = 'ARS', tags = '', comment = '') => [serial(day), category, account, amount * 1000, 'ARS', amount, currency, '', '', tags, comment]
const transferRow = (day, from, to, amount, currency, received = '', receivedCurrency = '') => [serial(day), from, to, amount, currency, received, receivedCurrency, '']

// A file as the other app exports it, the newest first.
const sheets = (expenses = [], income = [], transfers = []) => [
  { name: 'Expenses', rows: [['expenses list'], MOVEMENT_HEADER, ...expenses] },
  { name: 'Income', rows: [['income list'], MOVEMENT_HEADER, ...income] },
  { name: 'Transfers', rows: [['transfers list'], TRANSFER_HEADER, ...transfers] },
]

const FILE = sheets(
  [
    movementRow('2026-03-10', 'Supermercado', 'Banco', 5000, 'ARS', '', 'Verdulería'),
    movementRow('2026-03-08', 'Servicios/Impuestos', 'Banco', 80000, 'ARS', 'Depto', 'Expensas'),
    movementRow('2026-03-05', 'Gimnasio 💪', 'Banco', 30000),
    movementRow('2026-03-05', 'Gimnasio 💪', 'Banco', 30000),
    movementRow('2026-03-02', 'Viajes', 'Dólares', 40, 'USD', '', 'Hotel'),
    movementRow('2026-02-20', 'Supermercado', 'Sobre', 1200),
    movementRow('2026-02-15', 'Casa', 'Banco', 7000, 'ARS', 'Depto', 'Alargue'),
  ],
  [movementRow('2026-03-01', 'Sueldo', 'Banco', 900000)],
  [
    transferRow('2026-03-03', 'Banco', 'Dólares', 150000, 'ARS', 100, 'USD'),
    transferRow('2026-03-04', 'Banco', 'Sobre', 2000, 'ARS'),
    transferRow('2026-03-06', 'Dólares', 'Retiro', 50, 'USD'),
  ],
)

const CATEGORIES = [
  { id: 'super', name: 'Supermercado', color: '#111111', icon: 'tag', kind: 'expense' },
  { id: 'servicios', name: 'Servicios', color: '#222222', icon: 'tag', kind: 'expense' },
  { id: 'depto', name: 'Depto', color: '#333333', icon: 'tag', kind: 'expense', parentId: 'servicios' },
  { id: 'gym', name: 'Gimnasio', color: '#444444', icon: 'tag', kind: 'expense' },
  { id: 'casa', name: 'Casa', color: '#999999', icon: 'tag', kind: 'expense' },
  { id: 'sueldo', name: 'Sueldo', color: '#555555', icon: 'tag', kind: 'income' },
]
const ACCOUNTS = [
  { id: 'banco', name: 'Banco', color: '#666666', currency: 'ARS', balance: 1000000 },
  { id: 'usd', name: 'Dólares', color: '#777777', currency: 'USD', balance: 500 },
]
const current = (overrides = {}) => ({
  categories: CATEGORIES,
  merchants: [],
  accounts: ACCOUNTS,
  transfers: [],
  movements: [],
  repeating: [],
  cards: [],
  cardExpenses: [],
  ...overrides,
})

// The mapping with what the names don't settle chosen: the services, the trips (created), the
// envelope (left out) and the retirement account (the same as the dollars).
function fullMapping(parsed, data) {
  const mapping = suggestMapping(parsed, data)
  mapping.categories['expense:Servicios/Impuestos'] = 'servicios'
  mapping.categories['expense:Viajes'] = NEW
  mapping.tags[DEPTO] = 'depto'
  mapping.accounts.Sobre = IGNORE
  mapping.accounts.Retiro = 'usd'
  return mapping
}

describe('toDay', () => {
  it('turns the number of Excel into a day, without its time', () => {
    expect(toDay(46368)).toBe('2026-12-12')
    expect(toDay(46368.75)).toBe('2026-12-12')
    expect(toDay('2026-03-10 14:30')).toBe('2026-03-10')
    expect(toDay('ayer')).toBeNull()
    expect(toDay('')).toBeNull()
  })
})

describe('readExport', () => {
  const parsed = readExport(FILE)

  it('reads each row in the currency of its account', () => {
    expect(parsed.movements).toHaveLength(8)
    expect(parsed.movements[0]).toMatchObject({ type: 'expense', date: '2026-03-10', category: 'Supermercado', account: 'Banco', amount: 5000, currency: 'ARS', tags: [], comment: 'Verdulería' })
    expect(parsed.movements[4]).toMatchObject({ amount: 40, currency: 'USD' })
    expect(parsed.movements[7]).toMatchObject({ type: 'income', category: 'Sueldo' })
    expect(parsed.transfers[0]).toMatchObject({ from: 'Banco', to: 'Dólares', amount: 150000, currency: 'ARS', received: 100, receivedCurrency: 'USD' })
    expect(parsed.transfers[1]).toMatchObject({ received: null, receivedCurrency: 'ARS' })
  })

  it('lists what there is to map, with how many rows name it', () => {
    expect(parsed.categories.map(({ key, count }) => [key, count])).toEqual([
      ['expense:Supermercado', 2],
      ['expense:Servicios/Impuestos', 1],
      ['expense:Gimnasio 💪', 2],
      ['expense:Viajes', 1],
      ['expense:Casa', 1],
      ['income:Sueldo', 1],
    ])
    // A tag, once for each category it shows up in.
    expect(parsed.tags).toEqual([
      { key: DEPTO, kind: 'expense', category: 'Servicios/Impuestos', name: 'Depto', count: 1 },
      { key: DEPTO_AT_HOME, kind: 'expense', category: 'Casa', name: 'Depto', count: 1 },
    ])
    expect(parsed.accounts).toEqual([
      { name: 'Banco', currency: 'ARS', count: 8 },
      { name: 'Dólares', currency: 'USD', count: 3 },
      { name: 'Sobre', currency: 'ARS', count: 2 },
      // Only in a transfer: its currency is the one of what arrived.
      { name: 'Retiro', currency: 'USD', count: 1 },
    ])
  })

  it('gives two rows that are the same different ids, the same on every read', () => {
    const ids = parsed.movements.map(({ id }) => id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids[3]).toBe(`${ids[2]}-2`)
    expect(readExport(FILE).movements.map(({ id }) => id)).toEqual(ids)
  })

  it('leaves out the rows without a date, an account or an amount', () => {
    const broken = readExport(sheets([movementRow('2026-03-10', 'Ocio', '', 100), ['', 'Ocio', 'Banco', 1, 'ARS', 1, 'ARS'], movementRow('2026-03-10', 'Ocio', 'Banco', 0)]))
    expect(broken.movements).toEqual([])
    expect(broken.skipped).toBe(3)
  })

  it('rejects a file of something else', () => {
    expect(() => readExport([{ name: 'Hoja1', rows: [['a', 'b']] }])).toThrow('No es un archivo que la app sepa leer')
  })
})

describe('inRange', () => {
  const parsed = readExport(FILE)

  it('says the first and the last day of the file', () => {
    expect(exportSpan(parsed)).toEqual({ first: '2026-02-15', last: '2026-03-10' })
    expect(exportSpan(readExport(sheets()))).toBeNull()
  })

  it('is the whole file without days', () => {
    expect(inRange(parsed)).toBe(parsed)
    expect(inRange(parsed, '', '')).toBe(parsed)
  })

  it('keeps the rows of those days, both included, with the ids of the whole file', () => {
    const part = inRange(parsed, '2026-03-03', '2026-03-08')
    expect(part.movements.map(({ date }) => date)).toEqual(['2026-03-08', '2026-03-05', '2026-03-05'])
    expect(part.movements.map(({ id }) => id)).toEqual(parsed.movements.slice(1, 4).map(({ id }) => id))
    expect(part.transfers.map(({ date }) => date)).toEqual(['2026-03-03', '2026-03-04', '2026-03-06'])
    expect(part.skipped).toBe(parsed.skipped)
  })

  it('leaves to map only what those rows name', () => {
    const part = inRange(parsed, '', '2026-02-28')
    expect(part.categories.map(({ key, count }) => [key, count])).toEqual([
      ['expense:Supermercado', 1],
      ['expense:Casa', 1],
    ])
    expect(part.tags).toEqual([{ key: DEPTO_AT_HOME, kind: 'expense', category: 'Casa', name: 'Depto', count: 1 }])
    expect(part.accounts).toEqual([
      { name: 'Sobre', currency: 'ARS', count: 1 },
      { name: 'Banco', currency: 'ARS', count: 1 },
    ])
    expect(inRange(parsed, '2026-04-01').movements).toEqual([])
  })
})

describe('suggestMapping', () => {
  const parsed = readExport(FILE)
  const mapping = suggestMapping(parsed, current())

  it('starts each category and account on the one with its name', () => {
    expect(mapping.categories).toEqual({
      'expense:Supermercado': 'super',
      'expense:Servicios/Impuestos': '',
      // Without minding the sign at the end.
      'expense:Gimnasio 💪': 'gym',
      'expense:Viajes': '',
      'expense:Casa': 'casa',
      'income:Sueldo': 'sueldo',
    })
    expect(mapping.accounts).toEqual({ Banco: 'banco', Dólares: 'usd', Sobre: '', Retiro: '' })
  })

  it('starts a tag on the subcategory with its name, under the category of its own', () => {
    // Under "Casa" there is none with its name, and the other category has no place yet: a tag
    // of two categories follows each of them.
    expect(mapping.tags).toEqual({ [DEPTO]: '', [DEPTO_AT_HOME]: '' })
    // A tag of one category alone goes to the one with its name, wherever it is.
    const alone = readExport(sheets([movementRow('2026-03-08', 'Servicios/Impuestos', 'Banco', 1, 'ARS', 'Depto')]))
    expect(suggestMapping(alone, current()).tags).toEqual({ [DEPTO]: 'depto' })
    const underHome = CATEGORIES.map((category) => (category.id === 'depto' ? { ...category, parentId: 'casa' } : category))
    expect(suggestMapping(parsed, current({ categories: underHome })).tags).toEqual({ [DEPTO]: '', [DEPTO_AT_HOME]: 'depto' })
    const mapped = [...CATEGORIES, { id: 'imp', name: 'Servicios/Impuestos', color: '#aaaaaa', icon: 'tag', kind: 'expense' }]
    expect(suggestMapping(parsed, current({ categories: mapped })).tags[DEPTO]).toBe('')
  })

  it('does not offer an account in another currency, nor an archived category', () => {
    const data = current({
      accounts: [{ ...ACCOUNTS[0], currency: 'USD' }, ACCOUNTS[1]],
      categories: CATEGORIES.map((category) => (category.id === 'super' ? { ...category, archived: true } : category)),
    })
    const other = suggestMapping(parsed, data)
    expect(other.accounts.Banco).toBe('')
    expect(other.categories['expense:Supermercado']).toBe('')
  })

  it('says what is still to be chosen: categories and accounts, not tags', () => {
    const missing = missingMapping(parsed, { ...mapping, tags: { [DEPTO]: '', [DEPTO_AT_HOME]: '' } })
    expect(missing.categories.map(({ name }) => name)).toEqual(['Servicios/Impuestos', 'Viajes'])
    expect(missing.accounts.map(({ name }) => name)).toEqual(['Sobre', 'Retiro'])
    expect(missingMapping(parsed, fullMapping(parsed, current()))).toEqual({ categories: [], accounts: [] })
  })
})

describe('importDrafts', () => {
  const parsed = readExport(FILE)
  const data = current()
  const drafts = importDrafts(parsed, fullMapping(parsed, data), data, TODAY)

  it('turns each row into a movement of the app', () => {
    expect(drafts.movements[0].movement).toEqual({ id: parsed.movements[0].id, date: '2026-03-10', type: 'expense', amount: 5000, description: 'Verdulería', categoryId: 'super', accountId: 'banco' })
    // The tag that is mapped decides the category; the same tag under another one doesn't.
    expect(drafts.movements[1].movement).toMatchObject({ description: 'Expensas', categoryId: 'depto' })
    expect(drafts.movements[6].movement).toMatchObject({ description: 'Alargue', categoryId: 'casa' })
    // Without a comment, it is named after its category.
    expect(drafts.movements[2].movement.description).toBe('Gimnasio 💪')
    expect(drafts.movements[4].movement).toMatchObject({ currency: 'USD', accountId: 'usd', categoryId: drafts.created.categories[0].id })
  })

  it('goes to the category of the row when its tag is left out', () => {
    const mapping = { ...fullMapping(parsed, data), tags: { [DEPTO]: '' } }
    expect(importDrafts(parsed, mapping, data, TODAY).movements[1].movement.categoryId).toBe('servicios')
  })

  it('creates what is mapped to a new one', () => {
    expect(drafts.created.categories).toMatchObject([{ name: 'Viajes', kind: 'expense', icon: 'tag' }])
    expect(drafts.created.accounts).toEqual([])
    const mapping = { ...fullMapping(parsed, data), accounts: { Banco: 'banco', Dólares: 'usd', Sobre: NEW, Retiro: NEW } }
    const created = importDrafts(parsed, mapping, data, TODAY).created.accounts
    expect(created).toMatchObject([
      { name: 'Sobre', currency: 'ARS', balance: 0 },
      { name: 'Retiro', currency: 'USD', balance: 0 },
    ])
  })

  it('leaves out what is of an ignored account, and a transfer inside one account', () => {
    expect(countByStatus(drafts.movements)).toEqual({ new: 7, ignored: 1 })
    expect(drafts.transfers.map(({ status }) => status)).toEqual(['new', 'ignored', 'same'])
    expect(drafts.transfers[0].transfer).toEqual({ id: parsed.transfers[0].id, date: '2026-03-03', fromId: 'banco', toId: 'usd', amount: 150000, received: 100 })
  })

  it('tells what is dated after today and what was imported before', () => {
    const before = current({ movements: [{ ...drafts.movements[0].movement }], transfers: [{ ...drafts.transfers[0].transfer }] })
    const again = importDrafts(parsed, fullMapping(parsed, before), before, '2026-03-08')
    expect(again.movements.map(({ status }) => status)).toEqual(['future', 'new', 'new', 'new', 'new', 'ignored', 'new', 'new'])
    expect(importDrafts(parsed, fullMapping(parsed, before), before, TODAY).movements[0].status).toBe('imported')
    expect(importDrafts(parsed, fullMapping(parsed, before), before, TODAY).transfers[0].status).toBe('imported')
  })

  describe('what looks like something there is', () => {
    const card = { id: 'visa', name: 'Visa', limit: 1000000, color: '#888888', closingDay: 25, dueDay: 5 }
    const withCard = (cardExpenses, movements = []) => {
      const there = current({ cards: [card], cardExpenses, movements })
      return importDrafts(parsed, fullMapping(parsed, there), there, TODAY).movements
    }

    it('marks the expense written down the day its statement was paid', () => {
      // Bought in February, in the statement that is due on March 5: written down on March 8.
      const [first, second] = withCard([{ id: 'e1', cardId: 'visa', date: '2026-02-10', description: 'EXPENSAS SA', amount: 80004.5, installments: 1 }])
      expect(first.status).toBe('new')
      expect(second.status).toBe('similar')
      expect(second.similarTo).toEqual({ description: 'EXPENSAS SA', amount: 80004.5, currency: 'ARS', date: '2026-02-10', card: 'Visa', installment: null, month: '2026-02', covered: false })
    })

    it('marks one row for each installment, by its amount', () => {
      const drafts = withCard([{ id: 'e1', cardId: 'visa', date: '2025-12-20', description: 'GYM ANUAL', amount: 90000, installments: 3 }])
      // The installments are due on Jan 5, Feb 5 and Mar 5: only the last one has a row near.
      expect(drafts.map(({ status }) => status)).toEqual(['new', 'new', 'similar', 'new', 'new', 'ignored', 'new', 'new'])
      expect(drafts[2].similarTo.installment).toBe('3/3')
    })

    it('does not mark another amount, another currency or one too far away', () => {
      const drafts = withCard([
        { id: 'e1', cardId: 'visa', date: '2026-03-10', description: 'OTRO', amount: 5200, installments: 1 },
        { id: 'e2', cardId: 'visa', date: '2026-03-02', description: 'HOTEL', amount: 40, installments: 1 },
        { id: 'e3', cardId: 'visa', date: '2025-10-10', description: 'VIEJO', amount: 5000, installments: 1 },
      ])
      expect(countByStatus(drafts)).toEqual({ new: 7, ignored: 1 })
    })

    it('marks one for about the same amount only the day of the purchase', () => {
      const near = { id: 'e1', cardId: 'visa', description: 'VERDULERIA', amount: 5080, installments: 1 }
      expect(withCard([{ ...near, date: '2026-03-10' }])[0].status).toBe('similar')
      expect(withCard([{ ...near, date: '2026-03-09' }])[0].status).toBe('new')
      expect(withCard([{ ...near, date: '2026-03-10', amount: 5200 }])[0].status).toBe('new')
    })

    it('leaves the row to the expense for the same amount, not to one about the same', () => {
      const drafts = withCard([
        { id: 'e1', cardId: 'visa', date: '2026-03-10', description: 'CASI', amount: 5050, installments: 1 },
        { id: 'e2', cardId: 'visa', date: '2026-03-09', description: 'JUSTO', amount: 5000, installments: 1 },
      ])
      expect(drafts[0].similarTo.description).toBe('JUSTO')
    })

    it('says whether leaving it out leaves its money in no account', () => {
      const expense = { id: 'e1', cardId: 'visa', date: '2026-02-10', description: 'EXPENSAS SA', amount: 80000, installments: 1 }
      const covered = (cardChange, date = expense.date) => {
        const there = current({ cards: [{ ...card, ...cardChange }], cardExpenses: [{ ...expense, date }] })
        return importDrafts(parsed, fullMapping(parsed, there), there, TODAY).movements[1].similarTo.covered
      }
      // Its statement was due on March 5 and nothing says it was paid from an account.
      expect(covered({})).toBe(false)
      expect(covered({ payments: [{ month: '2026-02', date: '2026-03-05' }] })).toBe(false)
      expect(covered({ payments: [{ month: '2026-02', date: '2026-03-05', accountId: 'banco' }] })).toBe(true)
      // Bought after the closing: its statement is due on April 5, still to be paid.
      expect(covered({}, '2026-02-27')).toBe(true)
    })

    it('marks a movement loaded by hand the same day for the same amount, once', () => {
      const drafts = withCard([], [{ id: 'm1', date: '2026-03-05', type: 'expense', amount: 30000, description: 'Gym' }])
      expect(drafts.map(({ status }) => status)).toEqual(['new', 'new', 'similar', 'new', 'new', 'ignored', 'new', 'new'])
      expect(drafts[2].similarTo).toMatchObject({ description: 'Gym', card: null, covered: true })
    })
  })
})

describe('buildImport', () => {
  const parsed = readExport(FILE)
  const data = current({ movements: [{ id: 'm1', date: '2026-03-19', type: 'expense', amount: 10, description: 'Café' }] })
  const mapping = fullMapping(parsed, data)
  const drafts = importDrafts(parsed, mapping, data, TODAY)
  const built = buildImport(drafts, new Set(), {}, data)

  it('adds the new ones after what there was, the oldest first', () => {
    const { movements } = built.full.movements
    expect(movements[0].id).toBe('m1')
    expect(movements.slice(1).map(({ date }) => date)).toEqual(['2026-02-15', '2026-03-01', '2026-03-02', '2026-03-05', '2026-03-05', '2026-03-08', '2026-03-10'])
    // The two of the same day, as they were written down: the last of the file first.
    expect(movements[4].id).toBe(`${movements[5].id}-2`)
    expect(built.movements).toHaveLength(7)
    expect(built.full.accounts.transfers).toHaveLength(1)
  })

  it('gives a backup the app takes', () => {
    expect(findBackupError({ full: built.full }, TODAY)).toBeNull()
    expect(built.full.categories.categories.map(({ name }) => name)).toContain('Viajes')
  })

  it('says what it adds to each account, and leaves each one as it is told', () => {
    // Banco: +900000 −5000 −80000 −30000 −30000 −7000 −150000 = +598000. Dólares: −40 +100 = +60.
    const net = importNet(drafts, new Set())
    expect([...net]).toEqual([['banco', 598000], ['usd', 60]])
    // As it comes, the history goes on top of the balance loaded by hand.
    expect(built.full.accounts.accounts.map(({ balance }) => balance)).toEqual([1000000, 500])
    // Giving back what it adds keeps what the account has today; any other amount, the same way.
    const kept = buildImport(drafts, new Set(), { banco: -598000, usd: 0.02 }, data)
    expect(kept.full.accounts.accounts.map(({ balance }) => balance)).toEqual([402000, 500.02])
  })

  it('starts an account it creates with what is asked', () => {
    const withNew = { ...mapping, accounts: { ...mapping.accounts, Sobre: NEW } }
    const created = importDrafts(parsed, withNew, data, TODAY)
    const [id] = created.created.accounts.map((account) => account.id)
    expect(importNet(created, new Set()).get(id)).toBe(800)
    const result = buildImport(created, new Set(), { [id]: 200 }, data)
    expect(result.full.accounts.accounts.at(-1)).toMatchObject({ name: 'Sobre', balance: 200 })
  })

  it('takes a similar one only when it is ticked', () => {
    const there = { ...data, movements: [{ id: 'm2', date: '2026-03-10', type: 'expense', amount: 5000, description: 'Verdu' }] }
    const marked = importDrafts(parsed, mapping, there, TODAY)
    const id = marked.movements[0].movement.id
    expect(marked.movements[0].status).toBe('similar')
    expect(buildImport(marked, new Set(), {}, there).movements.map((movement) => movement.id)).not.toContain(id)
    expect(buildImport(marked, new Set([id]), {}, there).movements.map((movement) => movement.id)).toContain(id)
  })

  it('does not create what nothing imported names', () => {
    const none = { ...mapping, accounts: { Banco: 'banco', Dólares: IGNORE, Sobre: NEW, Retiro: IGNORE } }
    const result = buildImport(importDrafts(parsed, none, data, TODAY), new Set(), {}, data)
    expect(result.full.categories.categories.map(({ name }) => name)).not.toContain('Viajes')
    expect(result.full.accounts.accounts.map(({ name }) => name)).toEqual(['Banco', 'Dólares', 'Sobre'])
    expect(findBackupError({ full: result.full }, TODAY)).toBeNull()
  })
})
