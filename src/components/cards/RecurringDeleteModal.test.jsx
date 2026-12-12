// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import RecurringDeleteModal from './RecurringDeleteModal.jsx'

afterEach(cleanup)

const expense = { id: 'e2', cardId: 'c1', date: '2026-11-05', description: 'Nube', amount: 4.5, installments: 1, recurringId: 'r1' }
const setup = (props = {}) => {
  const handlers = { onDelete: vi.fn().mockResolvedValue(), onStop: vi.fn().mockResolvedValue(), onClose: vi.fn() }
  render(<RecurringDeleteModal expense={expense} {...handlers} {...props} />)
  return handlers
}

describe('RecurringDeleteModal', () => {
  it('names the expense and the day of the charge', () => {
    setup()
    expect(screen.getByRole('heading', { name: 'Borrar Nube' })).toBeTruthy()
    expect(screen.getByText(/05\/11\/2026/)).toBeTruthy()
  })

  it('deletes only that one, or stops it, depending on the button', async () => {
    const first = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Borrar solo este' }))
    await waitFor(() => expect(first.onDelete).toHaveBeenCalledTimes(1))
    expect(first.onStop).not.toHaveBeenCalled()
    cleanup()

    const second = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Borrar y que no se repita más' }))
    await waitFor(() => expect(second.onStop).toHaveBeenCalledTimes(1))
    expect(second.onDelete).not.toHaveBeenCalled()
  })

  it('says why it could not, and cancels without touching anything', async () => {
    const { onClose, onDelete } = setup({ onStop: vi.fn().mockRejectedValue(new Error('Sin conexión')) })
    fireEvent.click(screen.getByRole('button', { name: 'Borrar y que no se repita más' }))
    expect(await screen.findByText('Sin conexión')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(onClose).toHaveBeenCalled()
    expect(onDelete).not.toHaveBeenCalled()
  })
})
