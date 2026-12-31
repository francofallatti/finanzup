// Talks to the local API (server/api.js), which runs inside the dev server or the executable.
import { budgetToBackup } from '../utils/backup.js'
import { withKeyword } from '../utils/categories.js'

const NO_SERVER = 'No se pudo completar la operación. ¿Está corriendo la app (el ejecutable o `npm run dev`)?'

async function request(route, method, body) {
  const response = await fetch(route, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })

  if (!response.ok) {
    const { error } = await response.json().catch(() => ({}))
    throw new Error(error ?? NO_SERVER)
  }
  return response.json()
}

async function read(route) {
  const response = await fetch(route)
  // Without the server (a static build), the answer is a page or a 404, not the document.
  const body = await response.json().catch(() => null)
  if (!response.ok || body === null || typeof body !== 'object') throw new Error(body?.error ?? NO_SERVER)
  return body
}

// Everything the portfolio starts with: its documents and the settings.
export async function loadData() {
  const [assets, transactions, targets, settings] = await Promise.all(
    ['/api/assets', '/api/transactions', '/api/targets', '/api/settings'].map(read),
  )
  return { assets, transactions, targets, settings }
}

// What the credit cards page starts with: its own documents, the categories, the accounts,
// the names of the shops (what an imported statement is saved under) and the movements of the
// expense manager (a purchase already written down there by hand, when importing a statement).
export async function loadCardData() {
  const [cards, expenses, recurring, spending, categories, accounts, merchants, movements] = await Promise.all(
    [
      '/api/cards',
      '/api/card-expenses',
      '/api/card-recurring',
      '/api/card-spending',
      '/api/categories',
      '/api/accounts',
      '/api/merchants',
      '/api/movements',
    ].map(read),
  )
  return { cards, expenses, recurring, spending, categories, accounts, merchants, movements }
}

// The expenses of the cards and the rules of the ones that repeat, read again: the server
// adds the charges that are due as it reads them.
export async function loadCardExpenses() {
  const [expenses, recurring] = await Promise.all(['/api/card-expenses', '/api/card-recurring'].map(read))
  return { expenses, recurring }
}

// What the budget page starts with: its document, and what it is measured against.
export async function loadBudgetData() {
  const [budget, categories, cards, expenses, movements, recurring, repeating, accounts, transfers, assets, transactions] = await Promise.all(
    [
      '/api/budget',
      '/api/categories',
      '/api/cards',
      '/api/card-expenses',
      '/api/movements',
      '/api/card-recurring',
      '/api/movement-recurring',
      '/api/accounts',
      '/api/transfers',
      '/api/assets',
      '/api/transactions',
    ].map(read),
  )
  return { budget, categories, cards, expenses, movements, recurring, repeating, accounts, transfers, assets, transactions }
}

// What the accounts page starts with: the accounts and the transfers between them, and what
// else goes through them: the cards with their expenses (the payments of their statements)
// and the movements of the expense manager. And the portfolio (its catalog and its
// transactions, with the settings for the Finnhub key), which is what the accounts tied to it
// are worth.
export async function loadAccountData() {
  const [accounts, transfers, cards, cardExpenses, movements, assets, transactions, settings] = await Promise.all(
    [
      '/api/accounts',
      '/api/transfers',
      '/api/cards',
      '/api/card-expenses',
      '/api/movements',
      '/api/assets',
      '/api/transactions',
      '/api/settings',
    ].map(read),
  )
  return { accounts, transfers, cards, cardExpenses, movements, assets, transactions, settings }
}

// What the expense manager starts with: its movements and the rules of the ones that repeat
// (`repeating`), the categories and the accounts they
// name, and the cards with their expenses, for the payments of statements that go to it.
// The transfers between the accounts are only to know what each account has.
export async function loadMovementData() {
  const [movements, repeating, categories, accounts, cards, cardExpenses, transfers] = await Promise.all(
    [
      '/api/movements',
      '/api/movement-recurring',
      '/api/categories',
      '/api/accounts',
      '/api/cards',
      '/api/card-expenses',
      '/api/transfers',
    ].map(read),
  )
  return { movements, repeating, categories, accounts, cards, cardExpenses, transfers }
}

// The movements and the rules of the ones that repeat, read again: the server loads the ones
// that are due as it reads them.
export async function loadMovements() {
  const [movements, repeating] = await Promise.all(['/api/movements', '/api/movement-recurring'].map(read))
  return { movements, repeating }
}

// The transactions of the portfolio, read again: a transfer between accounts can load some.
export const loadTransactions = () => read('/api/transactions')

// Replaces the target allocation of the portfolio: `[{ kind, key, percent }]`, or `[]` for none.
export const saveTargets = (targets) => request('/api/targets', 'PUT', targets)

// Replaces the monthly spending limit of the cards: `[{ monthly }]`, or `[]` for none.
export const saveSpending = (spending) => request('/api/card-spending', 'PUT', spending)

// Replaces the whole budget: `{ income, groups, past? }`.
export const saveBudget = (budget) => request('/api/budget', 'PUT', budget)

// Resolves with the item as it was saved.
export const saveItem = (route, item) => request(route, 'POST', item)

// `options` go along with the ids (`moveTo`, when deleting a category that has expenses).
export const deleteItems = (route, ids, options) => request(route, 'DELETE', { ids, ...options })

// Saves the items in the order of `ids` (all of them).
export const reorderItems = (route, ids) => request(route, 'PUT', { ids })

export const updateItem = (route, id, changes) => request(route, 'PATCH', { id, changes })

// Replaces the data of one kind with a backup of it: `{ assets, transactions }`,
// `{ cards, expenses }`, `{ categories }`, `{ accounts, transfers }`, `{ movements }` or
// `{ budget, groups }`; or all of them with the one of the whole app, `{ full }`.
// `reason` (`'import'`) names the copy of what it replaces after what was done.
export const restoreBackup = (backup, reason) => request('/api/backup', 'PUT', reason ? { ...backup, reason } : backup)

// The copies of the data kept before each restore, import and reset, the newest first:
// `[{ id, reason, at, counts }]`.
export const loadCopies = () => read('/api/copies')

// The history of changes of the last 30 days, the newest first (see utils/changelog.js).
export const loadChangelog = () => read('/api/changelog')

// Goes back to the copy `id`. Resolves to `{ full }`, what was put back, by kind of backup.
// The automatic backup: how it is (`{ on, dir, keep, lastAt, lastFile, error, upToDate,
// suggestions }`), and turning it on in a folder (`{ dir, keep }`) or off (`{ dir: '' }`).
export const loadAutoBackup = () => read('/api/auto-backup')
export const saveAutoBackup = (config) => request('/api/auto-backup', 'PUT', config)

// Deletes the copies with those ids; resolves to the ones left.
export const deleteCopies = (ids) => request('/api/copies', 'DELETE', { ids })

export const restoreCopy = (id) => request('/api/copies/restore', 'POST', { id })

// Starts over the screens of `kinds` (the kinds of backup): they go back to how a new app
// has them. Resolves to `{ full }`, what each one was left with, by its kind.
export const resetData = (kinds) => request('/api/reset', 'POST', { kinds })

// Keeps `keyword` as one more keyword of the category `categoryId` (what a form learned from
// a category chosen by hand). Resolves to the categories as they are left: the same list
// when the category is gone or already had it.
export async function learnKeyword(categories, { categoryId, keyword }) {
  const category = categories.find((candidate) => candidate.id === categoryId)
  const learned = category ? withKeyword(category, keyword) : category
  if (learned === category) return categories
  await request('/api/categories', 'PATCH', { id: categoryId, changes: { keywords: learned.keywords } })
  return categories.map((candidate) => (candidate === category ? learned : candidate))
}

// Merges a category into another one; resolves to `{ categories }`, how they are left.
export const mergeCategory = (fromId, toId) => request('/api/categories/merge', 'POST', { fromId, toId })

// Brings back the starter categories that are gone: `{ categories, added }`.
export const restoreStarterCategories = () => request('/api/categories/starter', 'POST')

export const saveSettings = (settings) => request('/api/settings', 'PUT', settings)

// What the categories page starts with: its one document, and what is filed under them:
// the expenses of the cards and the movements of the expense manager.
export async function loadCategoryData() {
  // The names of the shops are only here to go in the backup of the categories.
  const [categories, cardExpenses, movements, merchants] = await Promise.all(
    ['/api/categories', '/api/card-expenses', '/api/movements', '/api/merchants'].map(read),
  )
  return { categories, cardExpenses, movements, merchants }
}

// What the statistics screen starts with. It edits nothing: the categories, and what went
// through them (the expenses of the cards, with their cards, and the movements). The rest
// (transfers, the rules of the cards, the portfolio and its key) is for the net worth, and the
// budget for the history of its parts.
export async function loadStatsData() {
  const [categories, cardExpenses, movements, cards, accounts, transfers, recurring, assets, transactions, settings, budget] =
    await Promise.all(
      [
        '/api/categories',
        '/api/card-expenses',
        '/api/movements',
        '/api/cards',
        '/api/accounts',
        '/api/transfers',
        '/api/card-recurring',
        '/api/assets',
        '/api/transactions',
        '/api/settings',
        '/api/budget',
      ].map(read),
    )
  return { categories, cardExpenses, movements, cards, accounts, transfers, recurring, assets, transactions, settings, budget }
}

// What the settings screen starts with: everything that goes in a backup, by its kind, and
// the settings (the Finnhub key).
export async function loadSettingsData() {
  const [assets, transactions, targets, cards, expenses, recurring, spending, categories, merchants, accounts, transfers, movements, repeating, budget, settings, ping] = await Promise.all(
    [
      '/api/assets',
      '/api/transactions',
      '/api/targets',
      '/api/cards',
      '/api/card-expenses',
      '/api/card-recurring',
      '/api/card-spending',
      '/api/categories',
      '/api/merchants',
      '/api/accounts',
      '/api/transfers',
      '/api/movements',
      '/api/movement-recurring',
      '/api/budget',
      '/api/settings',
      '/api/ping',
    ].map(read),
  )
  return {
    // The release this copy of the app is; null in the dev server.
    version: ping.version ?? null,
    portfolio: { assets, transactions, targets },
    cards: { cards, expenses, recurring, spending },
    categories: { categories, merchants },
    accounts: { accounts, transfers },
    movements: { movements, repeating },
    budget: budgetToBackup(budget),
    settings,
  }
}
