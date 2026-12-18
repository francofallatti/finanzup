// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import StatementsModal from './StatementsModal.jsx'
import { TODAY, dollars, expenses, master, visa } from './cardFixtures.js'

afterEach(cleanup)

// One more expense of Visa, on the statement before: it fell due without a payment loaded.
const older = { id: 'e0', cardId: 'c1', date: '2026-10-20', description: 'Zapatillas', amount: 80000, installments: 1 }
const setup = ({ cards = [visa, master], list = [older, ...expenses] } = {}) => {
  const onPay = vi.fn()
  const onView = vi.fn()
  const onClose = vi.fn()
  render(
    <StatementsModal cards={cards} expenses={list} today={TODAY} dollars={dollars} onPay={onPay} onView={onView} onClose={onClose} />,
  )
  return { onPay, onView, onClose }
}
const sectionOf = (name) => screen.getByRole('region', { name })

describe('StatementsModal', () => {
  it('lists the closed statements of each card, the newest first', () => {
    setup()
    const rows = within(sectionOf('Visa')).getAllByRole('listitem')
    expect(rows.map((row) => row.querySelector('strong').textContent)).toEqual(['dic 26', 'nov 26'])
    expect(rows[0].textContent).toMatch(/100\.000 y US\$10\.00/)
    expect(rows[0].textContent).toMatch(/Vence el 20\/12\/2026/)
    expect(rows[0].textContent).toMatch(/US\$10\.00 = \$\s15\.000 al dólar tarjeta de hoy/)
    expect(rows[1].textContent).toMatch(/80\.000/)
    expect(rows[1].textContent).toMatch(/Venció el 20\/11\/2026: se da por pagado/)
  })

  it('shows one card at a time, starting on the one with a statement to pay', () => {
    setup({ cards: [master, visa] })
    expect(screen.getByRole('tab', { name: /Visa/ }).getAttribute('aria-selected')).toBe('true')
    expect(screen.queryByRole('region', { name: 'Master' })).toBeNull()
    fireEvent.click(screen.getByRole('tab', { name: /Master/ }))
    expect(screen.queryByRole('region', { name: 'Visa' })).toBeNull()
    expect(sectionOf('Master')).toBeTruthy()
  })

  it('has no tabs with a single card', () => {
    setup({ cards: [visa] })
    expect(screen.queryByRole('tab')).toBeNull()
    expect(sectionOf('Visa')).toBeTruthy()
  })

  it('says so when a card has no closed statement with expenses', () => {
    setup()
    fireEvent.click(screen.getByRole('tab', { name: /Master/ }))
    // Master closes with the month: December is still open.
    expect(within(sectionOf('Master')).getByText('Todavía no cerró ningún resumen con gastos.')).toBeTruthy()
  })

  it('opens the payment of a statement, to load it or to correct it', () => {
    const paid = { ...visa, payments: [{ month: '2026-12', date: '2026-12-08', pesos: 40000, usd: 10, dollar: 'other', rate: 1400 }] }
    const { onPay } = setup({ cards: [paid] })
    const [december, november] = within(sectionOf('Visa')).getAllByRole('listitem')
    expect(december.textContent).toMatch(/Pago parcial el 08\/12\/2026/)
    expect(december.textContent).toMatch(/a otro dólar \(\$\s1\.400\) · todo en pesos: \$\s54\.000/)
    expect(december.textContent).toMatch(/Sin pagar: \$\s60\.000/)

    // Only the one without a payment carries the dot.
    expect(within(december).queryByTestId('missing-payment')).toBeNull()
    expect(within(november).getByTestId('missing-payment')).toBeTruthy()

    fireEvent.click(within(december).getByRole('button', { name: 'Editar pago' }))
    expect(onPay).toHaveBeenLastCalledWith(paid, '2026-12')
    fireEvent.click(within(november).getByRole('button', { name: 'Cargar pago' }))
    expect(onPay).toHaveBeenLastCalledWith(paid, '2026-11')
  })

  it('shows a statement in the table from its eye', () => {
    const { onView } = setup()
    const eye = screen.getByRole('button', { name: 'Ver el resumen de nov 26' })
    expect(eye.title).toBe('Ver resumen')
    fireEvent.click(eye)
    expect(onView).toHaveBeenCalledWith(visa, '2026-11')
  })

  it('closes with Escape and with the X', () => {
    const { onClose } = setup()
    fireEvent.keyDown(document, { key: 'Escape' })
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
    expect(onClose).toHaveBeenCalledTimes(2)
  })
})
