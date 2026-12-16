// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import ExternalImportModal from './ExternalImportModal.jsx'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-03-20T12:00'))
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const MOVEMENT_HEADER = ['Date and time', 'Category', 'Account', 'Amount in default currency', 'Default currency', 'Amount in account currency', 'Account currency', 'Transaction amount in transaction currency', 'Transaction currency', 'Tags', 'Comment']
const TRANSFER_HEADER = ['Date and time', 'Outgoing', 'Incoming', 'Amount in outgoing currency', 'Outgoing currency', 'Amount in incoming currency', 'Incoming currency', 'Comment']
// The number Excel keeps for a day.
const serial = (day) => Date.parse(day) / 86400000 + 25569
const row = (day, category, account, amount, tags = '', comment = '') => [serial(day), category, account, amount, 'ARS', amount, 'ARS', '', '', tags, comment]

// A small export: three expenses (one of an account the app doesn't have, in a category it
// doesn't have either), a salary and a purchase of dollars.
const SHEETS = [
  {
    name: 'Expenses',
    rows: [
      ['expenses list'],
      MOVEMENT_HEADER,
      row('2026-03-10', 'Supermercado', 'Banco', 5000, '', 'Verdulería'),
      row('2026-03-08', 'Servicios', 'Banco', 80000, 'Depto', 'Expensas'),
      row('2026-02-15', 'Viajes', 'Sobre', 1200, '', 'Peaje'),
    ],
  },
  { name: 'Income', rows: [['income list'], MOVEMENT_HEADER, row('2026-03-01', 'Sueldo', 'Banco', 900000)] },
  { name: 'Transfers', rows: [['transfers list'], TRANSFER_HEADER, [serial('2026-03-03'), 'Banco', 'Dólares', 150000, 'ARS', 100, 'USD', '']] },
]

const current = (overrides = {}) => ({
  categories: [
    { id: 'super', name: 'Supermercado', color: '#111111', icon: 'tag', kind: 'expense' },
    { id: 'servicios', name: 'Servicios', color: '#222222', icon: 'tag', kind: 'expense' },
    { id: 'depto', name: 'Depto', color: '#333333', icon: 'tag', kind: 'expense', parentId: 'servicios' },
    { id: 'sueldo', name: 'Sueldo', color: '#555555', icon: 'tag', kind: 'income' },
  ],
  merchants: [],
  accounts: [
    { id: 'banco', name: 'Banco', color: '#666666', currency: 'ARS', balance: 1000 },
    { id: 'usd', name: 'Dólares', color: '#777777', currency: 'USD', balance: 0 },
  ],
  transfers: [],
  movements: [],
  repeating: [],
  cards: [],
  cardExpenses: [],
  ...overrides,
})

// Opens the form and reads the file.
async function open(overrides, readFile = vi.fn().mockResolvedValue(SHEETS)) {
  const onImport = vi.fn().mockResolvedValue()
  const { container } = render(<ExternalImportModal current={current(overrides)} readFile={readFile} onImport={onImport} onClose={() => {}} />)
  fireEvent.change(container.querySelector('input[type=file]'), { target: { files: [new File(['x'], 'export.xlsx')] } })
  await waitFor(() => expect(readFile).toHaveBeenCalled())
  return { onImport }
}

const choose = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const next = () => fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
// Maps what the file has that the app doesn't, up to the last view.
async function toReview() {
  await screen.findByText(/4 movimientos y 1 transferencia/)
  choose(/Categoría para Viajes/, '__new__')
  next()
  choose('Cuenta para Sobre', '__ignore__')
  next()
}

describe('ExternalImportModal', () => {
  it('says what a file that it cannot read has', async () => {
    await open({}, vi.fn().mockRejectedValue(new Error('El archivo no es un .xlsx')))
    expect(await screen.findByText('El archivo no es un .xlsx')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Siguiente' })).toBeNull()
  })

  it('does not go on until every category and every account has where to go', async () => {
    await open()
    const blocked = await screen.findByRole('button', { name: 'Falta elegir 1 categoría' })
    expect(blocked.disabled).toBe(true)
    // The ones with the name of one of the app start on it, and a tag on the subcategory
    // with its name.
    expect(screen.getByLabelText(/Categoría para Supermercado/).value).toBe('super')
    expect(screen.getByLabelText('Categoría para el tag Depto en Servicios').value).toBe('depto')

    choose(/Categoría para Viajes/, '__new__')
    next()
    expect(screen.getByRole('button', { name: 'Falta elegir 1 cuenta' }).disabled).toBe(true)
    expect(screen.getByLabelText('Cuenta para Banco').value).toBe('banco')
    // An account is offered only the ones in its currency.
    expect([...screen.getByLabelText('Cuenta para Sobre').options].map((option) => option.value)).toEqual(['', '__new__', '__ignore__', 'banco'])
  })

  it('imports what is left, each account with what was chosen for it', async () => {
    const { onImport } = await open()
    await toReview()
    expect(screen.getByText(/1 movimiento es de una cuenta ignorada/)).toBeTruthy()
    // An account with something keeps what it has; an empty one takes the history.
    expect(screen.getByLabelText('Con cuánto queda Banco').value).toBe('today')
    expect(screen.getByLabelText('Con cuánto queda Dólares').value).toBe('history')

    fireEvent.click(screen.getByRole('button', { name: 'Importar 3 movimientos' }))
    await screen.findByText(/se importaron 3 movimientos y 1 transferencia/)
    const [built] = onImport.mock.calls[0]
    expect(built.full.movements.movements.map(({ description, categoryId, accountId }) => [description, categoryId, accountId])).toEqual([
      ['Sueldo', 'sueldo', 'banco'],
      ['Expensas', 'depto', 'banco'],
      ['Verdulería', 'super', 'banco'],
    ])
    expect(built.full.accounts.transfers).toMatchObject([{ fromId: 'banco', toId: 'usd', amount: 150000, received: 100 }])
    // The history adds 665.000 to the bank, which still shows its 1.000.
    expect(built.full.accounts.accounts.map(({ id, balance }) => [id, balance])).toEqual([
      ['banco', -664000],
      ['usd', 0],
    ])
  })

  it('asks for the amount when an account is left with another one', async () => {
    const { onImport } = await open()
    await toReview()
    choose('Con cuánto queda Banco', 'custom')
    expect(screen.getByRole('button', { name: 'Falta un monto' }).disabled).toBe(true)
    fireEvent.change(screen.getByLabelText('Monto con el que queda Banco'), { target: { value: '2000' } })
    fireEvent.click(screen.getByRole('button', { name: 'Importar 3 movimientos' }))
    await waitFor(() => expect(onImport).toHaveBeenCalled())
    expect(onImport.mock.calls[0][0].full.accounts.accounts[0]).toMatchObject({ id: 'banco', balance: -663000 })
  })

  it('leaves unticked the expense that looks like one loaded by hand', async () => {
    const movement = { id: 'm1', date: '2026-03-10', type: 'expense', amount: 5000, description: 'Verdu', categoryId: 'super', accountId: 'banco' }
    await open({ movements: [movement] })
    await toReview()
    const box = screen.getByLabelText(/Importar Verdulería/)
    expect(box.checked).toBe(false)
    expect(screen.getByRole('button', { name: 'Importar 2 movimientos' })).toBeTruthy()
    fireEvent.click(box)
    expect(screen.getByRole('button', { name: 'Importar 3 movimientos' })).toBeTruthy()
  })

  it('narrows the file to the days chosen', async () => {
    const { onImport } = await open()
    await screen.findByText(/4 movimientos y 1 transferencia/)
    // March on: the expense of February goes, and with it its category and its account.
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-03-01' } })
    expect(screen.getByText(/3 movimientos y 1 transferencia de 4 y 1/)).toBeTruthy()
    expect(screen.queryByLabelText(/Categoría para Viajes/)).toBeNull()

    fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: '2026-03-05' } })
    expect(screen.getByText(/1 movimiento y 1 transferencia de 4 y 1/)).toBeTruthy()
    next()
    expect(screen.queryByLabelText('Cuenta para Sobre')).toBeNull()
    next()
    fireEvent.click(screen.getByRole('button', { name: 'Importar 1 movimiento' }))
    await waitFor(() => expect(onImport).toHaveBeenCalled())
    expect(onImport.mock.calls[0][0].movements.map(({ description }) => description)).toEqual(['Sueldo'])
  })

  it('says so when there is nothing in those days, and goes back to all of them', async () => {
    await open()
    await screen.findByText(/4 movimientos y 1 transferencia/)
    fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: '2026-01-31' } })
    expect(screen.getByRole('button', { name: 'No hay nada en esas fechas' }).disabled).toBe(true)
    expect(screen.getByText(/no tiene movimientos ni transferencias entre esas fechas/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Todas las fechas' }))
    expect(screen.getByRole('button', { name: 'Falta elegir 1 categoría' })).toBeTruthy()
  })
})
