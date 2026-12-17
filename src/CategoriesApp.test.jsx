// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import CategoriesApp from './CategoriesApp.jsx'
import { mergeCategory, updateItem } from './services/dataStore.js'

vi.mock('./services/dataStore.js', () => ({
  deleteItems: vi.fn(),
  loadCategoryData: vi.fn(),
  mergeCategory: vi.fn(),
  reorderItems: vi.fn(),
  restoreBackup: vi.fn(),
  saveItem: vi.fn(),
  updateItem: vi.fn().mockResolvedValue(),
}))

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

  it('leaves the amounts to the statistics screen', () => {
    setup()
    expect(rowOf('Comida').textContent).not.toMatch(/36\.000|gasto/)
    expect(screen.queryByRole('button', { name: 'Mes anterior' })).toBeNull()
  })

  it('files what has no category and matches a keyword, after showing it', async () => {
    setup({ categories: withRules, cardExpenses: [...cardExpenses, ...loose], movements: [...movements, looseMovement] })
    expect(screen.getByText(/Hay 2 movimientos sin categoría/)).toBeTruthy()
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
    // There is nothing left to apply.
    expect(screen.queryByText(/sin categoría que coincide/)).toBeNull()
  })
})

describe('CategoriesApp: archiving a category', () => {
  it('moves it below the list, with its history, and brings it back', async () => {
    setup()
    // The form of the category doesn't offer it: it is a button of the row.
    fireEvent.click(screen.getByRole('button', { name: 'Editar Transporte' }))
    expect(within(screen.getByRole('dialog')).queryByRole('button', { name: 'Archivar' })).toBeNull()
    fireEvent.keyDown(document, { key: 'Escape' })
    // Nor the row, until its list is told to: then it is the only button of each row and of the bar.
    expect(screen.queryByRole('button', { name: 'Archivar Transporte' })).toBeNull()
    fireEvent.click(screen.getAllByRole('button', { name: 'Archivar' })[0])
    expect(screen.queryByRole('button', { name: 'Editar Comida' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Unir Comida con otra categoría' })).toBeNull()
    // The bar of that list keeps only "Listo"; the one of the other list is as it was.
    expect(screen.queryByRole('button', { name: 'Ordenar' })).toBeNull()
    expect(screen.getAllByRole('button', { name: 'Agregar' })).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Archivar Transporte' }))
    await waitFor(() => expect(screen.getByRole('button', { name: /1 archivada/ })).toBeTruthy())
    expect(updateItem).toHaveBeenCalledWith('/api/categories', 'k3', { archived: true })
    // It is in sight right after, but can't be edited.
    const row = rowOf('Transporte')
    expect(row.className).toMatch(/archived/)
    expect(screen.queryByRole('button', { name: 'Editar Transporte' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Desarchivar Transporte' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: /archivada/ })).toBeNull())
    expect(updateItem).toHaveBeenLastCalledWith('/api/categories', 'k3', { archived: null })
    fireEvent.click(screen.getByRole('button', { name: 'Listo' }))
    expect(screen.getByRole('button', { name: 'Editar Transporte' })).toBeTruthy()
  })

  it('starts with the archived ones folded, and lists a subcategory archived on its own with its category', () => {
    setup({ categories: categories.map((category) => (category.id === 'k2' ? { ...category, archived: true } : category)) })
    expect(screen.queryByText('Comida › Panadería')).toBeNull()
    // Its category has no subcategory to unfold any more.
    expect(rowOf('Comida').textContent).not.toMatch(/subcategoría/)
    fireEvent.click(screen.getByRole('button', { name: /1 archivada/ }))
    expect(rowOf('Comida › Panadería')).toBeTruthy()
  })
})

describe('CategoriesApp: merging two categories', () => {
  it('keeps the one it was asked from, with the expenses of the chosen one', async () => {
    mergeCategory.mockResolvedValue({ categories: categories.filter((category) => category.id !== 'k1') })
    setup()
    fireEvent.click(screen.getAllByRole('button', { name: 'Unir' })[0])
    fireEvent.click(screen.getByRole('button', { name: 'Unir Transporte con otra categoría' }))
    const dialog = screen.getByRole('dialog')
    // Only the ones of its kind, without itself.
    expect([...dialog.querySelectorAll('option')].map((option) => option.textContent)).toEqual([
      'Elegí una categoría',
      'Comida',
      'Comida › Panadería',
    ])
    fireEvent.click(screen.getByRole('button', { name: 'Unir' }))
    expect(dialog.textContent).toMatch(/Elegí con qué categoría/)
    // The chosen one shows its icon, like the one it was asked from.
    expect(dialog.querySelectorAll('.category-icon')).toHaveLength(1)
    fireEvent.change(screen.getByLabelText('Unir con'), { target: { value: 'k1' } })
    expect(dialog.querySelectorAll('.category-icon')).toHaveLength(2)
    expect(dialog.textContent).toMatch(/Comida se borra, sus gastos y subcategorías pasan a la categoría Transporte\./)
    fireEvent.click(screen.getByRole('button', { name: 'Unir' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(mergeCategory).toHaveBeenCalledWith('k1', 'k3')
    expect(screen.queryByText('Comida', { selector: '.categories__name' })).toBeNull()
  })

  it('turns it around with "Invertir"', async () => {
    const merged = categories.filter((category) => category.id !== 'k3')
    mergeCategory.mockResolvedValue({ categories: merged })
    setup()
    fireEvent.click(screen.getAllByRole('button', { name: 'Unir' })[0])
    fireEvent.click(screen.getByRole('button', { name: 'Unir Transporte con otra categoría' }))
    const dialog = screen.getByRole('dialog')
    // A subcategory can be the one that goes, too.
    fireEvent.change(screen.getByLabelText('Unir con'), { target: { value: 'k2' } })
    expect(dialog.textContent).toMatch(/Panadería se borra, sus gastos pasan a la categoría Transporte\./)
    fireEvent.change(screen.getByLabelText('Unir con'), { target: { value: 'k1' } })
    fireEvent.click(screen.getByRole('button', { name: /Invertir/ }))
    expect(dialog.textContent).toMatch(/Transporte se borra, sus gastos pasan a la categoría Comida\./)
    fireEvent.click(screen.getByRole('button', { name: 'Unir' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(mergeCategory).toHaveBeenCalledWith('k3', 'k1')
    expect(screen.queryByText('Transporte', { selector: '.categories__name' })).toBeNull()
  })
})
