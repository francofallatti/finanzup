// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import AccountsHistory from './AccountsHistory.jsx'

// jsdom has no layout: the chart needs something to measure itself with.
beforeAll(() => {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
})
afterEach(cleanup)

const bank = { id: 'a1', name: 'Banco', color: '#60a5fa', currency: 'ARS', balance: 300000 }
const savings = { id: 'a2', name: 'Dólares', color: '#34d399', currency: 'USD', balance: 500 }
const broker = { id: 'a3', name: 'Broker', color: '#a78bfa', currency: 'USD', balance: 0, portfolio: 'stock' }
const transfers = [{ id: 't1', date: '2026-11-02', fromId: 'a1', toId: 'a2', amount: 150000, received: 100 }]

const setup = (props = {}) =>
  render(
    <AccountsHistory
      accounts={[bank, savings, broker]}
      transfers={transfers}
      entries={[]}
      today="2026-11-10"
      currency="ARS"
      rate={1500}
      rateName="oficial"
      {...props}
    />,
  )

describe('AccountsHistory', () => {
  it('names the accounts it draws, since when, and what it leaves out', () => {
    setup()
    expect(screen.getByRole('heading', { name: 'Historia del total' })).toBeTruthy()
    expect(screen.getByText('Desde el 01/11/2026')).toBeTruthy()
    const legend = screen.getByRole('list', { name: 'Las cuentas del gráfico' })
    expect(within(legend).getAllByRole('listitem').map((item) => item.textContent.trim())).toEqual(['Banco', 'Dólares', 'Total'])
    const note = screen.getByText(/Lo que tuvo cada cuenta/).textContent
    expect(note).toMatch(/Todo al dólar oficial de hoy/)
    expect(note).toMatch(/Sin Broker: la historia de lo atado al portfolio/)
  })

  it('leaves out the accounts in the other currency while there is no rate', () => {
    setup({ rate: null })
    const legend = screen.getByRole('list', { name: 'Las cuentas del gráfico' })
    expect(within(legend).getAllByRole('listitem')).toHaveLength(2)
    expect(screen.getByText(/Sin Dólares: todavía no hay cotización/)).toBeTruthy()
  })

  it('shows nothing while no account has a movement', () => {
    const { container } = setup({ transfers: [] })
    expect(container.firstChild).toBeNull()
  })
})
