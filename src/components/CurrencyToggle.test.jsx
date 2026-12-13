// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import CurrencyToggle from './CurrencyToggle.jsx'

afterEach(cleanup)

const rates = { ccl: 1500, official: 1000, mep: 1400, blue: 1450, updatedAt: Date.UTC(2026, 11, 10, 15) }

describe('CurrencyToggle', () => {
  it('shows the CCL to start with, only in pesos', () => {
    const onChange = vi.fn()
    const { rerender } = render(<CurrencyToggle currency="USD" rates={rates} onChange={onChange} />)
    expect(screen.queryByText(/Dólar CCL/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'ARS' }))
    expect(onChange).toHaveBeenCalledWith('ARS')

    rerender(<CurrencyToggle currency="ARS" rates={rates} onChange={onChange} />)
    expect(screen.getByText(/^Dólar CCL \$\s?1\.500/)).toBeTruthy()
  })

  it('shows the dollar it is told to, as the accounts do with the one chosen in the settings', () => {
    render(<CurrencyToggle currency="ARS" rates={rates} onChange={vi.fn()} kind="blue" name="blue" />)
    expect(screen.getByText(/^Dólar blue \$\s?1\.450/)).toBeTruthy()
  })

  it('says so when that dollar has no rate', () => {
    render(<CurrencyToggle currency="ARS" rates={{ ...rates, mep: null }} onChange={vi.fn()} kind="mep" name="MEP" />)
    expect(screen.getByText('No se pudo cargar el dólar MEP')).toBeTruthy()
  })
})
