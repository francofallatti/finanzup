// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import BudgetApp from './BudgetApp.jsx'
import { fetchDollarHistory, fetchDollarRates } from './services/dolarApi.js'
import { restoreBackup, saveBudget } from './services/dataStore.js'
import { budgetToBackup, toBackupCsv } from './utils/backup.js'

vi.mock('./services/dataStore.js', () => ({
  restoreBackup: vi.fn().mockResolvedValue(),
  saveBudget: vi.fn().mockResolvedValue(),
}))
vi.mock('./services/dolarApi.js', () => ({ fetchDollarHistory: vi.fn(), fetchDollarRates: vi.fn() }))

// Recharts measures its container, and jsdom has nothing to measure with.
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-10T12:00:00'))
  fetchDollarRates.mockResolvedValue({ ccl: 1500, card: 1900, official: 1450, mep: 1480, blue: 1520 })
  fetchDollarHistory.mockResolvedValue(new Map())
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  vi.useRealTimers()
  localStorage.clear()
})

const categories = [{ id: 'k1', name: 'Salidas', color: '#4ade80', icon: 'utensils', kind: 'expense' }]
const cards = [{ id: 'c1', name: 'Visa', limit: 1000000, color: '#60a5fa' }]
const expense = { id: 'e1', cardId: 'c1', date: '2026-12-02', description: 'Cena', amount: 30000, installments: 1, categoryId: 'k1' }
const budget = {
  income: 1000000,
  groups: [{ id: 'g1', name: 'Ocio', color: '#f87171', percent: 10, categoryIds: ['k1'] }],
}
const setup = (initial = {}) =>
  render(<BudgetApp initial={{ budget, categories, cards, expenses: [expense], movements: [], ...initial }} />)

describe('BudgetApp: its backup', () => {
  const choose = (container, csv) =>
    fireEvent.change(container.querySelector('input[type="file"]'), {
      target: { files: [{ name: 'budget-backup.csv', text: async () => csv }] },
    })

  it('restores the income and the parts, and shows them', async () => {
    const other = { income: 800000, groups: [{ id: 'g2', name: 'Fijos', color: '#60a5fa', amount: 250000, categoryIds: [] }] }
    const { container } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Backup' }))
    expect(screen.getByRole('dialog', { name: 'Backup del presupuesto' })).toBeTruthy()
    choose(container, toBackupCsv(budgetToBackup(other)))

    fireEvent.click(await screen.findByRole('button', { name: 'Restaurar este backup' }))
    expect(restoreBackup).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar: reemplazar todo' }))
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Fijos' })).toBeTruthy())
    expect(restoreBackup).toHaveBeenCalledWith(budgetToBackup(other))
    expect(screen.queryByRole('heading', { name: 'Ocio' })).toBeNull()

    // The field of the income follows: leaving it does not save the old one over the restored.
    const income = screen.getByLabelText('Ingreso del mes (ARS)')
    expect(income.value).toBe('800000')
    fireEvent.blur(income)
    expect(saveBudget).not.toHaveBeenCalled()
  })
})

describe('BudgetApp: the movements of the expense manager', () => {
  const salary = { id: 'm1', date: '2026-11-20', type: 'income', amount: 2000000, description: 'Sueldo', categoryId: 'k9' }
  const extra = { ...salary, id: 'm2', date: '2026-12-01', amount: 50000 }
  const outing = { id: 'm3', date: '2026-12-05', type: 'expense', amount: 20000, description: 'Cine', categoryId: 'k1' }
  const part = () => within(screen.getByRole('heading', { name: 'Ocio' }).closest('article'))
  // Intl puts a non-breaking space after the sign.
  const text = (element) => element.textContent.replace(/\s/g, ' ')

  it('fills the parts with them too, and splits the income of the last whole month while this one is not all in', () => {
    setup({ movements: [salary, extra, outing] })
    expect(screen.queryByLabelText('Ingreso del mes (ARS)')).toBeNull()
    expect(text(screen.getByText('Ingreso de nov 26').parentElement)).toContain('$ 2.000.000En dic 26 entraron $ 50.000')
    // The 30.000 of the card and the 20.000 of the manager, of a 10% of the income.
    expect(text(part().getByText(/de \$/).parentElement)).toBe('$ 50.000 de $ 200.000')
  })

  it('counts what came in on a month that is over', () => {
    setup({ movements: [salary, extra, outing] })
    fireEvent.click(screen.getByRole('button', { name: 'Mes anterior' }))
    expect(text(screen.getByText('Ingreso de nov 26').parentElement)).toContain('Lo que entró en el gestor de gastos.')
    fireEvent.click(screen.getByRole('button', { name: 'Mes anterior' }))
    expect(screen.getByText('Sin ingresos en oct 26')).toBeTruthy()
  })

  it('keeps the income typed by hand out of what it saves', async () => {
    setup({ movements: [salary] })
    fireEvent.click(screen.getByRole('button', { name: 'Editar Ocio' }))
    expect(screen.getByText(/con el ingreso de/).textContent.replace(/\s/g, ' ')).toContain('Son $ 200.000 por mes, con el ingreso de $ 2.000.000')
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(saveBudget).toHaveBeenCalledWith(budget))
  })

  it('asks for the official dollar when the manager has movements in dollars', async () => {
    fetchDollarHistory.mockResolvedValue(new Map([['2026-12-04', 1000]]))
    setup({ expenses: [], movements: [salary, { ...outing, amount: 10, currency: 'USD' }] })
    await waitFor(() => expect(text(part().getByText(/de \$/).parentElement)).toBe('$ 10.000 de $ 200.000'))
  })
})

describe('BudgetApp: the expenses of a category', () => {
  const clean = (element) => element.textContent.replace(/\s/g, ' ')
  const row = (name) => screen.getByRole('button', { name })

  it('lists what its row adds up, with dollars in pesos and without its subcategories', async () => {
    fetchDollarHistory.mockResolvedValue(new Map([['2026-12-04', 1000]]))
    const bars = { id: 'k2', name: 'Bares', color: '#4ade80', icon: 'utensils', kind: 'expense', parentId: 'k1' }
    const move = { id: 'm1', date: '2026-12-05', type: 'expense', amount: 10, currency: 'USD', description: 'Cine', categoryId: 'k1' }
    const beer = { id: 'm2', date: '2026-12-06', type: 'expense', amount: 7000, description: 'Cerveza', categoryId: 'k2' }
    const old = { id: 'm3', date: '2026-11-06', type: 'expense', amount: 20000, description: 'Teatro', categoryId: 'k1' }
    setup({ categories: [...categories, bars], movements: [move, beer, old] })
    // The 30.000 of the card and the US$10 of the manager.
    await waitFor(() => expect(clean(row(/^Salidas\s*\$/))).toBe('Salidas$ 40.000'))

    fireEvent.click(row(/^Salidas\s*\$/))
    const panel = within(screen.getByRole('dialog', { name: 'Salidas' }))
    expect(clean(screen.getByRole('dialog'))).toContain('$ 40.000en dic 26+100')
    expect(panel.getAllByRole('listitem').map((item) => clean(item))).toEqual([
      'GastoCine05/12/2026 · en dólares$ 10.000',
      'TarjetaCena02/12/2026 · Visa$ 30.000',
    ])
    expect(panel.queryByText('Teatro')).toBeNull()

    fireEvent.click(panel.getByRole('button', { name: 'Cerrar' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(row(/Bares/))
    expect(within(screen.getByRole('dialog', { name: 'Salidas › Bares' })).getByText('Cerveza')).toBeTruthy()
  })

  it('opens one that no part has too', () => {
    setup({ budget: { income: 0, groups: [] } })
    fireEvent.click(row(/^Salidas\s*\$/))
    expect(within(screen.getByRole('dialog', { name: 'Salidas' })).getByText('Cena')).toBeTruthy()
  })
})

describe('BudgetApp: the dollar in the menu', () => {
  const connections = () => within(screen.getByText('Conexiones').parentElement)

  it('is paused while no expense is in dollars', () => {
    setup()
    expect(connections().getByText('Dólar de hoy')).toBeTruthy()
    expect(connections().getByText('Dólar histórico')).toBeTruthy()
    expect(connections().getAllByText(/En pausa/)).toHaveLength(2)
    expect(fetchDollarRates).not.toHaveBeenCalled()
  })

  it('says when a rate does not load', async () => {
    fetchDollarRates.mockRejectedValue(new Error('down'))
    setup({ expenses: [{ ...expense, currency: 'USD', amount: 20 }] })
    expect(await connections().findByText(/Cargado/)).toBeTruthy()
    expect(await connections().findByText(/Sin conexión|Error|No responde/)).toBeTruthy()
    expect(connections().queryByText(/En pausa/)).toBeNull()
  })
})
