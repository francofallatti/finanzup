// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import MonthlyChart from './MonthlyChart.jsx'

// jsdom has no layout: the chart needs something to measure itself with.
beforeAll(() => {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
})
afterEach(cleanup)

const movement = (fields) => ({ id: 'm', type: 'expense', amount: 100, description: 'x', ...fields })

describe('MonthlyChart', () => {
  it('says what was saved in the months that have movements, and per month', () => {
    const movements = [
      movement({ date: '2026-10-05', type: 'income', amount: 1000 }),
      movement({ date: '2026-10-20', amount: 400 }),
      movement({ date: '2026-11-03', type: 'income', amount: 1000 }),
      movement({ date: '2026-11-09', amount: 1200 }),
    ]
    render(<MonthlyChart movements={movements} month="2026-11" />)
    expect(screen.getByRole('heading', { name: 'Evolución por mes' })).toBeTruthy()
    expect(screen.getByText(/Ahorro de estos 2 meses/).textContent).toMatch(/\$\s400 · \$\s200 por mes/)
  })

  it('shows a loss in the months as a negative saving', () => {
    render(<MonthlyChart movements={[movement({ date: '2026-11-09', amount: 1200 })]} month="2026-11" />)
    expect(screen.getByText(/Ahorro de este mes/).textContent).toMatch(/−\$\s1\.200/)
  })

  it('has nothing to draw without movements in those months', () => {
    render(<MonthlyChart movements={[movement({ date: '2025-01-09' })]} month="2026-11" />)
    expect(screen.getByText('Todavía no hay movimientos en estos meses.')).toBeTruthy()
  })
})
