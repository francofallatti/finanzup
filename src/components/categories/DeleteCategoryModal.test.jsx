// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import DeleteCategoryModal from './DeleteCategoryModal.jsx'

afterEach(cleanup)

const services = { id: 'k1', name: 'Servicios', color: '#facc15', icon: 'zap', kind: 'expense' }
const power = { id: 'k2', name: 'Luz', color: '#facc15', icon: 'zap', kind: 'expense', parentId: 'k1' }
const food = { id: 'k3', name: 'Comida', color: '#4ade80', icon: 'utensils', kind: 'expense' }

const setup = (category, categories) => {
  const onConfirm = vi.fn().mockResolvedValue()
  render(<DeleteCategoryModal category={category} count={3} categories={categories} onConfirm={onConfirm} onClose={() => {}} />)
  return { onConfirm }
}
const remove = () => fireEvent.click(screen.getByRole('button', { name: 'Quitar categoría' }))

describe('DeleteCategoryModal', () => {
  it('does not remove a category until its expenses have another to go to', async () => {
    const { onConfirm } = setup(food, [services, power, food])
    expect(screen.queryByRole('option', { name: 'Sin categoría' })).toBeNull()
    remove()
    expect(screen.getByText('Elegí a qué categoría pasan.')).toBeTruthy()
    expect(onConfirm).not.toHaveBeenCalled()

    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'k1' } })
    expect(screen.getByText(/Los 3 gastos pasan a Servicios/)).toBeTruthy()
    remove()
    await waitFor(() => expect(onConfirm).toHaveBeenCalledWith('k1'))
  })

  it('starts the expenses of a subcategory going to its category', async () => {
    const { onConfirm } = setup(power, [services, power, food])
    expect(screen.getByRole('combobox').value).toBe('k1')
    remove()
    await waitFor(() => expect(onConfirm).toHaveBeenCalledWith('k1'))
  })

  it('sends them to the fallback category when it is the last one of its kind', async () => {
    const { onConfirm } = setup(food, [food])
    expect(screen.queryByRole('combobox')).toBeNull()
    expect(screen.getByText(/no hay otra categoría a la que pasarlos: pasan a «Otros»/)).toBeTruthy()
    remove()
    await waitFor(() => expect(onConfirm).toHaveBeenCalledWith(null))
  })
})
