// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import StatementsToPay from './StatementsToPay.jsx'
import { TODAY, dollars, expenses, master, visa } from './cardFixtures.js'
import { cardUsage, totalUsage } from '../../utils/cards.js'

afterEach(cleanup)

// The cards come with their usage, as the screen passes them.
const setup = ({ cards = [visa, master], list = expenses } = {}) => {
  const onPay = vi.fn()
  const usage = cardUsage(cards, list, TODAY, dollars)
  const { financed } = totalUsage(cards, list, TODAY, dollars)
  const { container } = render(<StatementsToPay cards={usage} financed={financed} onPay={onPay} />)
  return { onPay, usage, container }
}

describe('StatementsToPay', () => {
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

  it('leaves out a statement once it is paid', () => {
    const paid = { ...visa, payments: [{ month: '2026-12', date: '2026-12-08' }] }
    const { container } = setup({ cards: [paid, master] })
    expect(container.firstChild).toBeNull()
  })

  it('leaves out one paid in part too, and keeps what is left as financed', () => {
    const paid = { ...visa, payments: [{ month: '2026-12', date: '2026-12-08', pesos: 40000, usd: 10, dollar: 'card', rate: 1400 }] }
    setup({ cards: [paid, master] })
    expect(screen.queryByRole('list')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Editar pago' })).toBeNull()
    expect(screen.getByText(/Saldo financiado/).textContent).toMatch(/60\.000/)
  })

  it('shows nothing while there is no statement to pay', () => {
    const { container } = setup({ cards: [master] })
    expect(container.firstChild).toBeNull()
  })

  it('shows what is financed on its own once its statement fell due', () => {
    const usage = cardUsage([master], expenses, TODAY, dollars)
    render(<StatementsToPay cards={usage} financed={{ pesos: 60000, usd: 0 }} onPay={vi.fn()} />)
    expect(screen.getByText(/Saldo financiado/).textContent).toMatch(/60\.000/)
    expect(screen.queryByRole('list')).toBeNull()
  })
})
