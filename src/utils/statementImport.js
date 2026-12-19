// Reading the statement of a credit card (the PDF of the bank) into expenses. It knows the
// two statements of Banco Galicia, Visa's and Mastercard's: both list one purchase per line,
// in columns (date, reference, installment, voucher, pesos, dollars).
// `readStatement` gets the text of the file as the PDF places it (`pages`: each one a list of
// `{ text, x, right, y }`, see services/pdfText.js) and gives what the statement says;
// `statementDrafts` turns that into the expenses to load on a card, each with the name of
// its shop, its category and whether it is already loaded.
import { LOOSE_MATCH, addMonths, matchSlots, monthOf, statementOf } from './cards.js'
import { activeCategories, categoriesOfKind, normalizeText, suggestCategory } from './categories.js'
import { matchMerchant } from './merchants.js'

const MONTHS = { ene: 1, feb: 2, mar: 3, abr: 4, may: 5, jun: 6, jul: 7, ago: 8, sep: 9, set: 9, oct: 10, nov: 11, dic: 12 }
// '02-10-26' (Visa) or '02-Oct-26' (Mastercard).
const DATE = /^(\d{2})-(\d{2}|[A-Za-z]{3})-(\d{2})$/
// '2.300,00', '-6.543,21'
const MONEY = /^-?\d{1,3}(\.\d{3})*,\d{2}$/
const INSTALLMENT = /^(\d{2})\/(\d{2})$/
const VOUCHER = /^\d{4,8}$/
// Two texts are on the same line when they are this close in height.
const LINE_HEIGHT = 5
// How far from the edge of its column a text can be and still belong to it.
const COLUMN_SLACK = 14

const pad = (value) => String(value).padStart(2, '0')

// '02-10-26' → '2026-10-02', or null when it isn't a date.
export function toDay(text) {
  const match = DATE.exec(text)
  if (!match) return null
  const month = /^\d/.test(match[2]) ? Number(match[2]) : MONTHS[match[2].toLowerCase()]
  const day = Number(match[1])
  if (!month || month > 12 || day < 1 || day > 31) return null
  return `20${match[3]}-${pad(month)}-${pad(day)}`
}

// '1.234.567,89' → 1234567.89
export const toAmount = (text) => Number(text.replace(/\./g, '').replace(',', '.'))

// The texts of a page as lines, top to bottom, each left to right.
function linesOf(items) {
  const lines = []
  for (const item of [...items].filter((piece) => piece.text.trim()).sort((a, b) => a.y - b.y || a.x - b.x)) {
    const line = lines.at(-1)
    if (line && Math.abs(item.y - line.y) <= LINE_HEIGHT) line.items.push(item)
    else lines.push({ y: item.y, items: [item] })
  }
  return lines.map((line) => {
    // A text can bring several words ("PAGO MINIMO"); the columns are told by where it starts.
    const pieces = line.items.sort((a, b) => a.x - b.x).map((item) => ({ ...item, text: item.text.trim() }))
    return { items: pieces, text: pieces.map((piece) => piece.text).join(' ') }
  })
}

// What a reference says besides the shop: the purchase in its own currency, which the
// statement already brings in dollars. 'HOTEL * AB12 USD 150,00' (Visa) and
// 'MUSICA.COM (USA,ARS, 12000,00)' (Mastercard) are left as the shop alone.
// A tax also says what it was charged on: 'DB.RG 5617 30% ( 1000,00 )'.
const FOREIGN = [/\s+[A-Z]{3}\s+\d[\d.]*,\d{2}$/, /\s*\([A-Z]{3},\s*[A-Z]{3},\s*[\d.,]+\)$/, /\s*\(\s*[\d.,]+\s*\)$/]
// How the line of a tax, a perception or a charge of the bank starts.
// "DEV PER…" is a perception the bank gives back: a tax in negative.
const TAX = /^(PERC|DEV[. ]|DB[. ]|IMP|IVA\b|SELLOS|INTERES|COMISION|CARGO|SEGURO)/i
const cleanReference = (text) => FOREIGN.reduce((clean, pattern) => clean.replace(pattern, ''), text).replace(/\s+/g, ' ').trim()

// What the statement says: `{ network, closing, due, nextClosing, nextDue, rows, skipped }`.
// `network` is 'visa' or 'mastercard' (null when it doesn't say), `closing` and `due` the
// dates of this statement and `nextClosing` and `nextDue` the ones it announces for the next. Each row is a purchase: `{ date, text, voucher, pesos | usd, installment?,
// holder? }`, with `installment` as `{ number, count }` (the amount is of that one
// installment) and `holder` the last digits of the card that made it. A refund is a row
// like any other, with its amount in negative; so is a tax the bank gives back. `skipped`
// are the lines of the detail that are neither (no voucher, and not a tax): `{ date, text,
// pesos?, usd? }`.
// Throws when the file is not a statement it knows.
export function readStatement(pages) {
  const lines = pages.flatMap(linesOf)
  const title = lines.find((line) => /tarjeta\s+cr[eé]dito/i.test(line.text) || /resumen de tarjeta/i.test(line.text))?.text ?? ''
  const network = /visa/i.test(title) ? 'visa' : /master/i.test(title) ? 'mastercard' : null

  // The six dates of the header: the last closing and due date, this statement's and the next one's.
  const dates = lines
    .map((line) => line.items.map((item) => toDay(item.text)))
    .find((days) => days.length >= 4 && days.every(Boolean))
  const [, , closing = null, due = null, nextClosing = null, nextDue = null] = dates ?? []

  const rows = []
  const skipped = []
  // The columns, as the heading above the purchases places them.
  let columns = null
  // Mastercard splits the purchases of the month from the installments of older ones.
  let installmentsSection = false
  // Whether the purchases already started: before them only the taxes are read.
  let detail = false
  // The rows since the last line that says whose card they are (Visa).
  let pending = []

  for (const line of lines) {
    const heading = (name) => line.items.find((item) => item.text.toUpperCase() === name)
    // The summary above the purchases has the same two columns, and the taxes without a date.
    if (heading('PESOS')) {
      const dollars = line.items.find((item) => /^D[OÓ]LARES$/i.test(item.text))
      columns = { pesos: heading('PESOS').right, dollars: dollars?.right ?? Infinity, installment: heading('CUOTA') ?? null }
      detail = detail || Boolean(heading('FECHA'))
      continue
    }
    if (!columns) continue
    if (/^CUOTAS? DEL MES$/i.test(line.text)) installmentsSection = true
    if (/^COMPRAS DEL MES$/i.test(line.text)) installmentsSection = false

    const holder = /^TARJETA (\d{4}) Total Consumos/i.exec(line.text)
    if (holder) {
      for (const row of pending) row.holder = holder[1]
      pending = []
      continue
    }

    const dated = toDay(line.items[0].text)
    const isTax = TAX.test(dated ? line.items.slice(1).map((item) => item.text).join(' ') : line.text)
    if (!isTax && (!dated || !detail)) continue
    // A tax without a date is of the day the statement closed.
    const date = dated ?? closing
    if (!date) continue
    const rest = dated ? line.items.slice(1) : line.items

    const amounts = rest.filter((item) => MONEY.test(item.text) && item.right > columns.pesos - 80)
    const inColumn = (edge) => amounts.find((item) => Math.abs(item.right - edge) <= COLUMN_SLACK)
    const pesos = inColumn(columns.pesos)
    const usd = inColumn(columns.dollars)
    const voucher = rest.find((item) => VOUCHER.test(item.text) && item.right < columns.pesos - 40)
    const isInstallment = (item) =>
      INSTALLMENT.test(item.text) &&
      (columns.installment
        ? item.x >= columns.installment.x - COLUMN_SLACK && item.x <= columns.installment.right + COLUMN_SLACK
        : installmentsSection)
    const installment = rest.find(isInstallment)

    const words = rest.filter(
      (item) =>
        item !== voucher &&
        item !== installment &&
        !amounts.includes(item) &&
        // Visa marks each purchase with a letter before the reference.
        !(item.text.length === 1 && item === rest[0] && rest.length > 1),
    )
    const text = cleanReference(words.map((item) => item.text).join(' '))
    const money = {
      ...(pesos && toAmount(pesos.text) !== 0 ? { pesos: toAmount(pesos.text) } : {}),
      ...(usd && toAmount(usd.text) !== 0 ? { usd: toAmount(usd.text) } : {}),
    }
    if (!text || (money.pesos === undefined && money.usd === undefined)) continue

    // A row is in one currency: a purchase has its voucher and a tax its name. In negative
    // it is a refund. The rest (a payment, an adjustment) is left out.
    const addsUp = money.pesos === undefined || money.usd === undefined
    if (!addsUp || (!voucher && !isTax)) {
      skipped.push({ date, text, ...money })
      continue
    }
    if (!voucher) {
      rows.push({ date, text, tax: true, ...money })
      continue
    }
    const match = installment && INSTALLMENT.exec(installment.text)
    const row = {
      date,
      text,
      voucher: voucher.text,
      ...money,
      ...(match && Number(match[2]) > 1 ? { installment: { number: Number(match[1]), count: Number(match[2]) } } : {}),
    }
    rows.push(row)
    pending.push(row)
  }

  if (!rows.length && !skipped.length) {
    throw new Error('No se encontraron consumos: no parece un resumen de Visa o Mastercard del Banco Galicia.')
  }
  return { network, closing, due, nextClosing, nextDue, rows, skipped }
}

const cents = (amount) => Math.round(amount * 100)

// The expense a row of the statement is: the whole purchase, as the app keeps it. An
// installment brings its own amount, so the total is that times how many there are.
function expenseOf(row, cardId) {
  const count = row.installment?.count ?? 1
  const currency = row.usd !== undefined ? 'USD' : undefined
  return {
    // A tax has no voucher: its name tells it apart.
    id: `imp-${cardId}-${row.date}-${row.voucher ?? `tax-${normalizeText(row.text).replace(/[^a-z0-9]+/g, '-')}`}`,
    cardId,
    date: row.date,
    amount: (cents(row.usd ?? row.pesos) * count) / 100,
    installments: count,
    ...(currency ? { currency } : {}),
    statementText: row.text,
    ...(row.voucher && { voucher: row.voucher }),
  }
}

// An amount in pesos typed by hand is often rounded (753.000,50 as 753.000 or 753.001): the
// cents and the last digit don't count, so two amounts less than $ 10 apart are the same.
// In dollars they have to be the same to the cent.
const CLOSE = { ARS: 10, USD: 0.005 }

// How far `other` is from the amount of `expense`, or from one of its installments (one
// loaded by hand may have that as its total); Infinity when it is another currency.
function amountGap(expense, other) {
  const currency = expense.currency ?? 'ARS'
  if ((other.currency ?? 'ARS') !== currency) return Infinity
  return Math.min(
    ...[expense.amount, expense.amount / expense.installments].map((amount) => {
      const gap = Math.abs(other.amount - amount)
      return gap < CLOSE[currency] ? gap : Infinity
    }),
  )
}

// The expense of `candidates` made the same day as `expense` for about the same amount: the
// nearest one, or null.
function nearest(expense, candidates) {
  let best = null
  let bestGap = Infinity
  for (const other of candidates) {
    if (other.date !== expense.date) continue
    const gap = amountGap(expense, other)
    if (gap < bestGap) [best, bestGap] = [other, gap]
  }
  return best
}

// The expense of the expense manager (`movements`) that `expense` of `card` looks like: one
// written down by hand around the purchase or the payment of one of its installments, for the
// same amount (matchSlots: the window of importing from another app), or for about the same
// the very day of the purchase. The one for the same amount first, then the nearest in time
// and in amount; null when there is none. A refund looks like none: a movement is no refund.
function nearestMovement(expense, card, movements) {
  if (!(expense.amount > 0)) return null
  const currency = expense.currency ?? 'ARS'
  const slots = matchSlots(expense, card)
  let best = null
  let bestScore = null
  for (const movement of movements) {
    if (movement.type !== 'expense' || (movement.currency ?? 'ARS') !== currency) continue
    for (const slot of slots) {
      const gap = Math.min(...slot.amounts.map((amount) => Math.abs(movement.amount - amount)))
      const same = movement.date >= slot.from && movement.date <= slot.to && gap < CLOSE[currency]
      const about = slot.part.number === 1 && movement.date === expense.date && gap < movement.amount * LOOSE_MATCH
      if (!same && !about) continue
      const score = [same ? 0 : 1, daysApart(movement.date, slot.near), gap]
      // The first part of the score that differs decides.
      const at = bestScore ? score.findIndex((value, index) => value !== bestScore[index]) : 0
      if (!bestScore || (at >= 0 && score[at] < bestScore[at])) [best, bestScore] = [movement, score]
    }
  }
  return best
}

// The expenses to load on `card` from a statement, one draft per row: `{ expense, row,
// merchant, keyword, status }`. `expense` is ready to save, with the description of its shop
// (`merchant`, the one whose text it has, or the text as it came) and the category its
// keywords propose (`keyword`). `status` says whether it is there already: 'imported' (the
// same voucher on the same day), 'similar' (one loaded by hand that day for that amount),
// 'future' (dated after `today`, which an expense can't be) or 'new'. A 'similar' one brings
// what it looks like in `similarTo`, and `similarIn` says where it is: 'cards' (an expense
// of the card loaded by hand) or 'movements' (one written down in the expense manager, see
// nearestMovement). Each one loaded by hand goes with a single row.
export function statementDrafts(statement, { card, expenses, movements = [], merchants, categories, today }) {
  const own = expenses.filter((expense) => expense.cardId === card.id)
  const offered = categoriesOfKind(activeCategories(categories), 'expense')
  const seen = new Set()
  // The ones not imported from a statement, which an import can't tell by their voucher.
  const byHand = own.filter((expense) => expense.statementText === undefined)
  const written = [...movements]

  return statement.rows.map((row) => {
    const expense = expenseOf(row, card.id)
    // Two rows of one file can't share an id.
    while (seen.has(expense.id)) expense.id += '-2'
    seen.add(expense.id)

    const match = matchMerchant(row.text, merchants)
    expense.description = match?.merchant.name ?? row.text
    const suggestion = suggestCategory(expense.description, offered) ?? suggestCategory(row.text, offered)
    if (suggestion) expense.categoryId = suggestion.category.id

    const imported = own.some(
      (other) => other.id === expense.id || (row.voucher && other.voucher === row.voucher && other.date === row.date),
    )
    // The one loaded by hand it looks like: the nearest in amount, and each one for a single row.
    const onCard = imported ? null : nearest(expense, byHand)
    if (onCard) byHand.splice(byHand.indexOf(onCard), 1)
    const inManager = imported || onCard ? null : nearestMovement(expense, card, written)
    if (inManager) written.splice(written.indexOf(inManager), 1)
    const similarTo = onCard ?? inManager
    const status = imported ? 'imported' : similarTo ? 'similar' : row.date > today ? 'future' : 'new'
    return {
      expense,
      row,
      merchant: match?.merchant ?? null,
      keyword: suggestion?.keyword ?? null,
      status,
      similarTo,
      ...(similarTo && { similarIn: onCard ? 'cards' : 'movements' }),
    }
  })
}

const daysApart = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 86400000

// The real dates a statement brings that `card` doesn't have yet, as it keeps them:
// `[{ month, closing, due }]`, this statement's and the next one's. A statement is named
// after the month its estimate closes in, so each one goes to the month whose estimated
// closing (by the card's closing day) is nearest. Empty for a card without its days, whose
// statements can't be told apart.
export function statementDates(statement, card) {
  if (!card?.closingDay) return []
  const byDays = { closingDay: card.closingDay, dueDay: card.dueDay }
  const saved = new Set((card.statements ?? []).map((item) => item.month))
  const found = []
  for (const [closing, due] of [
    [statement.closing, statement.due],
    [statement.nextClosing, statement.nextDue],
  ]) {
    if (!closing || !due || due <= closing) continue
    const [month] = [-1, 0, 1]
      .map((shift) => addMonths(monthOf(closing), shift))
      .sort((a, b) => daysApart(statementOf(a, byDays).closing, closing) - daysApart(statementOf(b, byDays).closing, closing))
    if (!saved.has(month) && !found.some((item) => item.month === month)) found.push({ month, closing, due })
  }
  return found
}
