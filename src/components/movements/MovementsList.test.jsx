// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import MovementsList from './MovementsList.jsx'

afterEach(cleanup)

const categories = [
  { id: 'services', name: 'Servicios', kind: 'expense', icon: 'receipt', color: '#60a5fa' },
  { id: 'power', name: 'Luz', kind: 'expense', icon: 'zap', color: '#facc15', parentId: 'services' },
  { id: 'food', name: 'Supermercado', kind: 'expense', icon: 'shopping-cart', color: '#34d399' },
  { id: 'travel', name: 'Viajes', kind: 'expense', icon: 'plane', color: '#f87171' },
  { id: 'salary', name: 'Sueldo', kind: 'income', icon: 'briefcase', color: '#a78bfa' },
]
const accounts = [
  { id: 'bank', name: 'Banco', currency: 'ARS' },
  { id: 'cash', name: 'Efectivo', currency: 'ARS' },
  { id: 'spare', name: 'Reserva', currency: 'ARS' },
]
const movements = [
  { id: 'a', date: '2026-11-03', type: 'expense', amount: 1500, description: 'Verdulería', categoryId: 'food', accountId: 'cash' },
  { id: 'b', date: '2026-11-05', type: 'expense', amount: 20000, description: 'Factura de luz', categoryId: 'power', accountId: 'bank' },
  { id: 'c', date: '2026-11-05', type: 'expense', amount: 15000, description: 'Internet', categoryId: 'services', accountId: 'bank' },
  { id: 'd', date: '2026-11-10', type: 'income', amount: 900000, description: 'Sueldo de noviembre', categoryId: 'salary', accountId: 'bank' },
]

const setup = (props = {}) =>
  render(
    <MovementsList
      movements={movements}
      categories={categories}
      accounts={accounts}
      onAdd={vi.fn()}
      onEdit={vi.fn()}
      onDelete={vi.fn()}
      onDeleteRepeating={vi.fn()}
      onBackup={vi.fn()}
      {...props}
    />,
  )
const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const listed = () => screen.queryAllByRole('listitem').map((item) => item.querySelector('.movements__description').textContent)

describe('MovementsList', () => {
  it('searches the description, says how many are left and clears the search', () => {
    setup()
    expect(listed()).toHaveLength(4)
    expect(screen.queryByRole('button', { name: 'Limpiar' })).toBeNull()

    type('Buscar por descripción', 'verduleria')
    expect(listed()).toEqual(['Verdulería'])
    expect(screen.getByText('1 de 4')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Limpiar' }))
    expect(listed()).toHaveLength(4)
  })

  it('offers the categories and the accounts the month has movements in', () => {
    setup()
    const options = (label) => within(screen.getByLabelText(label)).getAllByRole('option').map((option) => option.textContent)
    expect(options('Categoría')).toEqual(['Todas las categorías', 'Servicios', '↳ Luz', 'Supermercado', 'Sueldo', 'Sin categoría'])
    expect(options('Cuenta')).toEqual(['Todas las cuentas', 'Banco', 'Efectivo', 'Sin cuenta'])
  })

  it('narrows by category with its subcategories, by account and by amount, together with the tabs', () => {
    setup()
    type('Categoría', 'services')
    expect(listed()).toEqual(['Internet', 'Factura de luz'])
    type('Monto desde', '18000')
    expect(listed()).toEqual(['Factura de luz'])

    fireEvent.click(screen.getByRole('button', { name: 'Limpiar' }))
    type('Cuenta', 'bank')
    expect(listed()).toHaveLength(3)
    fireEvent.click(screen.getByRole('tab', { name: 'Ingresos' }))
    expect(listed()).toEqual(['Sueldo de noviembre'])
    expect(screen.getByText('1 de 1')).toBeTruthy()
  })

  it('says so when nothing matches, and has no search in an empty month', () => {
    setup()
    type('Buscar por descripción', 'nada de esto')
    expect(screen.getByText('Ningún movimiento del mes coincide con la búsqueda.')).toBeTruthy()
    cleanup()

    setup({ movements: [] })
    expect(screen.queryByRole('search')).toBeNull()
    expect(screen.getByText(/Todavía no hay movimientos en este mes/)).toBeTruthy()
  })
})
