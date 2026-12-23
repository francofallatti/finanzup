// The history of changes: what was added, edited or deleted, said in words ("Se borró el
// gasto «Gimnasio» de $ 8.500"). The server writes one entry per change in a text file next to
// the data (server/changelog.js) and the settings show the last 30 days. It is only to look
// at: nothing is undone from it, but a deleted item keeps how it was.
import { formatIn, formatIsoDate, formatQuantity, formatUSD } from './format.js'

export const CHANGELOG_FILE = 'changelog.txt'
export const CHANGELOG_DAYS = 30

// Each document the API writes item by item: the key of its items, how a list of them is
// named and how one of them is named (with what else names it: its card, its accounts).
const money = (item) => formatIn(item.amount, item.currency ?? 'ARS')
const nameIn = (list, id) => list?.find((item) => item.id === id)?.name
const quoted = (text) => `«${text}»`
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
export const monthName = (month) => `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(2, 4)}`

const TRANSACTION_NAMES = {
  buy: (item) => `la compra de ${formatQuantity(item.quantity)} ${item.symbol}`,
  sell: (item) => `la venta de ${formatQuantity(item.quantity)} ${item.symbol}`,
  deposit: (item) => `el depósito de ${formatUSD(item.amount)}`,
  withdrawal: (item) => `el retiro de ${formatUSD(item.amount)}`,
  income: (item) =>
    `la renta de ${item.symbol} (${item.amount !== undefined ? formatUSD(item.amount) : `${formatQuantity(item.quantity)} ${item.symbol}`})`,
  split: (item) => `el split ${item.newShares}:${item.oldShares} de ${item.symbol}`,
}

const DOCUMENTS = {
  transactions: { list: 'las transacciones del portfolio', name: (item) => (TRANSACTION_NAMES[item.type] ?? (() => 'una transacción'))(item) },
  assets: { key: 'symbol', list: 'el catálogo del portfolio', name: (item) => `el activo ${item.symbol}` },
  cards: { list: 'las tarjetas', name: (item) => `la tarjeta ${quoted(item.name)}` },
  'card-expenses': {
    list: 'los gastos de las tarjetas',
    name: (item, context) => {
      const card = nameIn(context.cards, item.cardId)
      return `${item.amount < 0 ? 'la devolución' : 'el gasto'} ${quoted(item.description)}${card ? ` de la tarjeta ${card}` : ''}`
    },
    details: (item, context) => [
      formatIn(Math.abs(item.amount), item.currency ?? 'ARS'),
      item.installments > 1 && `${item.installments} cuotas`,
      formatIsoDate(item.date),
      nameIn(context.categories, item.categoryId),
    ],
  },
  'card-recurring': {
    list: 'los gastos que se repiten de las tarjetas',
    name: (item, context) => {
      const card = nameIn(context.cards, item.cardId)
      return `el gasto que se repite ${quoted(item.description)}${card ? ` de la tarjeta ${card}` : ''}`
    },
    details: (item, context) => [money(item), `el día ${item.day}`, nameIn(context.categories, item.categoryId)],
  },
  accounts: { list: 'las cuentas', name: (item) => `la cuenta ${quoted(item.name)}` },
  transfers: {
    list: 'las transferencias',
    name: (item, context) =>
      `la transferencia de ${nameIn(context.accounts, item.fromId) ?? 'una cuenta'} a ${nameIn(context.accounts, item.toId) ?? 'otra'}`,
    details: (item, context) => {
      const currency = (id) => context.accounts?.find((account) => account.id === id)?.currency ?? 'ARS'
      return [
        `${formatIn(item.amount, currency(item.fromId))}${item.received !== undefined ? ` → ${formatIn(item.received, currency(item.toId))}` : ''}`,
        formatIsoDate(item.date),
      ]
    },
  },
  movements: {
    list: 'los movimientos del gestor de gastos',
    name: (item) => `${item.type === 'income' ? 'el ingreso' : 'el gasto'} ${quoted(item.description)}`,
    details: (item, context) => [
      money(item),
      formatIsoDate(item.date),
      nameIn(context.categories, item.categoryId),
      nameIn(context.accounts, item.accountId),
    ],
  },
  'movement-recurring': {
    list: 'los movimientos que se repiten',
    name: (item) => `${item.type === 'income' ? 'el ingreso' : 'el gasto'} que se repite ${quoted(item.description)}`,
    details: (item, context) => [money(item), `el día ${item.day}`, nameIn(context.categories, item.categoryId)],
  },
  merchants: { list: 'las descripciones de los comercios', name: (item) => `la descripción ${quoted(item.name)}` },
  categories: {
    list: 'las categorías',
    name: (item, context) => {
      const parent = nameIn(context.categories, item.parentId)
      return `${parent ? 'la subcategoría' : 'la categoría'} ${quoted(item.name)}${parent ? ` de ${parent}` : ''}`
    },
    details: (item) => [item.kind === 'income' ? 'de ingresos' : 'de gastos'],
  },
}

// The area each document belongs to, for the icon of its entries.
export const AREAS = {
  transactions: 'portfolio',
  assets: 'portfolio',
  cards: 'cards',
  'card-expenses': 'cards',
  'card-recurring': 'cards',
  accounts: 'accounts',
  transfers: 'accounts',
  movements: 'movements',
  'movement-recurring': 'movements',
  merchants: 'cards',
  categories: 'categories',
}

// How each field reads in an edit, and how its value is shown.
const FIELD_NAMES = {
  amount: 'monto',
  description: 'descripción',
  date: 'fecha',
  categoryId: 'categoría',
  accountId: 'cuenta',
  cardId: 'tarjeta',
  installments: 'cuotas',
  currency: 'moneda',
  type: 'tipo',
  name: 'nombre',
  color: 'color',
  icon: 'ícono',
  limit: 'límite',
  last4: 'últimos dígitos',
  closingDay: 'día de cierre',
  dueDay: 'día de vencimiento',
  network: 'marca',
  dollar: 'dólar',
  balance: 'saldo',
  reserved: 'reservada',
  goal: 'objetivo',
  portfolio: 'portfolio',
  parentId: 'dentro de',
  keywords: 'palabras clave',
  archived: 'archivada',
  patterns: 'textos del resumen',
  day: 'día',
  fromId: 'desde',
  toId: 'hacia',
  received: 'llegó',
  usd: 'dólares',
  quantity: 'cantidad',
  price: 'precio',
  fee: 'comisión',
  funding: 'pagada con',
  proceeds: 'cobrada en',
  category: 'categoría',
  ratio: 'ratio',
  newShares: 'acciones nuevas',
  oldShares: 'acciones de antes',
}

const shownValue = (field, value, item, context) => {
  if (value === undefined || value === null) return '—'
  if (field === 'categoryId' || field === 'parentId') return nameIn(context.categories, value) ?? '—'
  if (field === 'accountId' || field === 'fromId' || field === 'toId') return nameIn(context.accounts, value) ?? '—'
  if (field === 'cardId') return nameIn(context.cards, value) ?? '—'
  if (field === 'amount' && item.currency !== undefined) return formatIn(value, item.currency)
  if ((field === 'amount' || field === 'balance' || field === 'limit' || field === 'goal') && typeof value === 'number') {
    return formatIn(value, item.currency ?? 'ARS')
  }
  if (field === 'date' && typeof value === 'string') return formatIsoDate(value)
  if (field === 'type') return { income: 'ingreso', expense: 'gasto' }[value] ?? value
  if (value === true) return 'sí'
  if (Array.isArray(value)) return value.join(', ') || '—'
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

// The payments of a card change one statement at a time: said as what happened to each.
function paymentChanges(before = [], after = []) {
  const byMonth = (list) => new Map(list.map((payment) => [payment.month, payment]))
  const old = byMonth(before)
  const now = byMonth(after)
  const said = []
  for (const [month, payment] of now) {
    if (!old.has(month)) said.push(`se registró el pago del resumen de ${monthName(month)}`)
    else if (JSON.stringify(old.get(month)) !== JSON.stringify(payment)) said.push(`se cambió el pago del resumen de ${monthName(month)}`)
  }
  for (const month of old.keys()) if (!now.has(month)) said.push(`se quitó el pago del resumen de ${monthName(month)}`)
  return said
}

function fieldChanges(before, after, context) {
  const fields = [...new Set([...Object.keys(before), ...Object.keys(after)])]
  const said = []
  for (const field of fields) {
    if (JSON.stringify(before[field]) === JSON.stringify(after[field])) continue
    if (field === 'payments') said.push(...paymentChanges(before.payments, after.payments))
    else if (field === 'statements') said.push('se cambiaron las fechas de los resúmenes')
    else if (field === 'time' || field === 'recurringId' || field === 'statementText' || field === 'voucher') continue
    else {
      const name = FIELD_NAMES[field] ?? field
      said.push(`${name}: ${shownValue(field, before[field], before, context)} → ${shownValue(field, after[field], after, context)}`)
    }
  }
  return said
}

const withDetails = (text, details) => {
  const shown = details.filter(Boolean)
  return shown.length ? `${text} (${shown.join(' · ')})` : text
}

// What a write did to the document `doc`, as entries: `{ action, area, text, item?, before? }`
// with `action` in add, edit, delete or order. `before` and `after` are the document's items
// before and after it; `context` has the lists that name what an item points to
// (`{ categories, cards, accounts }`). A deleted item keeps how it was (`item`), and an edited
// one how it was and how it is (`before`, `item`). `auto` says it was loaded by itself (a
// charge of one that repeats).
export function describeChanges(doc, before, after, context = {}, { auto = false } = {}) {
  const spec = DOCUMENTS[doc]
  if (!spec) return []
  const key = spec.key ?? 'id'
  const area = AREAS[doc]
  // What is gone is still named by how it was: a deleted category names its subcategories.
  const listOf = { categories: 'categories', cards: 'cards', accounts: 'accounts' }[doc]
  const names = listOf ? { ...context, [listOf]: [...after, ...before, ...(context[listOf] ?? [])] } : context
  const describe = (item) => withDetails(spec.name(item, names), spec.details?.(item, names) ?? [])
  const old = new Map(before.map((item) => [item[key], item]))
  const now = new Map(after.map((item) => [item[key], item]))

  const entries = []
  for (const item of after) {
    const previous = old.get(item[key])
    if (!previous) {
      entries.push({ action: 'add', area, text: `${auto ? 'Se cargó solo' : 'Se agregó'} ${describe(item)}`, item })
    } else if (JSON.stringify(previous) !== JSON.stringify(item)) {
      const changes = fieldChanges(previous, item, names)
      if (changes.length) {
        entries.push({
          action: 'edit',
          area,
          // Named as it was: a rename reads from the old name to the new one.
          text: `Se editó ${spec.name(previous, names)}: ${changes.join('; ')}`,
          before: previous,
          item,
        })
      }
    }
  }
  for (const item of before) {
    if (!now.has(item[key])) entries.push({ action: 'delete', area, text: `Se borró ${describe(item)}`, item })
  }

  // The same items in another order: they were sorted by hand.
  const sameItems = before.length === after.length && entries.length === 0
  if (sameItems && before.some((item, index) => item[key] !== after[index][key])) {
    entries.push({ action: 'order', area, text: `Se reordenaron ${spec.list}` })
  }
  return entries
}

// How each kind of backup is named in an entry.
export const KIND_NAMES = {
  portfolio: 'el portfolio',
  cards: 'las tarjetas',
  categories: 'las categorías',
  accounts: 'las cuentas',
  movements: 'el gestor de gastos',
  budget: 'el presupuesto',
}

export const kindList = (kinds) => {
  const names = kinds.map((kind) => KIND_NAMES[kind] ?? kind)
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} y ${names.at(-1)}` : (names[0] ?? '')
}

// The local time of an entry, `YYYY-MM-DDTHH:mm:ss`, so it sorts as text.
export const entryTime = (date = new Date()) => {
  const pad = (number) => String(number).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

// The entries of the last `days` days, the newest first, from the lines of the file. A line
// that can't be read is skipped. `kept` are the lines still in the window, oldest first, as
// the file keeps them.
export function readEntries(text, now = new Date(), days = CHANGELOG_DAYS) {
  const since = entryTime(new Date(now.getTime() - days * 24 * 60 * 60 * 1000))
  const kept = []
  const entries = []
  for (const line of text.split('\n')) {
    if (!line.trim()) continue
    let entry
    try {
      entry = JSON.parse(line)
    } catch {
      continue
    }
    if (typeof entry?.at !== 'string' || typeof entry.text !== 'string' || entry.at < since) continue
    kept.push(line)
    entries.push(entry)
  }
  return { entries: entries.reverse(), kept }
}

// The entries grouped by day, as the settings list them: `[{ day, entries }]`, newest first.
export function entriesByDay(entries) {
  const days = []
  for (const entry of entries) {
    const day = entry.at.slice(0, 10)
    if (days.at(-1)?.day !== day) days.push({ day, entries: [] })
    days.at(-1).entries.push(entry)
  }
  return days
}
