import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { STARTER_ASSETS } from './starterAssets.js'
import { STARTER_CATEGORIES } from './starterCategories.js'
import { startServer } from './standalone.js'

const asset = { symbol: 'ETH', name: 'Ethereum', type: 'crypto', color: '#818cf8', price: 2000 }
const buy = { id: 'a', date: '2026-01-06', type: 'buy', symbol: 'ETH', quantity: 1, price: 100, fee: 0 }
const page = { type: 'text/html; charset=utf-8', body: Buffer.from('<p>app</p>') }

let root
let server
let url
const dataFile = (name) => path.join(root, 'data', name)
const send = (route, method, body, headers = {}) =>
  fetch(`${url}${route}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  })
const get = async (route) => (await fetch(`${url}${route}`)).json()

beforeEach(async () => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'server-'))
  server = await startServer({
    dataDir: path.join(root, 'data'),
    safetyDir: path.join(root, 'backups'),
    assets: { '/index.html': page },
    port: 0,
  })
  url = `http://127.0.0.1:${server.address().port}`
})

afterEach(async () => {
  await new Promise((resolve) => server.close(resolve))
  fs.rmSync(root, { recursive: true, force: true })
})

describe('standalone server', () => {
  it('starts an empty portfolio: the stablecoin, no transactions and no key', async () => {
    expect(await get('/api/assets')).toEqual(STARTER_ASSETS)
    expect(await get('/api/transactions')).toEqual([])
    expect(await get('/api/settings')).toEqual({ finnhubKey: '', keyAsked: false })
  })

  it('keeps what a document had before its last save, next to it', async () => {
    const file = path.join(root, 'data', 'assets.json')
    // A new data folder has nothing from before.
    expect(fs.existsSync(`${file}.bak`)).toBe(false)
    await send('/api/assets', 'POST', asset)
    expect(JSON.parse(fs.readFileSync(`${file}.bak`, 'utf8'))).toEqual(STARTER_ASSETS)
    await send('/api/assets', 'DELETE', { ids: [asset.symbol] })
    expect(JSON.parse(fs.readFileSync(`${file}.bak`, 'utf8'))).toEqual([...STARTER_ASSETS, asset])
    expect(fs.existsSync(`${file}.tmp`)).toBe(false)
  })

  it('keeps what is saved in the data folder', async () => {
    expect((await send('/api/assets', 'POST', asset)).status).toBe(201)
    expect((await send('/api/transactions', 'POST', buy)).status).toBe(201)

    expect(await get('/api/transactions')).toEqual([buy])
    expect(JSON.parse(fs.readFileSync(dataFile('assets.json'), 'utf8'))).toEqual([...STARTER_ASSETS, asset])
  })

  it('rejects a repeated id and invalid data', async () => {
    await send('/api/transactions', 'POST', buy)

    expect((await send('/api/transactions', 'POST', buy)).status).toBe(409)
    expect((await send('/api/transactions', 'POST', { ...buy, id: 'b', quantity: '1' })).status).toBe(400)
  })

  it('edits and deletes, but not an asset that has transactions', async () => {
    await send('/api/assets', 'POST', asset)
    await send('/api/transactions', 'POST', buy)

    expect((await send('/api/transactions', 'PATCH', { id: 'a', changes: { price: 120 } })).status).toBe(200)
    expect((await send('/api/transactions', 'PATCH', { id: 'a', changes: { symbol: 'BTC' } })).status).toBe(400)
    expect((await send('/api/assets', 'DELETE', { ids: ['ETH'] })).status).toBe(409)

    expect((await send('/api/transactions', 'DELETE', { ids: ['a'] })).status).toBe(200)
    expect((await send('/api/assets', 'DELETE', { ids: ['ETH'] })).status).toBe(200)
    expect(await get('/api/assets')).toEqual(STARTER_ASSETS)
  })

  it('saves the Finnhub key and gives it back', async () => {
    expect((await send('/api/settings', 'PUT', { finnhubKey: 'abc123' })).status).toBe(200)
    expect(await get('/api/settings')).toEqual({ finnhubKey: 'abc123', keyAsked: true })
    expect((await send('/api/settings', 'PUT', { finnhubKey: 5 })).status).toBe(400)
  })

  it('remembers that the key was asked when it is declined', async () => {
    await send('/api/settings', 'PUT', { finnhubKey: '' })

    expect(await get('/api/settings')).toEqual({ finnhubKey: '', keyAsked: true })
  })

  it('says which app it is and since when, for a second launch to find it', async () => {
    const ping = await get('/api/ping')

    expect(ping.app).toBe('finanzup')
    expect(Date.now() - ping.startedAt).toBeLessThan(60000)
  })

  it('restores a backup of the cards without touching the portfolio, and the other way round', async () => {
    const card = { id: 'c1', name: 'Visa', limit: 1000, color: '#60a5fa' }
    const expense = { id: 'e1', cardId: 'c1', date: '2026-01-06', description: 'Super', amount: 300, installments: 3 }
    const portfolio = { assets: STARTER_ASSETS, transactions: [] }
    const before = await get('/api/assets')
    expect((await send('/api/backup', 'PUT', { cards: [card], expenses: [expense] })).status).toBe(200)
    expect(await get('/api/cards')).toEqual([card])
    // The expense came without a category: it is filed under the fallback of the expenses.
    expect(await get('/api/card-expenses')).toEqual([{ ...expense, categoryId: 'cat-otros-gastos' }])
    expect(await get('/api/assets')).toEqual(before)

    expect((await send('/api/backup', 'PUT', portfolio)).status).toBe(200)
    expect(await get('/api/cards')).toEqual([card])

    expect((await send('/api/backup', 'PUT', { cards: [], expenses: [expense] })).status).toBe(400)
    expect((await send('/api/backup', 'PUT', { ...portfolio, cards: [], expenses: [] })).status).toBe(400)
    expect((await send('/api/backup', 'PUT', { cards: [], expenses: [] })).status).toBe(200)
    expect(await get('/api/cards')).toEqual([])
  })

  it('restores a backup and keeps what it replaced', async () => {
    const response = await send('/api/backup', 'PUT', { assets: [...STARTER_ASSETS, asset], transactions: [buy] })

    expect(response.status).toBe(200)
    expect(await get('/api/transactions')).toEqual([buy])
    expect(fs.readdirSync(path.join(root, 'backups'))).toHaveLength(1)
  })

  it('refuses requests that come from another website', async () => {
    const other = { Origin: 'http://evil.example' }

    expect((await send('/api/transactions', 'POST', buy, other)).status).toBe(403)
    expect((await fetch(`${url}/api/transactions`, { headers: other })).status).toBe(403)
    expect((await send('/api/transactions', 'POST', buy, { Origin: url })).status).toBe(201)
  })

  it('says so when a document is broken, instead of serving it', async () => {
    fs.writeFileSync(dataFile('transactions.json'), '[{')

    expect((await fetch(`${url}/api/transactions`)).status).toBe(500)
  })

  it('keeps the names of the shops, each name and each pattern in one of them', async () => {
    const uber = { id: 'm1', name: 'Uber', patterns: ['UBER', 'UBR PENDING'] }
    const shop = { id: 'm2', name: 'Bazar casa', patterns: ['Bazar del Centro'] }
    expect(await get('/api/merchants')).toEqual([])
    expect((await send('/api/merchants', 'POST', uber)).status).toBe(201)
    expect((await send('/api/merchants', 'POST', { ...shop, patterns: [] })).status).toBe(400)
    expect((await send('/api/merchants', 'POST', { ...shop, patterns: ['uber'] })).status).toBe(400)
    expect((await send('/api/merchants', 'POST', { ...shop, name: 'UBER' })).status).toBe(400)
    expect((await send('/api/merchants', 'POST', shop)).status).toBe(201)
    expect((await send('/api/merchants', 'PATCH', { id: 'm2', changes: { patterns: ['UBR PENDING'] } })).status).toBe(400)
    expect((await send('/api/merchants', 'PATCH', { id: 'm1', changes: { patterns: ['UBER'] } })).status).toBe(200)
    expect((await send('/api/merchants', 'PATCH', { id: 'm2', changes: { patterns: ['Bazar del Centro', 'UBR PENDING'] } })).status).toBe(200)
    expect((await send('/api/merchants', 'DELETE', { ids: ['m1'] })).status).toBe(200)
    expect(await get('/api/merchants')).toEqual([{ ...shop, patterns: ['Bazar del Centro', 'UBR PENDING'] }])

    // They go in the backup of the categories, and starting it over takes them away.
    expect((await send('/api/backup', 'PUT', { categories: STARTER_CATEGORIES, merchants: [uber] })).status).toBe(200)
    expect(await get('/api/merchants')).toEqual([uber])
    expect((await send('/api/backup', 'PUT', { categories: STARTER_CATEGORIES, merchants: [uber, { ...uber, id: 'm9' }] })).status).toBe(400)
    expect((await send('/api/reset', 'POST', { kinds: ['categories'] })).status).toBe(200)
    expect(await get('/api/merchants')).toEqual([])
  })

  it('keeps the keywords of a category, each in one category of its kind', async () => {
    const fuel = { id: 'k1', name: 'Nafta', color: '#4ade80', icon: 'fuel', kind: 'expense', keywords: ['YPF', 'Shell'] }
    const gas = { id: 'k2', name: 'Gas', color: '#4ade80', icon: 'flame', kind: 'expense' }
    expect((await send('/api/categories', 'POST', fuel)).status).toBe(201)
    expect((await send('/api/categories', 'POST', { ...gas, keywords: ['ypf'] })).status).toBe(400)
    expect((await send('/api/categories', 'POST', { ...gas, id: 'k3', kind: 'income', icon: 'banknote', keywords: ['ypf'] })).status).toBe(201)
    expect((await send('/api/categories', 'POST', gas)).status).toBe(201)
    expect((await send('/api/categories', 'PATCH', { id: 'k2', changes: { keywords: ['Shell'] } })).status).toBe(400)
    expect((await send('/api/categories', 'PATCH', { id: 'k2', changes: { keywords: ['Metrogas'] } })).status).toBe(200)
    expect((await send('/api/categories', 'PATCH', { id: 'k1', changes: { keywords: ['YPF'] } })).status).toBe(200)
    expect((await send('/api/categories', 'PATCH', { id: 'k2', changes: { keywords: null } })).status).toBe(200)
    const saved = await get('/api/categories')
    expect(saved.find((category) => category.id === 'k1').keywords).toEqual(['YPF'])
    expect(saved.find((category) => category.id === 'k2')).toEqual(gas)
  })

  it('starts with the usual categories and keeps changes: kind fixed, name, color and icon editable', async () => {
    const category = { id: 'k1', name: 'Supermercado', color: '#4ade80', icon: 'shopping-cart', kind: 'expense' }
    expect(await get('/api/categories')).toEqual(STARTER_CATEGORIES)

    expect((await send('/api/categories', 'POST', category)).status).toBe(201)
    expect((await send('/api/categories', 'POST', category)).status).toBe(409)
    expect((await send('/api/categories', 'POST', { ...category, id: 'k2', icon: 'not-an-icon' })).status).toBe(400)
    expect((await send('/api/categories', 'PATCH', { id: 'k1', changes: { name: 'Súper', icon: 'utensils' } })).status).toBe(200)
    expect((await send('/api/categories', 'PATCH', { id: 'k1', changes: { kind: 'income' } })).status).toBe(400)
    expect((await send('/api/categories', 'PATCH', { id: 'k1', changes: { color: 'rojo' } })).status).toBe(400)
    expect(await get('/api/categories')).toEqual([...STARTER_CATEGORIES, { ...category, name: 'Súper', icon: 'utensils' }])

    expect((await send('/api/categories', 'DELETE', { ids: ['k1'] })).status).toBe(200)
    expect(await get('/api/categories')).toEqual(STARTER_CATEGORIES)
  })

  it('files an expense under an existing category, which then can not be deleted', async () => {
    const card = { id: 'c1', name: 'Visa', limit: 1000, color: '#60a5fa' }
    const expense = { id: 'e1', cardId: 'c1', date: '2026-01-06', description: 'Super', amount: 300, installments: 1 }
    const [{ id: categoryId }, { id: other }] = STARTER_CATEGORIES
    await send('/api/cards', 'POST', card)

    expect((await send('/api/card-expenses', 'POST', { ...expense, categoryId: 'nope' })).status).toBe(400)
    // Without a category, or under one for income, it is not saved.
    expect((await send('/api/card-expenses', 'POST', expense)).status).toBe(400)
    expect((await send('/api/card-expenses', 'POST', { ...expense, categoryId: 'cat-sueldo' })).status).toBe(400)
    expect((await send('/api/card-expenses', 'POST', { ...expense, categoryId })).status).toBe(201)
    expect((await send('/api/card-expenses', 'PATCH', { id: 'e1', changes: { categoryId: 'nope' } })).status).toBe(400)
    expect((await send('/api/card-expenses', 'PATCH', { id: 'e1', changes: { categoryId: other } })).status).toBe(200)

    expect((await send('/api/categories', 'DELETE', { ids: [other] })).status).toBe(409)
    // The category can change, but not be taken away.
    expect((await send('/api/card-expenses', 'PATCH', { id: 'e1', changes: { categoryId: null } })).status).toBe(400)
    expect(await get('/api/card-expenses')).toEqual([{ ...expense, categoryId: other }])
    expect((await send('/api/card-expenses', 'PATCH', { id: 'e1', changes: { categoryId } })).status).toBe(200)
    expect((await send('/api/categories', 'DELETE', { ids: [other] })).status).toBe(200)
  })

  it('deletes a category in use when told where its expenses go', async () => {
    const card = { id: 'c1', name: 'Visa', limit: 1000, color: '#60a5fa' }
    const expense = { id: 'e1', cardId: 'c1', date: '2026-01-06', description: 'Super', amount: 300, installments: 1 }
    const [first, second, third] = STARTER_CATEGORIES.filter((category) => category.kind === 'expense')
    const income = STARTER_CATEGORIES.find((category) => category.kind === 'income')
    const remove = (id, moveTo) => send('/api/categories', 'DELETE', { ids: [id], moveTo })
    await send('/api/cards', 'POST', card)
    await send('/api/card-expenses', 'POST', { ...expense, categoryId: first.id })
    await send('/api/card-expenses', 'POST', { ...expense, id: 'e2', categoryId: third.id })

    // Only to another category of the same kind, that exists and is not the one going away.
    expect((await remove(first.id, income.id)).status).toBe(409)
    expect((await remove(first.id, 'nope')).status).toBe(409)
    expect((await remove(first.id, first.id)).status).toBe(409)
    expect(await get('/api/categories')).toEqual(STARTER_CATEGORIES)

    expect((await remove(first.id, second.id)).status).toBe(200)
    expect(await get('/api/card-expenses')).toEqual([
      { ...expense, categoryId: second.id },
      { ...expense, id: 'e2', categoryId: third.id },
    ])

    // null sends them to the fallback of their kind: nothing is left without a category.
    expect((await remove(second.id, null)).status).toBe(200)
    expect(await get('/api/card-expenses')).toEqual([
      { ...expense, categoryId: 'cat-otros-gastos' },
      { ...expense, id: 'e2', categoryId: third.id },
    ])
    expect((await get('/api/categories')).map((category) => category.id)).not.toContain(second.id)

    // The fallback can go too: another one is made to take what it had.
    expect((await remove('cat-otros-gastos', null)).status).toBe(200)
    const left = await get('/api/categories')
    expect(left.map((category) => category.id)).not.toContain('cat-otros-gastos')
    expect(left.at(-1)).toMatchObject({ id: 'cat-otros-gastos-2', name: 'Otros', kind: 'expense' })
    expect((await get('/api/card-expenses'))[0].categoryId).toBe('cat-otros-gastos-2')
  })

  it('saves, edits and deletes the accounts', async () => {
    const account = { id: 'a1', name: 'Banco', color: '#60a5fa', currency: 'ARS', balance: 1000, reserved: true }
    const patch = (changes) => send('/api/accounts', 'PATCH', { id: 'a1', changes })

    expect(await get('/api/accounts')).toEqual([])
    expect((await send('/api/accounts', 'POST', { ...account, balance: '1000' })).status).toBe(400)
    expect((await send('/api/accounts', 'POST', account)).status).toBe(201)
    expect((await send('/api/accounts', 'POST', account)).status).toBe(409)

    expect((await patch({ balance: 'mucho' })).status).toBe(400)
    // null takes it out of the ones set aside.
    expect((await patch({ balance: 2500, currency: 'USD', reserved: null })).status).toBe(200)
    expect(await get('/api/accounts')).toEqual([{ id: 'a1', name: 'Banco', color: '#60a5fa', currency: 'USD', balance: 2500 }])

    // An icon is one of the known ones; null takes it away.
    expect((await patch({ icon: 'nope' })).status).toBe(400)
    expect((await patch({ icon: 'vault' })).status).toBe(200)
    expect((await get('/api/accounts'))[0].icon).toBe('vault')
    expect((await patch({ icon: null })).status).toBe(200)

    // Tied to a part of the portfolio; in pesos, with the dollar it counts at. null unties it.
    expect((await patch({ portfolio: 'all' })).status).toBe(400)
    expect((await patch({ portfolio: 'crypto' })).status).toBe(200)
    expect((await patch({ currency: 'ARS' })).status).toBe(400)
    expect((await patch({ currency: 'ARS', dollar: 'ccl' })).status).toBe(200)
    expect((await patch({ currency: 'USD', dollar: null })).status).toBe(200)
    expect((await get('/api/accounts'))[0].portfolio).toBe('crypto')
    expect((await patch({ portfolio: null })).status).toBe(200)
    expect((await get('/api/accounts'))[0].portfolio).toBeUndefined()

    // PUT saves them in the order given, and only with every one of them.
    expect((await send('/api/accounts', 'POST', { ...account, id: 'a2', name: 'Dólares' })).status).toBe(201)
    expect((await send('/api/accounts', 'PUT', { ids: ['a2'] })).status).toBe(400)
    expect((await send('/api/accounts', 'PUT', { ids: ['a2', 'a1'] })).status).toBe(200)
    expect((await get('/api/accounts')).map((item) => item.id)).toEqual(['a2', 'a1'])

    expect((await send('/api/accounts', 'DELETE', { ids: ['a1', 'a2'] })).status).toBe(200)
    expect(await get('/api/accounts')).toEqual([])
  })

  it('keeps the transfers between accounts, which hold them in place', async () => {
    const pesos = { id: 'a1', name: 'Banco', color: '#60a5fa', currency: 'ARS', balance: 500000 }
    const usd = { id: 'a2', name: 'Dólares', color: '#34d399', currency: 'USD', balance: 0 }
    const saving = { id: 'a3', name: 'Ahorro', color: '#f87171', currency: 'ARS', balance: 0 }
    const transfer = { id: 't1', date: '2026-01-05', fromId: 'a1', toId: 'a3', amount: 100000 }
    const patch = (changes) => send('/api/transfers', 'PATCH', { id: 't1', changes })
    for (const account of [pesos, usd, saving]) await send('/api/accounts', 'POST', account)

    expect(await get('/api/transfers')).toEqual([])
    expect((await send('/api/transfers', 'POST', { ...transfer, toId: 'nope' })).status).toBe(400)
    expect((await send('/api/transfers', 'POST', { ...transfer, toId: 'a1' })).status).toBe(400)
    expect((await send('/api/transfers', 'POST', { ...transfer, amount: '100000' })).status).toBe(400)
    // Between currencies it has to say what arrived; within one, it can't.
    expect((await send('/api/transfers', 'POST', { ...transfer, toId: 'a2' })).status).toBe(400)
    expect((await send('/api/transfers', 'POST', { ...transfer, received: 100000 })).status).toBe(400)
    expect((await send('/api/transfers', 'POST', transfer)).status).toBe(201)
    expect((await send('/api/transfers', 'POST', transfer)).status).toBe(409)

    expect((await patch({ toId: 'a2' })).status).toBe(400)
    expect((await patch({ toId: 'a2', received: 70 })).status).toBe(200)
    expect((await patch({ toId: 'a3', received: null, amount: 80000 })).status).toBe(200)
    expect(await get('/api/transfers')).toEqual([{ ...transfer, amount: 80000 }])

    // An account with transfers is not deleted and keeps its currency; the rest can change.
    expect((await send('/api/accounts', 'DELETE', { ids: ['a3'] })).status).toBe(409)
    expect((await send('/api/accounts', 'PATCH', { id: 'a3', changes: { currency: 'USD' } })).status).toBe(400)
    expect((await send('/api/accounts', 'PATCH', { id: 'a3', changes: { balance: -20000 } })).status).toBe(200)
    expect((await send('/api/accounts', 'PATCH', { id: 'a2', changes: { currency: 'ARS' } })).status).toBe(200)

    expect((await send('/api/transfers', 'DELETE', { ids: ['t1'] })).status).toBe(200)
    expect((await send('/api/accounts', 'DELETE', { ids: ['a3'] })).status).toBe(200)
  })

  it('files a movement under an account in pesos, and keeps that account', async () => {
    const bank = { id: 'a1', name: 'Banco', color: '#60a5fa', currency: 'ARS', balance: 500000 }
    const dollars = { id: 'a2', name: 'Dólares', color: '#34d399', currency: 'USD', balance: 100 }
    const movement = { id: 'm1', date: '2026-01-10', type: 'expense', amount: 300, description: 'Super', categoryId: 'cat-supermercado' }
    const patch = (changes) => send('/api/movements', 'PATCH', { id: 'm1', changes })
    await send('/api/accounts', 'POST', bank)
    await send('/api/accounts', 'POST', dollars)

    expect((await send('/api/movements', 'POST', { ...movement, accountId: 'nope' })).status).toBe(400)
    expect((await send('/api/movements', 'POST', { ...movement, accountId: 'a2' })).status).toBe(400)
    expect((await send('/api/movements', 'POST', { ...movement, accountId: 'a1' })).status).toBe(201)
    // One in dollars goes through an account in dollars.
    const inDollars = { ...movement, id: 'm2', currency: 'USD' }
    expect((await send('/api/movements', 'POST', { ...inDollars, accountId: 'a1' })).status).toBe(400)
    expect((await send('/api/movements', 'POST', { ...inDollars, accountId: 'a2' })).status).toBe(201)
    expect((await send('/api/movements', 'PATCH', { id: 'm2', changes: { currency: null } })).status).toBe(400)
    expect((await send('/api/movements', 'DELETE', { ids: ['m2'] })).status).toBe(200)
    expect((await send('/api/accounts', 'DELETE', { ids: ['a1'] })).status).toBe(409)
    expect((await send('/api/accounts', 'PATCH', { id: 'a1', changes: { currency: 'USD' } })).status).toBe(400)

    // Without the account, the movement stays and the account is free again.
    expect((await patch({ accountId: 'a2' })).status).toBe(400)
    expect((await patch({ accountId: null })).status).toBe(200)
    expect(await get('/api/movements')).toEqual([movement])
    expect((await send('/api/accounts', 'DELETE', { ids: ['a1'] })).status).toBe(200)
  })

  it('loads the side of a transfer in the portfolio, and takes it back with the transfer', async () => {
    const bank = { id: 'a1', name: 'Banco', color: '#60a5fa', currency: 'ARS', balance: 900000 }
    const usd = { id: 'a2', name: 'Dólares', color: '#34d399', currency: 'USD', balance: 3000 }
    const stocks = { id: 'a3', name: 'Inversiones', color: '#34d399', currency: 'ARS', balance: 0, portfolio: 'stock', dollar: 'ccl' }
    const crypto = { id: 'a4', name: 'Cripto', color: '#34d399', currency: 'USD', balance: 0, portfolio: 'crypto' }
    for (const account of [bank, usd, stocks, crypto]) await send('/api/accounts', 'POST', account)
    const errorOf = async (response) => (await response.json()).error

    // Dollars into the crypto part: a purchase of USDT with new money.
    const toCrypto = { id: 't1', date: '2026-01-10', fromId: 'a2', toId: 'a4', amount: 2300 }
    expect((await send('/api/transfers', 'POST', toCrypto)).status).toBe(201)
    const usdt = { id: 'transfer-t1', date: '2026-01-10', type: 'buy', symbol: 'USDT', quantity: 2300, price: 1, fee: 0, funding: 'external' }
    expect(await get('/api/transactions')).toEqual([usdt])

    // Pesos into the stocks part, in pesos too: it has to say its dollars.
    const toStocks = { id: 't2', date: '2026-01-11', fromId: 'a1', toId: 'a3', amount: 150000 }
    const missing = await send('/api/transfers', 'POST', toStocks)
    expect(missing.status).toBe(409)
    expect(await errorOf(missing)).toMatch(/dólares/)
    expect(await get('/api/transfers')).toEqual([toCrypto])
    expect((await send('/api/transfers', 'POST', { ...toStocks, usd: 100 })).status).toBe(201)
    const deposit = { id: 'transfer-t2', date: '2026-01-11', type: 'deposit', amount: 100 }
    expect(await get('/api/transactions')).toEqual([usdt, deposit])

    // More than the portfolio has can't leave it: nothing is saved.
    const tooMuch = await send('/api/transfers', 'POST', { id: 't3', date: '2026-01-12', fromId: 'a4', toId: 'a2', amount: 5000 })
    expect(tooMuch.status).toBe(409)
    expect(await errorOf(tooMuch)).toMatch(/portfolio/)
    expect(await get('/api/transfers')).toHaveLength(2)

    // Out of the crypto part: the USDT are sold and the cash withdrawn. Edited, both follow.
    expect((await send('/api/transfers', 'POST', { id: 't3', date: '2026-01-12', fromId: 'a4', toId: 'a2', amount: 300 })).status).toBe(201)
    expect((await get('/api/transactions')).slice(2).map((item) => [item.id, item.type, item.quantity ?? item.amount])).toEqual([
      ['transfer-t3', 'sell', 300],
      ['transfer-t3-2', 'withdrawal', 300],
    ])
    expect((await send('/api/transfers', 'PATCH', { id: 't3', changes: { amount: 200 } })).status).toBe(200)
    expect((await get('/api/transactions')).slice(2).map((item) => item.quantity ?? item.amount)).toEqual([200, 200])
    expect((await send('/api/transfers', 'PATCH', { id: 't2', changes: { usd: 120 } })).status).toBe(200)
    expect((await get('/api/transactions'))[1]).toEqual({ ...deposit, amount: 120 })

    // Deleting the purchase of USDT would leave the sale uncovered.
    expect((await send('/api/transfers', 'DELETE', { ids: ['t1'] })).status).toBe(409)
    expect((await send('/api/transfers', 'DELETE', { ids: ['t3', 't1', 't2'] })).status).toBe(200)
    expect(await get('/api/transactions')).toEqual([])
    expect(await get('/api/transfers')).toEqual([])
  })

  it('keeps an account the payment of a card statement was made from', async () => {
    const account = { id: 'a1', name: 'Banco', color: '#60a5fa', currency: 'ARS', balance: 500000 }
    const payment = { month: '2026-01', date: '2026-02-05', accountId: 'a1' }
    const card = { id: 'c1', name: 'Visa', limit: 1000, color: '#60a5fa', payments: [payment] }
    await send('/api/accounts', 'POST', account)

    expect((await send('/api/cards', 'POST', card)).status).toBe(201)
    expect((await send('/api/accounts', 'DELETE', { ids: ['a1'] })).status).toBe(409)
    expect((await send('/api/accounts', 'PATCH', { id: 'a1', changes: { currency: 'USD' } })).status).toBe(400)
    expect((await send('/api/accounts', 'PATCH', { id: 'a1', changes: { name: 'Sueldo' } })).status).toBe(200)

    // Without the payment, the account is free again.
    expect((await send('/api/cards', 'PATCH', { id: 'c1', changes: { payments: null } })).status).toBe(200)
    expect((await send('/api/accounts', 'DELETE', { ids: ['a1'] })).status).toBe(200)
  })

  it('saves, edits and deletes the movements of the expense manager', async () => {
    const movement = { id: 'm1', date: '2026-01-06', type: 'expense', amount: 300, description: 'Verdulería', categoryId: 'cat-supermercado' }
    const patch = (changes) => send('/api/movements', 'PATCH', { id: 'm1', changes })

    expect(await get('/api/movements')).toEqual([])
    expect((await send('/api/movements', 'POST', { ...movement, amount: '300' })).status).toBe(400)
    // Every movement is filed under a category.
    expect((await send('/api/movements', 'POST', { ...movement, categoryId: undefined })).status).toBe(400)
    expect((await send('/api/movements', 'POST', movement)).status).toBe(201)
    expect((await send('/api/movements', 'POST', movement)).status).toBe(409)

    expect((await patch({ amount: 450, description: 'Super' })).status).toBe(200)
    expect((await patch({ id: 'm2' })).status).toBe(400)
    expect((await patch({ categoryId: null })).status).toBe(400)
    expect(await get('/api/movements')).toEqual([{ ...movement, amount: 450, description: 'Super' }])

    expect((await send('/api/movements', 'DELETE', { ids: ['m1'] })).status).toBe(200)
    expect(await get('/api/movements')).toEqual([])
  })

  it('files a movement under a category of its kind, which then moves with it', async () => {
    const movement = { id: 'm1', date: '2026-01-06', type: 'expense', amount: 300, description: 'Verdulería' }
    const [first, second] = STARTER_CATEGORIES.filter((category) => category.kind === 'expense')
    const income = STARTER_CATEGORIES.find((category) => category.kind === 'income')

    expect((await send('/api/movements', 'POST', { ...movement, categoryId: 'nope' })).status).toBe(400)
    expect((await send('/api/movements', 'POST', { ...movement, categoryId: income.id })).status).toBe(400)
    expect((await send('/api/movements', 'POST', { ...movement, categoryId: first.id })).status).toBe(201)
    // Turning it into an income leaves it under a category for expenses.
    expect((await send('/api/movements', 'PATCH', { id: 'm1', changes: { type: 'income' } })).status).toBe(400)

    expect((await send('/api/categories', 'DELETE', { ids: [first.id] })).status).toBe(409)
    expect((await send('/api/categories', 'DELETE', { ids: [first.id], moveTo: second.id })).status).toBe(200)
    expect(await get('/api/movements')).toEqual([{ ...movement, categoryId: second.id }])
    expect((await send('/api/categories', 'DELETE', { ids: [second.id], moveTo: null })).status).toBe(200)
    expect(await get('/api/movements')).toEqual([{ ...movement, categoryId: 'cat-otros-gastos' }])
  })

  it('archives a category and brings it back, without touching what is filed under it', async () => {
    const [first] = STARTER_CATEGORIES
    const movement = { id: 'm1', date: '2026-01-06', type: first.kind, amount: 300, description: 'Verdulería', categoryId: first.id }
    const patch = (changes) => send('/api/categories', 'PATCH', { id: first.id, changes })
    await send('/api/movements', 'POST', movement)

    expect((await patch({ archived: false })).status).toBe(400)
    expect((await patch({ archived: true })).status).toBe(200)
    expect((await get('/api/categories'))[0]).toEqual({ ...first, archived: true })
    expect(await get('/api/movements')).toEqual([movement])
    expect((await patch({ archived: null })).status).toBe(200)
    expect(await get('/api/categories')).toEqual(STARTER_CATEGORIES)
  })

  it('merges a category into another: its expenses, rules, keywords, subcategories and place in the budget', async () => {
    const [first, second, third] = STARTER_CATEGORIES.filter((category) => category.kind === 'expense')
    const income = STARTER_CATEGORIES.find((category) => category.kind === 'income')
    const sub = { id: 'k9', name: 'Almacén', color: '#4ade80', icon: 'store', kind: 'expense', parentId: first.id }
    const card = { id: 'c1', name: 'Visa', limit: 500000, color: '#60a5fa' }
    const expense = { id: 'e1', cardId: 'c1', date: '2026-01-06', description: 'Compra', amount: 900, installments: 1, categoryId: first.id }
    const movement = { id: 'm1', date: '2026-01-06', type: 'expense', amount: 300, description: 'Feria', categoryId: 'k9' }
    const other = { id: 'm2', date: '2026-01-07', type: 'expense', amount: 100, description: 'Otro', categoryId: third.id }
    const group = { id: 'g1', name: 'Fijos', color: '#60a5fa', percent: 50, categoryIds: [first.id, third.id] }
    const merge = (fromId, toId) => send('/api/categories/merge', 'POST', { fromId, toId })
    await send('/api/categories', 'POST', sub)
    await send('/api/categories', 'PATCH', { id: first.id, changes: { keywords: ['Feria'] } })
    await send('/api/categories', 'PATCH', { id: second.id, changes: { keywords: ['Mercado'] } })
    await send('/api/cards', 'POST', card)
    await send('/api/card-expenses', 'POST', expense)
    await send('/api/movements', 'POST', movement)
    await send('/api/movements', 'POST', other)
    await send('/api/budget', 'PUT', { income: 1000, groups: [group] })

    expect((await merge(first.id, income.id)).status).toBe(409)
    expect((await merge(first.id, first.id)).status).toBe(409)
    expect((await merge(first.id, 'k9')).status).toBe(409)
    expect(await get('/api/card-expenses')).toEqual([expense])

    const response = await merge(first.id, second.id)
    expect(response.status).toBe(200)
    const saved = await get('/api/categories')
    expect(await response.json()).toEqual({ categories: saved })
    expect(saved.map((category) => category.id)).not.toContain(first.id)
    expect(saved.find((category) => category.id === second.id).keywords).toEqual(['Mercado', 'Feria'])
    expect(saved.find((category) => category.id === 'k9').parentId).toBe(second.id)
    expect(await get('/api/card-expenses')).toEqual([{ ...expense, categoryId: second.id }])
    // What was under the subcategory stays there, and so does what is under any other.
    expect(await get('/api/movements')).toEqual([movement, other])
    expect((await get('/api/budget')).groups[0].categoryIds).toEqual([second.id, third.id])
  })

  it('takes a deleted category out of its part of the budget, and leaves the budget alone when it can not be deleted', async () => {
    const [first, second, third] = STARTER_CATEGORIES.filter((category) => category.kind === 'expense')
    const movement = { id: 'm1', date: '2026-01-06', type: 'expense', amount: 300, description: 'Feria', categoryId: first.id }
    const part = { id: 'g1', name: 'Fijos', color: '#60a5fa', percent: 50, categoryIds: [first.id, second.id] }
    const other = { id: 'g2', name: 'Ocio', color: '#f87171', amount: 200, categoryIds: [third.id] }
    const budget = { income: 1000, groups: [part, other] }
    await send('/api/movements', 'POST', movement)
    await send('/api/budget', 'PUT', budget)

    // It has a movement and nobody said where it goes.
    expect((await send('/api/categories', 'DELETE', { ids: [first.id] })).status).toBe(409)
    expect(await get('/api/budget')).toEqual(budget)

    // Its movement goes to the category of another part, which stays where it was.
    expect((await send('/api/categories', 'DELETE', { ids: [first.id], moveTo: third.id })).status).toBe(200)
    expect(await get('/api/budget')).toEqual({ income: 1000, groups: [{ ...part, categoryIds: [second.id] }, other] })

    // One with nothing filed under it leaves its part too, which stays without categories.
    expect((await send('/api/categories', 'DELETE', { ids: [second.id] })).status).toBe(200)
    expect(await get('/api/budget')).toEqual({ income: 1000, groups: [{ ...part, categoryIds: [] }, other] })
  })

  it('keeps subcategories under a main category of their kind, which then can not be deleted', async () => {
    const [parent, other] = STARTER_CATEGORIES.filter((category) => category.kind === 'expense')
    const income = STARTER_CATEGORIES.find((category) => category.kind === 'income')
    const sub = { id: 'k1', name: 'Luz', color: '#facc15', icon: 'zap', kind: 'expense', parentId: parent.id }
    const patch = (id, changes) => send('/api/categories', 'PATCH', { id, changes })

    expect((await send('/api/categories', 'POST', { ...sub, parentId: 'nope' })).status).toBe(400)
    expect((await send('/api/categories', 'POST', { ...sub, parentId: income.id })).status).toBe(400)
    expect((await send('/api/categories', 'POST', sub)).status).toBe(201)
    // One level only, both ways.
    expect((await send('/api/categories', 'POST', { ...sub, id: 'k2', parentId: 'k1' })).status).toBe(400)
    expect((await patch(parent.id, { parentId: other.id })).status).toBe(400)

    expect((await send('/api/categories', 'DELETE', { ids: [parent.id] })).status).toBe(409)
    expect((await patch('k1', { parentId: other.id })).status).toBe(200)
    expect((await patch('k1', { parentId: null })).status).toBe(200)
    expect((await get('/api/categories')).at(-1)).toEqual({ ...sub, parentId: undefined })
    expect((await send('/api/categories', 'DELETE', { ids: [parent.id] })).status).toBe(200)
  })

  it('starts with an empty budget and replaces it whole', async () => {
    const budget = {
      income: 1000000,
      groups: [{ id: 'g1', name: 'Fijos', color: '#60a5fa', percent: 50, categoryIds: ['cat-servicios'] }],
    }
    expect(await get('/api/budget')).toEqual({ income: 0, groups: [] })

    expect((await send('/api/budget', 'PUT', { ...budget, income: -5 })).status).toBe(400)
    expect((await send('/api/budget', 'PUT', budget)).status).toBe(200)
    expect(await get('/api/budget')).toEqual(budget)
    expect((await send('/api/budget', 'PUT', { income: 0, groups: [] })).status).toBe(200)
    expect(await get('/api/budget')).toEqual({ income: 0, groups: [] })
  })

  it('saves the categories in a new order, only when it names each of them once', async () => {
    const ids = STARTER_CATEGORIES.map((category) => category.id)
    const reversed = [...ids].reverse()

    expect((await send('/api/categories', 'PUT', { ids: ids.slice(1) })).status).toBe(400)
    expect((await send('/api/categories', 'PUT', { ids: [ids[0], ...ids.slice(0, -1)] })).status).toBe(400)
    expect((await send('/api/categories', 'PUT', { ids: [...ids.slice(1), 'nope'] })).status).toBe(400)
    expect(await get('/api/categories')).toEqual(STARTER_CATEGORIES)

    expect((await send('/api/categories', 'PUT', { ids: reversed })).status).toBe(200)
    expect(await get('/api/categories')).toEqual([...STARTER_CATEGORIES].reverse())
    // Only the categories can be reordered.
    expect((await send('/api/cards', 'PUT', { ids: [] })).status).toBe(404)
  })

  it('restores a backup of the categories without touching the rest', async () => {
    const category = { id: 'k1', name: 'Supermercado', color: '#4ade80', icon: 'shopping-cart', kind: 'expense' }
    const before = await get('/api/assets')

    expect((await send('/api/backup', 'PUT', { categories: [{ ...category, kind: 'other' }] })).status).toBe(400)
    expect((await send('/api/backup', 'PUT', { categories: [category], cards: [], expenses: [] })).status).toBe(400)
    expect(await get('/api/categories')).toEqual(STARTER_CATEGORIES)

    expect((await send('/api/backup', 'PUT', { categories: [category] })).status).toBe(200)
    expect(await get('/api/categories')).toEqual([category])
    expect(await get('/api/assets')).toEqual(before)
    const [keptIn] = fs.readdirSync(path.join(root, 'backups'))
    expect(fs.existsSync(path.join(root, 'backups', keptIn, 'categories.json'))).toBe(true)
  })

  it('files under the fallback what a restore leaves under a category that is not there', async () => {
    const card = { id: 'c1', name: 'Visa', limit: 1000, color: '#60a5fa' }
    const expense = { id: 'e1', cardId: 'c1', date: '2026-01-06', description: 'Super', amount: 300, installments: 1, categoryId: 'cat-supermercado' }
    const salary = { id: 'm1', date: '2026-01-06', type: 'income', amount: 900, description: 'Sueldo', categoryId: 'cat-sueldo' }
    await send('/api/cards', 'POST', card)
    await send('/api/card-expenses', 'POST', expense)
    await send('/api/movements', 'POST', salary)

    // A backup of the categories that brings neither of the two, nor an "Otros".
    const travel = { id: 'k9', name: 'Viajes', color: '#60a5fa', icon: 'plane', kind: 'expense' }
    expect((await send('/api/backup', 'PUT', { categories: [travel], merchants: [] })).status).toBe(200)
    const categories = await get('/api/categories')
    expect(categories.map((category) => category.id)).toEqual(['k9', 'cat-otros-gastos', 'cat-otros-ingresos'])
    expect(categories.slice(1).every((category) => category.name === 'Otros')).toBe(true)
    expect((await get('/api/card-expenses'))[0].categoryId).toBe('cat-otros-gastos')
    expect((await get('/api/movements'))[0].categoryId).toBe('cat-otros-ingresos')
  })

  it('restores a backup of the budget, and one of the whole app in one go', async () => {
    const group = { id: 'g1', name: 'Ocio', color: '#60a5fa', percent: 30, categoryIds: [] }
    const card = { id: 'c1', name: 'Visa', limit: 1000, color: '#60a5fa' }

    expect((await send('/api/backup', 'PUT', { budget: [], groups: [group] })).status).toBe(400)
    expect((await send('/api/backup', 'PUT', { budget: [{ income: 500 }], groups: [group] })).status).toBe(200)
    expect(await get('/api/budget')).toEqual({ income: 500, groups: [group] })

    const full = {
      cards: { cards: [card], expenses: [] },
      budget: { budget: [{ income: 800 }], groups: [] },
    }
    // One part that can't be restored and nothing is written.
    const broken = { ...full, movements: { movements: [{ id: 'm1' }] } }
    expect((await send('/api/backup', 'PUT', { full: broken })).status).toBe(400)
    expect(await get('/api/cards')).toEqual([])

    expect((await send('/api/backup', 'PUT', { full })).status).toBe(200)
    expect(await get('/api/cards')).toEqual([card])
    expect(await get('/api/budget')).toEqual({ income: 800, groups: [] })
    expect(await get('/api/categories')).toEqual(STARTER_CATEGORIES)
    const kept = fs.readdirSync(path.join(root, 'backups'))
    expect(fs.existsSync(path.join(root, 'backups', kept.at(-1), 'budget.json'))).toBe(true)
  })

  it('keeps the monthly spending limit of the cards, and their backup brings it back', async () => {
    expect(await get('/api/card-spending')).toEqual([])
    expect((await send('/api/card-spending', 'PUT', [{ monthly: 0 }])).status).toBe(400)
    expect((await send('/api/card-spending', 'PUT', [{ monthly: 400000 }])).status).toBe(200)
    expect(await get('/api/card-spending')).toEqual([{ monthly: 400000 }])

    // A backup without the limit leaves it as it is; one with it replaces it.
    const cards = { cards: [], expenses: [] }
    expect((await send('/api/backup', 'PUT', cards)).status).toBe(200)
    expect(await get('/api/card-spending')).toEqual([{ monthly: 400000 }])
    expect((await send('/api/backup', 'PUT', { ...cards, spending: [{ monthly: -1 }] })).status).toBe(400)
    expect((await send('/api/backup', 'PUT', { ...cards, spending: [{ monthly: 250000 }] })).status).toBe(200)
    expect(await get('/api/card-spending')).toEqual([{ monthly: 250000 }])

    // Starting the cards over takes it away.
    expect((await send('/api/reset', 'POST', { kinds: ['cards'] })).status).toBe(200)
    expect(await get('/api/card-spending')).toEqual([])
  })

  it('keeps the target allocation whole, and a backup of the portfolio brings it back', async () => {
    const targets = [
      { kind: 'type', key: 'stock', percent: 60 },
      { kind: 'type', key: 'crypto', percent: 40 },
    ]
    expect(await get('/api/targets')).toEqual([])
    expect((await send('/api/targets', 'PUT', [targets[0]])).status).toBe(400)
    expect((await send('/api/targets', 'PUT', targets)).status).toBe(200)
    expect(await get('/api/targets')).toEqual(targets)

    // A backup from before the targets leaves them as they are; one with them replaces them.
    const portfolio = { assets: STARTER_ASSETS, transactions: [] }
    expect((await send('/api/backup', 'PUT', portfolio)).status).toBe(200)
    expect(await get('/api/targets')).toEqual(targets)
    expect((await send('/api/backup', 'PUT', { ...portfolio, targets: [targets[0]] })).status).toBe(400)
    expect((await send('/api/backup', 'PUT', { ...portfolio, targets: [] })).status).toBe(200)
    expect(await get('/api/targets')).toEqual([])
  })

  it('brings back the starter categories that were deleted, after the ones there are', async () => {
    const [first, second] = STARTER_CATEGORIES
    const own = { id: 'k-own', name: 'Mascotas', color: '#60a5fa', icon: 'tag', kind: 'expense' }
    await send('/api/categories', 'POST', own)
    await send('/api/categories', 'DELETE', { ids: [first.id, second.id] })

    const response = await send('/api/categories/starter', 'POST')
    expect(response.status).toBe(200)
    const { added, categories } = await response.json()
    expect(added).toBe(2)
    expect(categories).toEqual([...STARTER_CATEGORIES.slice(2), own, first, second])
    expect(await get('/api/categories')).toEqual(categories)
    expect((await (await send('/api/categories/starter', 'POST')).json()).added).toBe(0)

    await send('/api/categories', 'DELETE', { ids: [own.id] })
    await send('/api/categories', 'PUT', { ids: STARTER_CATEGORIES.map((category) => category.id) })
    expect(await get('/api/categories')).toEqual(STARTER_CATEGORIES)
  })

  it('says which release it is: none when not built for one', async () => {
    expect((await get('/api/ping')).version).toBeNull()
  })

  it('charges the expenses that repeat when the expenses are read', async () => {
    const card = { id: 'c-rec', name: 'Visa', limit: 1000, color: '#60a5fa' }
    await send('/api/cards', 'POST', card)
    // Two months back: the charges of last month and of this one are due (the 1st has come).
    const now = new Date()
    const monthOf = (back) => {
      const date = new Date(now.getFullYear(), now.getMonth() - back, 1)
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
    }
    const rule = { id: 'r1', cardId: card.id, description: 'Nube', amount: 4.5, currency: 'USD', categoryId: 'cat-servicios', day: 1, last: monthOf(2) }
    expect((await send('/api/card-recurring', 'POST', { ...rule, cardId: 'gone' })).status).toBe(400)
    expect((await send('/api/card-recurring', 'POST', { ...rule, categoryId: undefined })).status).toBe(400)
    expect((await send('/api/card-recurring', 'POST', rule)).status).toBe(201)

    const charges = await get('/api/card-expenses')
    expect(charges.map((expense) => expense.id)).toEqual([`r1-${monthOf(1)}`, `r1-${monthOf(0)}`])
    expect(charges[1]).toMatchObject({ date: `${monthOf(0)}-01`, amount: 4.5, currency: 'USD', installments: 1, recurringId: 'r1' })
    expect(await get('/api/card-recurring')).toEqual([{ ...rule, last: monthOf(0) }])
    // Read again, nothing is added; one deleted does not come back.
    await send('/api/card-expenses', 'DELETE', { ids: [charges[0].id] })
    expect(await get('/api/card-expenses')).toHaveLength(1)

    // A new price is for what comes: the charge already made keeps its own.
    expect((await send('/api/card-recurring', 'PATCH', { id: 'r1', changes: { amount: 5 } })).status).toBe(200)
    expect((await get('/api/card-expenses'))[0].amount).toBe(4.5)

    await send('/api/card-recurring', 'DELETE', { ids: ['r1'] })
    await send('/api/card-expenses', 'DELETE', { ids: [charges[1].id] })
    await send('/api/cards', 'DELETE', { ids: [card.id] })
    expect(await get('/api/card-expenses')).toEqual([])
  })

  it('loads the movements that repeat when the movements are read', async () => {
    const bank = { id: 'a-rec', name: 'Banco', color: '#60a5fa', currency: 'ARS', balance: 0 }
    await send('/api/accounts', 'POST', bank)
    const now = new Date()
    const monthOf = (back) => {
      const date = new Date(now.getFullYear(), now.getMonth() - back, 1)
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
    }
    const income = STARTER_CATEGORIES.find((category) => category.kind === 'income')
    const rule = { id: 'mr1', type: 'expense', description: 'Alquiler', amount: 400000, categoryId: 'cat-hogar', accountId: bank.id, day: 1, last: monthOf(2) }
    // Its account has to exist and be in its currency, and its category of its kind.
    expect((await send('/api/movement-recurring', 'POST', { ...rule, accountId: 'gone' })).status).toBe(400)
    expect((await send('/api/movement-recurring', 'POST', { ...rule, currency: 'USD' })).status).toBe(400)
    expect((await send('/api/movement-recurring', 'POST', { ...rule, categoryId: income.id })).status).toBe(400)
    expect((await send('/api/movement-recurring', 'POST', { ...rule, categoryId: undefined })).status).toBe(400)
    expect((await send('/api/movement-recurring', 'POST', rule)).status).toBe(201)

    const loaded = await get('/api/movements')
    expect(loaded.map((movement) => movement.id)).toEqual([`mr1-${monthOf(1)}`, `mr1-${monthOf(0)}`])
    expect(loaded[1]).toEqual({ id: `mr1-${monthOf(0)}`, date: `${monthOf(0)}-01`, type: 'expense', amount: 400000, description: 'Alquiler', categoryId: 'cat-hogar', accountId: bank.id, recurringId: 'mr1' })
    expect(await get('/api/movement-recurring')).toEqual([{ ...rule, last: monthOf(0) }])
    // One deleted does not come back, and a new amount is for what comes.
    await send('/api/movements', 'DELETE', { ids: [loaded[0].id] })
    expect((await send('/api/movement-recurring', 'PATCH', { id: 'mr1', changes: { amount: 450000 } })).status).toBe(200)
    expect(await get('/api/movements')).toEqual([loaded[1]])

    // The rule keeps the currency of its account, and goes with the account once it has no movements.
    expect((await send('/api/accounts', 'PATCH', { id: bank.id, changes: { currency: 'USD' } })).status).toBe(400)
    expect((await send('/api/accounts', 'DELETE', { ids: [bank.id] })).status).toBe(409)
    await send('/api/movements', 'DELETE', { ids: [loaded[1].id] })
    expect((await send('/api/accounts', 'DELETE', { ids: [bank.id] })).status).toBe(200)
    expect(await get('/api/movement-recurring')).toEqual([])
  })

  it('starts over the screens it is told, keeping what they had', async () => {
    const card = { id: 'c1', name: 'Visa', limit: 1000, color: '#60a5fa' }
    await send('/api/cards', 'POST', card)
    await send('/api/assets', 'POST', asset)
    await send('/api/transactions', 'POST', buy)
    await send('/api/categories', 'DELETE', { ids: [STARTER_CATEGORIES[0].id] })

    expect((await send('/api/reset', 'POST', { kinds: [] })).status).toBe(400)
    expect((await send('/api/reset', 'POST', { kinds: ['cards', 'other'] })).status).toBe(400)
    expect((await send('/api/reset', 'POST', { kinds: ['cards', 'cards'] })).status).toBe(400)
    expect(await get('/api/cards')).toEqual([card])

    // Only the cards: the portfolio stays.
    expect((await send('/api/reset', 'POST', { kinds: ['cards'] })).status).toBe(200)
    expect(await get('/api/cards')).toEqual([])
    expect(await get('/api/transactions')).toEqual([buy])
    const [keptIn] = fs.readdirSync(path.join(root, 'backups'))
    expect(keptIn).toMatch(/^before-reset-/)
    expect(JSON.parse(fs.readFileSync(path.join(root, 'backups', keptIn, 'cards.json'), 'utf8'))).toEqual([card])

    const response = await send('/api/reset', 'POST', { kinds: ['portfolio', 'categories', 'budget'] })
    expect(response.status).toBe(200)
    expect(Object.keys((await response.json()).full)).toEqual(['portfolio', 'categories', 'budget'])
    expect(await get('/api/assets')).toEqual(STARTER_ASSETS)
    expect(await get('/api/transactions')).toEqual([])
    expect(await get('/api/categories')).toEqual(STARTER_CATEGORIES)
    expect(await get('/api/budget')).toEqual({ income: 0, groups: [] })
  })

  it('turns the automatic backup on in a folder, next to the key, and off', async () => {
    await send('/api/settings', 'PUT', { finnhubKey: 'abc123' })
    expect(await get('/api/auto-backup')).toMatchObject({ on: false, dir: '', keep: 10 })

    const drive = path.join(root, 'drive')
    fs.mkdirSync(drive)
    const bad = await send('/api/auto-backup', 'PUT', { dir: path.join(root, 'no', 'existe'), keep: 10 })
    expect(bad.status).toBe(400)
    expect((await bad.json()).error).toMatch(/No existe la carpeta/)

    const response = await send('/api/auto-backup', 'PUT', { dir: path.join(drive, 'FinanzUp'), keep: 5 })
    expect(response.status).toBe(200)
    const state = await response.json()
    expect(state).toMatchObject({ on: true, dir: path.join(drive, 'FinanzUp'), keep: 5, error: '' })
    expect(state.lastFile).toMatch(/^finanzup-backup-.*T.*\.csv$/)
    expect(fs.readdirSync(path.join(drive, 'FinanzUp'))).toEqual([state.lastFile])

    // Saving the key again does not turn it off.
    await send('/api/settings', 'PUT', { finnhubKey: 'xyz' })
    expect(await get('/api/auto-backup')).toMatchObject({ on: true, keep: 5 })
    expect(await get('/api/settings')).toMatchObject({ finnhubKey: 'xyz', keyAsked: true })

    expect(await (await send('/api/auto-backup', 'PUT', { dir: '' })).json()).toMatchObject({ on: false })
    expect(await get('/api/settings')).toEqual({ finnhubKey: 'xyz', keyAsked: true })
  })

  it('deletes the copies named, and only copies that are there', async () => {
    await send('/api/reset', 'POST', { kinds: ['cards'] })
    await send('/api/reset', 'POST', { kinds: ['budget'] })
    const copies = await get('/api/copies')
    expect(copies).toHaveLength(2)

    // A name that is not a copy deletes nothing, not even the good ones next to it.
    for (const ids of [['../data'], [copies[0].id, 'before-reset-2000-01-01T00-00-00'], [], 'x']) {
      expect((await send('/api/copies', 'DELETE', { ids })).status).toBe(400)
    }
    expect(await get('/api/copies')).toHaveLength(2)

    const response = await send('/api/copies', 'DELETE', { ids: [copies[1].id] })
    expect(response.status).toBe(200)
    expect((await response.json()).map(({ id }) => id)).toEqual([copies[0].id])
    expect(fs.existsSync(path.join(root, 'backups', copies[1].id))).toBe(false)
    expect(fs.existsSync(path.join(root, 'data', 'cards.json'))).toBe(true)
  })

  it('lists the copies kept before each replacement and goes back to one', async () => {
    const card = { id: 'c1', name: 'Visa', limit: 500000, color: '#60a5fa' }
    const budget = { income: 1000, groups: [] }
    await send('/api/cards', 'POST', card)
    await send('/api/budget', 'PUT', budget)
    expect(await get('/api/copies')).toEqual([])

    await send('/api/reset', 'POST', { kinds: ['cards', 'budget'] })
    const [copy] = await get('/api/copies')
    expect(copy).toMatchObject({ reason: 'reset', counts: { cards: 1, expenses: 0 } })
    expect(copy.id).toMatch(/^before-reset-/)
    expect(copy.at).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/)

    // Only a copy that is there, by the name of its folder.
    expect((await send('/api/copies/restore', 'POST', { id: '../data' })).status).toBe(400)
    expect((await send('/api/copies/restore', 'POST', { id: 'before-reset-2000-01-01T00-00-00' })).status).toBe(400)
    expect(await get('/api/cards')).toEqual([])

    const response = await send('/api/copies/restore', 'POST', { id: copy.id })
    expect(response.status).toBe(200)
    const { full } = await response.json()
    expect(full.cards.cards).toEqual([card])
    expect(full.budget).toEqual({ budget: [{ income: 1000 }], groups: [] })
    expect(await get('/api/cards')).toEqual([card])
    expect(await get('/api/budget')).toEqual(budget)

    // What there was before going back is one more copy, and an import names its own.
    await send('/api/backup', 'PUT', { cards: [], expenses: [], reason: 'import' })
    const copies = await get('/api/copies')
    expect(copies.map(({ reason }) => reason).sort()).toEqual(['import', 'reset', 'return'])
    expect(copies.find(({ reason }) => reason === 'return').counts.cards).toBe(0)
    expect(copies.find(({ reason }) => reason === 'import').counts.cards).toBe(1)

    // A copy with a broken file is not gone back to, and nothing changes.
    fs.writeFileSync(path.join(root, 'backups', copy.id, 'cards.json'), '[{')
    const broken = await send('/api/copies/restore', 'POST', { id: copy.id })
    expect(broken.status).toBe(400)
    expect((await broken.json()).error).toContain('cards.json')
    expect(await get('/api/cards')).toEqual([])
  })

  it('restores a backup of the accounts and their transfers without touching the rest', async () => {
    const account = { id: 'a1', name: 'Banco', color: '#60a5fa', currency: 'ARS', balance: 1000, reserved: true }
    const other = { id: 'a2', name: 'Ahorro', color: '#34d399', currency: 'ARS', balance: 0 }
    const transfer = { id: 't1', date: '2026-01-05', fromId: 'a1', toId: 'a2', amount: 400 }
    const backup = { accounts: [account, other], transfers: [transfer] }

    expect((await send('/api/backup', 'PUT', { accounts: [{ ...account, balance: '1000' }], transfers: [] })).status).toBe(400)
    expect((await send('/api/backup', 'PUT', { ...backup, categories: [] })).status).toBe(400)
    expect((await send('/api/backup', 'PUT', { accounts: [account] })).status).toBe(400)
    // A transfer of an account the backup doesn't bring.
    expect((await send('/api/backup', 'PUT', { accounts: [account], transfers: [transfer] })).status).toBe(400)
    expect(await get('/api/accounts')).toEqual([])

    expect((await send('/api/backup', 'PUT', backup)).status).toBe(200)
    expect(await get('/api/accounts')).toEqual([account, other])
    expect(await get('/api/transfers')).toEqual([transfer])
    expect(await get('/api/categories')).toEqual(STARTER_CATEGORIES)
    const [keptIn] = fs.readdirSync(path.join(root, 'backups'))
    expect(fs.existsSync(path.join(root, 'backups', keptIn, 'accounts.json'))).toBe(true)
  })

  it('keeps credit cards and their expenses, but does not delete a card that has expenses', async () => {
    const card = { id: 'c1', name: 'Visa', limit: 1000, color: '#60a5fa' }
    const expense = { id: 'e1', cardId: 'c1', date: '2026-01-06', description: 'Super', amount: 300, installments: 3, categoryId: 'cat-supermercado' }
    expect(await get('/api/cards')).toEqual([])
    expect(await get('/api/card-expenses')).toEqual([])

    expect((await send('/api/cards', 'POST', card)).status).toBe(201)
    expect((await send('/api/cards', 'POST', card)).status).toBe(409)
    expect((await send('/api/card-expenses', 'POST', { ...expense, installments: 0 })).status).toBe(400)
    expect((await send('/api/card-expenses', 'POST', expense)).status).toBe(201)
    expect((await send('/api/cards', 'PATCH', { id: 'c1', changes: { limit: 2000, last4: '1234' } })).status).toBe(200)
    expect((await send('/api/cards', 'PATCH', { id: 'c1', changes: { closingDay: 25 } })).status).toBe(400)
    expect((await send('/api/cards', 'PATCH', { id: 'c1', changes: { closingDay: 25, dueDay: 5 } })).status).toBe(200)
    const statements = [{ month: '2026-01', closing: '2026-01-29', due: '2026-02-09' }]
    expect((await send('/api/cards', 'PATCH', { id: 'c1', changes: { statements } })).status).toBe(200)
    expect((await send('/api/cards', 'PATCH', { id: 'c1', changes: { statements: [{ month: '2026-01' }] } })).status).toBe(400)
    expect(
      (await send('/api/cards', 'PATCH', { id: 'c1', changes: { closingDay: null, dueDay: null, statements: null } }))
        .status,
    ).toBe(200)
    expect((await send('/api/card-expenses', 'PATCH', { id: 'e1', changes: { amount: 600 } })).status).toBe(200)
    expect(JSON.parse(fs.readFileSync(dataFile('cards.json'), 'utf8'))).toEqual([{ ...card, limit: 2000, last4: '1234' }])

    expect((await send('/api/cards', 'DELETE', { ids: ['c1'] })).status).toBe(409)
    expect((await send('/api/card-expenses', 'DELETE', { ids: ['e1'] })).status).toBe(200)
    expect((await send('/api/cards', 'DELETE', { ids: ['c1'] })).status).toBe(200)
    expect(await get('/api/cards')).toEqual([])
    // The portfolio's documents are untouched.
    expect(await get('/api/transactions')).toEqual([])
  })

  it('serves the built app, and nothing else', async () => {
    const home = await fetch(`${url}/`)

    expect(await (await fetch(`${url}/credit-card`)).text()).toBe('<p>app</p>')
    expect(await (await fetch(`${url}/portfolio`)).text()).toBe('<p>app</p>')
    // An address that isn't a screen gets the page, which shows the home.
    expect(await (await fetch(`${url}/expenses`)).text()).toBe('<p>app</p>')
    expect(await (await fetch(`${url}/portfolio/`)).text()).toBe('<p>app</p>')
    expect(await home.text()).toBe('<p>app</p>')
    expect(home.headers.get('content-type')).toBe('text/html; charset=utf-8')
    expect((await fetch(`${url}/missing.js`)).status).toBe(404)
    expect((await fetch(`${url}/api/unknown`)).status).toBe(404)
  })

  it('writes what each save changed in the history, and keeps a deleted item', async () => {
    await send('/api/assets', 'POST', asset)
    await send('/api/assets', 'PATCH', { id: 'ETH', changes: { name: 'Ether' } })
    await send('/api/assets', 'DELETE', { ids: ['ETH'] })
    // A rejected save says nothing.
    await send('/api/assets', 'POST', { symbol: 'X' })
    const entries = await get('/api/changelog')
    expect(entries.map((entry) => entry.text)).toEqual([
      'Se borró el activo ETH',
      'Se editó el activo ETH: nombre: Ethereum → Ether',
      'Se agregó el activo ETH',
    ])
    expect(entries[0].item).toEqual({ ...asset, name: 'Ether' })
    expect(fs.readFileSync(dataFile('changelog.txt'), 'utf8').trim().split('\n')).toHaveLength(3)
  })
})
