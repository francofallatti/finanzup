// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import AutoBackupModal from './AutoBackupModal.jsx'

afterEach(cleanup)

const OFF = {
  on: false,
  dir: '',
  keep: 10,
  suggestions: [
    { name: 'Google Drive', dir: 'G:\\Mi unidad\\FinanzUp' },
    { name: 'Dropbox', dir: 'C:\\Usuario\\Dropbox\\FinanzUp' },
  ],
}

function open(state = OFF, onSave = vi.fn().mockResolvedValue()) {
  render(<AutoBackupModal state={state} onSave={onSave} onClose={() => {}} />)
  return onSave
}

describe('AutoBackupModal', () => {
  it('starts in the first folder found, and picks another with one click', () => {
    const onSave = open()
    expect(screen.getByLabelText('Carpeta').value).toBe('G:\\Mi unidad\\FinanzUp')
    fireEvent.click(screen.getByRole('button', { name: 'Dropbox' }))
    fireEvent.change(screen.getByLabelText('Cuántos guardar'), { target: { value: '5' } })
    fireEvent.click(screen.getByRole('button', { name: 'Activar' }))
    expect(onSave).toHaveBeenCalledWith({ dir: 'C:\\Usuario\\Dropbox\\FinanzUp', keep: 5 })
  })

  it('says why the folder could not be used', async () => {
    open(OFF, vi.fn().mockRejectedValue(new Error('No existe la carpeta X:\\.')))
    fireEvent.click(screen.getByRole('button', { name: 'Activar' }))
    await waitFor(() => expect(screen.getByText('No existe la carpeta X:\\.')).toBeTruthy())
  })

  it('does not save without a folder or with a count out of range', () => {
    open({ ...OFF, suggestions: [] })
    expect(screen.getByRole('button', { name: 'Activar' }).disabled).toBe(true)
    fireEvent.change(screen.getByLabelText('Carpeta'), { target: { value: 'D:\\Backups' } })
    fireEvent.change(screen.getByLabelText('Cuántos guardar'), { target: { value: '0' } })
    expect(screen.getByRole('button', { name: 'Activar' }).disabled).toBe(true)
  })

  it('turns it off after two clicks', () => {
    const onSave = open({ ...OFF, on: true, dir: 'D:\\Backups' })
    expect(screen.getByLabelText('Carpeta').value).toBe('D:\\Backups')
    fireEvent.click(screen.getByRole('button', { name: 'Apagar el backup automático' }))
    expect(onSave).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar: apagar' }))
    expect(onSave).toHaveBeenCalledWith({ dir: '' })
  })
})
