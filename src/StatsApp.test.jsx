// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import StatsApp from './StatsApp.jsx'

// The screen shows the month of today: the tests stand on a fixed day.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-10T12:00:00'))
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  localStorage.clear()
})

const categories = [
  { id: 'k1', name: 'Comida', color: '#4ade80', icon: 'utensils', kind: 'expense' },
  { id: 'k2', name: 'Panadería', color: '#4ade80', icon: 'utensils', kind: 'expense', parentId: 'k1' },
  { id: 'k3', name: 'Transporte', color: '#38bdf8', icon: 'car', kind: 'expense' },
  { id: 'k4', name: 'Sueldo', color: '#34d399', icon: 'briefcase', kind: 'income' },
]
// A card without a closing day: each expense is paid in the month it was bought.
const cards = [{ id: 'c1', name: 'Visa', limit: 1000000, color: '#60a5fa' }]
const cardExpenses = [
  { id: 'e1', cardId: 'c1', date: '2026-12-02', description: 'Asado', amount: 30000, installments: 1, categoryId: 'k1' },
  { id: 'e2', cardId: 'c1', date: '2026-11-15', description: 'Nafta', amount: 50000, installments: 1, categoryId: 'k3' },
]
const movements = [
  { id: 'm1', date: '2026-12-05', type: 'expense', amount: 6000, description: 'Pan', categoryId: 'k2' },
  { id: 'm2', date: '2026-11-05', type: 'expense', amount: 24000, description: 'Pan', categoryId: 'k2' },
  { id: 'm3', date: '2026-12-03', type: 'expense', amount: 20000, description: 'Colectivo', categoryId: 'k3' },
  { id: 'm4', date: '2026-12-01', type: 'income', amount: 900000, description: 'Sueldo', categoryId: 'k4' },
  { id: 'm5', date: '2026-11-01', type: 'income', amount: 750000, description: 'Sueldo', categoryId: 'k4' },
]
const setup = (initial = {}) => render(<StatsApp initial={{ categories, cards, cardExpenses, movements, ...initial }} />)
const rowOf = (name) => screen.getByText(name, { selector: '.categories__name' }).closest('li')
const spentOf = (name) => rowOf(name).querySelector('.categories__spent')

describe('StatsApp: the month of each category', () => {
  it('shows what each one took this month and how it moved against the one before', () => {
    setup()
    expect(screen.getByText('Montos de dic 26')).toBeTruthy()
    // Comida: 30.000 on the card and 6.000 in its subcategory, against 24.000.
    expect(spentOf('Comida').textContent).toMatch(/36\.000\+50%/)
    expect(spentOf('Comida').title).toMatch(/En nov 26: \$\s24\.000/)
    expect(spentOf('Transporte').textContent).toMatch(/20\.000−60%/)
    expect(spentOf('Sueldo').textContent).toMatch(/900\.000\+20%/)
  })

  it('colors a rise as bad news for an expense and good news for an income', () => {
    setup()
    expect(spentOf('Comida').querySelector('.down').textContent).toBe('+50%')
    expect(spentOf('Transporte').querySelector('.up').textContent).toBe('−60%')
    expect(spentOf('Sueldo').querySelector('.up').textContent).toBe('+20%')
  })

  it('adds up each list, and counts a subcategory on its own once unfolded', () => {
    setup()
    const expensesTitle = screen.getByRole('heading', { name: /^Gastos/ })
    // 56.000 against 74.000 the month before.
    expect(expensesTitle.textContent).toMatch(/56\.000−24%/)
    fireEvent.click(screen.getByRole('button', { name: /1 subcategoría/ }))
    expect(spentOf('Panadería').textContent).toMatch(/6\.000−75%/)
  })

  it('moves to another month, where what had nothing before is new', () => {
    setup()
    fireEvent.click(screen.getByRole('button', { name: 'Mes anterior' }))
    expect(screen.getByText('Montos de nov 26')).toBeTruthy()
    expect(spentOf('Transporte').textContent).toMatch(/50\.000nuevo/)
    fireEvent.click(screen.getByRole('button', { name: 'Mes anterior' }))
    // October: nothing then; Transporte shows nothing at all.
    expect(spentOf('Transporte')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Mes siguiente' }))
    fireEvent.click(screen.getByRole('button', { name: 'Mes siguiente' }))
    fireEvent.click(screen.getByRole('button', { name: 'Mes siguiente' }))
    // January: nothing yet, against December.
    expect(spentOf('Comida').textContent).toMatch(/\$\s0−100%/)
  })
})

describe('StatsApp: only reads', () => {
  it('counts what each category has and offers nothing to change them', () => {
    setup()
    expect(rowOf('Comida').textContent).toMatch(/3 gastos/)
    expect(rowOf('Sueldo').textContent).toMatch(/2 ingresos/)
    expect(screen.queryByRole('button', { name: /Editar|Quitar|Agregar|Ordenar|Backup/ })).toBeNull()
  })

  it('lists the archived ones folded, with what they took', () => {
    setup({ categories: categories.map((category) => (category.id === 'k3' ? { ...category, archived: true } : category)) })
    expect(screen.queryByText('Transporte', { selector: '.categories__name' })).toBeNull()
    // The list still adds it up.
    expect(screen.getByRole('heading', { name: /^Gastos/ }).textContent).toMatch(/56\.000/)
    fireEvent.click(screen.getByRole('button', { name: /1 archivada/ }))
    expect(rowOf('Transporte').textContent).toMatch(/20\.000.*2 gastos/)
  })
})
