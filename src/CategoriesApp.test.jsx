// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import CategoriesApp from './CategoriesApp.jsx'
import { mergeCategory, updateItem } from './services/dataStore.js'

vi.mock('./services/dataStore.js', () => ({
  deleteItems: vi.fn(),
  mergeCategory: vi.fn(),
  reorderItems: vi.fn(),
  restoreBackup: vi.fn(),
  saveItem: vi.fn(),
  updateItem: vi.fn().mockResolvedValue(),
}))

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
const setup = (initial = {}) => render(<CategoriesApp initial={{ categories, cards, cardExpenses, movements, ...initial }} />)
const rowOf = (name) => screen.getByText(name, { selector: '.categories__name' }).closest('li')
const spentOf = (name) => rowOf(name).querySelector('.categories__spent')

describe('CategoriesApp: the month of each category', () => {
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

describe('CategoriesApp: the keywords of the categories', () => {
  const withRules = categories.map((category) =>
    category.id === 'k3' ? { ...category, keywords: ['Nafta', 'Colectivo'] } : category,
  )
  const loose = [
    { id: 'e3', cardId: 'c1', date: '2026-12-04', description: 'NAFTA ruta 9', amount: 40000, installments: 1 },
    { id: 'e4', cardId: 'c1', date: '2026-12-06', description: 'Kiosco', amount: 900, installments: 1 },
  ]
  const looseMovement = { id: 'm6', date: '2026-12-07', type: 'expense', amount: 1500, description: 'Colectivo 60' }

  it('says how many rules a category has, and nothing about applying them when all is filed', () => {
    setup({ categories: withRules })
    expect(rowOf('Transporte').textContent).toMatch(/2 reglas/)
    expect(rowOf('Comida').textContent).not.toMatch(/regla/)
    expect(screen.queryByRole('button', { name: 'Revisar y aplicar' })).toBeNull()
  })

  it('files what has no category and matches a keyword, after showing it', async () => {
    setup({ categories: withRules, cardExpenses: [...cardExpenses, ...loose], movements: [...movements, looseMovement] })
    expect(screen.getByText(/Hay 2 movimientos sin categoría/)).toBeTruthy()
    expect(spentOf('Transporte').textContent).toMatch(/20\.000/)
    fireEvent.click(screen.getByRole('button', { name: 'Revisar y aplicar' }))
    const dialog = screen.getByRole('dialog')
    expect(dialog.textContent).toMatch(/NAFTA ruta 9.*por «Nafta».*Transporte/)
    expect(dialog.textContent).toMatch(/Colectivo 60.*por «Colectivo»/)
    expect(dialog.textContent).not.toMatch(/Kiosco/)

    fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }))
    expect(updateItem).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: '¿Categorizar 2?' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(updateItem).toHaveBeenCalledWith('/api/card-expenses', 'e3', { categoryId: 'k3' })
    expect(updateItem).toHaveBeenCalledWith('/api/movements', 'm6', { categoryId: 'k3' })
    // They count in the category now, and there is nothing left to apply.
    expect(spentOf('Transporte').textContent).toMatch(/61\.500/)
    expect(screen.queryByText(/sin categoría que coincide/)).toBeNull()
  })
})

describe('CategoriesApp: archiving a category', () => {
  it('moves it below the list, with its history, and brings it back', async () => {
    setup()
    fireEvent.click(screen.getByRole('button', { name: 'Editar Transporte' }))
    fireEvent.click(screen.getByRole('button', { name: 'Archivar' }))
    await waitFor(() => expect(screen.getByRole('button', { name: /1 archivada/ })).toBeTruthy())
    expect(updateItem).toHaveBeenCalledWith('/api/categories', 'k3', { archived: true })
    // It is in sight right after, with what it took and how many expenses it has, but can't be edited.
    const row = rowOf('Transporte')
    expect(row.className).toMatch(/archived/)
    expect(row.textContent).toMatch(/20\.000.*2 gastos/)
    expect(screen.queryByRole('button', { name: 'Editar Transporte' })).toBeNull()
    // The list still adds it up.
    expect(screen.getByRole('heading', { name: /Gastos/ }).textContent).toMatch(/56\.000/)

    fireEvent.click(screen.getByRole('button', { name: 'Desarchivar Transporte' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: /archivada/ })).toBeNull())
    expect(updateItem).toHaveBeenLastCalledWith('/api/categories', 'k3', { archived: null })
    expect(screen.getByRole('button', { name: 'Editar Transporte' })).toBeTruthy()
  })

  it('starts with the archived ones folded, and lists a subcategory archived on its own with its category', () => {
    setup({ categories: categories.map((category) => (category.id === 'k2' ? { ...category, archived: true } : category)) })
    expect(screen.queryByText('Comida › Panadería')).toBeNull()
    // Its category has no subcategory to unfold any more, but still counts what it took.
    expect(rowOf('Comida').textContent).not.toMatch(/subcategoría/)
    expect(spentOf('Comida').textContent).toMatch(/36\.000/)
    fireEvent.click(screen.getByRole('button', { name: /1 archivada/ }))
    expect(rowOf('Comida › Panadería').textContent).toMatch(/6\.000/)
  })
})

describe('CategoriesApp: merging two categories', () => {
  it('asks which one it goes into and leaves one, with the expenses of both', async () => {
    const merged = categories.filter((category) => category.id !== 'k3')
    mergeCategory.mockResolvedValue({ categories: merged })
    setup()
    fireEvent.click(screen.getByRole('button', { name: 'Editar Transporte' }))
    fireEvent.click(screen.getByRole('button', { name: 'Unir con otra categoría…' }))
    const dialog = screen.getByRole('dialog')
    expect(dialog.textContent).toMatch(/Unir categoría/)
    // Only the ones of its kind, without itself.
    expect([...dialog.querySelectorAll('option')].map((option) => option.textContent)).toEqual([
      'Elegí una categoría',
      'Comida',
      'Comida › Panadería',
    ])
    fireEvent.click(screen.getByRole('button', { name: 'Unir' }))
    expect(dialog.textContent).toMatch(/Elegí con qué categoría/)
    expect(mergeCategory).not.toHaveBeenCalled()

    fireEvent.change(screen.getByLabelText('Unir con'), { target: { value: 'k1' } })
    expect(dialog.textContent).toMatch(/Sus 2 gastos pasan a Comida\. Transporte se borra/)
    fireEvent.click(screen.getByRole('button', { name: 'Unir' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(mergeCategory).toHaveBeenCalledWith('k3', 'k1')
    expect(screen.queryByText('Transporte', { selector: '.categories__name' })).toBeNull()
    // Comida had 30.000 and 6.000 in its subcategory; the 20.000 of Transporte are its own now.
    expect(spentOf('Comida').textContent).toMatch(/56\.000/)
    expect(rowOf('Comida').textContent).toMatch(/5 gastos/)
  })
})
