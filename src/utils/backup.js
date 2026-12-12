// The backups: a CSV the app can read back, so a broken JSON or a dead disk has a restore
// point. There are five kinds, each with its own file, exported and restored from its own
// screen: the portfolio's (the catalog and every transaction), the credit cards' (the
// cards and their expenses), the categories', the accounts' (the accounts and their transfers)
// and the expense manager's (its movements).
import { findTransferError } from './accounts.js'
import { findParentError } from './categories.js'
import { findLedgerError } from './portfolio.js'
import {
  isValidAccount,
  isValidAsset,
  isValidCard,
  isValidCardExpense,
  isValidCategory,
  isValidMovement,
  isValidTransaction,
  isValidTransfer,
  localDay,
} from './validation.js'

// One row per item; `record` says which. In the portfolio's, assets go first and then
// transactions; in the cards', cards and then expenses. All in the order they are saved (two
// orders with the same date count in insertion order).
// The last row is `end` with how many items came before it: a file cut short (a download
// or a sync that didn't finish) is missing it, and would otherwise restore half the history.
const ASSET_FIELDS = ['symbol', 'name', 'type', 'category', 'color', 'price', 'change24h', 'ratio', 'localSymbol']
const TRANSACTION_FIELDS = [
  'id',
  'date',
  'type',
  'symbol',
  'quantity',
  'price',
  'fee',
  'funding',
  'proceeds',
  'amount',
  'newShares',
  'oldShares',
  'source',
]
const CARD_FIELDS = ['id', 'name', 'limit', 'color', 'last4', 'closingDay', 'dueDay', 'statements', 'payments', 'dollar']
const EXPENSE_FIELDS = ['id', 'cardId', 'date', 'description', 'amount', 'installments', 'currency', 'categoryId']
const CATEGORY_FIELDS = ['id', 'name', 'color', 'icon', 'kind', 'parentId']
const ACCOUNT_FIELDS = ['id', 'name', 'color', 'currency', 'balance', 'reserved', 'icon', 'portfolio', 'dollar']
const TRANSFER_FIELDS = ['id', 'date', 'fromId', 'toId', 'amount', 'received']
const MOVEMENT_FIELDS = ['id', 'date', 'type', 'amount', 'description', 'categoryId', 'accountId', 'currency']
// Each kind of backup: its records (`key` is where their items go in the backup and `id` the
// field that tells them apart) and the columns of its file. A file without one of the `optional` columns (one exported before
// the field existed) is still read.
const KINDS = {
  portfolio: {
    records: {
      asset: { key: 'assets', id: 'symbol', fields: ASSET_FIELDS },
      transaction: { key: 'transactions', id: 'id', fields: TRANSACTION_FIELDS },
    },
    columns: ['record', ...new Set([...TRANSACTION_FIELDS, ...ASSET_FIELDS])],
    file: 'portfolio-backup',
  },
  cards: {
    records: {
      card: { key: 'cards', id: 'id', fields: CARD_FIELDS },
      expense: { key: 'expenses', id: 'id', fields: EXPENSE_FIELDS },
    },
    columns: ['record', ...new Set([...EXPENSE_FIELDS, ...CARD_FIELDS])],
    // A file from before the payments of the statements, the dollar of the card or the
    // categories: every release since the first one with cards can still be restored.
    optional: ['payments', 'dollar', 'categoryId'],
    file: 'cards-backup',
  },
  categories: {
    records: { category: { key: 'categories', id: 'id', fields: CATEGORY_FIELDS } },
    columns: ['record', ...CATEGORY_FIELDS],
    optional: ['parentId'],
    file: 'categories-backup',
  },
  accounts: {
    records: {
      account: { key: 'accounts', id: 'id', fields: ACCOUNT_FIELDS },
      transfer: { key: 'transfers', id: 'id', fields: TRANSFER_FIELDS },
    },
    columns: ['record', ...new Set([...ACCOUNT_FIELDS, ...TRANSFER_FIELDS])],
    // A file from before the icons, or from before the transfers.
    optional: ['icon', 'portfolio', 'dollar', ...TRANSFER_FIELDS.filter((field) => field !== 'id')],
    file: 'accounts-backup',
  },
  movements: {
    records: { movement: { key: 'movements', id: 'id', fields: MOVEMENT_FIELDS } },
    columns: ['record', ...MOVEMENT_FIELDS],
    file: 'expenses-backup',
  },
}

// The kinds a backup has data of: more than one is a mix, and can't be restored.
const kindsIn = (backup) =>
  Object.keys(KINDS).filter((kind) => Object.values(KINDS[kind].records).some(({ key }) => backup[key] !== undefined))

// Which kind a backup is, by the lists it holds: `cards` or `expenses` is the cards',
// `categories` the categories', `accounts` or `transfers` the accounts' and `movements` the
// expense manager's.
export const backupKind = (backup) => kindsIn(backup)[0] ?? 'portfolio'

const NUMERIC = new Set([
  'quantity',
  'price',
  'fee',
  'amount',
  'newShares',
  'oldShares',
  'change24h',
  'ratio',
  'limit',
  'installments',
  'closingDay',
  'dueDay',
  'balance',
  'received',
])
// Fields that are either `true` or missing: they go as `true` in their cell.
const FLAGS = new Set(['reserved'])
// Fields that hold a list: they go as JSON in their cell.
const LISTS = new Set(['statements', 'payments'])
const NUMBER = /^-?\d+(\.\d+)?(e[+-]?\d+)?$/i
// The mark some editors put at the start of a UTF-8 file.
const BOM = 0xfeff
const END = 'end'
const INCOMPLETE = 'El archivo está incompleto: no llega hasta el final del backup'

// A missing field is an empty cell and an empty text is `""`, so the two come back apart.
function toCell(value, field) {
  if (value === undefined) return ''
  const isList = LISTS.has(field)
  const fits = isList
    ? Array.isArray(value)
    : FLAGS.has(field)
      ? value === true
      : NUMERIC.has(field)
        ? Number.isFinite(value)
        : typeof value === 'string'
  if (!fits) {
    throw new Error(`No se puede exportar "${field}": tiene un valor que el backup no sabe guardar`)
  }
  const text = isList ? JSON.stringify(value) : String(value)
  return text === '' || /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

function toRow(record, item, { records, columns }) {
  const unknown = Object.keys(item).find((field) => !records[record].fields.includes(field))
  // Dropping a field the backup doesn't know would lose data without anyone noticing.
  if (unknown) throw new Error(`No se puede exportar: el backup no conoce el campo "${unknown}"`)
  return columns.map((column) => (column === 'record' ? record : toCell(item[column], column))).join(',')
}

// `{ assets, transactions }` gives the portfolio's file, `{ cards, expenses }` the cards',
// `{ categories }` the categories', `{ accounts, transfers }` the accounts' and
// `{ movements }` the expense manager's.
export function toBackupCsv(backup) {
  const kind = KINDS[backupKind(backup)]
  const items = Object.entries(kind.records).flatMap(([record, { key }]) =>
    backup[key].map((item) => toRow(record, item, kind)),
  )
  const end = kind.columns.map((column) => ({ record: END, id: items.length })[column] ?? '').join(',')
  return [kind.columns.join(','), ...items, end].join('\r\n') + '\r\n'
}

// 'portfolio-backup-2026-11-05.csv', or 'cards-backup-…', 'categories-backup-…',
// 'accounts-backup-…' and 'expenses-backup-…'.
export const backupFileName = (date = new Date(), kind = 'portfolio') => `${KINDS[kind].file}-${localDay(date)}.csv`

// Splits the text into rows of `{ text, quoted }` cells. Quoted cells keep commas, quotes and line breaks.
function readCells(text) {
  const rows = []
  let row = []
  let cell = { text: '', quoted: false }
  let inQuotes = false

  const endCell = () => {
    row.push(cell)
    cell = { text: '', quoted: false }
  }
  const endRow = () => {
    endCell()
    // A blank line (the one after the last row) is not a record.
    if (row.length > 1 || row[0].text || row[0].quoted) rows.push(row)
    row = []
  }

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    if (inQuotes) {
      if (char !== '"') cell.text += char
      else if (text[index + 1] === '"') {
        cell.text += '"'
        index += 1
      } else inQuotes = false
    } else if (char === '"' && cell.text === '') {
      inQuotes = true
      cell.quoted = true
    } else if (char === ',') endCell()
    else if (char === '\n') endRow()
    else if (char !== '\r') cell.text += char
  }
  if (inQuotes) throw new Error(INCOMPLETE)
  endRow()
  return rows
}

function fromCell({ text, quoted }, field, line) {
  if (LISTS.has(field)) {
    try {
      return JSON.parse(text)
    } catch {
      throw new Error(`Línea ${line}: "${field}" no se puede leer`)
    }
  }
  if (FLAGS.has(field)) {
    if (text !== 'true') throw new Error(`Línea ${line}: "${text}" no es un valor válido para "${field}"`)
    return true
  }
  if (!NUMERIC.has(field)) return text
  if (quoted || !NUMBER.test(text)) throw new Error(`Línea ${line}: "${text}" no es un número válido para "${field}"`)
  return Number(text)
}

// Reads a backup back: `{ assets, transactions }` from a file of the portfolio,
// `{ cards, expenses }` from one of the cards, `{ categories }` from one of the categories
// and `{ accounts, transfers }` from one of the accounts (its columns say which it is). Throws with the line that is wrong.
// It only rebuilds what the file says: `findBackupError` decides whether it can be restored.
export function parseBackupCsv(text) {
  const [header, ...rows] = readCells(text.charCodeAt(0) === BOM ? text.slice(1) : text)
  const columns = header?.map((cell) => cell.text) ?? []
  const kind = Object.values(KINDS).find((candidate) =>
    candidate.columns.every((column) => columns.includes(column) || candidate.optional?.includes(column)),
  )
  if (!kind) {
    throw new Error(
      'No es un backup de FinanzUp: faltan columnas. Si lo abriste y guardaste con Excel, usá el archivo original.',
    )
  }

  const end = rows.pop()
  const cellOf = (cells, column) => cells[columns.indexOf(column)]?.text
  if (!end || cellOf(end, 'record') !== END || cellOf(end, 'id') !== String(rows.length)) throw new Error(INCOMPLETE)

  const backup = Object.fromEntries(Object.values(kind.records).map(({ key }) => [key, []]))
  rows.forEach((cells, index) => {
    const line = index + 2
    // A decimal comma (a file saved by a spreadsheet) shifts every cell after it.
    if (cells.length !== columns.length) {
      throw new Error(`Línea ${line}: tiene ${cells.length} columnas y el encabezado ${columns.length}`)
    }
    const record = cellOf(cells, 'record')
    const kindOfRecord = kind.records[record]
    if (!kindOfRecord) throw new Error(`Línea ${line}: "${record ?? ''}" no es un tipo de registro conocido`)
    const { fields } = kindOfRecord

    const item = {}
    columns.forEach((column, position) => {
      const cell = cells[position]
      if (column === 'record' || !cell || (cell.text === '' && !cell.quoted)) return
      // A value under a column the backup doesn't know is ignored; under one of the other record, it's a mistake.
      if (!fields.includes(column)) {
        if (kind.columns.includes(column)) throw new Error(`Línea ${line}: "${column}" no va en un registro "${record}"`)
        return
      }
      item[column] = fromCell(cell, column, line)
    })
    // Keys in the order the app saves them, so a restored file reads like the original.
    const ordered = Object.fromEntries(fields.filter((field) => field in item).map((field) => [field, item[field]]))
    backup[kindOfRecord.key].push(ordered)
  })
  return backup
}

const firstRepeated = (values) => values.find((value, index) => values.indexOf(value) !== index)

function findCardsError({ cards, expenses }, today) {
  if (!Array.isArray(cards) || !Array.isArray(expenses)) return 'el backup no tiene las tarjetas con sus gastos'
  const badCard = cards.find((card) => !isValidCard(card))
  if (badCard) return `la tarjeta ${badCard.name ?? '(sin nombre)'} tiene datos inválidos`
  const badExpense = expenses.find((expense) => !isValidCardExpense(expense, today))
  if (badExpense) return `el gasto ${badExpense.description ?? '(sin descripción)'} tiene datos inválidos`
  if (firstRepeated(cards.map((card) => card.id))) return 'hay una tarjeta repetida'
  if (firstRepeated(expenses.map((expense) => expense.id))) return 'hay un gasto repetido'
  const cardIds = new Set(cards.map((card) => card.id))
  const lost = expenses.find((expense) => !cardIds.has(expense.cardId))
  return lost ? `el gasto ${lost.description} es de una tarjeta que no está en el backup` : null
}

function findCategoriesError({ categories }) {
  if (!Array.isArray(categories)) return 'el backup no tiene las categorías'
  const bad = categories.find((category) => !isValidCategory(category))
  if (bad) return `la categoría ${bad.name ?? '(sin nombre)'} tiene datos inválidos`
  if (firstRepeated(categories.map((category) => category.id))) return 'hay una categoría repetida'
  const misplaced = categories.find((category) => findParentError(category, categories))
  return misplaced ? `la categoría ${misplaced.name} no puede ser subcategoría: ${findParentError(misplaced, categories)}` : null
}

function findAccountsError({ accounts, transfers }, today) {
  if (!Array.isArray(accounts) || !Array.isArray(transfers)) return 'el backup no tiene las cuentas con sus transferencias'
  const bad = accounts.find((account) => !isValidAccount(account))
  if (bad) return `la cuenta ${bad.name ?? '(sin nombre)'} tiene datos inválidos`
  if (firstRepeated(accounts.map((account) => account.id))) return 'hay una cuenta repetida'
  if (transfers.some((transfer) => !isValidTransfer(transfer, today))) return 'hay una transferencia con datos inválidos'
  if (firstRepeated(transfers.map((transfer) => transfer.id))) return 'hay una transferencia repetida'
  return transfers.map((transfer) => findTransferError(transfer, accounts)).find(Boolean) ?? null
}

// The category and the account of a movement are not checked: they are in other backups, and
// a movement left without one of them says so on its screen.
function findMovementsError({ movements }, today) {
  if (!Array.isArray(movements)) return 'el backup no tiene los movimientos'
  const bad = movements.find((movement) => !isValidMovement(movement, today))
  if (bad) return `el movimiento ${bad.description ?? '(sin descripción)'} tiene datos inválidos`
  return firstRepeated(movements.map((movement) => movement.id)) ? 'hay un movimiento repetido' : null
}

// Why this backup can't replace the data, or null. The same rules the write endpoints apply
// one item at a time, over the whole set.
export function findBackupError(backup, today = localDay()) {
  // Each kind is restored on its own: one never carries the data of another.
  if (kindsIn(backup).length > 1) return 'el backup mezcla datos de más de una pantalla'
  const kind = backupKind(backup)
  if (kind === 'cards') return findCardsError(backup, today)
  if (kind === 'categories') return findCategoriesError(backup)
  if (kind === 'accounts') return findAccountsError(backup, today)
  if (kind === 'movements') return findMovementsError(backup, today)

  const { assets, transactions } = backup
  if (!Array.isArray(assets) || !Array.isArray(transactions)) return 'el backup no tiene activos y transacciones'

  const badAsset = assets.find((asset) => !isValidAsset(asset))
  if (badAsset) return `el activo ${badAsset.symbol ?? '(sin símbolo)'} tiene datos inválidos`
  const badTransaction = transactions.find((transaction) => !isValidTransaction(transaction, today))
  if (badTransaction) return `la transacción ${badTransaction.id ?? '(sin id)'} tiene datos inválidos`

  const repeatedSymbol = firstRepeated(assets.map((asset) => asset.symbol))
  if (repeatedSymbol) return `el activo ${repeatedSymbol} está repetido`
  const repeatedId = firstRepeated(transactions.map((transaction) => transaction.id))
  if (repeatedId) return `la transacción ${repeatedId} está repetida`

  const symbols = new Set(assets.map((asset) => asset.symbol))
  const orphan = transactions
    .flatMap((transaction) => [transaction.symbol, transaction.source])
    .find((symbol) => symbol !== undefined && !symbols.has(symbol))
  if (orphan) return `hay transacciones de ${orphan}, que no está entre los activos del backup`

  return findLedgerError(transactions)
}

const sameItem = (a, b) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort())

function compare(current, restored, key) {
  const before = new Map(current.map((item) => [item[key], item]))
  const after = new Set(restored.map((item) => item[key]))
  return {
    total: restored.length,
    added: restored.filter((item) => !before.has(item[key])).length,
    changed: restored.filter((item) => before.has(item[key]) && !sameItem(item, before.get(item[key]))).length,
    removed: current.filter((item) => !after.has(item[key])).length,
  }
}

// What restoring `backup` over `current` (the same kind of data) would do, to show before
// confirming.
export const summarizeRestore = (current, backup) =>
  Object.fromEntries(
    Object.values(KINDS[backupKind(backup)].records).map(({ key, id }) => [key, compare(current[key], backup[key], id)]),
  )
