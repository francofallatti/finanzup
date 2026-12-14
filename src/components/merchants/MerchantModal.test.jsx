// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import MerchantModal from './MerchantModal.jsx'

afterEach(cleanup)

const uber = { id: 'm1', name: 'Uber', patterns: ['UBER', 'UBR PENDING'] }
const setup = (props = {}) => {
  const onSubmit = vi.fn().mockResolvedValue()
  render(<MerchantModal merchants={[uber]} onSubmit={onSubmit} onClose={vi.fn()} {...props} />)
  return onSubmit
}
const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))

describe('MerchantModal', () => {
  it('saves the name with one pattern per line', async () => {
    const onSubmit = setup()
    type('Se guarda como', '  Bazar   casa ')
    type('Si el resumen dice', 'Bazar del Centro T\n\n bazar del centro t \nBZR CENTRO')
    save()

    await waitFor(() => expect(onSubmit).toHaveBeenCalled())
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ name: 'Bazar casa', patterns: ['Bazar del Centro T', 'BZR CENTRO'] })
    expect(onSubmit.mock.calls[0][0].id).toBeTruthy()
  })

  it('asks for a name and a text, and rejects what another one has', () => {
    const onSubmit = setup()
    save()
    expect(screen.getByText(/Ingresá la descripción/)).toBeTruthy()
    type('Se guarda como', 'Viajes')
    save()
    expect(screen.getByText(/al menos un texto/)).toBeTruthy()
    type('Si el resumen dice', 'ubr pending')
    save()
    expect(screen.getByText(/"UBR PENDING" ya es un texto de Uber/)).toBeTruthy()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('opens the one being edited with its texts, and keeps its id', async () => {
    const onSubmit = setup({ editing: uber })
    expect(screen.getByLabelText('Se guarda como').value).toBe('Uber')
    expect(screen.getByLabelText('Si el resumen dice').value).toBe('UBER\nUBR PENDING')
    type('Si el resumen dice', 'UBER')
    save()

    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ id: 'm1', name: 'Uber', patterns: ['UBER'] }))
  })
})
