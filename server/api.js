// The local API: reads and writes the JSON documents, keeps the settings and reaches Yahoo.
// Browsers can't write files, so it runs next to the app: inside the Vite dev server
// (vite.config.js) and inside the standalone server of the executable (server/standalone.js).
import fs from 'node:fs'
import path from 'node:path'
import {
  findTransferError,
  needsUsd,
  transferTransactions,
  transferUsd,
  withTransferTransactions,
} from '../src/utils/accounts.js'
import { recurringCharges } from '../src/utils/cards.js'
import { recurringMovements } from '../src/utils/movements.js'
import { mergeInBudget, removeFromBudget } from '../src/utils/budget.js'
import {
  findKeywordError,
  findMergeError,
  findParentError,
  mergeCategories,
  missingStarters,
  withFallback,
} from '../src/utils/categories.js'
import { backupKind, budgetToBackup } from '../src/utils/backup.js'
import { describeChanges, kindList } from '../src/utils/changelog.js'
import { formatARS } from '../src/utils/format.js'
import { createChangelog } from './changelog.js'
import { findLedgerError, usedSymbols } from '../src/utils/portfolio.js'
import { localDay } from '../src/utils/validation.js'
import {
  isValidAccount,
  isValidAsset,
  isValidBudget,
  isValidCard,
  isValidCardExpense,
  isValidCategory,
  isValidMovement,
  isValidMovementRule,
  isValidRecurring,
  isValidSettings,
  isValidAutoBackup,
  isValidTargets,
  isValidSpending,
  isValidTransaction,
  isValidMerchant,
  isValidTransfer,
} from '../src/utils/validation.js'
import { findMerchantError } from '../src/utils/merchants.js'
import { deleteCopies, listCopies, readCopy, restoreData } from '../scripts/restoreData.js'
import { writeJson as writeJsonFile } from './jsonFile.js'
import { DEFAULT_KEEP, createAutoBackup, prepareFolder, suggestedFolders } from './autoBackup.js'
import { STARTER_ASSETS } from './starterAssets.js'
import { STARTER_CATEGORIES } from './starterCategories.js'
import { CATEGORIZED, fileUncategorizedData } from './uncategorized.js'

// Lets a second launch of the executable tell that the port is taken by another copy of itself.
export const APP_ID = 'finanzup'

const YAHOO_URL = 'https://query1.finance.yahoo.com'
const SETTINGS_FILE = 'settings.json'
const BUDGET_FILE = 'budget.json'
const TARGETS_FILE = 'targets.json'
const RECURRING_FILE = 'card-recurring.json'
const SPENDING_FILE = 'card-spending.json'
const MOVEMENT_RULES_FILE = 'movement-recurring.json'
// The documents whose items are filed under a category (`categoryId`), without the rules
// of the ones that repeat.
const CATEGORIZED_FILES = ['card-expenses.json', 'movements.json']
// What each document holds before anything is saved.
const EMPTY_DOCUMENTS = {
  'assets.json': STARTER_ASSETS,
  'transactions.json': [],
  // The target allocation of the portfolio: none until one is set.
  [TARGETS_FILE]: [],
  // The credit cards page (/credit-card) keeps its own documents.
  'cards.json': [],
  'card-expenses.json': [],
  // The expenses of the cards that repeat every month.
  [RECURRING_FILE]: [],
  // The monthly spending limit of the cards: none until one is set.
  [SPENDING_FILE]: [],
  // The categories of the whole app (/categories).
  'categories.json': STARTER_CATEGORIES,
  // The names an import saves the shops under (/settings).
  'merchants.json': [],
  // The expense manager (/): what came in and what went out.
  'movements.json': [],
  // Its movements that repeat every month.
  [MOVEMENT_RULES_FILE]: [],
  // The accounts (/accounts): where the money is.
  'accounts.json': [],
  'transfers.json': [],
  // The budget (/budget): one object, not a list.
  [BUDGET_FILE]: { income: 0, groups: [] },
}

// Each kind of backup as a new app has it: what starting over leaves.
const EMPTY_BACKUPS = {
  portfolio: { assets: STARTER_ASSETS, transactions: [], targets: [] },
  cards: { cards: [], expenses: [], recurring: [], spending: [] },
  categories: { categories: STARTER_CATEGORIES, merchants: [] },
  accounts: { accounts: [], transfers: [] },
  movements: { movements: [], repeating: [] },
  budget: budgetToBackup(EMPTY_DOCUMENTS[BUDGET_FILE]),
}

// Reading these adds first the charges that are due.
const RECURRING_ROUTES = ['/api/card-expenses', '/api/card-recurring']
// And these, the movements that repeat.
const MOVEMENT_RULE_ROUTES = ['/api/movements', '/api/movement-recurring']

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))

// Every save keeps what the document had in `<file>.bak` and can't leave it half written.
const writeJson = (file, value) => writeJsonFile(file, value, { backup: true })

const readBody = (req) =>
  new Promise((resolve, reject) => {
    let body = ''
    req.on('data', (chunk) => {
      body += chunk
    })
    req.on('end', () => {
      try {
        resolve(JSON.parse(body))
      } catch (error) {
        reject(error)
      }
    })
    req.on('error', reject)
  })

const sendJson = (res, status, body) => {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json')
  // The data changes with every save: a cached answer would bring back what was deleted.
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(body))
}

function appendItem({ file, validate, uniqueKey }, item, res) {
  if (!validate(item)) return sendJson(res, 400, { error: 'Datos inválidos' })

  const items = readJson(file)
  if (uniqueKey && items.some((existing) => existing[uniqueKey] === item[uniqueKey])) {
    return sendJson(res, 409, { error: `Ya existe un registro con ${uniqueKey} = ${item[uniqueKey]}` })
  }

  items.push(item)
  writeJson(file, items)
  sendJson(res, 201, item)
}

function removeItems({ file, idKey, findDeleteError, beforeDelete }, body, res) {
  const { ids } = body
  if (!Array.isArray(ids)) return sendJson(res, 400, { error: 'Falta la lista de ids' })

  const deleteError = findDeleteError?.(ids, body)
  if (deleteError) return sendJson(res, 409, { error: deleteError })
  beforeDelete?.(ids, body)

  const items = readJson(file)
  const remaining = items.filter((item) => !ids.includes(item[idKey]))
  if (remaining.length !== items.length) writeJson(file, remaining)

  sendJson(res, 200, { deleted: items.length - remaining.length })
}

function updateItem({ file, validate, editable }, { id, changes }, res) {
  const fields = Object.keys(changes ?? {})
  if (!fields.length || fields.some((field) => !editable.fields.includes(field))) {
    return sendJson(res, 400, { error: `Solo se puede modificar: ${editable.fields.join(', ')}` })
  }

  const items = readJson(file)
  const index = items.findIndex((item) => item[editable.key] === id)
  if (index === -1) return sendJson(res, 404, { error: `No existe un registro con ${editable.key} = ${id}` })

  // A field set to null is removed (an asset that no longer has a ratio).
  const updated = Object.fromEntries(
    Object.entries({ ...items[index], ...changes }).filter(([, value]) => value !== null),
  )
  if (!validate(updated)) return sendJson(res, 400, { error: 'Datos inválidos' })

  items[index] = updated
  writeJson(file, items)
  sendJson(res, 200, updated)
}

// Saves the items in the order of `ids`, which has to name each of them once.
function reorderItems({ file, idKey }, { ids }, res) {
  const items = readJson(file)
  const byId = new Map(items.map((item) => [item[idKey], item]))
  const complete = Array.isArray(ids) && ids.length === items.length && new Set(ids).size === ids.length
  if (!complete || !ids.every((id) => byId.has(id))) {
    return sendJson(res, 400, { error: 'El orden tiene que nombrar cada registro una vez' })
  }
  writeJson(file, ids.map((id) => byId.get(id)))
  sendJson(res, 200, { reordered: ids.length })
}

// DELETE, PATCH and PUT only exist on the stores that enable them.
const writerFor = (store, method) => {
  if (method === 'PUT' && store.sortable) return reorderItems
  if (method === 'POST') return appendItem
  if (method === 'DELETE' && store.idKey) return removeItems
  if (method === 'PATCH' && store.editable) return updateItem
  return null
}

// Browsers send `Origin` with every write and with every request from another site:
// a website open in the browser can't read or change the data. Requests without it
// (the app's own reads, curl, scripts) are local and go through.
const isSameOrigin = ({ headers }) => !headers.origin || headers.origin === `http://${headers.host}`

// Yahoo Finance has no CORS, so the browser asks this server and it asks Yahoo
// (services/yahooChart.js). Without a User-Agent, Yahoo answers 429.
async function proxyYahoo(target, res) {
  let upstream
  try {
    upstream = await fetch(`${YAHOO_URL}${target}`, { headers: { 'User-Agent': 'Mozilla/5.0' } })
  } catch {
    return sendJson(res, 502, { error: 'No se pudo consultar Yahoo Finance' })
  }
  res.statusCode = upstream.status
  res.setHeader('Content-Type', upstream.headers.get('content-type') ?? 'application/json')
  res.end(Buffer.from(await upstream.arrayBuffer()))
}

// Returns a middleware `(req, res, next)` for everything under `/api/`.
// `dataDir` holds the JSON documents (created empty if missing) and `safetyDir` keeps what
// a restore replaces. `finnhubKey` is the key to use while none was saved from the app.
// `version` is the release the executable was built for; null in the dev server.
// `autoBackupDelay` is how long after the last save the automatic backup is written.
export function createApi({ dataDir, safetyDir, finnhubKey = '', version = null, autoBackupDelay = 15000 }) {
  fs.mkdirSync(dataDir, { recursive: true })
  for (const [name, content] of Object.entries(EMPTY_DOCUMENTS)) {
    if (!fs.existsSync(path.join(dataDir, name))) writeJson(path.join(dataDir, name), content)
  }

  const startedAt = Date.now()
  const dataFile = (name) => path.join(dataDir, name)
  // What every save changed, in words, for the settings (see server/changelog.js).
  const changelog = createChangelog(dataDir)
  const note = (text, area = 'app') => changelog.record([{ action: 'other', area, text }])
  // The lists that name what an item points to: its category, its card, its account.
  const namesContext = () => {
    const read = (name) => {
      try {
        return readJson(dataFile(name))
      } catch {
        return []
      }
    }
    return { categories: read('categories.json'), cards: read('cards.json'), accounts: read('accounts.json') }
  }
  // Writes what changed in `doc` between two versions of its items.
  const logChanges = (doc, before, after, options) =>
    changelog.record(describeChanges(doc, before, after, namesContext(), options))
  // Data from before the category had to be chosen: what has none goes to "Otros". A broken
  // document is left for the read that will report it.
  try {
    fileUncategorizedData(dataDir, writeJson)
  } catch {
    // Nothing to file until the document is fixed.
  }
  const settingsFile = dataFile(SETTINGS_FILE)
  const readSettings = () => (fs.existsSync(settingsFile) ? readJson(settingsFile) : {})
  // The automatic backup, on while settings.json has a folder for it (see server/autoBackup.js).
  const readAutoConfig = () => {
    try {
      const config = readSettings().autoBackup
      return isValidAutoBackup(config) ? config : null
    } catch {
      return null
    }
  }
  const autoBackup = createAutoBackup({ dataDir, readConfig: readAutoConfig, delay: autoBackupDelay })
  // What changed while the app was closed (a restore from the command line) goes out too.
  autoBackup.schedule()
  const autoBackupState = () => {
    const config = readAutoConfig()
    return { on: Boolean(config), dir: config?.dir ?? '', keep: config?.keep ?? DEFAULT_KEEP, ...autoBackup.status(), suggestions: suggestedFolders() }
  }
  // The ids of the accounts in use: the ones some transfer goes out of or into, the ones the
  // payment of a card statement was made from and the ones of the movements, also of the
  // ones that repeat.
  const usedAccounts = ({ rules = true } = {}) =>
    new Set([
      ...readJson(dataFile('transfers.json')).flatMap((transfer) => [transfer.fromId, transfer.toId]),
      ...readJson(dataFile('cards.json')).flatMap((card) => (card.payments ?? []).flatMap((payment) => [payment.accountId, payment.usdAccountId]),
      ),
      ...readJson(dataFile('movements.json')).map((movement) => movement.accountId),
      ...(rules ? readJson(dataFile(MOVEMENT_RULES_FILE)).map((rule) => rule.accountId) : []),
    ])

  // Adds the charges the expenses that repeat owe up to today, before they are read: every
  // screen that lists the expenses of the cards sees them, whichever opens first.
  const chargeRecurring = () => {
    const rules = readJson(dataFile(RECURRING_FILE))
    if (!rules.length) return
    const expenses = readJson(dataFile('card-expenses.json'))
    const charges = recurringCharges(rules, expenses, readJson(dataFile('cards.json')), localDay())
    if (charges.added.length) {
      writeJson(dataFile('card-expenses.json'), [...expenses, ...charges.added])
      logChanges('card-expenses', expenses, [...expenses, ...charges.added], { auto: true })
    }
    if (charges.changed) writeJson(dataFile(RECURRING_FILE), charges.rules)
  }

  // The same for the movements that repeat: every screen that reads the movements sees them.
  const loadRecurringMovements = () => {
    const rules = readJson(dataFile(MOVEMENT_RULES_FILE))
    if (!rules.length) return
    const movements = readJson(dataFile('movements.json'))
    const loaded = recurringMovements(rules, movements, localDay())
    if (loaded.added.length) {
      writeJson(dataFile('movements.json'), [...movements, ...loaded.added])
      logChanges('movements', movements, [...movements, ...loaded.added], { auto: true })
    }
    if (loaded.changed) writeJson(dataFile(MOVEMENT_RULES_FILE), loaded.rules)
  }

  // Everything is filed under a category of its kind (an expense isn't filed under "Sueldo"):
  // one that exists. The forms ask for it, and so does every write.
  const hasCategory = (item, kind) =>
    readJson(dataFile('categories.json')).some((category) => category.id === item.categoryId && category.kind === kind)

  // A movement, or the rule of one that repeats: its category has to be of its kind, and its
  // account has to exist and be in its currency (pesos unless it says dollars).
  const fitsCategoryAndAccount = (item) =>
    hasCategory(item, item.type) &&
    (item.accountId === undefined ||
      readJson(dataFile('accounts.json')).some(
        (account) => account.id === item.accountId && account.currency === (item.currency ?? 'ARS'),
      ))

  // What a write to the transfers does to the portfolio: a transfer that goes into or out of
  // an account tied to it loads its side there (`transferTransactions`), and takes it back
  // when it changes or goes. `{ transactions }` is the portfolio as it is left, `{ error }`
  // why it can't be, and null when the portfolio stays as it is (or the write will be
  // rejected anyway).
  function portfolioSideOf(method, body) {
    const transfers = readJson(dataFile('transfers.json'))
    const accounts = readJson(dataFile('accounts.json'))
    const saved = (id) => transfers.find((transfer) => transfer.id === id)
    let changes
    if (method === 'DELETE') changes = (Array.isArray(body.ids) ? body.ids : []).map((id) => [id, null])
    else if (method === 'POST') changes = saved(body.id) ? [] : [[body.id, body]]
    else {
      const merged = saved(body.id) && Object.fromEntries(
        Object.entries({ ...saved(body.id), ...body.changes }).filter(([, value]) => value !== null),
      )
      changes = merged ? [[body.id, merged]] : []
    }

    const current = readJson(dataFile('transactions.json'))
    let next = current
    for (const [id, transfer] of changes) {
      if (transfer && (!isValidTransfer(transfer) || findTransferError(transfer, accounts))) return null
      if (transfer && needsUsd(transfer, accounts) && transferUsd(transfer, accounts) === null) {
        return { error: 'Falta cuántos dólares son en el portfolio' }
      }
      next = withTransferTransactions(next, id, transfer ? transferTransactions(transfer, accounts) : [])
    }
    if (next === current) return null
    const ledgerError = findLedgerError(next)
    return ledgerError ? { error: `No se puede en el portfolio: ${ledgerError}` } : { transactions: next }
  }

  // Moves what is filed under the categories `ids` to `moveTo`. The rules of the expenses
  // that repeat follow their category too.
  function moveCategorized(ids, moveTo) {
    for (const file of CATEGORIZED.map(dataFile)) {
      const items = readJson(file)
      if (!items.some((item) => ids.includes(item.categoryId))) continue
      writeJson(file, items.map((item) => (ids.includes(item.categoryId) ? { ...item, categoryId: moveTo } : item)))
    }
  }

  // The same when the request names no category to move them to: what is filed under each of
  // the categories `ids` goes to "Otros", the fallback of its kind, made if it is not among
  // the ones that stay.
  function moveToFallback(ids) {
    const used = new Set(CATEGORIZED.flatMap((name) => readJson(dataFile(name))).map((item) => item.categoryId))
    for (const id of ids.filter((candidate) => used.has(candidate))) {
      const categories = readJson(dataFile('categories.json'))
      const leaving = categories.filter((category) => ids.includes(category.id))
      const staying = categories.filter((category) => !ids.includes(category.id))
      const kind = leaving.find((category) => category.id === id)?.kind
      if (!kind) continue
      const filed = withFallback(staying, kind, ids)
      if (filed.categories !== staying) writeJson(dataFile('categories.json'), [...filed.categories, ...leaving])
      moveCategorized([id], filed.fallback.id)
    }
  }

  // GET returns the whole array and POST appends the request body to it.
  // `uniqueKey` rejects items whose value for that field already exists.
  // `idKey` enables DELETE with a `{ ids }` body to remove items. `findDeleteError` (optional)
  // gets the ids and the request, and returns why they can't be removed, if they can't.
  // `beforeDelete` (optional) fixes what points at them before they go.
  // `sortable` enables PUT with an `{ ids }` body: every id, in the order to save the items in.
  // `editable` enables PATCH with an `{ id, changes }` body: it merges `changes` into the
  // item whose `key` field equals `id`. Only the listed `fields` can change; `null` removes one.
  const stores = {
    '/api/transactions': {
      file: dataFile('transactions.json'),
      validate: isValidTransaction,
      // Reimporting the broker's orders can't load one twice.
      uniqueKey: 'id',
      idKey: 'id',
      // Type and symbol stay fixed: changing them means deleting the transaction and adding a new one.
      editable: {
        key: 'id',
        fields: ['date', 'quantity', 'price', 'fee', 'funding', 'proceeds', 'amount', 'newShares', 'oldShares'],
      },
    },
    '/api/assets': {
      file: dataFile('assets.json'),
      validate: isValidAsset,
      uniqueKey: 'symbol',
      idKey: 'symbol',
      // An asset with transactions stays: they would be left pointing at nothing.
      findDeleteError: (symbols) => {
        const used = usedSymbols(readJson(dataFile('transactions.json')))
        const blocked = symbols.filter((symbol) => used.has(symbol))
        return blocked.length ? `No se puede borrar ${blocked.join(', ')}: tiene transacciones o es USDT` : null
      },
      // Symbol and type stay fixed: every transaction points at them.
      editable: { key: 'symbol', fields: ['color', 'name', 'category', 'ratio'] },
    },
    '/api/cards': {
      file: dataFile('cards.json'),
      validate: isValidCard,
      uniqueKey: 'id',
      idKey: 'id',
      // A card with expenses stays: they would be left pointing at nothing.
      findDeleteError: (ids) => {
        const used = new Set(readJson(dataFile('card-expenses.json')).map((expense) => expense.cardId))
        return ids.some((id) => used.has(id)) ? 'No se puede borrar una tarjeta que tiene gastos' : null
      },
      editable: { key: 'id', fields: ['name', 'last4', 'limit', 'color', 'closingDay', 'dueDay', 'statements', 'payments', 'dollar', 'network'] },
    },
    '/api/card-expenses': {
      file: dataFile('card-expenses.json'),
      // Its category, one of expenses, has to exist: every expense is filed under one.
      validate: (expense) => isValidCardExpense(expense) && hasCategory(expense, 'expense'),
      uniqueKey: 'id',
      idKey: 'id',
      editable: {
        key: 'id',
        fields: ['cardId', 'date', 'description', 'amount', 'installments', 'currency', 'categoryId', 'recurringId', 'statementText', 'voucher'],
      },
    },
    // The expenses that repeat: each rule charges a plain expense every month (`chargeRecurring`).
    '/api/card-recurring': {
      file: dataFile(RECURRING_FILE),
      validate: (rule) =>
        isValidRecurring(rule) &&
        readJson(dataFile('cards.json')).some((card) => card.id === rule.cardId) &&
        hasCategory(rule, 'expense'),
      uniqueKey: 'id',
      idKey: 'id',
      editable: { key: 'id', fields: ['cardId', 'description', 'amount', 'currency', 'categoryId', 'day'] },
    },
    '/api/accounts': {
      file: dataFile('accounts.json'),
      // The currency stays once the account has transfers, payments or movements: their amounts are in it.
      validate: (account) => {
        if (!isValidAccount(account)) return false
        const saved = readJson(dataFile('accounts.json')).find((candidate) => candidate.id === account.id)
        return !saved || saved.currency === account.currency || !usedAccounts().has(account.id)
      },
      uniqueKey: 'id',
      idKey: 'id',
      sortable: true,
      // An account with transfers, payments or movements stays: they would be left pointing at nothing.
      findDeleteError: (ids) =>
        ids.some((id) => usedAccounts({ rules: false }).has(id))
          ? 'No se puede borrar una cuenta que tiene transferencias, pagos de tarjeta o movimientos: primero quitalos'
          : null,
      // The movements that repeat on it stop: none of the ones they loaded is left.
      beforeDelete: (ids) => {
        const rules = readJson(dataFile(MOVEMENT_RULES_FILE))
        const kept = rules.filter((rule) => !ids.includes(rule.accountId))
        if (kept.length !== rules.length) writeJson(dataFile(MOVEMENT_RULES_FILE), kept)
      },
      editable: { key: 'id', fields: ['name', 'color', 'icon', 'currency', 'balance', 'reserved', 'portfolio', 'dollar', 'goal'] },
    },
    '/api/transfers': {
      file: dataFile('transfers.json'),
      // Both accounts have to exist, and what arrives is told apart only between currencies.
      validate: (transfer) =>
        isValidTransfer(transfer) && !findTransferError(transfer, readJson(dataFile('accounts.json'))),
      uniqueKey: 'id',
      idKey: 'id',
      editable: { key: 'id', fields: ['date', 'fromId', 'toId', 'amount', 'received', 'usd'] },
    },
    '/api/movements': {
      file: dataFile('movements.json'),
      validate: (movement) => isValidMovement(movement) && fitsCategoryAndAccount(movement),
      uniqueKey: 'id',
      idKey: 'id',
      editable: {
        key: 'id',
        fields: ['date', 'time', 'type', 'amount', 'description', 'categoryId', 'accountId', 'currency', 'recurringId'],
      },
    },
    // The movements that repeat: each rule loads a plain movement every month (`loadRecurringMovements`).
    '/api/movement-recurring': {
      file: dataFile(MOVEMENT_RULES_FILE),
      validate: (rule) => isValidMovementRule(rule) && fitsCategoryAndAccount(rule),
      uniqueKey: 'id',
      idKey: 'id',
      editable: { key: 'id', fields: ['type', 'description', 'amount', 'currency', 'categoryId', 'accountId', 'day'] },
    },
    // The names of the shops: a name and a pattern are of one merchant.
    '/api/merchants': {
      file: dataFile('merchants.json'),
      validate: (merchant) =>
        isValidMerchant(merchant) && !findMerchantError(merchant, readJson(dataFile('merchants.json'))),
      uniqueKey: 'id',
      idKey: 'id',
      editable: { key: 'id', fields: ['name', 'patterns'] },
    },
    '/api/categories': {
      file: dataFile('categories.json'),
      // A subcategory hangs from a main category of its kind, and a keyword is of one category.
      validate: (category) => {
        if (!isValidCategory(category)) return false
        const categories = readJson(dataFile('categories.json'))
        return !findParentError(category, categories) && !findKeywordError(category, categories)
      },
      uniqueKey: 'id',
      idKey: 'id',
      // A category with expenses or movements stays, unless the request says where they go (`moveTo`):
      // the id of another category of the same kind, or null for "Otros", the fallback of its
      // kind (made if it is not there): nothing is left without a category.
      // The order they are saved in is the order the lists show them in.
      sortable: true,
      // One with subcategories stays too: they are removed or moved first.
      findDeleteError: (ids, { moveTo }) => {
        const categories = readJson(dataFile('categories.json'))
        if (categories.some((category) => ids.includes(category.parentId) && !ids.includes(category.id))) {
          return 'No se puede borrar una categoría que tiene subcategorías: primero quitalas o movelas'
        }
        const used = new Set(
          CATEGORIZED_FILES.flatMap((name) => readJson(dataFile(name))).map((item) => item.categoryId),
        )
        if (moveTo === null || !ids.some((id) => used.has(id))) return null
        if (moveTo === undefined) return 'No se puede borrar una categoría que tiene gastos'
        const target = categories.find((category) => category.id === moveTo)
        const fits =
          target &&
          !ids.includes(moveTo) &&
          categories.every((category) => !ids.includes(category.id) || category.kind === target.kind)
        return fits ? null : 'Los gastos solo pueden pasar a otra categoría del mismo tipo'
      },
      beforeDelete: (ids, { moveTo }) => {
        if (moveTo) moveCategorized(ids, moveTo)
        else moveToFallback(ids)
        const budget = readJson(dataFile(BUDGET_FILE))
        if (budget.groups.some((group) => group.categoryIds.some((id) => ids.includes(id)))) {
          writeJson(dataFile(BUDGET_FILE), removeFromBudget(budget, ids))
        }
      },
      // The kind stays fixed: an expense category can't turn into an income one.
      editable: { key: 'id', fields: ['name', 'color', 'icon', 'parentId', 'keywords', 'archived'] },
    },
  }

  async function handle(route, target, req, res, next) {
    const { method } = req

    if (route === '/api/ping' && method === 'GET') return sendJson(res, 200, { app: APP_ID, startedAt, version })

    if (route.startsWith('/api/yahoo/') && method === 'GET') {
      return proxyYahoo(target.slice('/api/yahoo'.length), res)
    }

    // The history of changes of the last 30 days, the newest first.
    if (route === '/api/changelog' && method === 'GET') return sendJson(res, 200, changelog.read())

    if (route === '/api/settings') {
      // `keyAsked`: the settings were saved at least once, with a key or without one. Until
      // then the app opens the key form by itself. It goes with the data, not with the
      // browser, so a new data folder asks again.
      if (method === 'GET') {
        const saved = readSettings()
        return sendJson(res, 200, { finnhubKey, ...saved, keyAsked: Object.hasOwn(saved, 'finnhubKey') })
      }
      if (method !== 'PUT') return next()
      const settings = await readBody(req)
      if (!isValidSettings(settings)) return sendJson(res, 400, { error: 'Datos inválidos' })
      // The key goes next to the rest of the settings (the automatic backup), not over them.
      const hadKey = Boolean(readSettings().finnhubKey)
      writeJson(settingsFile, { ...readSettings(), ...settings })
      if (Object.hasOwn(settings, 'finnhubKey') && (hadKey || settings.finnhubKey)) {
        note(settings.finnhubKey ? 'Se guardó la key de Finnhub' : 'Se quitó la key de Finnhub', 'settings')
      }
      return sendJson(res, 200, settings)
    }

    // GET says how the automatic backup is (`{ on, dir, keep, lastAt, lastFile, error,
    // suggestions }`). PUT with `{ dir, keep }` turns it on in that folder (created when only
    // its last part is missing) and writes the first one now; with `{ dir: '' }`, off.
    if (route === '/api/auto-backup') {
      if (method === 'GET') return sendJson(res, 200, autoBackupState())
      if (method !== 'PUT') return next()
      const { dir = '', keep = DEFAULT_KEEP } = await readBody(req)
      const { autoBackup: _old, ...rest } = readSettings()
      if (!String(dir).trim()) {
        writeJson(settingsFile, rest)
        note('Se apagó el backup automático', 'settings')
        return sendJson(res, 200, autoBackupState())
      }
      const config = { dir: prepareFolder(dir), keep }
      if (!isValidAutoBackup(config)) return sendJson(res, 400, { error: 'Datos inválidos' })
      writeJson(settingsFile, { ...rest, autoBackup: config })
      note(`Se prendió el backup automático en ${config.dir}`, 'settings')
      autoBackup.reset()
      autoBackup.run()
      return sendJson(res, 200, autoBackupState())
    }

    // The target allocation of the portfolio is read and replaced whole, like the budget.
    if (route === '/api/targets') {
      if (method === 'GET') return sendJson(res, 200, readJson(dataFile(TARGETS_FILE)))
      if (method !== 'PUT') return next()
      const targets = await readBody(req)
      if (!isValidTargets(targets)) return sendJson(res, 400, { error: 'Datos inválidos' })
      writeJson(dataFile(TARGETS_FILE), targets)
      note(targets.length ? 'Se cambió la asignación objetivo del portfolio' : 'Se quitó la asignación objetivo del portfolio', 'portfolio')
      return sendJson(res, 200, targets)
    }

    // The monthly spending limit of the cards, read and replaced whole too.
    if (route === '/api/card-spending') {
      if (method === 'GET') return sendJson(res, 200, readJson(dataFile(SPENDING_FILE)))
      if (method !== 'PUT') return next()
      const spending = await readBody(req)
      if (!isValidSpending(spending)) return sendJson(res, 400, { error: 'Datos inválidos' })
      writeJson(dataFile(SPENDING_FILE), spending)
      note(
        spending.length ? `Se definió el límite de gasto mensual en ${formatARS(spending[0].monthly)}` : 'Se quitó el límite de gasto mensual',
        'cards',
      )
      return sendJson(res, 200, spending)
    }

    // The budget is one document, read and replaced whole: the income and its parts.
    if (route === '/api/budget') {
      if (method === 'GET') return sendJson(res, 200, readJson(dataFile(BUDGET_FILE)))
      if (method !== 'PUT') return next()
      const budget = await readBody(req)
      if (!isValidBudget(budget)) return sendJson(res, 400, { error: 'Datos inválidos' })
      const previous = readJson(dataFile(BUDGET_FILE))
      writeJson(dataFile(BUDGET_FILE), budget)
      note(
        previous.income !== budget.income
          ? `Se cambió el ingreso del presupuesto: ${formatARS(previous.income)} → ${formatARS(budget.income)}`
          : 'Se cambiaron las partes del presupuesto',
        'budget',
      )
      return sendJson(res, 200, budget)
    }

    // PUT replaces the catalog and the transactions with a backup of the portfolio
    // (`{ assets, transactions }`), the credit cards and their expenses with one of the
    // cards (`{ cards, expenses }`), the categories with one of theirs (`{ categories }`) or
    // the accounts and their transfers with one of theirs (`{ accounts, transfers }`) or the
    // movements of the expense manager with one of theirs (`{ movements }`) or the budget
    // with its own (`{ budget, groups }`), or all of them with the one of the whole app (`{ full }`),
    // after keeping the files it replaces in `safetyDir`.
    if (route === '/api/backup' && method === 'PUT') {
      // `reason: 'import'` names the copy after what replaced the data (an import from
      // another app is saved as a restore).
      const { reason, ...backup } = await readBody(req)
      restoreData(backup, { dataDir, safetyDir, reason: reason === 'import' ? 'import' : 'restore' })
      const kinds = backup.full ? Object.keys(backup.full) : [backupKind(backup)]
      note(
        reason === 'import'
          ? 'Se importaron datos de otra app'
          : `Se restauró el backup de ${backup.full ? 'toda la app' : kindList(kinds)}`,
      )
      return sendJson(res, 200, { restored: true })
    }

    // The copies of the data that each restore, import and reset left in `safetyDir`: GET
    // lists them, the newest first, DELETE with `{ ids }` deletes those (and answers the ones
    // left), and POST with `{ id }` goes back to one. Going back is
    // one more restore of the whole app (checked whole, and what there is now is copied
    // first, so it can be undone too); it answers `{ full }`, what was put back.
    if (route === '/api/copies' && method === 'GET') return sendJson(res, 200, listCopies(safetyDir))
    if (route === '/api/copies' && method === 'DELETE') {
      const { ids } = await readBody(req)
      const left = deleteCopies(ids, safetyDir)
      note(ids.length === 1 ? 'Se borró una copia anterior' : `Se borraron ${ids.length} copias anteriores`)
      return sendJson(res, 200, left)
    }
    if (route === '/api/copies/restore' && method === 'POST') {
      const { id } = await readBody(req)
      const copy = readCopy(id, safetyDir)
      restoreData(copy, { dataDir, safetyDir, reason: 'return' })
      note(`Se volvió a la copia ${id}`)
      return sendJson(res, 200, copy)
    }

    // POST starts over: the screens named in `kinds` (the kinds of backup) go back to how a
    // new app has them, after keeping the files they replace in `safetyDir`, as a restore
    // does.
    if (route === '/api/reset' && method === 'POST') {
      const { kinds } = await readBody(req)
      const known = Array.isArray(kinds) && kinds.length > 0 && kinds.every((kind) => Object.hasOwn(EMPTY_BACKUPS, kind))
      if (!known || new Set(kinds).size !== kinds.length) return sendJson(res, 400, { error: 'Datos inválidos' })
      const full = Object.fromEntries(kinds.map((kind) => [kind, EMPTY_BACKUPS[kind]]))
      restoreData({ full }, { dataDir, safetyDir, reason: 'reset' })
      note(`Se empezó de cero con ${kindList(kinds)}`)
      return sendJson(res, 200, { full })
    }

    // POST merges the category `fromId` into `toId`: what was filed under the first one, its
    // keywords and its subcategories go to the second one, and the first one is gone.
    if (route === '/api/categories/merge' && method === 'POST') {
      const { fromId, toId } = await readBody(req)
      const categories = readJson(dataFile('categories.json'))
      const mergeError = findMergeError(categories, fromId, toId)
      if (mergeError) return sendJson(res, 409, { error: `No se pueden unir: ${mergeError}` })
      moveCategorized([fromId], toId)
      const budget = readJson(dataFile(BUDGET_FILE))
      if (budget.groups.some((group) => group.categoryIds.includes(fromId))) {
        writeJson(dataFile(BUDGET_FILE), mergeInBudget(budget, fromId, toId))
      }
      const merged = mergeCategories(categories, fromId, toId)
      writeJson(dataFile('categories.json'), merged)
      const named = (id) => categories.find((category) => category.id === id)?.name
      note(`Se unió la categoría «${named(fromId)}» con «${named(toId)}», que quedó con sus gastos`, 'categories')
      return sendJson(res, 200, { categories: merged })
    }

    // POST brings back the starter categories that are gone, after the ones there are.
    if (route === '/api/categories/starter' && method === 'POST') {
      const categories = readJson(dataFile('categories.json'))
      const added = missingStarters(categories, STARTER_CATEGORIES)
      if (added.length) {
        writeJson(dataFile('categories.json'), [...categories, ...added])
        logChanges('categories', categories, [...categories, ...added])
      }
      return sendJson(res, 200, { categories: [...categories, ...added], added: added.length })
    }

    const store = stores[route]
    if (!store) return next()
    if (method === 'GET' && RECURRING_ROUTES.includes(route)) chargeRecurring()
    if (method === 'GET' && MOVEMENT_RULE_ROUTES.includes(route)) loadRecurringMovements()
    if (method === 'GET') return sendJson(res, 200, readJson(store.file))

    const write = writerFor(store, method)
    if (!write) return next()
    const body = await readBody(req)
    // A transfer with a side in the portfolio is saved with it, or not at all.
    const side = route === '/api/transfers' ? portfolioSideOf(method, body) : null
    if (side?.error) return sendJson(res, 409, { error: side.error })
    const before = readJson(store.file)
    write(store, body, res)
    if (side && res.statusCode < 300) writeJson(dataFile('transactions.json'), side.transactions)
    if (res.statusCode < 300) logChanges(path.basename(store.file, '.json'), before, readJson(store.file))
  }

  return async function api(req, res, next) {
    const [route] = req.url.split('?')
    if (!route.startsWith('/api/')) return next()
    if (!isSameOrigin(req)) return sendJson(res, 403, { error: 'Origen no permitido' })

    try {
      await handle(route, req.url, req, res, next)
      // Every save that went through is one more reason for the automatic backup.
      if (req.method !== 'GET' && route !== '/api/auto-backup' && res.statusCode < 300) autoBackup.schedule()
    } catch (error) {
      // A read fails when a document is broken on disk; a write, when the request is.
      sendJson(res, req.method === 'GET' ? 500 : 400, { error: error.message })
    }
  }
}
