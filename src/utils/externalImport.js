// Importing the history of another expense manager, from the .xlsx it exports: a sheet of
// expenses, one of income and one of transfers between accounts. It goes in steps, none of
// which touches React: `readExport` reads the sheets, `suggestMapping` proposes which category
// and account of the app each one of the file is, `importDrafts` says what each row would
// become and whether it is already there, and `buildImport` gives the data as it is left, in
// the shape of a backup of the whole app (it is saved as a restore of it).
import { ACCOUNT_CURRENCIES } from './accounts.js'
import { installmentPlan } from './cards.js'
import { activeCategories, categoriesOfKind, normalizeText } from './categories.js'
import { pickColor } from './colors.js'

// What a category or an account of the file can be mapped to besides one of the app.
export const NEW = '__new__'
export const IGNORE = '__ignore__'

const MOVEMENT_SHEETS = { Expenses: 'expense', Income: 'income' }
const MOVEMENT_COLUMNS = ['Date and time', 'Category', 'Account', 'Amount in account currency', 'Account currency']
const TRANSFER_COLUMNS = ['Date and time', 'Outgoing', 'Incoming', 'Amount in outgoing currency', 'Outgoing currency']
const NEW_CATEGORY_ICON = 'tag'
const NO_CATEGORY = 'Sin categoría'

const DAY = 86400000
const EXCEL_DAY_0 = Date.UTC(1899, 11, 30)

// FNV-1a, as the mark of a backup: the same row gives the same id, so importing a file again
// skips what it already loaded.
function hash(text) {
  let value = 0x811c9dc5
  for (let index = 0; index < text.length; index += 1) value = Math.imul(value ^ text.charCodeAt(index), 0x01000193)
  return (value >>> 0).toString(16).padStart(8, '0')
}

const text = (value) => (typeof value === 'string' ? value.trim() : value === '' || value == null ? '' : String(value))
const cents = (amount) => Math.round(amount * 100)
const shift = (day, days) => new Date(Date.parse(day) + days * DAY).toISOString().slice(0, 10)

// The day of a cell: the number Excel keeps (days since 30/12/1899) or a text that starts
// with it. Null when it is neither.
export function toDay(value) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return new Date(EXCEL_DAY_0 + Math.floor(value) * DAY).toISOString().slice(0, 10)
  }
  return /^\d{4}-\d{2}-\d{2}/.test(text(value)) ? text(value).slice(0, 10) : null
}

// The rows under the header of `sheet` that has the `needed` columns, each as an object by
// the name of its column. Null when the sheet is not there or has no such header.
function tableOf(sheet, needed) {
  const at = sheet?.rows.findIndex((row) => needed.every((name) => row.includes(name))) ?? -1
  if (at < 0) return null
  const header = sheet.rows[at]
  return sheet.rows
    .slice(at + 1)
    .map((row) => Object.fromEntries(header.map((name, index) => [name, row[index] ?? ''])))
}

// Two rows of a file can be the same to the letter (two coffees the same day): the second
// one gets "-2".
function idMaker(prefix) {
  const seen = new Map()
  return (fields) => {
    const base = `${prefix}${hash(fields.join('\u0001'))}`
    const times = (seen.get(base) ?? 0) + 1
    seen.set(base, times)
    return times === 1 ? base : `${base}-${times}`
  }
}

export const categoryKey = (kind, name) => `${kind}:${name}`
// A tag is mapped inside each category it shows up in: "Depto" under "Casa" is not the one
// under "Servicios".
export const tagKey = (kind, category, tag) => `${kind}:${category}\u0001${tag}`

// What the file of the other app holds, from its sheets (`readXlsx`):
// - `movements`: `{ id, type, date, category, account, amount, currency, tags, comment }`, the
//   amount in the currency of its account, in the order of the file.
// - `transfers`: `{ id, date, from, to, amount, currency, received, receivedCurrency, comment }`
//   (`received` is null when the file doesn't say how much arrived: the same that left).
// - `categories` (`{ key, kind, name, count }`), `tags` (`{ key, kind, category, name, count }`,
//   one for each category a tag shows up in) and `accounts` (`{ name, currency, count }`):
//   what there is to map, each with how many rows name it.
// - `skipped`: the rows without a date, an account or an amount over 0.
// Throws when it is not a file of that app.
// What there is to map in some movements and transfers: the categories, the tags inside each
// and the accounts, each with how many rows name it, in the order they show up.
function summarize(movements, transfers) {
  const categories = new Map()
  const tags = new Map()
  const accounts = new Map()
  const count = (map, key, item) => map.set(key, { ...item, count: (map.get(key)?.count ?? 0) + 1 })
  const countAccount = (name, currency) => count(accounts, name, { name, currency: accounts.get(name)?.currency ?? currency })
  for (const { type, category, tags: rowTags, account, currency } of movements) {
    count(categories, categoryKey(type, category), { key: categoryKey(type, category), kind: type, name: category })
    for (const tag of rowTags) {
      count(tags, tagKey(type, category, tag), { key: tagKey(type, category, tag), kind: type, category, name: tag })
    }
    countAccount(account, currency)
  }
  for (const { from, to, currency, receivedCurrency } of transfers) {
    countAccount(from, currency)
    countAccount(to, receivedCurrency)
  }
  return { categories: [...categories.values()], tags: [...tags.values()], accounts: [...accounts.values()] }
}

// The first and the last day of what a file brings (`null` in an empty one).
export function exportSpan(parsed) {
  const days = [...parsed.movements, ...parsed.transfers].map(({ date }) => date).sort()
  return days.length ? { first: days[0], last: days[days.length - 1] } : null
}

// A file narrowed to the days from `from` to `to`, both included (`YYYY-MM-DD`; an empty one
// doesn't limit): only those movements and transfers, and what is left to map in them. The
// ids are the ones of the whole file, so importing it by parts never loads a row twice.
export function inRange(parsed, from = '', to = '') {
  if (!from && !to) return parsed
  const inside = ({ date }) => (!from || date >= from) && (!to || date <= to)
  const movements = parsed.movements.filter(inside)
  const transfers = parsed.transfers.filter(inside)
  return { ...parsed, movements, transfers, ...summarize(movements, transfers) }
}

export function readExport(sheets) {
  const tables = Object.entries(MOVEMENT_SHEETS).map(([name, type]) => ({
    type,
    rows: tableOf(sheets.find((sheet) => sheet.name === name), MOVEMENT_COLUMNS),
  }))
  if (tables.every(({ rows }) => rows === null)) {
    throw new Error('No es un archivo que la app sepa leer: tiene que traer las hojas «Expenses» e «Income» del export.')
  }

  let skipped = 0
  const movementId = idMaker('imp-')

  const movements = []
  for (const { type, rows } of tables) {
    for (const row of rows ?? []) {
      const date = toDay(row['Date and time'])
      const amount = Number(row['Amount in account currency'])
      const account = text(row.Account)
      if (!date || !account || !(amount > 0)) {
        skipped += 1
        continue
      }
      const category = text(row.Category) || NO_CATEGORY
      const currency = text(row['Account currency']) || 'ARS'
      const rowTags = text(row.Tags).split(',').map((tag) => tag.trim()).filter(Boolean)
      const comment = text(row.Comment)
      movements.push({
        id: movementId([type, date, category, account, amount, currency, rowTags.join('|'), comment]),
        type,
        date,
        category,
        account,
        amount: cents(amount) / 100,
        currency,
        tags: rowTags,
        comment,
      })
    }
  }

  const transferId = idMaker('imp-t-')
  const transfers = []
  for (const row of tableOf(sheets.find((sheet) => sheet.name === 'Transfers'), TRANSFER_COLUMNS) ?? []) {
    const date = toDay(row['Date and time'])
    const amount = Number(row['Amount in outgoing currency'])
    const from = text(row.Outgoing)
    const to = text(row.Incoming)
    if (!date || !from || !to || !(amount > 0)) {
      skipped += 1
      continue
    }
    const currency = text(row['Outgoing currency']) || 'ARS'
    const received = Number(row['Amount in incoming currency'])
    const receivedCurrency = text(row['Incoming currency']) || currency
    const comment = text(row.Comment)
    transfers.push({
      id: transferId([date, from, to, amount, currency, received, receivedCurrency, comment]),
      date,
      from,
      to,
      amount: cents(amount) / 100,
      currency,
      received: received > 0 ? cents(received) / 100 : null,
      receivedCurrency,
      comment,
    })
  }

  return { movements, transfers, ...summarize(movements, transfers), skipped }
}

// Names are compared without capitals, accents or signs ("Gastos hormiga🐜" is "Gastos Hormiga").
const plain = (name) => normalizeText(name.replace(/[^\p{L}\p{N}\s]/gu, ' '))

// The categories a row of `kind` can go to: the ones of its kind that are not archived.
export const offeredCategories = (categories, kind) => categoriesOfKind(activeCategories(categories), kind)

// The accounts an account of the file can be: the ones in its currency.
export const offeredAccounts = (accounts, source) => accounts.filter((account) => account.currency === source.currency)

// Whether an account of the file can be created as it is: the app only has pesos and dollars.
export const canCreateAccount = (source) => ACCOUNT_CURRENCIES.includes(source.currency)

// Where the mapping starts: each category and account of the file on the one of the app with
// its name ('' when there is none: it has to be chosen). A tag starts on the subcategory with
// its name under the category its own was mapped to; while its category has none, on any with
// its name, if the tag is of that category alone. Otherwise it follows its category ('').
export function suggestMapping(parsed, { categories, accounts }) {
  const named = (kind, name) => {
    const same = offeredCategories(categories, kind).filter((category) => plain(category.name) === plain(name))
    return (same.find((category) => !category.parentId) ?? same[0])?.id ?? ''
  }
  const mapped = Object.fromEntries(parsed.categories.map(({ key, kind, name }) => [key, named(kind, name)]))
  const root = (id) => categories.find((category) => category.id === id)?.parentId ?? id
  const tagged = ({ kind, category, name }) => {
    const subs = offeredCategories(categories, kind).filter((sub) => sub.parentId && plain(sub.name) === plain(name))
    const own = mapped[categoryKey(kind, category)]
    const alone = parsed.tags.filter((tag) => tag.kind === kind && tag.name === name).length === 1
    return (own ? subs.find((sub) => sub.parentId === root(own)) : alone ? subs[0] : null)?.id ?? ''
  }
  return {
    categories: mapped,
    tags: Object.fromEntries(parsed.tags.map((tag) => [tag.key, tagged(tag)])),
    accounts: Object.fromEntries(
      parsed.accounts.map((source) => [
        source.name,
        offeredAccounts(accounts, source).find((account) => plain(account.name) === plain(source.name))?.id ?? '',
      ]),
    ),
  }
}

// What is still to be chosen: the categories and the accounts of the file without a place.
// A tag can be left out; those can't.
export const missingMapping = (parsed, mapping) => ({
  categories: parsed.categories.filter(({ key }) => !mapping.categories[key]),
  accounts: parsed.accounts.filter(({ name }) => !mapping.accounts[name]),
})

// The id each category of the file goes to, with the ones to create (`created`). One mapped
// to NEW whose name a main category of its kind already has goes to that one.
function resolveCategories(parsed, mapping, categories) {
  const ids = new Map()
  const created = []
  const colors = categories.map((category) => category.color)
  for (const { key, kind, name } of parsed.categories) {
    const chosen = mapping.categories[key]
    if (chosen !== NEW) {
      ids.set(key, chosen)
      continue
    }
    const existing = categories.find((category) => category.kind === kind && !category.parentId && plain(category.name) === plain(name))
    const category = existing ?? { id: `imp-cat-${hash(key)}`, name, color: pickColor(name, colors), icon: NEW_CATEGORY_ICON, kind }
    if (!existing) {
      created.push(category)
      colors.push(category.color)
    }
    ids.set(key, category.id)
  }
  return { ids, created }
}

// The account of the app each account of the file goes to (null for one that is ignored),
// with the ones to create.
function resolveAccounts(parsed, mapping, accounts) {
  const byName = new Map()
  const created = []
  const colors = accounts.map((account) => account.color)
  for (const source of parsed.accounts) {
    const chosen = mapping.accounts[source.name]
    if (chosen === NEW && canCreateAccount(source)) {
      const account = {
        id: `imp-acc-${hash(source.name)}`,
        name: source.name,
        color: pickColor(source.name, colors),
        currency: source.currency,
        balance: 0,
      }
      created.push(account)
      colors.push(account.color)
      byName.set(source.name, account)
    } else {
      byName.set(source.name, accounts.find((account) => account.id === chosen) ?? null)
    }
  }
  return { byName, created }
}

// An amount in pesos typed by hand is often rounded: less than $ 10 apart is the same. In
// dollars, the same to the cent. (As when importing a statement.)
const CLOSE = { ARS: 10, USD: 0.005 }
// How long before the purchase and after an installment is due the same expense may have
// been written down in the other app: the day it was made, or when its statement was paid.
const DAYS_BEFORE = 3
const DAYS_AFTER_DUE = 20
const DAYS_BEFORE_DUE = 45
// The day of the purchase the amount may be off by this much: a tip, or a figure rounded by eye.
const LOOSE = 0.02

// When and for how much each expense of a card may show up as an expense loaded by hand:
// one slot per installment, from the purchase (or a while before it is due) until a while
// after it is due. The first one also takes the whole amount.
function cardSlots(cardExpenses, cards) {
  return cardExpenses.flatMap((expense) => {
    const card = cards.find((candidate) => candidate.id === expense.cardId) ?? {}
    const plan = installmentPlan(expense, card)
    return plan.map((part, index) => ({
      expense,
      card,
      part,
      from: index === 0 ? shift(expense.date, -DAYS_BEFORE) : shift(part.due, -DAYS_BEFORE_DUE),
      to: shift(part.due, DAYS_AFTER_DUE),
      near: index === 0 ? expense.date : part.due,
      amounts: index === 0 ? [part.amount, expense.amount] : [part.amount],
    }))
  })
}

// Marks as 'similar' the drafts that look like something the app already has: an expense of
// a card (the same amount, around its purchase or the payment of its statement; one draft
// for each installment at most, the one of its category first and then the nearest in time;
// and, for what is left, about the same amount the very day of the purchase) or a movement
// of the same day, kind and amount.
// Leaving out one that looks like an expense of a card takes that money out of no account,
// unless the statement of that installment is paid from one: `similarTo.covered` says
// whether it is (or is still to be paid: not due yet on `today`).
function markSimilar(drafts, { cards, cardExpenses, movements, categories }, today) {
  const root = (id) => categories.find((category) => category.id === id)?.parentId ?? id
  const free = drafts.filter((draft) => draft.status === 'new')

  const match = (slot, loose) => {
    const currency = slot.expense.currency ?? 'ARS'
    let best = null
    let bestScore = null
    for (const draft of free) {
      const { movement } = draft
      if (draft.status !== 'new' || movement.type !== 'expense' || (movement.currency ?? 'ARS') !== currency) continue
      if (loose ? movement.date !== slot.expense.date : movement.date < slot.from || movement.date > slot.to) continue
      const gap = Math.min(...slot.amounts.map((amount) => Math.abs(movement.amount - amount)))
      if (!(gap < (loose ? movement.amount * LOOSE : CLOSE[currency]))) continue
      const sameCategory = slot.expense.categoryId && root(slot.expense.categoryId) === root(movement.categoryId) ? 0 : 1
      const score = [sameCategory, Math.abs(Date.parse(movement.date) - Date.parse(slot.near)), gap]
      // The first part of the score that differs decides.
      const at = bestScore ? score.findIndex((value, index) => value !== bestScore[index]) : 0
      if (!bestScore || (at >= 0 && score[at] < bestScore[at])) [best, bestScore] = [draft, score]
    }
    if (!best) return false
    const { expense, card, part } = slot
    best.status = 'similar'
    best.similarTo = {
      description: expense.description,
      amount: expense.amount,
      currency,
      date: expense.date,
      card: card.name ?? null,
      installment: (expense.installments ?? 1) > 1 ? `${part.number}/${expense.installments}` : null,
      month: part.month,
      covered: part.due >= today || (card.payments ?? []).some((payment) => payment.month === part.month && payment.accountId),
    }
    return true
  }
  // The ones for the same amount first, so that one about the same doesn't take their row.
  const unmatched = cardSlots(cardExpenses, cards).filter((slot) => !match(slot, false))
  for (const slot of unmatched) if (slot.part.number === 1) match(slot, true)

  const byHand = new Map()
  for (const movement of movements) {
    const key = `${movement.date}|${movement.type}|${movement.currency ?? 'ARS'}`
    byHand.set(key, [...(byHand.get(key) ?? []), movement])
  }
  for (const draft of free) {
    if (draft.status !== 'new') continue
    const { movement } = draft
    const currency = movement.currency ?? 'ARS'
    const same = byHand.get(`${movement.date}|${movement.type}|${currency}`) ?? []
    const twin = same.find((other) => Math.abs(other.amount - movement.amount) < CLOSE[currency])
    if (!twin) continue
    same.splice(same.indexOf(twin), 1)
    draft.status = 'similar'
    draft.similarTo = { description: twin.description, amount: twin.amount, currency, date: twin.date, card: null, installment: null, month: null, covered: true }
  }
}

// What each row of the file would become with `mapping`, against what the app has (`current`:
// `{ categories, accounts, transfers, movements, cards, cardExpenses }`):
// - `movements`: `{ movement, source, status, similarTo }`, the movement ready to save. A row
//   with a tag that is mapped goes to the category of the tag, not to the one of its own.
//   `status`: 'ignored' (its account is left out), 'future' (dated after `today`), 'imported'
//   (already loaded from this file), 'similar' (looks like something there is: `similarTo`
//   says what, and whether leaving it out leaves its money in no account: `covered`) or 'new'.
// - `transfers`: `{ transfer, source, status }`: 'ignored' (one of its accounts is left out),
//   'same' (both are mapped to the same account), 'invalid' (between two currencies without
//   saying how much arrived), 'future', 'imported' or 'new'.
// - `created`: the categories and the accounts to create (`{ categories, accounts }`).
export function importDrafts(parsed, mapping, current, today) {
  const categories = resolveCategories(parsed, mapping, current.categories)
  const accounts = resolveAccounts(parsed, mapping, current.accounts)
  const loaded = new Set(current.movements.map((movement) => movement.id))

  const movements = parsed.movements.map((source) => {
    const account = accounts.byName.get(source.account)
    const tag = source.tags.map((name) => tagKey(source.type, source.category, name)).find((key) => mapping.tags[key])
    const categoryId = tag ? mapping.tags[tag] : categories.ids.get(categoryKey(source.type, source.category))
    const movement = {
      id: source.id,
      date: source.date,
      type: source.type,
      amount: source.amount,
      description: source.comment || source.tags.join(', ') || source.category,
      ...(categoryId && { categoryId }),
      ...(account && { accountId: account.id }),
      ...(source.currency === 'USD' && { currency: 'USD' }),
    }
    const status = !account ? 'ignored' : source.date > today ? 'future' : loaded.has(source.id) ? 'imported' : 'new'
    return { movement, source, status, similarTo: null }
  })
  markSimilar(
    movements,
    {
      ...current,
      categories: [...current.categories, ...categories.created],
      // What was imported before is told by its id, not by how it looks.
      movements: current.movements.filter((movement) => !movement.id.startsWith('imp-')),
    },
    today,
  )

  const moved = new Set(current.transfers.map((transfer) => transfer.id))
  const transfers = parsed.transfers.map((source) => {
    const from = accounts.byName.get(source.from)
    const to = accounts.byName.get(source.to)
    const transfer = {
      id: source.id,
      date: source.date,
      fromId: from?.id,
      toId: to?.id,
      amount: source.amount,
      ...(from && to && from.currency !== to.currency && source.received && { received: source.received }),
    }
    const status =
      !from || !to
        ? 'ignored'
        : from.id === to.id
          ? 'same'
          : from.currency !== to.currency && !source.received
            ? 'invalid'
            : source.date > today
              ? 'future'
              : moved.has(source.id)
                ? 'imported'
                : 'new'
    return { transfer, source, status }
  })

  return { movements, transfers, created: { categories: categories.created, accounts: accounts.created } }
}

// How many drafts there are of each status: `{ new: 12, similar: 3, … }`.
export const countByStatus = (drafts) =>
  drafts.reduce((counts, { status }) => ({ ...counts, [status]: (counts[status] ?? 0) + 1 }), {})

// The oldest first; the ones of a day, in the order they were written down (a file lists the
// newest first).
const oldestFirst = (items) => [...items].reverse().sort((a, b) => a.date.localeCompare(b.date))

// What of the drafts is loaded: the new movements, the similar ones that were ticked (`picked`,
// a Set of their ids) and the new transfers.
function chosen(drafts, picked) {
  return {
    movements: oldestFirst(
      drafts.movements
        .filter(({ movement, status }) => status === 'new' || (status === 'similar' && picked.has(movement.id)))
        .map(({ movement }) => movement),
    ),
    transfers: oldestFirst(drafts.transfers.filter(({ status }) => status === 'new').map(({ transfer }) => transfer)),
  }
}

// What the import adds to each account (a Map by its id, in its currency; negative when it
// takes more than it adds): what its movements leave and what its transfers moved.
export function importNet(drafts, picked) {
  const { movements, transfers } = chosen(drafts, picked)
  const net = new Map()
  const add = (id, amount) => net.set(id, (net.get(id) ?? 0) + cents(amount))
  for (const movement of movements) add(movement.accountId, movement.type === 'income' ? movement.amount : -movement.amount)
  for (const transfer of transfers) {
    add(transfer.fromId, -transfer.amount)
    add(transfer.toId, transfer.received ?? transfer.amount)
  }
  return new Map([...net].map(([id, total]) => [id, total / 100]))
}

// The data as the import leaves it: what is loaded (see `chosen`) after what there was, and
// the categories and accounts to create that something of it names. `adjust` says, by the id
// of an account, how much to add to its balance loaded by hand (negative to take from it), so
// that with the history on top it is left with what the person chose: minus what the import
// adds keeps what it has today, nothing takes the history as it comes.
// `current` is `{ categories, merchants, accounts, transfers, movements, repeating }`.
// Returns `{ full, movements, transfers }`: the backup to restore (`{ full: … }` is what
// `restoreBackup` takes) and what was added.
export function buildImport(drafts, picked, adjust, current) {
  const { movements, transfers } = chosen(drafts, picked)
  const usedCategories = new Set(movements.map((movement) => movement.categoryId))
  const usedAccounts = new Set([
    ...movements.map((movement) => movement.accountId),
    ...transfers.flatMap((transfer) => [transfer.fromId, transfer.toId]),
  ])
  const adjusted = (account) =>
    adjust[account.id] ? { ...account, balance: (cents(account.balance) + cents(adjust[account.id])) / 100 } : account
  const accounts = [
    ...current.accounts.map(adjusted),
    ...drafts.created.accounts.filter((account) => usedAccounts.has(account.id)).map(adjusted),
  ]

  return {
    full: {
      categories: {
        categories: [...current.categories, ...drafts.created.categories.filter((category) => usedCategories.has(category.id))],
        merchants: current.merchants,
      },
      accounts: { accounts, transfers: [...current.transfers, ...transfers] },
      movements: { movements: [...current.movements, ...movements], repeating: current.repeating },
    },
    movements,
    transfers,
  }
}
