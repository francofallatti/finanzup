// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import MovementModal from './MovementModal.jsx'

afterEach(cleanup)

const categories = [{ id: 'food', name: 'Supermercado', kind: 'expense', icon: 'shopping-cart', color: '#34d399' }]
const accounts = [{ id: 'bank', name: 'Banco', currency: 'ARS' }]
const movement = {
  id: 'a',
  date: '2026-11-03',
  time: '10:15',
  type: 'expense',
  amount: 1500,
  description: 'Verdulería',
  categoryId: 'food',
  accountId: 'bank',
}

describe('MovementModal', () => {
  it('starts with all of the movement to duplicate and saves it as a new one', async () => {
    const onSubmit = vi.fn()
    render(
      <MovementModal categories={categories} accounts={accounts} copying={movement} today="2026-12-21" onSubmit={onSubmit} onClose={vi.fn()} />,
    )
    expect(screen.getByRole('heading', { name: 'Duplicar movimiento' })).toBeTruthy()
    fireEvent.submit(screen.getByRole('button', { name: 'Guardar' }).closest('form'))
    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalled())
    const [saved, options] = onSubmit.mock.calls[0]
    expect(saved).toMatchObject({ date: '2026-11-03', type: 'expense', amount: 1500, description: 'Verdulería', categoryId: 'food', accountId: 'bank' })
    expect(saved.id).not.toBe('a')
    expect(options.repeats).toBe(false)
  })
})
