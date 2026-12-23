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
  render(<BudgetApp initial={{ budget, categories, cards, expenses: [expense], ...initial }} />)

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
