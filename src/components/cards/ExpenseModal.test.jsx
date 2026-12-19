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

  it('does not save without a category', () => {
    const { onSubmit } = setup()
    type('Descripción', 'Súper')
    type('Monto total (ARS)', '100')
    save()
    expect(screen.getByText('Elegí una categoría.')).toBeTruthy()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('saves a refund in negative, in one payment and without repeating', async () => {
    const { onSubmit } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Devolución' }))
    expect(screen.getByRole('heading', { name: 'Agregar devolución' })).toBeTruthy()
    // Nothing to split nor to repeat.
    expect(screen.queryByLabelText('Cuotas')).toBeNull()
    expect(screen.queryByRole('checkbox')).toBeNull()
    type('Descripción', 'Zapatillas')
    type('Monto devuelto (ARS)', '20000')
    type('Categoría', 'k1')
    save()
    await waitFor(() => expect(onSubmit).toHaveBeenCalled())
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ description: 'Zapatillas', amount: -20000, installments: 1, categoryId: 'k1' })
    expect(onSubmit.mock.calls[0][1]).toEqual({ repeats: false })
  })

  it('opens a refund as one, with its amount in positive', () => {
    setup({ editing: { id: 'e9', cardId: 'c1', date: '2026-11-10', description: 'Zapatillas', amount: -20000, installments: 1, categoryId: 'k1' } })
    expect(screen.getByRole('button', { name: 'Devolución' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByLabelText('Monto devuelto (ARS)').value).toBe('20000')
  })

  it('sends to make a category when there is none to choose', () => {
    setup({ categories: [] })
    expect(screen.getByRole('link', { name: 'creá una' }).getAttribute('href')).toBe('/categories')
  })

  it('saves a new expense in installments, rounded to cents', async () => {
    const { onSubmit } = setup()
    type('Descripción', '  Heladera ')
    type('Monto total (ARS)', '600000.555')
    type('Cuotas', '6')
    type('Categoría', 'k2')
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
    type('Categoría', 'k1')
    fireEvent.click(screen.getByLabelText(/Se repite todos los meses/))
    expect(screen.getByLabelText('Cuotas').disabled).toBe(true)
    expect(screen.getByText(/Se carga solo cada mes, el día 12/)).toBeTruthy()
    save()
    await waitFor(() => expect(onSubmit).toHaveBeenCalled())
    const [expense, options] = onSubmit.mock.calls[0]
    expect(expense).toMatchObject({ amount: 4.5, currency: 'USD', installments: 1 })
    expect(options).toEqual({ repeats: true })
  })

  it('opens an expense to edit with its data, and asks for a category when its own is gone', async () => {
    const editing = { id: 'e1', cardId: 'c2', date: '2026-10-05', description: 'Internet', amount: 25000, installments: 1, categoryId: 'gone', recurringId: 'r1' }
    const { onSubmit } = setup({ editing, repeating: true })
    expect(screen.getByRole('heading', { name: 'Editar gasto' })).toBeTruthy()
    expect(screen.getByLabelText('Tarjeta').value).toBe('c2')
    expect(screen.getByLabelText('Categoría').value).toBe('')
    expect(screen.getByLabelText(/Se repite todos los meses/).checked).toBe(true)

    type('Monto total (ARS)', '26000')
    fireEvent.click(screen.getByLabelText(/Se repite todos los meses/))
    expect(screen.getByText(/Deja de cargarse desde ahora/)).toBeTruthy()
    save()
    expect(screen.getByText('Elegí una categoría.')).toBeTruthy()
    expect(onSubmit).not.toHaveBeenCalled()
    type('Categoría', 'k1')
    save()
    await waitFor(() => expect(onSubmit).toHaveBeenCalled())
    const [expense, options] = onSubmit.mock.calls[0]
    expect(expense).toEqual({ id: 'e1', cardId: 'c2', date: '2026-10-05', description: 'Internet', amount: 26000, installments: 1, categoryId: 'k1' })
    expect(options).toEqual({ repeats: false })
  })

  it('proposes the category of a keyword in the description, until one is chosen by hand', async () => {
    const { onSubmit } = setup()
    type('Descripción', 'Pago EDESUR noviembre')
    expect(screen.getByLabelText('Categoría').value).toBe('k2')
    expect(screen.getByText(/Sugerida por «Edesur»/)).toBeTruthy()
    type('Descripción', 'Kiosco')
    expect(screen.getByLabelText('Categoría').value).toBe('')

    type('Categoría', 'k1')
    type('Descripción', 'Edesur')
    expect(screen.getByLabelText('Categoría').value).toBe('k1')
    expect(screen.queryByText(/Sugerida por/)).toBeNull()
    type('Monto total (ARS)', '15000')
    save()
    await waitFor(() => expect(onSubmit).toHaveBeenCalled())
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ description: 'Edesur', categoryId: 'k1' })
  })

  it('offers to learn a keyword once the category is chosen by hand, and hands it over', async () => {
    const { onSubmit } = setup()
    type('Descripción', 'Metrogas, factura 11')
    expect(screen.queryByRole('checkbox', { name: /Recordar para la próxima/ })).toBeNull()
    type('Categoría', 'k1')
    type('Monto total (ARS)', '15000')
    // Not asked for, nothing is learned.
    expect(screen.queryByLabelText('Palabra clave')).toBeNull()
    fireEvent.click(screen.getByRole('checkbox', { name: /Recordar para la próxima: proponer categoría Servicios/ }))
    expect(screen.getByLabelText('Palabra clave').value).toBe('Metrogas factura 11')

    type('Palabra clave', 'me')
    save()
    expect(screen.getByText('La palabra clave necesita al menos 3 letras.')).toBeTruthy()
    type('Palabra clave', 'edesur')
    save()
    expect(screen.getByText(/"Edesur" ya es una palabra clave de Servicios › Luz/)).toBeTruthy()
    expect(onSubmit).not.toHaveBeenCalled()

    type('Palabra clave', ' Metrogas ')
    save()
    await waitFor(() => expect(onSubmit).toHaveBeenCalled())
    expect(onSubmit.mock.calls[0][1]).toEqual({ repeats: false, learn: { categoryId: 'k1', keyword: 'Metrogas' } })
  })

  it('does not offer to learn what the keywords already know, or without a category', () => {
    setup()
    type('Descripción', 'Edesur')
    // Proposed by the keyword, not chosen by hand.
    expect(screen.queryByRole('checkbox', { name: /Recordar/ })).toBeNull()
    type('Categoría', 'k2')
    expect(screen.queryByRole('checkbox', { name: /Recordar/ })).toBeNull()
    type('Categoría', 'k1')
    expect(screen.getByRole('checkbox', { name: /Recordar/ })).toBeTruthy()
    type('Categoría', '')
    expect(screen.queryByRole('checkbox', { name: /Recordar/ })).toBeNull()
  })

  it('leaves the category of an expense being edited as it is', () => {
    const editing = { id: 'e1', cardId: 'c1', date: '2026-11-02', description: 'Gas', amount: 9000, installments: 1, categoryId: 'k1' }
    setup({ editing })
    type('Descripción', 'Edesur')
    expect(screen.getByLabelText('Categoría').value).toBe('k1')
  })

  it('shows why it could not be saved and lets try again', async () => {
    const onSubmit = vi.fn().mockRejectedValue(new Error('Datos inválidos'))
    setup({ onSubmit })
    type('Descripción', 'Súper')
    type('Monto total (ARS)', '100')
    type('Categoría', 'k1')
    save()
    expect(await screen.findByText('Datos inválidos')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Guardar' }).disabled).toBe(false)
  })

})

describe('ExpenseModal: a possible duplicate', () => {
  // On Visa this month, for $ 5.000.
  const taxi = { id: 'old', cardId: 'c1', date: '2026-11-03', description: 'Taxi', amount: 5000, installments: 1, categoryId: 'k1' }
  const fill = () => {
    type('Descripción', 'Remis')
    type('Monto total (ARS)', '5000')
    type('Categoría', 'k1')
  }

  it('asks first, and "Cancelar" goes back to the form without saving', () => {
    const { onSubmit } = setup({ expenses: [taxi] })
    fill()
    save()
    const warning = screen.getByRole('alertdialog', { name: 'Posible gasto duplicado' })
    expect(warning.textContent).toMatch(/Ya registraste un consumo similar este mes en esta tarjeta/)
    // The one already loaded, with its category.
    expect(warning.textContent).toMatch(/TaxiServicios · 03\/11\/2026/)
    expect(warning.querySelector('.duplicate__match .category-icon, .duplicate__match svg')).toBeTruthy()
    expect(onSubmit).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(screen.getByLabelText('Descripción').value).toBe('Remis')
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('saves it as usual with "Guardar"', async () => {
    const { onSubmit } = setup({ expenses: [taxi] })
    fill()
    save()
    save()
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1))
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ description: 'Remis', amount: 5000, cardId: 'c1' })
  })

  it('does not ask for another amount, and goes back with Escape', () => {
    const { onSubmit, onClose } = setup({ expenses: [taxi] })
    fill()
    type('Monto total (ARS)', '5001')
    save()
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(onSubmit).toHaveBeenCalled()
    cleanup()

    setup({ expenses: [taxi] })
    fill()
    save()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('does not ask again when editing one without changing its card, amount or month', async () => {
    const { onSubmit } = setup({ expenses: [taxi, { ...taxi, id: 'twin' }], editing: taxi })
    type('Descripción', 'Taxi al aeropuerto')
    save()
    await waitFor(() => expect(onSubmit).toHaveBeenCalled())
  })
})

describe('ExpenseModal: closing', () => {
  it('closes with Escape and with the X', () => {
    const { onClose } = setup()
    fireEvent.keyDown(document, { key: 'Escape' })
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
    expect(onClose).toHaveBeenCalledTimes(2)
  })
})
