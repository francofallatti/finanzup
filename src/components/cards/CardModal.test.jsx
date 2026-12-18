// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import CardModal from './CardModal.jsx'
import { TODAY, expenses, visa } from './cardFixtures.js'
import { estimatedStatements } from '../../utils/cards.js'

afterEach(() => {
  cleanup()
  localStorage.clear()
})

const setup = (props = {}) => {
  const onSubmit = vi.fn().mockResolvedValue()
  const onClose = vi.fn()
  render(<CardModal usedColors={[]} expenses={expenses} today={TODAY} onSubmit={onSubmit} onClose={onClose} {...props} />)
  return { onSubmit, onClose }
}
const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
const saved = async (onSubmit) => {
  await waitFor(() => expect(onSubmit).toHaveBeenCalled())
  return onSubmit.mock.calls[0][0]
}
// The block of the statement of a month ('dic 26'), with its two dates.
const statementOf = (month) => screen.getByText(`Resumen de ${month}`, { exact: false }).closest('.statement')

describe('CardModal', () => {
  it('shows only the dates of a card, and saves the rest of it as it was', async () => {
    const { onSubmit } = setup({ editing: visa, only: 'dates' })
    expect(screen.getByRole('heading', { name: 'Fechas de Visa' })).toBeTruthy()
    expect(screen.queryByLabelText('Nombre')).toBeNull()
    expect(screen.queryByLabelText('Marca')).toBeNull()
    expect(screen.getByLabelText('Día de cierre').value).toBe('5')
    fireEvent.change(within(statementOf('dic 26')).getByLabelText('Vence'), { target: { value: '2026-12-22' } })
    save()
    const card = await saved(onSubmit)
    expect(card).toMatchObject({ id: 'c1', name: 'Visa', limit: 1000000, color: '#60a5fa', last4: '0042' })
    // January, the open one, was left as estimated: saving confirms it as it is.
    expect(card.statements).toEqual([
      { month: '2026-12', closing: '2026-12-05', due: '2026-12-22' },
      { month: '2027-01', closing: '2027-01-05', due: '2027-01-20' },
    ])
  })

  it('confirms the estimated dates when saving without touching them', async () => {
    const { onSubmit } = setup({ editing: visa, only: 'dates' })
    const card = await (save(), saved(onSubmit))
    expect(card.statements).toEqual([
      { month: '2026-12', closing: '2026-12-05', due: '2026-12-20' },
      { month: '2027-01', closing: '2027-01-05', due: '2027-01-20' },
    ])
    expect(estimatedStatements(card, TODAY)).toEqual([])
  })

  it('does not save without a name, a limit, the 4 digits or both days', () => {
    const { onSubmit } = setup()
    save()
    expect(screen.getByText('Ponele un nombre a la tarjeta.')).toBeTruthy()
    type('Nombre', 'Visa')
    save()
    expect(screen.getByText('El límite debe ser mayor a 0.')).toBeTruthy()
    type('Límite (ARS)', '1000000')
    save()
    expect(screen.getByText('Cargá los últimos 4 dígitos de la tarjeta.')).toBeTruthy()
    type('Últimos 4 dígitos', '12a')
    save()
    expect(screen.getByText('Cargá los últimos 4 dígitos de la tarjeta.')).toBeTruthy()
    type('Últimos 4 dígitos', '1234')
    save()
    expect(screen.getByText(/Cargá el día de cierre y el de vencimiento/)).toBeTruthy()
    type('Día de cierre', '25')
    save()
    expect(screen.getByText(/Cargá el día de cierre y el de vencimiento/)).toBeTruthy()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('saves a new card with what was filled in, and a color of its own', async () => {
    const { onSubmit } = setup({ usedColors: ['#f87171'] })
    type('Nombre', '  Visa Banco ')
    type('Límite (ARS)', '1500000.5')
    type('Últimos 4 dígitos', '1234')
    type('Día de cierre', '25')
    type('Día de vencimiento', '5')
    const card = await (save(), saved(onSubmit))
    expect(card).toMatchObject({ name: 'Visa Banco', limit: 1500000.5, last4: '1234', closingDay: 25, dueDay: 5 })
    expect(card.id).toBeTruthy()
    expect(card.color).toMatch(/^#[0-9a-f]{6}$/)
    expect(card.color).not.toBe('#f87171')
  })

  it('starts a new card with the dollar chosen in the settings, and a saved one with its own', () => {
    setup()
    expect(screen.getByLabelText('Gastos en dólares').value).toBe('card')
    cleanup()

    localStorage.setItem('new-card-dollar', 'official')
    setup()
    expect(screen.getByLabelText('Gastos en dólares').value).toBe('official')
    cleanup()

    setup({ editing: visa })
    expect(screen.getByLabelText('Gastos en dólares').value).toBe('card')
  })

  it('saves the digits, the days and the dollar of the card', async () => {
    const { onSubmit } = setup()
    type('Nombre', 'Master')
    type('Límite (ARS)', '800000')
    type('Últimos 4 dígitos', '0042')
    type('Día de cierre', '25')
    type('Día de vencimiento', '5')
    type('Gastos en dólares', 'official')
    fireEvent.click(screen.getByRole('button', { name: '#a78bfa' }))
    expect(await (save(), saved(onSubmit))).toMatchObject({
      name: 'Master',
      last4: '0042',
      closingDay: 25,
      dueDay: 5,
      dollar: 'official',
      color: '#a78bfa',
    })
  })

  it('shows the statements around today once it has both days, estimated', () => {
    setup()
    expect(screen.queryByText('Fechas de cada resumen')).toBeNull()
    type('Día de cierre', '5')
    type('Día de vencimiento', '20')
    expect(screen.getByText('Fechas de cada resumen')).toBeTruthy()
    for (const month of ['nov 26', 'dic 26', 'ene 27']) expect(statementOf(month).textContent).toMatch(/estimado/)
    expect(within(statementOf('dic 26')).getByLabelText('Cierra').value).toBe('2026-12-05')
    expect(within(statementOf('dic 26')).getByLabelText('Vence').value).toBe('2026-12-20')
  })

  it('keeps the real dates of a statement, and estimates it again on demand', async () => {
    const { onSubmit } = setup({ editing: visa })
    expect(screen.getByRole('heading', { name: 'Editar tarjeta' })).toBeTruthy()
    fireEvent.change(within(statementOf('dic 26')).getByLabelText('Cierra'), { target: { value: '2026-12-07' } })
    expect(within(statementOf('dic 26')).getByRole('button', { name: 'Volver a estimar' })).toBeTruthy()
    fireEvent.change(within(statementOf('ene 27')).getByLabelText('Vence'), { target: { value: '2027-01-22' } })
    fireEvent.click(within(statementOf('ene 27')).getByRole('button', { name: 'Volver a estimar' }))
    expect(statementOf('ene 27').textContent).toMatch(/estimado/)

    const card = await (save(), saved(onSubmit))
    // January went back to its estimate, and saving confirms it there.
    expect(card.statements).toEqual([
      { month: '2026-12', closing: '2026-12-07', due: '2026-12-20' },
      { month: '2027-01', closing: '2027-01-05', due: '2027-01-20' },
    ])
    expect(card).toMatchObject({ id: 'c1', name: 'Visa', closingDay: 5, dueDay: 20, last4: '0042' })
  })

  it('does not take a statement that falls due before it closes', () => {
    const { onSubmit } = setup({ editing: visa })
    fireEvent.change(within(statementOf('dic 26')).getByLabelText('Vence'), { target: { value: '2026-12-01' } })
    save()
    expect(screen.getByText(/Revisá el resumen de dic 26/)).toBeTruthy()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('leaves the statements already closed where they were when the days change', async () => {
    const { onSubmit } = setup({ editing: visa })
    type('Día de cierre', '15')
    expect(screen.getByText(/los que ya cerraron conservan sus fechas/)).toBeTruthy()
    // December closed the 5th, before today: it keeps that. January follows the new day.
    expect(within(statementOf('dic 26')).getByLabelText('Cierra').value).toBe('2026-12-05')
    expect(within(statementOf('ene 27')).getByLabelText('Cierra').value).toBe('2027-01-15')

    const card = await (save(), saved(onSubmit))
    expect(card.closingDay).toBe(15)
    expect(card.statements).toContainEqual({ month: '2026-12', closing: '2026-12-05', due: '2026-12-20' })
    // The open one is confirmed with the new day, as the form showed it.
    expect(card.statements).toContainEqual({ month: '2027-01', closing: '2027-01-15', due: '2027-01-20' })
    expect(card.statements.every((statement) => statement.month <= '2027-01')).toBe(true)
  })

  it('shows the older statements on demand, back to the first expense of the card', () => {
    const old = { id: 'e0', cardId: 'c1', date: '2026-06-10', description: 'Campera', amount: 90000, installments: 1 }
    setup({ editing: visa, expenses: [old, ...expenses] })
    expect(screen.queryByText('Resumen de oct 26', { exact: false })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Ver resúmenes anteriores' }))
    expect(statementOf('oct 26')).toBeTruthy()
    expect(statementOf('ago 26')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Ver resúmenes anteriores' }))
    // The purchase of June 10th went on the statement that closed July 5th: nothing older.
    expect(statementOf('jul 26')).toBeTruthy()
    expect(screen.queryByText('Resumen de jun 26', { exact: false })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Ver resúmenes anteriores' })).toBeNull()
  })

  it('keeps the payments of the card, which are not loaded here, and says why it could not be saved', async () => {
    const payments = [{ month: '2026-11', date: '2026-11-18' }]
    const onSubmit = vi.fn().mockRejectedValue(new Error('Datos inválidos'))
    setup({ editing: { ...visa, payments }, onSubmit })
    save()
    expect(await screen.findByText('Datos inválidos')).toBeTruthy()
    expect(onSubmit.mock.calls[0][0].payments).toEqual(payments)
  })
})
