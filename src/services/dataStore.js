// Talks to the local API (server/api.js), which runs inside the dev server or the executable.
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
}

async function read(route) {
  const response = await fetch(route)
  // Without the server (a static build), the answer is a page or a 404, not the document.
  const body = await response.json().catch(() => null)
  if (!response.ok || body === null || typeof body !== 'object') throw new Error(body?.error ?? NO_SERVER)
  return body
}

// Everything the app starts with: the three documents and the settings.
export async function loadData() {
  const [assets, transactions, snapshots, settings] = await Promise.all(
    ['/api/assets', '/api/transactions', '/api/history', '/api/settings'].map(read),
  )
  return { assets, transactions, snapshots, settings }
}

// What the credit cards page starts with: its own two documents and the categories.
export async function loadCardData() {
  const [cards, expenses, categories] = await Promise.all(
    ['/api/cards', '/api/card-expenses', '/api/categories'].map(read),
  )
  return { cards, expenses, categories }
}

export const saveItem = (route, item) => request(route, 'POST', item)

// `options` go along with the ids (`moveTo`, when deleting a category that has expenses).
export const deleteItems = (route, ids, options) => request(route, 'DELETE', { ids, ...options })

// Saves the items in the order of `ids` (all of them).
export const reorderItems = (route, ids) => request(route, 'PUT', { ids })

export const updateItem = (route, id, changes) => request(route, 'PATCH', { id, changes })

// Replaces the data of one kind with a backup of it: `{ assets, transactions }`,
// `{ cards, expenses }` or `{ categories }`.
export const restoreBackup = (backup) => request('/api/backup', 'PUT', backup)

export const saveSettings = (settings) => request('/api/settings', 'PUT', settings)

// What the categories page starts with: its one document, and the expenses that use it.
export async function loadCategoryData() {
  const [categories, expenses] = await Promise.all(['/api/categories', '/api/card-expenses'].map(read))
  return { categories, expenses }
}
