// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import PaymentModal from './PaymentModal.jsx'
import { TODAY, dollars, expenses, visa } from './cardFixtures.js'
import { statementSummary } from '../../utils/cards.js'

afterEach(() => {
  cleanup()
  localStorage.clear()
})

const accounts = [{ id: 'a1', name: 'Banco', color: '#60a5fa', currency: 'ARS', balance: 500000 }]

// The December statement of Visa: $ 100.000 and US$10.
const setup = ({ card = visa, list = expenses, ...props } = {}) => {
  const onSubmit = vi.fn().mockResolvedValue()
  const onClose = vi.fn()
  render(
    <PaymentModal
      card={card}
      statement={statementSummary(card, list, '2026-12', TODAY, dollars)}
      dollars={dollars}
      today={TODAY}
      onSubmit={onSubmit}
      onClose={onClose}
      {...props}
    />,
  )
  return { onSubmit, onClose }
}
const choose = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))

describe('PaymentModal', () => {
  it('pays the whole statement today, its dollars at the dollar of the card', async () => {
    const { onSubmit } = setup()
    expect(screen.getByRole('heading').textContent).toMatch(/Pago de Visa · dic/)
    expect(screen.getByText(/El resumen suma/).textContent).toMatch(/100\.000 y US\$10\.00/)
    expect(screen.getByLabelText('Pesos por dólar').value).toBe('1500')
    expect(screen.getByText(/Pagás en total/).textContent).toMatch(/115\.000/)
    save()
    await waitFor(() => expect(onSubmit).toHaveBeenCalled())
    expect(onSubmit).toHaveBeenCalledWith({ month: '2026-12', date: TODAY, dollar: 'card', rate: 1500, expenses: 'detail' })
  })

  it('follows the dollar chosen, and keeps what is typed for another one', async () => {
    const { onSubmit } = setup()
    choose('Los dólares los pagué', 'official')
    expect(screen.getByLabelText('Pesos por dólar').value).toBe('1000')
    choose('Los dólares los pagué', 'other')
    choose('Pesos por dólar', '')
    save()
    expect(screen.getByText('Poné a cuánto pagaste el dólar.')).toBeTruthy()
    choose('Pesos por dólar', '1234.5')
    save()
    await waitFor(() => expect(onSubmit).toHaveBeenCalled())
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ dollar: 'other', rate: 1234.5 })
  })

  it('pays a part: what is left goes on, and it goes to the expense manager as one expense', async () => {
    const { onSubmit } = setup()
    choose('Pagué', 'part')
    choose('Pesos pagados', '40000')
    choose('Dólares pagados (US$)', '0')
    expect(screen.getByText(/Quedan/).textContent).toMatch(/60\.000 y US\$10\.00 sin pagar: pasan al resumen de ene/)
    expect(screen.getByLabelText('En el gestor de gastos').value).toBe('total')
    expect(screen.queryByLabelText('Pesos por dólar')).toBeNull()
    save()
    await waitFor(() => expect(onSubmit).toHaveBeenCalled())
    expect(onSubmit).toHaveBeenCalledWith({ month: '2026-12', date: TODAY, pesos: 40000, usd: 0, expenses: 'total' })
  })

  it('does not take more than the statement adds up to, nor a day still to come', () => {
    const { onSubmit } = setup()
    choose('Pagué', 'part')
    choose('Pesos pagados', '100001')
    save()
    expect(screen.getByText(/Los pesos pagados van de 0 a/)).toBeTruthy()
    choose('Pesos pagados', '100000')
    choose('Dólares pagados (US$)', '11')
    save()
    expect(screen.getByText(/Los dólares pagados van de 0 a US\$10\.00/)).toBeTruthy()
    choose('Dólares pagados (US$)', '10')
    choose('Fecha del pago', '2026-12-11')
    // The date field itself stops a day past its `max`; the form checks it too.
    fireEvent.submit(screen.getByRole('button', { name: 'Guardar' }).closest('form'))
    expect(screen.getByText('La fecha del pago no puede ser futura.')).toBeTruthy()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('asks which account it leaves only when there is one, and whether it goes to the expense manager', async () => {
    const first = setup()
    expect(screen.queryByLabelText('Sale de la cuenta')).toBeNull()
    cleanup()

    const { onSubmit } = setup({ accounts })
    choose('Sale de la cuenta', 'a1')
    choose('En el gestor de gastos', '')
    save()
    await waitFor(() => expect(onSubmit).toHaveBeenCalled())
    expect(onSubmit).toHaveBeenCalledWith({ month: '2026-12', date: TODAY, dollar: 'card', rate: 1500, accountId: 'a1' })
    expect(first.onSubmit).not.toHaveBeenCalled()
  })

  it('starts the next payment with what the last one chose for the expense manager', async () => {
    const { onSubmit } = setup()
    choose('En el gestor de gastos', 'total')
    save()
    await waitFor(() => expect(onSubmit).toHaveBeenCalled())
    cleanup()
    setup()
    expect(screen.getByLabelText('En el gestor de gastos').value).toBe('total')
  })

  it('opens a payment to edit with its data, and takes it back in two clicks', async () => {
    const payment = { month: '2026-12', date: '2026-12-08', pesos: 40000, usd: 10, dollar: 'other', rate: 1400, accountId: 'gone' }
    const { onSubmit } = setup({ card: { ...visa, payments: [payment] }, accounts })
    expect(screen.getByLabelText('Fecha del pago').value).toBe('2026-12-08')
    expect(screen.getByLabelText('Pagué').value).toBe('part')
    expect(screen.getByLabelText('Pesos pagados').value).toBe('40000')
    expect(screen.getByLabelText('Los dólares los pagué').value).toBe('other')
    expect(screen.getByLabelText('Pesos por dólar').value).toBe('1400')
    // An account that is gone is not kept, and a payment that did not go to the manager stays out.
    expect(screen.getByLabelText('Sale de la cuenta').value).toBe('')
    expect(screen.getByLabelText('En el gestor de gastos').value).toBe('')

    fireEvent.click(screen.getByRole('button', { name: 'Quitar el pago' }))
    expect(onSubmit).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: '¿Quitar el pago?' }))
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(null))
  })

  it('says why it could not be saved', async () => {
    setup({ onSubmit: vi.fn().mockRejectedValue(new Error('Datos inválidos')) })
    save()
    expect(await screen.findByText('Datos inválidos')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Guardar' }).disabled).toBe(false)
  })
})
