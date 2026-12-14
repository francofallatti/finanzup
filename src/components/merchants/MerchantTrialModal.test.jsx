// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import MerchantTrialModal from './MerchantTrialModal.jsx'

afterEach(cleanup)

const merchants = [{ id: 'm1', name: 'Uber', patterns: ['UBER', 'UBR PENDING'] }]

describe('MerchantTrialModal', () => {
  it('says how a text of the statement would be saved', () => {
    render(<MerchantTrialModal merchants={merchants} onClose={vi.fn()} />)
    const type = (value) => fireEvent.change(screen.getByLabelText('Texto del resumen'), { target: { value } })

    expect(screen.getByRole('status').textContent).toMatch(/Pegá un texto/)
    type('PAYU*AR*UBER')
    expect(screen.getByRole('status').textContent).toBe('Se guarda como Uber, por «UBER».')
    type('CABIFY')
    expect(screen.getByRole('status').textContent).toMatch(/Ninguna lo toma/)
  })
})
