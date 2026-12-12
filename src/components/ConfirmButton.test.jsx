// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import ConfirmButton from './ConfirmButton.jsx'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const setup = (props = {}) => {
  const onConfirm = vi.fn()
  render(
    <ConfirmButton onConfirm={onConfirm} confirmLabel="¿Borrar?" ariaLabel="Borrar el gasto" {...props}>
      x
    </ConfirmButton>,
  )
  return onConfirm
}

describe('ConfirmButton', () => {
  it('asks on the first click and runs on the second', () => {
    const onConfirm = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Borrar el gasto' }))
    expect(onConfirm).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: '¿Borrar?' }))
    expect(onConfirm).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'Borrar el gasto' })).toBeTruthy()
  })

  it('goes back by itself when the second click does not come', () => {
    vi.useFakeTimers()
    const onConfirm = setup()
    fireEvent.click(screen.getByRole('button'))
    act(() => vi.advanceTimersByTime(3000))
    fireEvent.click(screen.getByRole('button', { name: 'Borrar el gasto' }))
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('does nothing while disabled', () => {
    const onConfirm = setup({ disabled: true })
    fireEvent.click(screen.getByRole('button'))
    fireEvent.click(screen.getByRole('button'))
    expect(onConfirm).not.toHaveBeenCalled()
  })
})
