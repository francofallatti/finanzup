// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import ExpenseModal from './ExpenseModal.jsx'

afterEach(cleanup)

const TODAY = '2026-11-12'
const cards = [
  { id: 'c1', name: 'Visa', limit: 1000000, color: '#60a5fa', closingDay: 25, dueDay: 5 },
  { id: 'c2', name: 'Master', limit: 500000, color: '#f87171', last4: '0042' },
]
const categories = [
  { id: 'k1', name: 'Servicios', color: '#facc15', icon: 'zap', kind: 'expense' },
  { id: 'k2', name: 'Luz', color: '#facc15', icon: 'zap', kind: 'expense', parentId: 'k1', keywords: ['Edesur'] },
]

const setup = (props = {}) => {
  const onSubmit = vi.fn().mockResolvedValue()
  const onClose = vi.fn()
  render(
    <ExpenseModal cards={cards} categories={categories} initialCardId="c1" today={TODAY} onSubmit={onSubmit} onClose={onClose} {...props} />,
  )
  return { onSubmit, onClose }
}
const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))

describe('ExpenseModal', () => {
  it('does not save without a description or an amount, and says why', () => {
    const { onSubmit } = setup()
    save()
    expect(screen.getByText('Contá en qué fue el gasto.')).toBeTruthy()
    type('Descripción', 'Súper')
    save()
    expect(screen.getByText('El monto debe ser mayor a 0.')).toBeTruthy()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('saves a new expense in installments, rounded to cents', async () => {
    const { onSubmit } = setup()
    type('Descripción', '  Heladera ')
    type('Monto total (ARS)', '600000.555')
    type('Cuotas', '6')
    type('Categoría (opcional)', 'k2')
    expect(screen.getByText(/Son 6 cuotas de/)).toBeTruthy()
    save()
    await waitFor(() => expect(onSubmit).toHaveBeenCalled())
    const [expense, options] = onSubmit.mock.calls[0]
    expect(expense).toMatchObject({
      cardId: 'c1',
      date: TODAY,
      description: 'Heladera',
      amount: 600000.56,
      installments: 6,
      categoryId: 'k2',
    })
    expect(expense.id).toBeTruthy()
    expect('currency' in expense).toBe(false)
    expect(options).toEqual({ repeats: false })
  })

  it('charges one that repeats whole: the installments stay at 1', async () => {
    const { onSubmit } = setup()
    type('Descripción', 'Nube')
    type('Moneda', 'USD')
    type('Monto total (USD)', '4.5')
    type('Cuotas', '3')
    fireEvent.click(screen.getByLabelText(/Se repite todos los meses/))
    expect(screen.getByLabelText('Cuotas').disabled).toBe(true)
    expect(screen.getByText(/Se carga solo cada mes, el día 12/)).toBeTruthy()
    save()
    await waitFor(() => expect(onSubmit).toHaveBeenCalled())
    const [expense, options] = onSubmit.mock.calls[0]
    expect(expense).toMatchObject({ amount: 4.5, currency: 'USD', installments: 1 })
    expect(options).toEqual({ repeats: true })
  })

  it('opens an expense to edit with its data, and without a category that is gone', async () => {
    const editing = { id: 'e1', cardId: 'c2', date: '2026-10-05', description: 'Internet', amount: 25000, installments: 1, categoryId: 'gone', recurringId: 'r1' }
    const { onSubmit } = setup({ editing, repeating: true })
    expect(screen.getByRole('heading', { name: 'Editar gasto' })).toBeTruthy()
    expect(screen.getByLabelText('Tarjeta').value).toBe('c2')
    expect(screen.getByLabelText('Categoría (opcional)').value).toBe('')
    expect(screen.getByLabelText(/Se repite todos los meses/).checked).toBe(true)

    type('Monto total (ARS)', '26000')
    fireEvent.click(screen.getByLabelText(/Se repite todos los meses/))
    expect(screen.getByText(/Deja de cargarse desde ahora/)).toBeTruthy()
    save()
    await waitFor(() => expect(onSubmit).toHaveBeenCalled())
    const [expense, options] = onSubmit.mock.calls[0]
    expect(expense).toEqual({ id: 'e1', cardId: 'c2', date: '2026-10-05', description: 'Internet', amount: 26000, installments: 1 })
    expect(options).toEqual({ repeats: false })
  })

  it('proposes the category of a keyword in the description, until one is chosen by hand', async () => {
    const { onSubmit } = setup()
    type('Descripción', 'Pago EDESUR noviembre')
    expect(screen.getByLabelText('Categoría (opcional)').value).toBe('k2')
    expect(screen.getByText(/Sugerida por «Edesur»/)).toBeTruthy()
    type('Descripción', 'Kiosco')
    expect(screen.getByLabelText('Categoría (opcional)').value).toBe('')

    type('Categoría (opcional)', 'k1')
    type('Descripción', 'Edesur')
    expect(screen.getByLabelText('Categoría (opcional)').value).toBe('k1')
    expect(screen.queryByText(/Sugerida por/)).toBeNull()
    type('Monto total (ARS)', '15000')
    save()
    await waitFor(() => expect(onSubmit).toHaveBeenCalled())
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ description: 'Edesur', categoryId: 'k1' })
  })

  it('leaves the category of an expense being edited as it is', () => {
    const editing = { id: 'e1', cardId: 'c1', date: '2026-11-02', description: 'Gas', amount: 9000, installments: 1, categoryId: 'k1' }
    setup({ editing })
    type('Descripción', 'Edesur')
    expect(screen.getByLabelText('Categoría (opcional)').value).toBe('k1')
  })

  it('shows why it could not be saved and lets try again', async () => {
    const onSubmit = vi.fn().mockRejectedValue(new Error('Datos inválidos'))
    setup({ onSubmit })
    type('Descripción', 'Súper')
    type('Monto total (ARS)', '100')
    save()
    expect(await screen.findByText('Datos inválidos')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Guardar' }).disabled).toBe(false)
  })

  it('closes with Escape and with the X', () => {
    const { onClose } = setup()
    fireEvent.keyDown(document, { key: 'Escape' })
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
    expect(onClose).toHaveBeenCalledTimes(2)
  })
})
