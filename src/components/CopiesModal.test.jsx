// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import CopiesModal, { KEEP } from './CopiesModal.jsx'

afterEach(cleanup)

const COPIES = [
  { id: 'before-import-2026-03-10T14-30-00', reason: 'import', at: '2026-03-10T14:30:00', counts: { movements: 12, expenses: 3, accounts: 1 } },
  { id: 'before-reset-2026-03-01T09-00-00', reason: 'reset', at: '2026-03-01T09:00:00', counts: {} },
]

function open(props = {}) {
  const load = vi.fn().mockResolvedValue(COPIES)
  const onRestore = vi.fn().mockResolvedValue()
  const onDelete = vi.fn(async (ids) => COPIES.filter((copy) => !ids.includes(copy.id)))
  render(<CopiesModal load={load} onRestore={onRestore} onDelete={onDelete} onClose={() => {}} {...props} />)
  return { load, onRestore, onDelete }
}

describe('CopiesModal', () => {
  it('lists the copies with why each was kept and what it has', async () => {
    open()
    expect(await screen.findByText('Antes de importar de otra app')).toBeTruthy()
    expect(screen.getByText('12 movimientos, 3 gastos de tarjeta y 1 cuenta')).toBeTruthy()
    expect(screen.getByText('Antes de empezar de cero')).toBeTruthy()
    expect(screen.getByText('Sin datos')).toBeTruthy()
  })

  it('says so when there is none', async () => {
    open({ load: vi.fn().mockResolvedValue([]) })
    expect(await screen.findByText('Todavía no hay ninguna copia.')).toBeTruthy()
  })

  it('goes back to a copy after two clicks, and lists them again', async () => {
    const { load, onRestore } = open()
    const [button] = await screen.findAllByRole('button', { name: /Volver a la copia del/ })
    fireEvent.click(button)
    expect(onRestore).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar: reemplazar todo' }))
    expect(onRestore).toHaveBeenCalledWith('before-import-2026-03-10T14-30-00')
    expect(await screen.findByText(/los datos volvieron a como estaban/)).toBeTruthy()
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('shows why it could not go back', async () => {
    open({ onRestore: vi.fn().mockRejectedValue(new Error('No se puede volver: el archivo cards.json de esa copia está roto.')) })
    const [button] = await screen.findAllByRole('button', { name: /Volver a la copia del/ })
    fireEvent.click(button)
    fireEvent.click(button)
    expect(await screen.findByText(/cards.json de esa copia está roto/)).toBeTruthy()
  })

  it('deletes a copy after two clicks', async () => {
    const { onDelete } = open()
    fireEvent.click(await screen.findByRole('button', { name: /Borrar la copia del 01\/03\/2026/ }))
    expect(onDelete).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: '¿Borrar?' }))
    expect(onDelete).toHaveBeenCalledWith(['before-reset-2026-03-01T09-00-00'])
    expect(await screen.findByText(/se borró la copia/)).toBeTruthy()
    expect(screen.queryByText('Antes de empezar de cero')).toBeNull()
  })

  it('keeps only the newest ones, offered only when there are more', async () => {
    expect(screen.queryByRole('button', { name: /Dejar solo/ })).toBeNull()
    const many = Array.from({ length: KEEP + 2 }, (_, index) => ({
      id: `before-reset-2026-03-${String(20 - index).padStart(2, '0')}T09-00-00`,
      reason: 'reset',
      at: `2026-03-${String(20 - index).padStart(2, '0')}T09:00:00`,
      counts: {},
    }))
    const onDelete = vi.fn().mockResolvedValue(many.slice(0, KEEP))
    open({ load: vi.fn().mockResolvedValue(many), onDelete })
    fireEvent.click(await screen.findByRole('button', { name: `Dejar solo las ${KEEP} copias más nuevas` }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar: borrar 2' }))
    expect(onDelete).toHaveBeenCalledWith(many.slice(KEEP).map((copy) => copy.id))
    expect(await screen.findByText(/se borraron 2 copias/)).toBeTruthy()
  })
})
