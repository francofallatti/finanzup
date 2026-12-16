// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import CopiesModal from './CopiesModal.jsx'

afterEach(cleanup)

const COPIES = [
  { id: 'before-import-2026-03-10T14-30-00', reason: 'import', at: '2026-03-10T14:30:00', counts: { movements: 12, expenses: 3, accounts: 1 } },
  { id: 'before-reset-2026-03-01T09-00-00', reason: 'reset', at: '2026-03-01T09:00:00', counts: {} },
]

function open(props = {}) {
  const load = vi.fn().mockResolvedValue(COPIES)
  const onRestore = vi.fn().mockResolvedValue()
  render(<CopiesModal load={load} onRestore={onRestore} onClose={() => {}} {...props} />)
  return { load, onRestore }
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
})
