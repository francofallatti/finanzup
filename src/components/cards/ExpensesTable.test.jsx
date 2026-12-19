// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import ExpensesTable from './ExpensesTable.jsx'

afterEach(cleanup)

const TODAY = '2026-11-12'
const cards = [{ id: 'c1', name: 'Visa', limit: 1000000, color: '#60a5fa' }]
const categories = [
  { id: 'k1', name: 'Servicios', color: '#facc15', icon: 'zap', kind: 'expense' },
  { id: 'k2', name: 'Luz', color: '#facc15', icon: 'zap', kind: 'expense', parentId: 'k1' },
]
const expenses = [
  { id: 'e1', cardId: 'c1', date: '2026-10-01', description: 'Heladera', amount: 600000, installments: 6 },
  { id: 'e2', cardId: 'c1', date: '2026-11-05', description: 'Nube', amount: 4.5, installments: 1, currency: 'USD', recurringId: 'r1' },
  { id: 'e3', cardId: 'c1', date: '2026-11-05', description: 'Luz de octubre', amount: 30000, installments: 1, categoryId: 'k2', recurringId: 'old' },
]

const setup = (props = {}) => {
  const handlers = { onFilterChange: vi.fn(), onOpenBackup: vi.fn(), onAdd: vi.fn(), onEdit: vi.fn(), onDelete: vi.fn().mockResolvedValue(), onDeleteRepeating: vi.fn() }
  render(
    <ExpensesTable
      expenses={expenses}
      cards={cards}
      categories={categories}
      today={TODAY}
      dollars={{ card: 1500, official: 1000 }}
      cardFilter="all"
      repeatingIds={new Set(['r1'])}
      {...handlers}
      {...props}
    />,
  )
  return handlers
}
const rowOf = (description) => screen.getByText(description).closest('tr')

describe('ExpensesTable', () => {
  it('lists the newest first, and the one loaded last first within a day', () => {
    setup()
    const descriptions = screen.getAllByRole('row').slice(1, -1).map((row) => row.cells[1].textContent)
    expect(descriptions).toEqual(['Luz de octubre', 'Nube', 'Heladera'])
  })

  it('shows each expense in its currency, its installments and its category', () => {
    setup()
    expect(within(rowOf('Nube')).getByText('US$4.50', { selector: 'strong' })).toBeTruthy()
    expect(within(rowOf('Nube')).getByText('US$4.50', { selector: 'strong' }).closest('td').title).toMatch(/al dólar tarjeta de hoy/)
    expect(within(rowOf('Heladera')).getByText('2/6')).toBeTruthy()
    expect(within(rowOf('Luz de octubre')).getByText('Servicios › Luz')).toBeTruthy()
  })

  it('marks only the charges of a rule that still repeats', () => {
    setup()
    expect(within(rowOf('Nube')).getByLabelText('Se repite todos los meses')).toBeTruthy()
    expect(within(rowOf('Luz de octubre')).queryByLabelText('Se repite todos los meses')).toBeNull()
    expect(within(rowOf('Heladera')).queryByLabelText('Se repite todos los meses')).toBeNull()
  })

  it('deletes a plain expense in two clicks', async () => {
    const { onDelete } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Borrar Heladera' }))
    expect(onDelete).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: '¿Borrar?' }))
    await waitFor(() => expect(onDelete).toHaveBeenCalledWith('e1'))
  })

  it('asks first what to do with one that repeats', () => {
    const { onDelete, onDeleteRepeating } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Borrar Nube' }))
    expect(onDeleteRepeating).toHaveBeenCalledWith(expenses[1])
    expect(onDelete).not.toHaveBeenCalled()
  })

  it('says why an expense could not be deleted', async () => {
    setup({ onDelete: vi.fn().mockRejectedValue(new Error('No se pudo borrar')) })
    fireEvent.click(screen.getByRole('button', { name: 'Borrar Heladera' }))
    fireEvent.click(screen.getByRole('button', { name: '¿Borrar?' }))
    expect(await screen.findByText('No se pudo borrar')).toBeTruthy()
  })

  it('opens an expense to edit and narrows to a card from the tabs', () => {
    const { onEdit, onFilterChange } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Editar Heladera' }))
    expect(onEdit).toHaveBeenCalledWith(expenses[0])
    fireEvent.click(screen.getByRole('tab', { name: /Visa/ }))
    expect(onFilterChange).toHaveBeenCalledWith('c1')
  })

  it('does not let add an expense without a card', () => {
    setup({ cards: [], expenses: [] })
    expect(screen.getByRole('button', { name: /Agregar gasto/ }).disabled).toBe(true)
  })
})

describe('a refund', () => {
  it('says so where the installments go, and shows in negative', () => {
    const refund = { id: 'e9', cardId: 'c1', date: '2026-11-08', description: 'Zapatillas devueltas', amount: -20000, installments: 1 }
    setup({ expenses: [...expenses, refund] })
    const row = rowOf('Zapatillas devueltas')
    expect(within(row).getByText('Devolución')).toBeTruthy()
    expect(within(row).getAllByText(/^-\$\s20\.000$/).length).toBeGreaterThan(0)
  })
})

describe('ExpensesTable, the open statement', () => {
  const descriptions = () => screen.getAllByRole('row').slice(1, -1).map((row) => row.cells[1].textContent)

  it('starts on the open statement, with the installment each expense has on it and its total', () => {
    setup()
    expect(screen.queryByRole('button', { name: 'Todos los gastos' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Resumen anterior' })).toBeNull()
    expect(descriptions()).toEqual(['Luz de octubre', 'Nube', 'Heladera'])
    expect(rowOf('Heladera').textContent).toMatch(/2\/6/)
    expect(rowOf('Heladera').textContent).toMatch(/100\.000/)
    expect(rowOf('Nube').textContent).toMatch(/US\$4\.50/)
    const foot = screen.getByText(/Total del resumen/).closest('tr')
    expect(foot.textContent).toMatch(/Total del resumen de nov 26 · 3 gastos/)
    expect(foot.textContent).toMatch(/130\.000/)
    expect(foot.textContent).toMatch(/US\$4\.50/)
  })

  it('says when a statement has nothing on it', () => {
    setup({ expenses: [] })
    expect(screen.getByText('No hay gastos en este resumen.')).toBeTruthy()
  })

  it('shows another statement when asked, and goes back to the open one', () => {
    const onBackToOpen = vi.fn()
    setup({ month: '2026-10', onBackToOpen })
    expect(screen.getByText(/Estás viendo el resumen de oct 26/)).toBeTruthy()
    expect(descriptions()).toEqual(['Heladera'])
    expect(rowOf('Heladera').textContent).toMatch(/1\/6/)
    fireEvent.click(screen.getByRole('button', { name: 'Ir al último resumen' }))
    expect(onBackToOpen).toHaveBeenCalled()
  })

  it('shows the open statement of each card with all of them, not one that already closed', () => {
    // On the 12th, a card that closes the 5th is already on December's; one without days, on November's.
    const both = [{ ...cards[0], closingDay: 5, dueDay: 20 }, { id: 'c2', name: 'Master', limit: 500000, color: '#f87171' }]
    const list = [
      { id: 'x1', cardId: 'c1', date: '2026-11-03', description: 'Cerrado', amount: 1000, installments: 1, categoryId: 'k1' },
      { id: 'x2', cardId: 'c1', date: '2026-11-10', description: 'Abierto Visa', amount: 2000, installments: 1, categoryId: 'k1' },
      { id: 'x3', cardId: 'c2', date: '2026-11-08', description: 'Abierto Master', amount: 3000, installments: 1, categoryId: 'k1' },
    ]
    setup({ cards: both, expenses: list })
    expect(descriptions()).toEqual(['Abierto Visa', 'Abierto Master'])
    expect(screen.getByText(/Total de los resúmenes abiertos · 2 gastos/)).toBeTruthy()
  })

  it('says nothing about it on the open one', () => {
    setup({ month: '2026-11' })
    expect(screen.queryByText(/Estás viendo/)).toBeNull()
  })

  it('edits the whole purchase from its row', () => {
    const { onEdit } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Editar Heladera' }))
    expect(onEdit).toHaveBeenCalledWith(expenses[0])
  })
})
