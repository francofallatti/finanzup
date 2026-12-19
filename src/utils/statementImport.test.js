import { describe, expect, it } from 'vitest'
import { readStatement, statementDates, statementDrafts, toAmount, toDay } from './statementImport.js'

// A text of a page: where it starts, where it ends (`right`) and how far down it is.
const at = (y, x, text, right = x + text.length * 5) => ({ text, x, right, y })

// The heading of the purchases and the six dates above it, as both statements place them.
const dates = (y, days) => days.map((day, index) => at(y, 227 + index * 57, day))
const visaHeading = (y) => [
  at(y, 23, 'FECHA'),
  at(y, 88, 'REFERENCIA'),
  at(y, 320, 'CUOTA', 349),
  at(y, 365, 'COMPROBANTE'),
  at(y, 467, 'PESOS', 494),
  at(y, 542, 'DÓLARES', 580),
]
const masterHeading = (y) => [
  at(y, 23, 'FECHA'),
  at(y, 80, 'REFERENCIA'),
  at(y, 328, 'COMPROBANTE'),
  at(y, 469, 'PESOS', 496),
  at(y, 540, 'DÓLARES', 578),
]

const visaPage = [
  at(60, 23, 'Tarjeta Crédito VISA'),
  ...dates(100, ['01-May-26', '09-May-26', '28-May-26', '08-Jun-26', '25-Jun-26', '06-Jul-26']),
  at(200, 86, 'SALDO ANTERIOR'),
  at(200, 444, '90.000,00', 494),
  at(215, 23, '06-05-26'),
  at(215, 86, 'SU PAGO EN PESOS'),
  at(215, 440, '-90.000,00', 494),
  ...visaHeading(250),
  at(270, 23, '02-05-26'),
  at(270, 74, 'K', 79),
  at(270, 86, 'PAYU*AR*TAXI'),
  at(270, 364, '004411'),
  at(270, 461, '2.300,00', 494),
  // The voucher is printed a little lower than its line.
  at(285, 23, '03-05-26'),
  at(285, 74, '*', 78),
  at(285, 86, 'KIOSCO LA ESQUINA'),
  at(288, 364, '512300'),
  at(285, 452, '4.500,50', 495),
  at(300, 23, '05-05-26'),
  at(300, 74, 'F', 79),
  at(300, 86, 'HOTEL * AB12CD'),
  at(300, 197, 'USD'),
  at(300, 228, '150,00', 253),
  at(300, 365, '330125'),
  at(300, 555, '150,00', 580),
  at(315, 23, '10-02-26'),
  at(315, 74, '*', 78),
  at(315, 86, 'CASA DE MUEBLES'),
  at(315, 325, '04/06'),
  at(315, 364, '007215'),
  at(315, 456, '10.000,33', 494),
  at(330, 86, 'TARJETA 1234 Total Consumos de ANA PEREZ'),
  at(330, 450, '16.300,83', 494),
  at(330, 555, '150,00', 580),
  at(345, 23, '12-05-26'),
  at(345, 86, 'FARMACIA SUR'),
  at(345, 365, '640081'),
  at(345, 458, '2.000,00', 494),
  at(360, 86, 'TARJETA 5678 Total Consumos de JUAN PEREZ'),
  at(360, 458, '2.000,00', 494),
  at(375, 23, '28-05-26'),
  at(375, 86, 'DB.RG 5617 30% ( 1000,00 )'),
  at(375, 462, '300,00', 494),
  at(700, 23, 'Resumen de tarjeta de credito VISA'),
]

const masterPages = [
  [
    at(60, 23, 'Tarjeta Crédito MASTERCARD INTERNACIONAL'),
    ...dates(100, ['01-May-26', '09-May-26', '28-May-26', '08-Jun-26', '25-Jun-26', '06-Jul-26']),
    at(200, 23, '04-May-26'),
    at(200, 80, 'SU PAGO'),
    at(200, 335, '-50.000,00', 387),
    at(200, 443, '-50.000,00', 495),
    at(190, 39, 'CONSOLIDADO'),
    at(190, 469, 'PESOS', 495),
    at(190, 540, 'DÓLARES', 578),
    at(215, 80, 'DEV PER RG 4815 30%'),
    at(215, 460, '-650,00', 495),
    at(230, 80, 'PERCEP.AFIP RG 4815 30%'),
    at(230, 462, '700,00', 495),
    ...masterHeading(250),
    at(265, 23, 'COMPRAS DEL MES'),
    at(280, 23, '02-May-26'),
    at(280, 80, 'MUSICA.COM'),
    at(280, 144, '(USA,ARS,'),
    at(280, 193, '12000,00)'),
    at(280, 362, '00417'),
    at(280, 561, '8,40', 578),
    // The name of a shop can end in what looks like installments.
    at(295, 23, '19-May-26'),
    at(295, 80, 'CLUB SOCIOS'),
    at(295, 135, '10/18'),
    at(295, 364, '02356'),
    at(295, 456, '15.500,00', 495),
  ],
  [
    ...masterHeading(60),
    at(80, 23, 'CUOTA DEL MES'),
    at(95, 23, '01-Mar-26'),
    at(95, 80, 'TIENDA DE ROPA'),
    at(95, 177, '03/06'),
    at(95, 363, '08140'),
    at(95, 454, '5.000,50', 496),
    at(120, 40, 'TOTAL A PAGAR'),
    at(120, 444, '25.999,50', 495),
  ],
]

describe('toDay and toAmount', () => {
  it('read the dates of both statements', () => {
    expect(toDay('02-10-26')).toBe('2026-10-02')
    expect(toDay('02-Oct-26')).toBe('2026-10-02')
    expect(toDay('09-Ago-26')).toBe('2026-08-09')
    expect(toDay('31-Dic-26')).toBe('2026-12-31')
  })

  it('reject what is not a date', () => {
    expect(toDay('05/09')).toBeNull()
    expect(toDay('02-13-26')).toBeNull()
    expect(toDay('02-Xyz-26')).toBeNull()
    expect(toDay('SALDO')).toBeNull()
  })

  it('read an amount with thousands and cents', () => {
    expect(toAmount('1.234.567,89')).toBe(1234567.89)
    expect(toAmount('-6.543,21')).toBe(-6543.21)
    expect(toAmount('8,40')).toBe(8.4)
  })
})

describe('readStatement', () => {
  it('reads the purchases of a Visa statement', () => {
    const statement = readStatement([visaPage])
    expect(statement.network).toBe('visa')
    expect(statement.rows.filter((row) => !row.tax)).toEqual([
      { date: '2026-05-02', text: 'PAYU*AR*TAXI', voucher: '004411', pesos: 2300, holder: '1234' },
      { date: '2026-05-03', text: 'KIOSCO LA ESQUINA', voucher: '512300', pesos: 4500.5, holder: '1234' },
      { date: '2026-05-05', text: 'HOTEL * AB12CD', voucher: '330125', usd: 150, holder: '1234' },
      {
        date: '2026-02-10',
        text: 'CASA DE MUEBLES',
        voucher: '007215',
        pesos: 10000.33,
        installment: { number: 4, count: 6 },
        holder: '1234',
      },
      { date: '2026-05-12', text: 'FARMACIA SUR', voucher: '640081', pesos: 2000, holder: '5678' },
    ])
  })

  it('takes the dates of the statement and of the next one from the header', () => {
    expect(readStatement([visaPage])).toMatchObject({
      closing: '2026-05-28',
      due: '2026-06-08',
      nextClosing: '2026-06-25',
      nextDue: '2026-07-06',
    })
  })

  it('leaves out what is not a purchase, and reads a tax as a row of its own', () => {
    const { rows, skipped } = readStatement([visaPage])
    expect(rows.some((row) => /PAGO|SALDO/.test(row.text))).toBe(false)
    expect(skipped).toEqual([])
    expect(rows.at(-1)).toEqual({ date: '2026-05-28', text: 'DB.RG 5617 30%', tax: true, pesos: 300 })
  })

  it('dates a tax without a date on the day the statement closed, and reads the one given back in negative', () => {
    const { rows } = readStatement(masterPages)
    const taxes = rows.filter((row) => row.tax)
    expect(taxes).toContainEqual({ date: '2026-05-28', text: 'PERCEP.AFIP RG 4815 30%', tax: true, pesos: 700 })
    expect(taxes).toContainEqual({ date: '2026-05-28', text: 'DEV PER RG 4815 30%', tax: true, pesos: -650 })
  })

  // A purchase given back: a line like any other, with its voucher and its amount in negative.
  const withRefund = [
    ...visaPage,
    at(390, 23, '20-05-26'),
    at(390, 86, 'TIENDA ONLINE'),
    at(390, 364, '771200'),
    at(390, 452, '-1.500,00', 494),
    // Without a voucher it is not a purchase nor its refund: an adjustment of the bank.
    at(405, 23, '21-05-26'),
    at(405, 86, 'AJUSTE A FAVOR'),
    at(405, 458, '-200,00', 494),
  ]

  it('reads a refund as a row in negative, and leaves out a line that is not a purchase', () => {
    const { rows, skipped } = readStatement([withRefund])
    expect(rows).toContainEqual({ date: '2026-05-20', text: 'TIENDA ONLINE', voucher: '771200', pesos: -1500 })
    expect(skipped).toEqual([{ date: '2026-05-21', text: 'AJUSTE A FAVOR', pesos: -200 }])
  })

  it('drafts a refund as an expense in negative, ready to load', () => {
    const card = { id: 'c1', name: 'Visa', closingDay: 28, dueDay: 8 }
    const drafts = statementDrafts(readStatement([withRefund]), { card, expenses: [], merchants: [], categories: [], today: '2026-06-01' })
    const draft = drafts.find((item) => item.row.voucher === '771200')
    expect(draft.expense).toMatchObject({ id: 'imp-c1-2026-05-20-771200', amount: -1500, installments: 1 })
    expect(draft.status).toBe('new')
  })

  it('reads a Mastercard statement, with its installments only in their section', () => {
    const statement = readStatement(masterPages)
    expect(statement.network).toBe('mastercard')
    expect(statement.rows.filter((row) => !row.tax)).toEqual([
      { date: '2026-05-02', text: 'MUSICA.COM', voucher: '00417', usd: 8.4 },
      { date: '2026-05-19', text: 'CLUB SOCIOS 10/18', voucher: '02356', pesos: 15500 },
      {
        date: '2026-03-01',
        text: 'TIENDA DE ROPA',
        voucher: '08140',
        pesos: 5000.5,
        installment: { number: 3, count: 6 },
      },
    ])
    expect(statement.skipped).toEqual([])
  })

  it('throws on a file that is not a statement', () => {
    expect(() => readStatement([[at(10, 10, 'Factura'), at(30, 10, 'Total'), at(30, 200, '1.000,00')]])).toThrow(
      /no parece un resumen/,
    )
  })
})

describe('statementDrafts', () => {
  const card = { id: 'c1', name: 'Visa', closingDay: 28, dueDay: 8 }
  const categories = [
    { id: 'cat-transporte', name: 'Transporte', kind: 'expense', color: '#60a5fa', icon: 'car', keywords: ['Taxi'] },
    { id: 'cat-old', name: 'Vieja', kind: 'expense', color: '#60a5fa', icon: 'car', keywords: ['Farmacia'], archived: true },
    { id: 'cat-sueldo', name: 'Sueldo', kind: 'income', color: '#60a5fa', icon: 'car', keywords: ['Kiosco'] },
  ]
  const merchants = [{ id: 'm1', name: 'Taxi', patterns: ['PAYU*AR*TAXI'] }]
  const read = readStatement([visaPage])
  // The purchases alone; the tax has its own test.
  const statement = { ...read, rows: read.rows.filter((row) => !row.tax) }
  const drafts = (expenses = [], today = '2026-06-01') =>
    statementDrafts(statement, { card, expenses, merchants, categories, today })

  it('names each purchase after its shop and proposes its category', () => {
    const [taxi, kiosk] = drafts()
    expect(taxi.expense).toEqual({
      id: 'imp-c1-2026-05-02-004411',
      cardId: 'c1',
      date: '2026-05-02',
      amount: 2300,
      installments: 1,
      statementText: 'PAYU*AR*TAXI',
      voucher: '004411',
      description: 'Taxi',
      categoryId: 'cat-transporte',
    })
    expect(taxi).toMatchObject({ merchant: merchants[0], keyword: 'Taxi', status: 'new' })
    // No shop takes it, and a keyword of an income category or an archived one doesn't count.
    expect(kiosk.expense.description).toBe('KIOSCO LA ESQUINA')
    expect(kiosk.expense.categoryId).toBeUndefined()
    expect(drafts()[4].expense.categoryId).toBeUndefined()
  })

  it('keeps a purchase in dollars in dollars', () => {
    expect(drafts()[2].expense).toMatchObject({ amount: 150, currency: 'USD', installments: 1 })
  })

  it('loads an installment as its whole purchase, on the day it was made', () => {
    expect(drafts()[3].expense).toMatchObject({ date: '2026-02-10', amount: 60001.98, installments: 6 })
  })

  it('tells the ones already imported, by voucher and day', () => {
    const [taxi] = drafts()
    const statuses = drafts([{ ...taxi.expense, description: 'Otro nombre' }]).map((draft) => draft.status)
    expect(statuses).toEqual(['imported', 'new', 'new', 'new', 'new'])
    // On another card it is another expense.
    expect(drafts([{ ...taxi.expense, cardId: 'c2' }])[0].status).toBe('new')
  })

  it('marks the ones that look like one loaded by hand', () => {
    const byHand = [
      { id: 'e1', cardId: 'c1', date: '2026-05-03', description: 'Kiosco', amount: 4500.5, installments: 1 },
      // Loaded with the amount of one installment.
      { id: 'e2', cardId: 'c1', date: '2026-02-10', description: 'Muebles', amount: 10000.33, installments: 6 },
      // Same day and amount, but in pesos: not the purchase in dollars.
      { id: 'e3', cardId: 'c1', date: '2026-05-05', description: 'Hotel', amount: 150, installments: 1 },
    ]
    expect(drafts(byHand).map((draft) => draft.status)).toEqual(['new', 'similar', 'new', 'similar', 'new'])
  })

  it('takes an amount rounded by hand as the same, and tells which one it looks like', () => {
    const rounded = (amount) => [{ id: 'e1', cardId: 'c1', date: '2026-05-03', description: 'Kiosco', amount, installments: 1 }]
    expect(drafts(rounded(4500))[1]).toMatchObject({ status: 'similar', similarTo: { id: 'e1' } })
    expect(drafts(rounded(4501))[1].status).toBe('similar')
    expect(drafts(rounded(4509))[1].status).toBe('similar')
    // $ 10 or more away is another purchase.
    expect(drafts(rounded(4511))[1].status).toBe('new')
    expect(drafts(rounded(4490))[1].status).toBe('new')
    expect(drafts(rounded(4500))[0].similarTo).toBeNull()
  })

  it('takes an amount in dollars as the same only to the cent', () => {
    const hotel = (amount) => [{ id: 'e1', cardId: 'c1', date: '2026-05-05', description: 'Hotel', amount, installments: 1, currency: 'USD' }]
    expect(drafts(hotel(150))[2].status).toBe('similar')
    expect(drafts(hotel(150.01))[2].status).toBe('new')
    expect(drafts(hotel(149))[2].status).toBe('new')
  })

  it('pairs each one loaded by hand with a single row, the nearest', () => {
    const taxi = statement.rows[0]
    const twice = { ...statement, rows: [taxi, { ...taxi, voucher: '004412', pesos: 2306 }] }
    const byHand = [{ id: 'e1', cardId: 'c1', date: '2026-05-02', description: 'Taxi', amount: 2305, installments: 1 }]
    const result = statementDrafts(twice, { card, expenses: byHand, merchants, categories, today: '2026-06-01' })
    // The first row takes it (it is within reach), so the second one is new.
    expect(result.map((draft) => draft.status)).toEqual(['similar', 'new'])
  })

  describe('statementDrafts: what was written down in the expense manager', () => {
    // The kiosk (05-03, $ 4.500,50) goes in the statement that closes on 05-28 and is due on 06-08.
    const spent = (changes) => ({ id: 'm1', date: '2026-06-05', type: 'expense', amount: 4500, description: 'Kiosco', ...changes })
    const withMovements = (movements, expenses = []) =>
      statementDrafts(statement, { card, expenses, movements, merchants, categories, today: '2026-07-01' })

    it('marks a purchase written down between three days before it and twenty after it is due', () => {
      const [, kiosk] = withMovements([spent()])
      expect(kiosk).toMatchObject({ status: 'similar', similarIn: 'movements', similarTo: { id: 'm1' } })
      expect(withMovements([spent({ date: '2026-04-30' })])[1].status).toBe('similar')
      expect(withMovements([spent({ date: '2026-06-28' })])[1].status).toBe('similar')
      expect(withMovements([spent({ date: '2026-04-29' })])[1].status).toBe('new')
      expect(withMovements([spent({ date: '2026-06-29' })])[1].status).toBe('new')
    })

    it('takes about the same amount only the very day of the purchase', () => {
      // The taxi was $ 2.300 on 05-02: $ 2.340 is less than 2% away.
      const taxi = (date) => withMovements([spent({ date, amount: 2340, description: 'Taxi' })])[0].status
      expect(taxi('2026-05-02')).toBe('similar')
      expect(taxi('2026-05-03')).toBe('new')
    })

    it('finds an installment written down when it was paid', () => {
      // The 6 installments of $ 10.000,33 of a purchase of 02-10: the third one is due on 05-08.
      const [, , , furniture] = withMovements([spent({ date: '2026-05-08', amount: 10000, description: 'Muebles' })])
      expect(furniture).toMatchObject({ status: 'similar', similarIn: 'movements' })
    })

    it('leaves out incomes, another currency and refunds, and pairs each one with a single row', () => {
      expect(withMovements([spent({ type: 'income' })])[1].status).toBe('new')
      expect(withMovements([spent({ date: '2026-05-05', amount: 150, currency: 'USD' })])[2].status).toBe('similar')
      expect(withMovements([spent({ date: '2026-05-05', amount: 150 })])[2].status).toBe('new')
      const kiosk = statement.rows[1]
      const twice = { ...statement, rows: [kiosk, { ...kiosk, voucher: '999999' }, { ...kiosk, voucher: '999998', pesos: -4500.5 }] }
      const result = statementDrafts(twice, { card, expenses: [], movements: [spent()], merchants, categories, today: '2026-07-01' })
      expect(result.map((draft) => draft.status)).toEqual(['similar', 'new', 'new'])
    })

    it('tells one loaded by hand on the card first', () => {
      const byHand = [{ id: 'e1', cardId: 'c1', date: '2026-05-03', description: 'Kiosco', amount: 4500, installments: 1 }]
      expect(withMovements([spent()], byHand)[1]).toMatchObject({ status: 'similar', similarIn: 'cards', similarTo: { id: 'e1' } })
    })
  })

  it('does not compare with the ones imported from a statement', () => {
    const other = { id: 'imp-x', cardId: 'c1', date: '2026-05-03', description: 'Otro', amount: 4500.5, installments: 1, statementText: 'OTRO', voucher: '111111' }
    expect(drafts([other])[1].status).toBe('new')
  })

  it('loads a tax without a voucher, told apart by its name', () => {
    const [tax] = statementDrafts({ ...read, rows: read.rows.filter((row) => row.tax) }, { card, expenses: [], merchants, categories, today: '2026-06-01' })
    expect(tax.expense).toEqual({
      id: 'imp-c1-2026-05-28-tax-db-rg-5617-30-',
      cardId: 'c1',
      date: '2026-05-28',
      amount: 300,
      installments: 1,
      statementText: 'DB.RG 5617 30%',
      description: 'DB.RG 5617 30%',
    })
    const again = statementDrafts({ ...read, rows: read.rows.filter((row) => row.tax) }, { card, expenses: [tax.expense], merchants, categories, today: '2026-06-01' })
    expect(again[0].status).toBe('imported')
  })

  it('marks a purchase dated after today', () => {
    expect(drafts([], '2026-05-04').map((draft) => draft.status)).toEqual(['new', 'new', 'future', 'new', 'future'])
  })

  it('gives two purchases with the same voucher and day different ids', () => {
    const twice = { ...statement, rows: [statement.rows[0], statement.rows[0]] }
    const ids = statementDrafts(twice, { card, expenses: [], merchants, categories, today: '2026-06-01' }).map(
      (draft) => draft.expense.id,
    )
    expect(new Set(ids).size).toBe(2)
  })
})

describe('statementDates', () => {
  const statement = { closing: '2026-10-01', due: '2026-10-09', nextClosing: '2026-10-29', nextDue: '2026-11-11' }

  it('files each statement under the month its estimate closes in', () => {
    // Closing the 28th, the statement that closed on October 1st is September's.
    expect(statementDates(statement, { closingDay: 28, dueDay: 8 })).toEqual([
      { month: '2026-09', closing: '2026-10-01', due: '2026-10-09' },
      { month: '2026-10', closing: '2026-10-29', due: '2026-11-11' },
    ])
  })

  it('leaves the ones the card already has', () => {
    const card = { closingDay: 28, dueDay: 8, statements: [{ month: '2026-09', closing: '2026-09-30', due: '2026-10-09' }] }
    expect(statementDates(statement, card)).toEqual([{ month: '2026-10', closing: '2026-10-29', due: '2026-11-11' }])
  })

  it('gives none for a card without its days, or a statement without dates', () => {
    expect(statementDates(statement, { id: 'c1' })).toEqual([])
    expect(statementDates({ closing: null, due: null, nextClosing: null, nextDue: null }, { closingDay: 28, dueDay: 8 })).toEqual([])
  })
})
