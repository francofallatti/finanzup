// The backups: a CSV the app can read back, so a broken JSON or a dead disk has a restore
// point. There are six kinds, each with its own file, and one file of the whole app that
// holds them all (`{ full: { [kind]: backup } }`): the portfolio's (the catalog and every transaction), the credit cards' (the
// cards and their expenses), the categories', the accounts' (the accounts and their transfers)
// the expense manager's (its movements) and the budget's (the income of the month and its
// parts).
import { findTransferError } from './accounts.js'
import { findKeywordError, findParentError } from './categories.js'
import { findMerchantError } from './merchants.js'
import { findLedgerError } from './portfolio.js'
import {
  isValidAccount,
  isValidAsset,
  isValidBudget,
  isValidCard,
  isValidCardExpense,
  isValidCategory,
  isValidMerchant,
  isValidMovement,
  isValidMovementRule,
  isValidRecurring,
  isValidTargets,
  isValidSpending,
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
// The target allocation of the portfolio goes with it.
const TARGET_FIELDS = ['kind', 'key', 'percent']
const CARD_FIELDS = ['id', 'name', 'limit', 'color', 'last4', 'closingDay', 'dueDay', 'statements', 'payments', 'dollar', 'network']
const EXPENSE_FIELDS = ['id', 'cardId', 'date', 'description', 'amount', 'installments', 'currency', 'categoryId', 'recurringId', 'statementText', 'voucher']
// The expenses that repeat go with the cards.
const RECURRING_FIELDS = ['id', 'cardId', 'description', 'amount', 'currency', 'categoryId', 'day', 'last']
// The monthly spending limit goes with the cards too: one item at most.
const SPENDING_FIELDS = ['monthly']
const CATEGORY_FIELDS = ['id', 'name', 'color', 'icon', 'kind', 'parentId', 'keywords', 'archived']
// The names of the shops go with the categories (`merchants` in their backup): both are
// rules over the description of an expense.
const MERCHANT_FIELDS = ['id', 'name', 'patterns']
const ACCOUNT_FIELDS = ['id', 'name', 'color', 'currency', 'balance', 'reserved', 'icon', 'portfolio', 'dollar', 'goal']
const TRANSFER_FIELDS = ['id', 'date', 'fromId', 'toId', 'amount', 'received', 'usd']
const MOVEMENT_FIELDS = ['id', 'date', 'time', 'type', 'amount', 'description', 'categoryId', 'accountId', 'currency', 'recurringId']
// The movements that repeat go with the movements (`repeating` in their backup).
const MOVEMENT_RULE_FIELDS = ['id', 'type', 'description', 'amount', 'currency', 'categoryId', 'accountId', 'day', 'last']
// The budget is one object (`{ income, groups }`), and a backup holds lists: its income goes
// as the one item of `budget`, with the parts of the past months, and its parts in `groups`
// (`budgetToBackup`).
const BUDGET_FIELDS = ['income', 'past']
const GROUP_FIELDS = ['id', 'name', 'color', 'amount', 'percent', 'categoryIds', 'limits', 'saving']
// Each kind of backup: its records (`key` is where their items go in the backup and `id` the
// field that tells them apart) and the columns of its file. A file without one of the `optional` columns (one exported before
// the field existed) is still read.
const KINDS = {
  portfolio: {
    records: {
      asset: { key: 'assets', id: 'symbol', fields: ASSET_FIELDS },
      transaction: { key: 'transactions', id: 'id', fields: TRANSACTION_FIELDS },
      target: { key: 'targets', id: 'key', fields: TARGET_FIELDS },
    },
    columns: ['record', ...new Set([...TRANSACTION_FIELDS, ...ASSET_FIELDS, ...TARGET_FIELDS])],
    // A file from before the target allocation; a backup without `targets` has none.
    optional: TARGET_FIELDS,
    file: 'portfolio-backup',
  },
  cards: {
    records: {
      card: { key: 'cards', id: 'id', fields: CARD_FIELDS },
      expense: { key: 'expenses', id: 'id', fields: EXPENSE_FIELDS },
      recurring: { key: 'recurring', id: 'id', fields: RECURRING_FIELDS },
      // It has no id: there is only one, as with the income of the budget.
      spending: { key: 'spending', id: 'id', fields: SPENDING_FIELDS },
    },
    columns: ['record', ...new Set([...EXPENSE_FIELDS, ...CARD_FIELDS, ...RECURRING_FIELDS, ...SPENDING_FIELDS])],
    // A file from before the payments of the statements, the dollar of the card or the
    // categories: every release since the first one with cards can still be restored.
    optional: ['payments', 'dollar', 'network', 'categoryId', 'recurringId', 'day', 'last', 'monthly', 'statementText', 'voucher'],
    file: 'cards-backup',
  },
  categories: {
    records: {
      category: { key: 'categories', id: 'id', fields: CATEGORY_FIELDS },
      merchant: { key: 'merchants', id: 'id', fields: MERCHANT_FIELDS },
    },
    columns: ['record', ...new Set([...CATEGORY_FIELDS, ...MERCHANT_FIELDS])],
    // A file from before the subcategories, the keywords or the names of the shops.
    optional: ['parentId', 'keywords', 'archived', 'patterns'],
    file: 'categories-backup',
  },
  accounts: {
    records: {
      account: { key: 'accounts', id: 'id', fields: ACCOUNT_FIELDS },
      transfer: { key: 'transfers', id: 'id', fields: TRANSFER_FIELDS },
    },
    columns: ['record', ...new Set([...ACCOUNT_FIELDS, ...TRANSFER_FIELDS])],
    // A file from before the icons, or from before the transfers.
    optional: ['icon', 'portfolio', 'dollar', 'goal', ...TRANSFER_FIELDS.filter((field) => field !== 'id')],
    file: 'accounts-backup',
  },
  movements: {
    records: {
      movement: { key: 'movements', id: 'id', fields: MOVEMENT_FIELDS },
      repeating: { key: 'repeating', id: 'id', fields: MOVEMENT_RULE_FIELDS },
    },
    columns: ['record', ...new Set([...MOVEMENT_FIELDS, ...MOVEMENT_RULE_FIELDS])],
    // A file from before the movements that repeat, or before the time.
    optional: ['recurringId', 'day', 'last', 'time'],
    file: 'expenses-backup',
  },
  budget: {
    records: {
      // It has no id: there is only one, so the one in the backup is compared with the one saved.
      budget: { key: 'budget', id: 'id', fields: BUDGET_FIELDS },
      group: { key: 'groups', id: 'id', fields: GROUP_FIELDS },
    },
    columns: ['record', ...GROUP_FIELDS, ...BUDGET_FIELDS],
    // A file from before the limits by category, the parts for saving or the past ones.
    optional: ['limits', 'saving', 'past'],
    file: 'budget-backup',
  },
}

// The kinds of backup, in the order the settings screen lists them.
export const BACKUP_KINDS = Object.keys(KINDS)
// The lists a backup of `kind` holds: `['assets', 'transactions', 'targets']`.
export const backupKeys = (kind) => Object.values(KINDS[kind].records).map(({ key }) => key)

// The budget as its backup holds it, and back.
export const budgetToBackup = ({ groups, ...budget }) => ({ budget: [budget], groups })
export const backupToBudget = ({ budget, groups }) => ({ ...budget[0], groups })

// The kinds a backup has data of: more than one is a mix, and can't be restored.
const kindsIn = (backup) =>
  Object.keys(KINDS).filter((kind) => Object.values(KINDS[kind].records).some(({ key }) => backup[key] !== undefined))

// Which kind a backup is, by the lists it holds: `cards` or `expenses` is the cards',
// `categories` the categories', `accounts` or `transfers` the accounts' and `movements` the
// expense manager's and `budget` or `groups` the budget's.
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
  'day',
  'closingDay',
  'dueDay',
  'balance',
  'received',
  'usd',
  'percent',
  'income',
  'monthly',
  'goal',
])
// Fields that are either `true` or missing: they go as `true` in their cell.
const FLAGS = new Set(['reserved', 'archived'])
// Fields that hold a list: they go as JSON in their cell.
const LISTS = new Set(['statements', 'payments', 'categoryIds', 'limits', 'keywords', 'patterns', 'past'])
// The ones that are an object, written the same way.
const OBJECTS = new Set(['saving'])
const NUMBER = /^-?\d+(\.\d+)?(e[+-]?\d+)?$/i
// The mark some editors put at the start of a UTF-8 file.
const BOM = 0xfeff
const END = 'end'
// What the rows that split the file of the whole app start with.
const FULL = 'backup'
const FULL_FILE = 'finanzup-backup'
const withoutBom = (text) => (text.charCodeAt(0) === BOM ? text.slice(1) : text)
const INCOMPLETE = 'El archivo está incompleto: no llega hasta el final del backup'

// A missing field is an empty cell and an empty text is `""`, so the two come back apart.
function toCell(value, field) {
  if (value === undefined) return ''
  const isJson = LISTS.has(field) || OBJECTS.has(field)
  const fits = isJson
    ? Array.isArray(value) === LISTS.has(field) && typeof value === 'object'
    : FLAGS.has(field)
      ? value === true
      : NUMERIC.has(field)
        ? Number.isFinite(value)
        : typeof value === 'string'
  if (!fits) {
    throw new Error(`No se puede exportar "${field}": tiene un valor que el backup no sabe guardar`)
  }
  const text = isJson ? JSON.stringify(value) : String(value)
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
    (backup[key] ?? []).map((item) => toRow(record, item, kind)),
  )
  const end = kind.columns.map((column) => ({ record: END, id: items.length })[column] ?? '').join(',')
  return [kind.columns.join(','), ...items, end].join('\r\n') + '\r\n'
}

// The file of the whole app (`backups`: each backup by its kind): the file of each kind, one
// after the other, each under a row `backup,<kind>`. The last row says how many there are, so
// a file cut short is told apart.
export function toFullBackupCsv(backups) {
  const kinds = BACKUP_KINDS.filter((kind) => backups[kind])
  return kinds.map((kind) => `${FULL},${kind}\r\n${toBackupCsv(backups[kind])}`).join('') + `${FULL},${END},${kinds.length}\r\n`
}

// 'portfolio-backup-2026-11-05.csv', or 'cards-backup-…', 'categories-backup-…',
// 'accounts-backup-…', 'expenses-backup-…' and 'budget-backup-…'; with `full`, the one of the
// whole app, 'finanzup-backup-…'.
export const backupFileName = (date = new Date(), kind = 'portfolio') =>
  `${KINDS[kind]?.file ?? FULL_FILE}-${localDay(date)}.csv`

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
  if (LISTS.has(field) || OBJECTS.has(field)) {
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
  const rows = readCells(withoutBom(text))
  if (rows[0]?.[0].text === FULL) throw new Error('Es un backup de toda la app: se restaura desde Configuración.')
  return parseRows(rows)
}

function parseRows([header, ...rows]) {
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

export const isFullBackupCsv = (text) => withoutBom(text).startsWith(`${FULL},`)

// Reads the file of the whole app back: `{ full: { [kind]: backup } }`. A part of a kind this
// version doesn't know (a file from a newer one) is left out.
export function parseFullBackupCsv(text) {
  const rows = readCells(withoutBom(text))
  const last = rows.pop()
  const parts = []
  for (const row of rows) {
    if (row[0].text === FULL && !row[0].quoted) parts.push({ kind: row[1]?.text, rows: [] })
    else if (!parts.length) throw new Error('No es un backup de toda la app de FinanzUp.')
    else parts.at(-1).rows.push(row)
  }
  if (!last || last[0].text !== FULL || last[1]?.text !== END || last[2]?.text !== String(parts.length)) {
    throw new Error(INCOMPLETE)
  }

  const full = {}
  for (const { kind, rows: partRows } of parts) {
    if (!KINDS[kind]) continue
    if (full[kind]) throw new Error(`El backup trae dos veces la parte "${kind}"`)
    let backup
    try {
      backup = parseRows(partRows)
    } catch (error) {
      throw new Error(`En la parte "${kind}": ${error.message}`, { cause: error })
    }
    if (backupKind(backup) !== kind) throw new Error(`La parte "${kind}" del backup trae otros datos`)
    full[kind] = backup
  }
  return { full }
}

// Reads either file: the one of a kind or the one of the whole app.
export const parseAnyBackupCsv = (text) => (isFullBackupCsv(text) ? parseFullBackupCsv(text) : parseBackupCsv(text))

const firstRepeated = (values) => values.find((value, index) => values.indexOf(value) !== index)

function findCardsError({ cards, expenses, recurring = [], spending = [] }, today) {
  if (!Array.isArray(cards) || !Array.isArray(expenses)) return 'el backup no tiene las tarjetas con sus gastos'
  const badCard = cards.find((card) => !isValidCard(card))
  if (badCard) return `la tarjeta ${badCard.name ?? '(sin nombre)'} tiene datos inválidos`
  const badExpense = expenses.find((expense) => !isValidCardExpense(expense, today))
  if (badExpense) return `el gasto ${badExpense.description ?? '(sin descripción)'} tiene datos inválidos`
  if (firstRepeated(cards.map((card) => card.id))) return 'hay una tarjeta repetida'
  if (firstRepeated(expenses.map((expense) => expense.id))) return 'hay un gasto repetido'
  const cardIds = new Set(cards.map((card) => card.id))
  const lost = expenses.find((expense) => !cardIds.has(expense.cardId))
  if (lost) return `el gasto ${lost.description} es de una tarjeta que no está en el backup`
  if (!Array.isArray(recurring) || !recurring.every(isValidRecurring)) return 'hay un gasto que se repite con datos inválidos'
  if (firstRepeated(recurring.map((rule) => rule.id))) return 'hay un gasto que se repite cargado dos veces'
  if (!isValidSpending(spending)) return 'el límite de gasto mensual tiene datos inválidos'
  const adrift = recurring.find((rule) => !cardIds.has(rule.cardId))
  return adrift ? `el gasto que se repite ${adrift.description} es de una tarjeta que no está en el backup` : null
}

function findCategoriesError({ categories, merchants = [] }) {
  if (!Array.isArray(categories)) return 'el backup no tiene las categorías'
  const bad = categories.find((category) => !isValidCategory(category))
  if (bad) return `la categoría ${bad.name ?? '(sin nombre)'} tiene datos inválidos`
  if (firstRepeated(categories.map((category) => category.id))) return 'hay una categoría repetida'
  const misplaced = categories.find((category) => findParentError(category, categories))
  if (misplaced) return `la categoría ${misplaced.name} no puede ser subcategoría: ${findParentError(misplaced, categories)}`
  const keywordError = categories.map((category) => findKeywordError(category, categories)).find(Boolean)
  if (keywordError) return keywordError
  if (!Array.isArray(merchants)) return 'los nombres de comercios tienen datos inválidos'
  const badMerchant = merchants.find((merchant) => !isValidMerchant(merchant))
  if (badMerchant) return `el comercio ${badMerchant.name ?? '(sin nombre)'} tiene datos inválidos`
  if (firstRepeated(merchants.map((merchant) => merchant.id))) return 'hay un comercio repetido'
  return merchants.map((merchant) => findMerchantError(merchant, merchants)).find(Boolean) ?? null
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
function findMovementsError({ movements, repeating = [] }, today) {
  if (!Array.isArray(movements)) return 'el backup no tiene los movimientos'
  const bad = movements.find((movement) => !isValidMovement(movement, today))
  if (bad) return `el movimiento ${bad.description ?? '(sin descripción)'} tiene datos inválidos`
  if (firstRepeated(movements.map((movement) => movement.id))) return 'hay un movimiento repetido'
  if (!Array.isArray(repeating) || !repeating.every(isValidMovementRule)) return 'hay un movimiento que se repite con datos inválidos'
  return firstRepeated(repeating.map((rule) => rule.id)) ? 'hay un movimiento que se repite cargado dos veces' : null
}

function findBudgetError(backup) {
  const { budget, groups } = backup
  if (!Array.isArray(budget) || !Array.isArray(groups)) return 'el backup no tiene el presupuesto con sus partes'
  if (budget.length !== 1) return 'el backup no tiene el ingreso del mes'
  return isValidBudget(backupToBudget(backup)) ? null : 'el presupuesto tiene datos inválidos'
}

// The one of the whole app: each part has to be restorable on its own.
function findFullError(full, today) {
  if (full === null || typeof full !== 'object' || Array.isArray(full)) return 'el backup no tiene datos'
  const parts = Object.entries(full)
  if (!parts.length) return 'el backup no tiene datos'
  for (const [kind, backup] of parts) {
    const known = KINDS[kind] && backup !== null && typeof backup === 'object' && backup.full === undefined
    if (!known || kindsIn(backup).join() !== kind) return `la parte "${kind}" del backup no trae sus datos`
    const error = findBackupError(backup, today)
    if (error) return error
  }
  return null
}

// Why this backup can't replace the data, or null. The same rules the write endpoints apply
// one item at a time, over the whole set.
export function findBackupError(backup, today = localDay()) {
  if (backup.full !== undefined) return findFullError(backup.full, today)
  // Each kind is restored on its own: one never carries the data of another.
  if (kindsIn(backup).length > 1) return 'el backup mezcla datos de más de una pantalla'
  const kind = backupKind(backup)
  if (kind === 'cards') return findCardsError(backup, today)
  if (kind === 'categories') return findCategoriesError(backup)
  if (kind === 'accounts') return findAccountsError(backup, today)
  if (kind === 'movements') return findMovementsError(backup, today)
  if (kind === 'budget') return findBudgetError(backup)

  const { assets, transactions, targets } = backup
  if (!Array.isArray(assets) || !Array.isArray(transactions)) return 'el backup no tiene activos y transacciones'
  if (targets !== undefined && !isValidTargets(targets)) return 'la asignación objetivo tiene datos inválidos'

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
    Object.values(KINDS[backupKind(backup)].records).map(({ key, id }) => [
      key,
      compare(current[key] ?? [], backup[key] ?? [], id),
    ]),
  )

// The same for the one of the whole app, kind by kind: `current` holds each backup by its kind.
export const summarizeFullRestore = (current, { full }) =>
  Object.fromEntries(Object.entries(full).map(([kind, backup]) => [kind, summarizeRestore(current[kind], backup)]))

// A short mark of what a backup holds (FNV-1a over its file): the same data gives the same
// mark, so it tells whether the data changed since a backup was downloaded.
export function backupFingerprint(backup) {
  return hashText(toBackupCsv(backup))
}

// A short hash of a text (FNV-1a), to tell whether two backups have the same data.
export function hashText(text) {
  let hash = 0x811c9dc5
  for (let index = 0; index < text.length; index += 1) {
    hash = Math.imul(hash ^ text.charCodeAt(index), 0x01000193)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}
