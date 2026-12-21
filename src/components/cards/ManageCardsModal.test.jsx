// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import ManageCardsModal from './ManageCardsModal.jsx'
import { TODAY, dollars, expenses, master, visa } from './cardFixtures.js'
import { cardUsage } from '../../utils/cards.js'

afterEach(cleanup)

// The cards come with their usage and how many expenses each has, as the screen passes them.
const setup = (props = {}) => {
  const handlers = {
    onSelect: vi.fn(),
    onAdd: vi.fn(),
    onEdit: vi.fn(),
    onDates: vi.fn(),
    onDelete: vi.fn().mockResolvedValue(),
    onEditLimit: vi.fn(),
    onClose: vi.fn(),
  }
  const usage = cardUsage([visa, master], expenses, TODAY, dollars).map((card) => ({
    ...card,
    expenseCount: expenses.filter((expense) => expense.cardId === card.id).length,
  }))
  render(<ManageCardsModal cards={usage} selectedId={null} {...handlers} {...props} />)
  return { ...handlers, usage }
}

describe('ManageCardsModal', () => {
  it('lists each card with its statement, and choosing one twice goes back to all', () => {
    const { onSelect } = setup({ selectedId: 'c2' })
    const visaRow = screen.getByTitle('Ver solo Visa')
    expect(visaRow.textContent).toMatch(/^Visa · cierra el 05\/01, vence el 20\/01 \(estimado\)/)
    expect(visaRow.textContent).not.toMatch(/0042/)
    fireEvent.click(visaRow)
    expect(onSelect).toHaveBeenLastCalledWith('c1')
    fireEvent.click(screen.getByRole('button', { pressed: true }))
    expect(onSelect).toHaveBeenLastCalledWith('all')
  })

  it('edits a card and deletes it in two clicks, warning about its expenses', async () => {
    const { onEdit, onDelete, usage } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Editar Master' }))
    expect(onEdit).toHaveBeenCalledWith(usage[1])

    fireEvent.click(screen.getByRole('button', { name: 'Quitar Visa' }))
    expect(onDelete).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: '¿Quitar con sus 2 gastos?' }))
    await waitFor(() => expect(onDelete).toHaveBeenCalledWith('c1'))
  })

  it('says why a card could not be deleted', async () => {
    setup({ onDelete: vi.fn().mockRejectedValue(new Error('No se puede borrar')) })
    fireEvent.click(screen.getByRole('button', { name: 'Quitar Master' }))
    fireEvent.click(screen.getByRole('button', { name: '¿Quitar con su gasto?' }))
    expect(await screen.findByText('No se puede borrar')).toBeTruthy()
  })

  it('offers to load the dates of the card whose statements are still estimated', () => {
    const { onDates, usage } = setup()
    expect(screen.queryByRole('button', { name: 'Cargar fechas de Master' })).toBeNull()
    const button = screen.getByRole('button', { name: 'Cargar fechas de Visa' })
    expect(button.title).toMatch(/tienen? fechas estimadas/)
    fireEvent.click(button)
    expect(onDates).toHaveBeenCalledWith(usage[0])
  })

  it('sets the monthly spending limit, or changes the one there is', () => {
    const { onEditLimit } = setup()
    expect(screen.getByText('Sin límite')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Definir' }))
    expect(onEditLimit).toHaveBeenCalledTimes(1)
    cleanup()

    setup({ monthlyLimit: 500000 })
    expect(screen.getByText(/500\.000 por mes/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Cambiar' })).toBeTruthy()
  })

  it('adds a card, and closes with the X or with Escape', () => {
    const { onAdd, onClose } = setup()
    fireEvent.click(screen.getByRole('button', { name: /Agregar tarjeta/ }))
    expect(onAdd).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it('lists the names of the shops below the cards, the same as in the settings', () => {
    const merchantEditor = {
      listOpen: false,
      toggleList: vi.fn(),
      openNew: vi.fn(),
      openEdit: vi.fn(),
      openTrial: vi.fn(),
      remove: vi.fn(),
      error: '',
    }
    const uber = { id: 'mc1', name: 'Uber', patterns: ['UBR PENDING', 'UBER TRIP'] }
    const { rerender } = render(<ManageCardsModal cards={[]} selectedId={null} merchants={[uber]} merchantEditor={merchantEditor} onClose={vi.fn()} />)
    expect(screen.getByRole('heading', { name: 'Gestionar descripción' })).toBeTruthy()
    expect(screen.getByText('1 descripción')).toBeTruthy()
    // Folded: the list is not there until it is unfolded.
    expect(screen.queryByText('UBR PENDING · UBER TRIP')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Ver todas' }))
    expect(merchantEditor.toggleList).toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: /Agregar$/ }))
    expect(merchantEditor.openNew).toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: /Probar/ }))
    expect(merchantEditor.openTrial).toHaveBeenCalled()

    rerender(
      <ManageCardsModal cards={[]} selectedId={null} merchants={[uber]} merchantEditor={{ ...merchantEditor, listOpen: true }} onClose={vi.fn()} />,
    )
    expect(screen.getByText('UBR PENDING · UBER TRIP')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Editar Uber' }))
    expect(merchantEditor.openEdit).toHaveBeenCalledWith(uber)
    fireEvent.click(screen.getByRole('button', { name: 'Quitar Uber' }))
    fireEvent.click(screen.getByRole('button', { name: '¿Quitar?' }))
    expect(merchantEditor.remove).toHaveBeenCalledWith('mc1')
  })
})
