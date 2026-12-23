// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import ChangelogModal from './ChangelogModal.jsx'

afterEach(cleanup)

const deleted = { id: 'm1', description: 'Verdulería', amount: 1500 }
const entries = [
  { at: '2026-12-21T17:06:00', action: 'delete', area: 'movements', text: 'Se borró el gasto «Verdulería»', item: deleted },
  { at: '2026-12-21T10:00:00', action: 'add', area: 'categories', text: 'Se agregó la categoría «Casa»' },
  { at: '2026-12-20T09:30:00', action: 'edit', area: 'cards', text: 'Se editó la tarjeta «Visa»: nombre: Visa → Visa Oro', before: { name: 'Visa' } },
]

describe('ChangelogModal', () => {
  it('lists the changes by day, the newest first, and shows how a deleted one was', async () => {
    render(<ChangelogModal load={vi.fn().mockResolvedValue(entries)} onClose={vi.fn()} />)
    expect(await screen.findByText('Se borró el gasto «Verdulería»')).toBeTruthy()
    const texts = screen.getAllByRole('listitem').map((item) => item.textContent)
    expect(texts[0]).toMatch(/^17:06Se borró/)
    expect(texts[2]).toMatch(/^09:30Se editó/)
    expect(screen.getAllByText('Ver cómo estaba')).toHaveLength(2)
    expect(screen.getByText(/description: Verdulería/)).toBeTruthy()
  })

  it('picks the kind of change and searches the text', async () => {
    render(<ChangelogModal load={vi.fn().mockResolvedValue(entries)} onClose={vi.fn()} />)
    await screen.findByText('Se borró el gasto «Verdulería»')
    fireEvent.click(screen.getByRole('button', { name: 'Borrados' }))
    expect(screen.getAllByRole('listitem')).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Todo' }))
    fireEvent.change(screen.getByLabelText('Buscar en el historial'), { target: { value: 'oro' } })
    expect(screen.getAllByRole('listitem')).toHaveLength(1)
    fireEvent.change(screen.getByLabelText('Buscar en el historial'), { target: { value: 'nada' } })
    expect(screen.getByText('Ningún cambio coincide.')).toBeTruthy()
  })
})
