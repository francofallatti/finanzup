// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import CategoryModal from './CategoryModal.jsx'

afterEach(() => {
  cleanup()
  localStorage.clear()
})

const categories = [
  { id: 'k1', name: 'Transporte', color: '#38bdf8', icon: 'car', kind: 'expense', keywords: ['YPF', 'Shell'] },
  { id: 'k2', name: 'Servicios', color: '#facc15', icon: 'zap', kind: 'expense' },
  { id: 'k3', name: 'Sueldo', color: '#34d399', icon: 'briefcase', kind: 'income' },
]
const setup = (props = {}) => {
  const onSubmit = vi.fn().mockResolvedValue()
  render(<CategoryModal kind="expense" categories={categories} onSubmit={onSubmit} onClose={vi.fn()} {...props} />)
  return { onSubmit }
}
const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))

describe('CategoryModal: the keywords', () => {
  it('saves the keywords typed, each once, and none when the field is empty', async () => {
    const { onSubmit } = setup()
    type('Nombre', 'Farmacia')
    type('Palabras clave (opcional)', ' Botica Sur, la esquina ,, BOTICA SUR ')
    save()
    await waitFor(() => expect(onSubmit).toHaveBeenCalled())
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ name: 'Farmacia', kind: 'expense', keywords: ['Botica Sur', 'la esquina'] })

    cleanup()
    const second = setup()
    type('Nombre', 'Regalos')
    save()
    await waitFor(() => expect(second.onSubmit).toHaveBeenCalled())
    expect('keywords' in second.onSubmit.mock.calls[0][0]).toBe(false)
  })

  it('does not take a keyword that another category of its kind already has', () => {
    const { onSubmit } = setup({ editing: categories[1] })
    type('Palabras clave (opcional)', 'Edesur, ypf')
    save()
    expect(screen.getByText(/"YPF" ya es una palabra clave de Transporte/)).toBeTruthy()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('opens a category with its keywords, and takes them off when the field is cleared', async () => {
    const { onSubmit } = setup({ editing: categories[0] })
    expect(screen.getByLabelText('Palabras clave (opcional)').value).toBe('YPF, Shell')
    type('Palabras clave (opcional)', '')
    save()
    await waitFor(() => expect(onSubmit).toHaveBeenCalled())
    expect(onSubmit.mock.calls[0][0]).toEqual({ id: 'k1', name: 'Transporte', color: '#38bdf8', icon: 'car', kind: 'expense' })
  })

  it('lets an income category use a word an expense one has', async () => {
    const { onSubmit } = setup({ kind: 'income', editing: categories[2] })
    type('Palabras clave (opcional)', 'YPF')
    save()
    await waitFor(() => expect(onSubmit).toHaveBeenCalled())
    expect(onSubmit.mock.calls[0][0].keywords).toEqual(['YPF'])
  })
})
