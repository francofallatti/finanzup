// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import PaymentModal from './PaymentModal.jsx'
import { TODAY, dollars, expenses, visa } from './cardFixtures.js'

// The time a new payment is loaded at.
const NOW = expect.stringMatching(/^\d\d:\d\d$/)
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
      accounts={accounts}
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
    expect(onSubmit).toHaveBeenCalledWith({ month: '2026-12', date: TODAY, time: NOW, dollar: 'card', rate: 1500, accountId: 'a1', expenses: 'detail' })
  })

})

describe('PaymentModal: the dollars from an account in dollars', () => {
  const usdAccounts = [{ id: 'u1', name: 'Dólares', color: '#4ade80', currency: 'USD', balance: 500 }]

  it('does not offer it without an account in dollars', () => {
    setup()
    expect(screen.queryByLabelText('Los dólares salen de')).toBeNull()
  })

  it('pays the dollars in dollars, without a rate, out of the account chosen', async () => {
    const { onSubmit } = setup({ usdAccounts })
    expect(screen.getByLabelText('Los dólares salen de').value).toBe('')
    choose('Los dólares salen de', 'u1')
    expect(screen.queryByLabelText('Pesos por dólar')).toBeNull()
    expect(screen.getByText(/Pagás/).textContent).toMatch(/100\.000 en pesos y US\$10\.00 desde Dólares/)
    save()
    await waitFor(() => expect(onSubmit).toHaveBeenCalled())
    expect(onSubmit).toHaveBeenCalledWith({ month: '2026-12', date: TODAY, time: NOW, accountId: 'a1', usdAccountId: 'u1', expenses: 'detail' })
  })

  it('opens a payment made from one with its account', () => {
    const card = { ...visa, payments: [{ month: '2026-12', date: TODAY, accountId: 'a1', usdAccountId: 'u1', expenses: 'total' }] }
    setup({ card, usdAccounts })
    expect(screen.getByLabelText('Los dólares salen de').value).toBe('u1')
  })
})

describe('PaymentModal: the rest of the form', () => {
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
    expect(onSubmit).toHaveBeenCalledWith({ month: '2026-12', date: TODAY, time: NOW, pesos: 40000, usd: 0, accountId: 'a1', expenses: 'total' })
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

  it('does not save without an account to take it out of, and sends to make one', () => {
    const { onSubmit } = setup({ accounts: [] })
    expect(screen.queryByLabelText('Sale de la cuenta')).toBeNull()
    expect(screen.getByRole('link', { name: 'creá una' }).getAttribute('href')).toBe('/accounts')
    save()
    expect(screen.getByText('Elegí de qué cuenta sale el pago.')).toBeTruthy()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('starts on the main account in pesos: the first one that is not reserved', () => {
    const reserved = { id: 'a0', name: 'Fondo', color: '#34d399', currency: 'ARS', balance: 0, reserved: true }
    setup({ accounts: [reserved, ...accounts, { ...accounts[0], id: 'a2', name: 'Otra' }] })
    expect(screen.getByLabelText('Sale de la cuenta').value).toBe('a1')
    // There is no option to leave it out of every account.
    expect(screen.queryByRole('option', { name: /Ninguna/ })).toBeNull()
  })

  it('always sends it to the expense manager, one way or the other', () => {
    setup({ accounts })
    const options = within(screen.getByLabelText('En el gestor de gastos')).getAllByRole('option')
    expect(options.map((option) => option.value)).toEqual(['total', 'detail'])
  })

  it('keeps the time of a payment being edited', async () => {
    const payment = { month: '2026-12', date: '2026-12-08', time: '09:15', accountId: 'a1', expenses: 'total' }
    const { onSubmit } = setup({ card: { ...visa, payments: [payment] }, accounts })
    save()
    await waitFor(() => expect(onSubmit).toHaveBeenCalled())
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ date: '2026-12-08', time: '09:15' })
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
    // An account that is gone is not kept (another has to be chosen), and a payment from
    // before it had to go to the manager starts on the last way chosen.
    expect(screen.getByLabelText('Sale de la cuenta').value).toBe('')
    expect(screen.getByLabelText('En el gestor de gastos').value).not.toBe('')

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
