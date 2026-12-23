import { describe, expect, it } from 'vitest'
import { describeChanges, entriesByDay, entryTime, kindList, readEntries } from './changelog.js'

const context = {
  categories: [
    { id: 'food', name: 'Supermercado', kind: 'expense' },
    { id: 'home', name: 'Casa', kind: 'expense' },
  ],
  cards: [{ id: 'visa', name: 'Visa' }],
  accounts: [
    { id: 'bank', name: 'Banco', currency: 'ARS' },
    { id: 'usd', name: 'Dólares', currency: 'USD' },
  ],
}
const groceries = { id: 'm1', date: '2026-08-12', type: 'expense', amount: 8500, description: 'Verdulería', categoryId: 'food', accountId: 'bank' }

describe('describeChanges', () => {
  it('says what was added, with what names it, and keeps the item', () => {
    const [entry] = describeChanges('movements', [], [groceries], context)
    expect(entry.action).toBe('add')
    expect(entry.area).toBe('movements')
    expect(entry.text).toMatch(/^Se agregó el gasto «Verdulería» \(\$\s?8\.500 · 12\/08\/2026 · Supermercado · Banco\)$/)
    expect(entry.item).toEqual(groceries)
  })

  it('keeps how a deleted item was, to bring it back by hand', () => {
    const [entry] = describeChanges('movements', [groceries], [], context)
    expect(entry.action).toBe('delete')
    expect(entry.text).toMatch(/^Se borró el gasto «Verdulería»/)
    expect(entry.item).toEqual(groceries)
  })

  it('says each field an edit changed, and how it was before', () => {
    const edited = { ...groceries, amount: 10000, categoryId: 'home' }
    const [entry] = describeChanges('movements', [groceries], [edited], context)
    expect(entry.action).toBe('edit')
    expect(entry.text).toMatch(/^Se editó el gasto «Verdulería»: monto: \$\s?8\.500 → \$\s?10\.000; categoría: Supermercado → Casa$/)
    expect(entry.before).toEqual(groceries)
    expect(entry.item).toEqual(edited)
  })

  it('names the card of an expense, its installments, and a refund as one', () => {
    const tv = { id: 'e1', cardId: 'visa', date: '2026-11-03', description: 'Tele', amount: 600000, installments: 6, categoryId: 'home' }
    expect(describeChanges('card-expenses', [], [tv], context)[0].text).toMatch(/^Se agregó el gasto «Tele» de la tarjeta Visa \(.*6 cuotas · 03\/11\/2026 · Casa\)$/)
    const refund = { ...tv, id: 'e2', amount: -5000, installments: 1 }
    expect(describeChanges('card-expenses', [], [refund], context)[0].text).toMatch(/^Se agregó la devolución «Tele»/)
    expect(describeChanges('card-expenses', [], [tv], context, { auto: true })[0].text).toMatch(/^Se cargó solo el gasto/)
  })

  it('tells the payments of a card one statement at a time', () => {
    const card = { id: 'visa', name: 'Visa', limit: 1000, color: '#fff' }
    const paid = { ...card, payments: [{ month: '2026-11', date: '2026-12-05' }] }
    expect(describeChanges('cards', [card], [paid], context)[0].text).toBe('Se editó la tarjeta «Visa»: se registró el pago del resumen de nov 26')
    expect(describeChanges('cards', [paid], [card], context)[0].text).toBe('Se editó la tarjeta «Visa»: se quitó el pago del resumen de nov 26')
  })

  it('names a deleted category by how it was, and a subcategory by its parent', () => {
    const power = { id: 'power', name: 'Luz', kind: 'expense', parentId: 'home' }
    expect(describeChanges('categories', [...context.categories, power], context.categories, context)[0].text).toBe(
      'Se borró la subcategoría «Luz» de Casa (de gastos)',
    )
  })

  it('names the two accounts of a transfer, in each currency', () => {
    const transfer = { id: 't1', date: '2026-12-01', fromId: 'bank', toId: 'usd', amount: 150000, received: 100 }
    expect(describeChanges('transfers', [], [transfer], context)[0].text).toMatch(/^Se agregó la transferencia de Banco a Dólares \(.*→ US\$100\.00 · 01\/12\/2026\)$/)
  })

  it('says a list was sorted, and nothing for a save that changed nothing', () => {
    const [a, b] = context.categories
    expect(describeChanges('categories', [a, b], [b, a], context)).toEqual([
      { action: 'order', area: 'categories', text: 'Se reordenaron las categorías' },
    ])
    expect(describeChanges('categories', [a, b], [a, b], context)).toEqual([])
    expect(describeChanges('unknown', [], [a], context)).toEqual([])
  })
})

describe('the file of the history', () => {
  it('keeps the last 30 days, the newest first, and skips what it cannot read', () => {
    const now = new Date(2026, 11, 21, 12, 0)
    const line = (at, text) => JSON.stringify({ at, action: 'other', area: 'app', text })
    const text = [line('2026-11-01T10:00:00', 'viejo'), 'roto', line('2026-12-20T09:00:00', 'ayer'), line('2026-12-21T11:00:00', 'hoy'), ''].join('\n')
    const { entries, kept } = readEntries(text, now)
    expect(entries.map((entry) => entry.text)).toEqual(['hoy', 'ayer'])
    expect(kept).toHaveLength(2)
    expect(entriesByDay(entries).map((day) => day.day)).toEqual(['2026-12-21', '2026-12-20'])
  })

  it('writes the local time so it sorts as text, and lists the kinds in words', () => {
    expect(entryTime(new Date(2026, 0, 5, 7, 8, 9))).toBe('2026-01-05T07:08:09')
    expect(kindList(['cards', 'categories', 'movements'])).toBe('las tarjetas, las categorías y el gestor de gastos')
  })
})
