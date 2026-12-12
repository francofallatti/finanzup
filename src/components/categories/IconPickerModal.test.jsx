// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import IconPickerModal from './IconPickerModal.jsx'
import { CATEGORY_ICONS } from '../../utils/categories.js'

afterEach(cleanup)

const setup = () => {
  const onSelect = vi.fn()
  render(<IconPickerModal selected="car" onSelect={onSelect} onClose={vi.fn()} />)
  return { onSelect, search: screen.getByRole('searchbox', { name: 'Buscar un ícono' }) }
}
const options = () => screen.getAllByRole('button').filter((button) => button.className === 'icon-picker__option')

describe('IconPickerModal: the search', () => {
  it('starts with every icon, by theme, and the current one marked', () => {
    setup()
    expect(new Set(options().map((button) => button.title)).size).toBeGreaterThan(200)
    expect(options().length).toBeGreaterThanOrEqual(CATEGORY_ICONS.length)
    expect(screen.getByRole('button', { name: 'auto' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('group', { name: 'Transporte' })).toBeTruthy()
  })

  it('leaves the icons that answer to what is typed, and picks one', () => {
    const { onSelect, search } = setup()
    fireEvent.change(search, { target: { value: 'masco' } })
    expect(screen.queryByRole('group', { name: 'Transporte' })).toBeNull()
    expect(options().map((button) => button.title)).toEqual(
      expect.arrayContaining(['huella', 'perro', 'gato']),
    )
    fireEvent.click(screen.getByRole('button', { name: 'perro' }))
    expect(onSelect).toHaveBeenCalledWith('dog')
  })

  it('says so when no icon answers, and comes back when the search is cleared', () => {
    const { search } = setup()
    fireEvent.change(search, { target: { value: 'xyzzy' } })
    expect(options()).toEqual([])
    expect(screen.getByText('Ningún ícono coincide con «xyzzy».')).toBeTruthy()
    fireEvent.change(search, { target: { value: '' } })
    expect(options().length).toBeGreaterThan(200)
  })
})
