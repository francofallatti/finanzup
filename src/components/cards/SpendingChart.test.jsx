// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import SpendingChart from './SpendingChart.jsx'

// jsdom has no layout: the chart needs something to measure itself with.
beforeAll(() => {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
})
afterEach(() => {
  cleanup()
  localStorage.clear()
})

const TODAY = '2026-11-12'
const cards = [{ id: 'c1', name: 'Visa', limit: 1000000, color: '#60a5fa' }]
const expenses = [
  { id: 'e1', cardId: 'c1', date: '2026-10-01', description: 'Heladera', amount: 600000, installments: 6 },
  { id: 'e2', cardId: 'c1', date: '2026-11-05', description: 'Súper', amount: 30000, installments: 1 },
]
const setup = () => render(<SpendingChart expenses={expenses} cards={cards} today={TODAY} dollars={null} scope="Visa" />)
const pressed = () => screen.getAllByRole('button').find((button) => button.getAttribute('aria-pressed') === 'true').textContent

describe('SpendingChart', () => {
  it('starts by month, with what was paid and what is still to come', () => {
    setup()
    expect(pressed()).toBe('Mes')
    expect(screen.getByText(/Vencido hasta este mes/).textContent).toMatch(/230\.000/)
    expect(screen.getByText(/Por vencer/).textContent).toMatch(/400\.000/)
    expect(screen.getByText('· Visa')).toBeTruthy()
  })

  it('changes the view and remembers it on the next visit', () => {
    setup()
    fireEvent.click(screen.getByRole('button', { name: 'Día' }))
    expect(screen.getByText(/Comprado en 30 días/).textContent).toMatch(/30\.000/)
    cleanup()
    setup()
    expect(pressed()).toBe('Día')
  })

  it('goes back to the month when what was remembered is not a view', () => {
    localStorage.setItem('spending-view', 'week')
    setup()
    expect(pressed()).toBe('Mes')
  })
})
