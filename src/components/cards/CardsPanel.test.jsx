// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import CardsPanel from './CardsPanel.jsx'
import { TODAY, dollars, expenses, master, visa } from './cardFixtures.js'
import { cardUsage, totalUsage } from '../../utils/cards.js'

afterEach(cleanup)

// The cards come to the panel with their usage, as the screen passes them.
const setup = ({ cards = [visa, master], list = expenses, ...props } = {}) => {
  const handlers = {
    onSelect: vi.fn(),
    onAdd: vi.fn(),
    onManage: vi.fn(),
    onPay: vi.fn(),
    onOpenHistory: vi.fn(),
  }
  const usage = cardUsage(cards, list, TODAY, dollars).map((card) => ({
    ...card,
    expenseCount: list.filter((expense) => expense.cardId === card.id).length,
  }))
  render(<CardsPanel cards={usage} total={totalUsage(cards, list, TODAY, dollars)} selectedId={null} {...handlers} {...props} />)
  return { ...handlers, usage }
}

describe('CardsPanel', () => {
  it('offers to add the first card when there is none', () => {
    const { onAdd } = setup({ cards: [], list: [] })
    expect(screen.getByText(/Todavía no hay tarjetas/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Agregar tarjeta/ }))
    expect(onAdd).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('button', { name: /Resúmenes/ })).toBeNull()
  })

  it('measures the limit of all the cards, dollars included', () => {
    setup()
    // 100.000 + US$10 at 1.500 + 50.000, of 1.500.000.
    const meter = screen.getByRole('meter', { name: 'Límite total' })
    expect(meter.getAttribute('aria-valuenow')).toBe('11')
    expect(screen.getByText('Disponible').nextSibling.textContent).toMatch(/1\.335\.000/)
  })

  it('narrows the meter and the numbers to the chosen card', () => {
    setup({ selectedId: 'c2' })
    expect(screen.getByRole('meter', { name: 'Master' }).getAttribute('aria-valuenow')).toBe('10')
    expect(screen.getByText('Disponible · Master').nextSibling.textContent).toMatch(/450\.000/)
  })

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

  it('shows a paid statement as paid, with what a part left', () => {
    const paid = { ...visa, payments: [{ month: '2026-12', date: '2026-12-08', pesos: 40000, usd: 10, dollar: 'card', rate: 1400 }] }
    setup({ cards: [paid, master] })
    const toPay = screen.getByRole('list', { name: 'Resúmenes para pagar' })
    expect(toPay.textContent).toMatch(/pago parcial el 08\/12/)
    expect(toPay.textContent).toMatch(/Sin pagar: \$\s60\.000/)
    expect(toPay.textContent).toMatch(/al dólar tarjeta de \$\s1\.400/)
    expect(within(toPay).getByRole('button', { name: 'Editar pago' })).toBeTruthy()
    expect(screen.getByText(/Saldo financiado/).textContent).toMatch(/60\.000/)
  })

  it('marks the gear while a statement still has estimated dates', () => {
    setup()
    expect(screen.getByTestId('settings-pending')).toBeTruthy()
    expect(screen.queryByText(/fechas estimadas\./)).toBeNull()
    cleanup()

    const real = [{ month: '2026-12', closing: '2026-12-05', due: '2026-12-20' }, { month: '2027-01', closing: '2027-01-05', due: '2027-01-20' }]
    setup({ cards: [{ ...visa, statements: real }, master] })
    expect(screen.queryByTestId('settings-pending')).toBeNull()
  })

  it('opens the cards to manage with the gear next to the statements', () => {
    const { onManage } = setup()
    expect(screen.queryByRole('button', { name: 'Editar Visa' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Configuración de tarjetas' }))
    expect(onManage).toHaveBeenCalledTimes(1)
  })

  it('goes through the cards with the buttons under the card: all, each one, and all again', () => {
    const { onSelect } = setup()
    expect(screen.getByText('Todas las tarjetas')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Tarjeta siguiente' }))
    expect(onSelect).toHaveBeenLastCalledWith('c1')
    fireEvent.click(screen.getByRole('button', { name: 'Tarjeta anterior' }))
    expect(onSelect).toHaveBeenLastCalledWith('c2')
  })

  it('says which card is on top, and goes back to all after the last one', () => {
    const { onSelect } = setup({ selectedId: 'c2' })
    expect(screen.getByText('Master · 2 de 2')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Tarjeta siguiente' }))
    expect(onSelect).toHaveBeenLastCalledWith('all')
    fireEvent.click(screen.getByRole('button', { name: 'Tarjeta anterior' }))
    expect(onSelect).toHaveBeenLastCalledWith('c1')
  })

  it('has nowhere to go with a single card', () => {
    setup({ cards: [visa] })
    expect(screen.queryByRole('button', { name: 'Tarjeta siguiente' })).toBeNull()
  })

  it('turns the meter red from 90% of the limit, and opens the past statements', () => {
    const big = { id: 'e9', cardId: 'c2', date: '2026-12-02', description: 'Notebook', amount: 420000, installments: 1 }
    const { onOpenHistory } = setup({ list: [...expenses, big], selectedId: 'c2' })
    expect(screen.getByRole('meter', { name: 'Master' }).className).toMatch(/is-full/)
    fireEvent.click(screen.getByRole('button', { name: /Resúmenes/ }))
    expect(onOpenHistory).toHaveBeenCalledTimes(1)
  })

  it('passes to the next card when the one on top is dragged far enough to the left', () => {
    const { onSelect } = setup()
    const top = screen.getByRole('group', { name: /Visa: deslizá/ })
    fireEvent.pointerDown(top, { clientX: 200, button: 0 })
    fireEvent.pointerMove(top, { clientX: 180 })
    fireEvent.pointerUp(top)
    expect(onSelect).not.toHaveBeenCalled()

    fireEvent.pointerDown(top, { clientX: 200, button: 0 })
    fireEvent.pointerMove(top, { clientX: 80 })
    fireEvent.pointerUp(top)
    expect(onSelect).toHaveBeenLastCalledWith('c1')
  })

  it('goes back with a drag to the right, and with the arrow keys', () => {
    const { onSelect } = setup({ selectedId: 'c2' })
    const top = screen.getByRole('group', { name: /Master: deslizá/ })
    fireEvent.pointerDown(top, { clientX: 100, button: 0 })
    fireEvent.pointerMove(top, { clientX: 220 })
    fireEvent.pointerUp(top)
    expect(onSelect).toHaveBeenLastCalledWith('c1')
    fireEvent.keyDown(top, { key: 'ArrowRight' })
    expect(onSelect).toHaveBeenLastCalledWith('all')
  })

  it('draws the mark of each card, from its network or from its name', () => {
    setup({ cards: [visa, { ...master, name: 'La del banco', network: 'amex' }] })
    expect(screen.getByRole('img', { name: 'Visa' })).toBeTruthy()
    expect(screen.getByRole('img', { name: 'American Express', hidden: true })).toBeTruthy()
  })
})
