// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import SpendingLimitModal from './SpendingLimitModal.jsx'

afterEach(cleanup)

const setup = (current = null) => {
  const handlers = { onSave: vi.fn().mockResolvedValue(), onClose: vi.fn() }
  render(<SpendingLimitModal current={current} {...handlers} />)
  return handlers
}
const field = () => screen.getByLabelText('Límite por mes (ARS)')

describe('SpendingLimitModal', () => {
  it('saves a new limit, and not an amount of 0', async () => {
    const { onSave } = setup()
    expect(screen.queryByRole('button', { name: 'Quitar el límite' })).toBeNull()

    fireEvent.change(field(), { target: { value: '0' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(screen.getByText('Ingresá un monto mayor a 0.')).toBeTruthy()
    expect(onSave).not.toHaveBeenCalled()

    fireEvent.change(field(), { target: { value: '400000' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(onSave).toHaveBeenCalledWith(400000))
  })

  it('starts with the limit there is and removes it in two clicks', async () => {
    const { onSave } = setup(400000)
    expect(field().value).toBe('400000')
    expect(screen.getByRole('button', { name: 'Guardar' }).disabled).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: 'Quitar el límite' }))
    expect(onSave).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar: quitar' }))
    await waitFor(() => expect(onSave).toHaveBeenCalledWith(null))
  })

  it('shows why it could not be saved', async () => {
    const { onSave } = setup()
    onSave.mockRejectedValue(new Error('Datos inválidos'))
    fireEvent.change(field(), { target: { value: '500' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(await screen.findByText('Datos inválidos')).toBeTruthy()
  })
})
