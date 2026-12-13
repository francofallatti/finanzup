// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import SpendingLimit from './SpendingLimit.jsx'
import { TODAY, dollars, expenses, master, visa } from './cardFixtures.js'
import { monthOf, monthPurchases, spendingProgress } from '../../utils/cards.js'

afterEach(cleanup)

// December's purchases of the fixtures: only the one made with Master.
const spent = monthPurchases(expenses, monthOf(TODAY), TODAY, [visa, master], dollars)
const setup = (limit) => {
  const onEdit = vi.fn()
  render(<SpendingLimit progress={limit && spendingProgress(spent, limit)} month="dic 26" onEdit={onEdit} />)
  return onEdit
}

describe('SpendingLimit', () => {
  it('offers to set a limit while there is none', () => {
    const onEdit = setup(null)
    expect(screen.getByText('Límite de gasto mensual.')).toBeTruthy()
    expect(screen.queryByRole('img')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Definir' }))
    expect(onEdit).toHaveBeenCalledTimes(1)
  })

  it('shows how much of the limit the month took and what is left', () => {
    const onEdit = setup(200000)
    expect(screen.getByRole('img', { name: '25% del límite de gasto de dic 26' })).toBeTruthy()
    expect(screen.getByText(/de \$\s?200\.000/)).toBeTruthy()
    expect(screen.getByText(/^Quedan \$\s?150\.000/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Editar' }))
    expect(onEdit).toHaveBeenCalledTimes(1)
  })

  it('says by how much it went over', () => {
    setup(40000)
    expect(screen.getByRole('img', { name: '125% del límite de gasto de dic 26' })).toBeTruthy()
    expect(screen.getByText(/^Te pasaste por \$\s?10\.000/)).toBeTruthy()
  })
})
