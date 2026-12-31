// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import AccountsHistory from './AccountsHistory.jsx'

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

  it('goes back to the first movement in the whole version, and says what each account moved', () => {
    const old = { id: 't0', date: '2025-06-10', fromId: 'a1', toId: 'a2', amount: 30000, received: 20 }
    setup({ transfers: [old, ...transfers], whole: true })
    const legend = () =>
      within(screen.getByRole('list', { name: 'Las cuentas del gráfico' }))
        .getAllByRole('listitem')
        .map((item) => item.textContent.replace(/\s+/g, ' ').trim())
    // A year, the usual: only the transfer of November is in it.
    expect(screen.getByText('Desde el 10/11/2025')).toBeTruthy()
    expect(legend()).toEqual(['Banco -$ 150.000', 'Dólares +$ 150.000', 'Total sin cambios'])

    fireEvent.click(screen.getByRole('button', { name: 'Todo' }))
    expect(screen.getByText('Desde el 09/06/2025')).toBeTruthy()
    expect(legend()[0]).toBe('Banco -$ 180.000')
    cleanup()
    setup({ transfers: [old, ...transfers], whole: true })
    expect(screen.getByRole('button', { name: 'Todo' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('offers no ranges longer than the history, nor any in the accounts screen', () => {
    setup({ whole: true })
    expect(screen.queryByRole('group', { name: 'Desde cuándo' })).toBeNull()
    cleanup()
    setup()
    expect(screen.queryByText(/sin cambios/)).toBeNull()
  })

  it('shows nothing while no account has a movement', () => {
    const { container } = setup({ transfers: [] })
    expect(container.firstChild).toBeNull()
  })
})
