// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import CardsPanel from './CardsPanel.jsx'
import { TODAY, dollars, expenses, master, visa } from './cardFixtures.js'
import { cardUsage, totalUsage } from '../../utils/cards.js'

afterEach(cleanup)

// The cards come to the panel with their usage, as the screen passes them.
const setup = ({ cards = [visa, master], list = expenses, ...props } = {}) => {
  const handlers = {
    onSelect: vi.fn(),
    onAdd: vi.fn(),
    onEdit: vi.fn(),
    onDelete: vi.fn().mockResolvedValue(),
    onPay: vi.fn(),
    onOpenHistory: vi.fn(),
  }
  const usage = cardUsage(cards, list, TODAY, dollars).map((card) => ({
    ...card,
    expenseCount: list.filter((expense) => expense.cardId === card.id).length,
  }))
  render(<CardsPanel cards={usage} total={totalUsage(cards, list, TODAY, dollars)} selectedId={null} {...handlers} {...props} />)
  return { ...handlers, usage }
}

describe('CardsPanel', () => {
  it('offers to add the first card when there is none', () => {
    const { onAdd } = setup({ cards: [], list: [] })
    expect(screen.getByText(/Todavía no hay tarjetas/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Agregar tarjeta/ }))
    expect(onAdd).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('button', { name: /Resúmenes/ })).toBeNull()
  })

  it('measures the limit of all the cards, dollars included', () => {
    setup()
    // 100.000 + US$10 at 1.500 + 50.000, of 1.500.000.
    const meter = screen.getByRole('meter', { name: 'Límite total' })
    expect(meter.getAttribute('aria-valuenow')).toBe('11')
    expect(screen.getByText('Disponible').nextSibling.textContent).toMatch(/1\.335\.000/)
  })

  it('narrows the meter and the numbers to the chosen card', () => {
    setup({ selectedId: 'c2' })
    expect(screen.getByRole('meter', { name: 'Master' }).getAttribute('aria-valuenow')).toBe('10')
    expect(screen.getByText('Disponible · Master').nextSibling.textContent).toMatch(/450\.000/)
  })

  it('lists the statement that closed and is still to be paid, and opens its payment', () => {
    const { onPay, usage } = setup()
    const toPay = screen.getByRole('list', { name: 'Resúmenes para pagar' })
    expect(within(toPay).getAllByRole('listitem')).toHaveLength(1)
    expect(toPay.textContent).toMatch(/Visa · resumen de dic/)
    expect(toPay.textContent).toMatch(/100\.000 y US\$10\.00/)
    expect(toPay.textContent).toMatch(/vence el 20\/12 \(estimado\)/)
    expect(toPay.textContent).toMatch(/Todo en pesos: \$\s115\.000, al dólar tarjeta de hoy/)
    fireEvent.click(within(toPay).getByRole('button', { name: 'Registrar pago' }))
    expect(onPay).toHaveBeenCalledWith(usage[0], '2026-12')
  })

  it('shows a paid statement as paid, with what a part left', () => {
    const paid = { ...visa, payments: [{ month: '2026-12', date: '2026-12-08', pesos: 40000, usd: 10, dollar: 'card', rate: 1400 }] }
    setup({ cards: [paid, master] })
    const toPay = screen.getByRole('list', { name: 'Resúmenes para pagar' })
    expect(toPay.textContent).toMatch(/pago parcial el 08\/12/)
    expect(toPay.textContent).toMatch(/Sin pagar: \$\s60\.000/)
    expect(toPay.textContent).toMatch(/al dólar tarjeta de \$\s1\.400/)
    expect(within(toPay).getByRole('button', { name: 'Editar pago' })).toBeTruthy()
    expect(screen.getByText(/Saldo financiado/).textContent).toMatch(/60\.000/)
  })

  it('says which statements still have estimated dates and opens the card to load them', () => {
    const { onEdit, usage } = setup()
    const estimated = screen.getByRole('list', { name: 'Resúmenes con fechas estimadas' })
    expect(estimated.textContent).toMatch(/Visa: .* fechas estimadas/)
    expect(estimated.textContent).not.toMatch(/Master/)
    fireEvent.click(within(estimated).getByRole('button', { name: 'Cargar fechas' }))
    expect(onEdit).toHaveBeenCalledWith(usage[0])
  })

  it('unfolds the cards to choose one, and choosing it again goes back to all', () => {
    const { onSelect } = setup({ selectedId: 'c2' })
    expect(screen.queryByRole('button', { name: 'Editar Visa' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Ver todas las tarjetas' }))
    expect(screen.getByRole('button', { name: 'Plegar las tarjetas' })).toBeTruthy()

    const visaRow = screen.getByTitle('Ver solo Visa')
    expect(visaRow.textContent).toMatch(/•••• 0042 · cierra el 05\/01, vence el 20\/01 \(estimado\)/)
    fireEvent.click(visaRow)
    expect(onSelect).toHaveBeenLastCalledWith('c1')
    fireEvent.click(screen.getByRole('button', { pressed: true }))
    expect(onSelect).toHaveBeenLastCalledWith('all')
  })

  it('edits a card and deletes it in two clicks, warning about its expenses', async () => {
    const { onEdit, onDelete, usage } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Ver todas las tarjetas' }))
    fireEvent.click(screen.getByRole('button', { name: 'Editar Master' }))
    expect(onEdit).toHaveBeenCalledWith(usage[1])

    fireEvent.click(screen.getByRole('button', { name: 'Quitar Visa' }))
    expect(onDelete).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: '¿Quitar con sus 2 gastos?' }))
    await waitFor(() => expect(onDelete).toHaveBeenCalledWith('c1'))
  })

  it('says why a card could not be deleted', async () => {
    setup({ onDelete: vi.fn().mockRejectedValue(new Error('No se puede borrar')) })
    fireEvent.click(screen.getByRole('button', { name: 'Ver todas las tarjetas' }))
    fireEvent.click(screen.getByRole('button', { name: 'Quitar Master' }))
    fireEvent.click(screen.getByRole('button', { name: '¿Quitar con su gasto?' }))
    expect(await screen.findByText('No se puede borrar')).toBeTruthy()
  })

  it('turns the meter red from 90% of the limit, and opens the past statements', () => {
    const big = { id: 'e9', cardId: 'c2', date: '2026-12-02', description: 'Notebook', amount: 420000, installments: 1 }
    const { onOpenHistory } = setup({ list: [...expenses, big], selectedId: 'c2' })
    expect(screen.getByRole('meter', { name: 'Master' }).className).toMatch(/is-full/)
    fireEvent.click(screen.getByRole('button', { name: /Resúmenes/ }))
    expect(onOpenHistory).toHaveBeenCalledTimes(1)
  })
})
