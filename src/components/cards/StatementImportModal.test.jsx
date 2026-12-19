// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import StatementImportModal from './StatementImportModal.jsx'

afterEach(cleanup)

const TODAY = '2026-06-01'
const at = (y, x, text, right = x + text.length * 5) => ({ text, x, right, y })

// A small Visa statement: two purchases and a tax.
const page = [
  at(60, 23, 'Tarjeta Crédito VISA'),
  ...['01-May-26', '09-May-26', '28-May-26', '08-Jun-26', '25-Jun-26', '06-Jul-26'].map((day, index) =>
    at(100, 227 + index * 57, day),
  ),
  at(250, 23, 'FECHA'),
  at(250, 88, 'REFERENCIA'),
  at(250, 320, 'CUOTA', 349),
  at(250, 365, 'COMPROBANTE'),
  at(250, 467, 'PESOS', 494),
  at(250, 542, 'DÓLARES', 580),
  at(270, 23, '02-05-26'),
  at(270, 86, 'PAYU*AR*TAXI'),
  at(270, 364, '004411'),
  at(270, 461, '2.300,00', 494),
  at(285, 23, '03-05-26'),
  at(285, 86, 'KIOSCO LA ESQUINA'),
  at(285, 364, '512300'),
  at(285, 452, '4.500,50', 495),
  at(300, 23, '28-05-26'),
  at(300, 86, 'DB.RG 5617 30%'),
  at(300, 462, '300,00', 494),
]

const visa = { id: 'c1', name: 'Visa', limit: 1000000, color: '#60a5fa', closingDay: 28, dueDay: 8 }
const master = { id: 'c2', name: 'Mastercard', limit: 500000, color: '#f87171' }
const categories = [
  { id: 'cat-transporte', name: 'Transporte', kind: 'expense', color: '#60a5fa', icon: 'car', keywords: ['Taxi'] },
  { id: 'cat-comida', name: 'Comida', kind: 'expense', color: '#f87171', icon: 'utensils' },
]
const merchants = [{ id: 'm1', name: 'Taxi', patterns: ['PAYU*AR*TAXI'] }]

function open(props = {}) {
  const onImport = vi.fn().mockResolvedValue()
  const readFile = vi.fn().mockResolvedValue([page])
  const { container } = render(
    <StatementImportModal
      cards={[master, visa]}
      expenses={[]}
      merchants={merchants}
      categories={categories}
      today={TODAY}
      readFile={readFile}
      onImport={onImport}
      onClose={() => {}}
      {...props}
    />,
  )
  const choose = async () => {
    fireEvent.change(container.querySelector('input[type="file"]'), {
      target: { files: [new File(['x'], 'resumen.pdf', { type: 'application/pdf' })] },
    })
    await screen.findByText('resumen.pdf')
  }
  return { onImport, readFile, choose }
}

describe('StatementImportModal', () => {
  it('shows each purchase with the description and the category it would be saved with', async () => {
    const { choose } = open()
    await choose()
    expect(screen.getByLabelText('Descripción de PAYU*AR*TAXI').value).toBe('Taxi')
    expect(screen.getByLabelText('Categoría de PAYU*AR*TAXI').value).toBe('cat-transporte')
    expect(screen.getByLabelText('Descripción de KIOSCO LA ESQUINA').value).toBe('KIOSCO LA ESQUINA')
    expect(screen.getByLabelText('Categoría de KIOSCO LA ESQUINA').value).toBe('')
    // The tax is listed, unticked.
    expect(screen.getByText(/2 de 3 consumos elegidos/)).toBeTruthy()
    expect(screen.getByLabelText('Importar DB.RG 5617 30%').checked).toBe(false)
    expect(screen.getByText(/Impuesto/)).toBeTruthy()
  })

  it('picks the card of the brand of the statement', async () => {
    const { choose } = open()
    expect(screen.getByLabelText('Tarjeta').value).toBe('c2')
    await choose()
    expect(screen.getByLabelText('Tarjeta').value).toBe('c1')
  })

  it('imports the ticked ones as edited, with the dates of the statement and what to remember', async () => {
    const { choose, onImport } = open()
    await choose()
    fireEvent.change(screen.getByLabelText('Descripción de KIOSCO LA ESQUINA'), { target: { value: 'Kiosco' } })
    fireEvent.change(screen.getByLabelText('Categoría de KIOSCO LA ESQUINA'), { target: { value: 'cat-comida' } })
    fireEvent.click(screen.getByLabelText('Importar PAYU*AR*TAXI'))
    expect(screen.getByText(/Recordar la descripción que cambié/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Importar 1 consumo' }))

    await waitFor(() => expect(onImport).toHaveBeenCalled())
    expect(onImport).toHaveBeenCalledWith({
      card: visa,
      replaced: { expenses: [], movements: [] },
      expenses: [
        {
          id: 'imp-c1-2026-05-03-512300',
          cardId: 'c1',
          date: '2026-05-03',
          amount: 4500.5,
          installments: 1,
          statementText: 'KIOSCO LA ESQUINA',
          voucher: '512300',
          description: 'Kiosco',
          categoryId: 'cat-comida',
        },
      ],
      statements: [
        { month: '2026-05', closing: '2026-05-28', due: '2026-06-08' },
        { month: '2026-06', closing: '2026-06-25', due: '2026-07-06' },
      ],
      learned: [{ name: 'Kiosco', pattern: 'KIOSCO LA ESQUINA' }],
    })
  })

  it('does not remember when the box is unticked, and does not import a purchase without its category', async () => {
    const { choose, onImport } = open()
    await choose()
    fireEvent.change(screen.getByLabelText('Descripción de KIOSCO LA ESQUINA'), { target: { value: 'Kiosco' } })
    fireEvent.click(screen.getByLabelText(/Recordar la descripción/))
    // The kiosk has no category yet: nothing is imported until it has one.
    expect(screen.getByRole('button', { name: 'Importar 2 consumos' }).disabled).toBe(true)
    expect(screen.getByText(/A un consumo elegido le falta la categoría/)).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Categoría de KIOSCO LA ESQUINA'), { target: { value: 'cat-comida' } })
    fireEvent.click(screen.getByRole('button', { name: 'Importar 2 consumos' }))
    await waitFor(() => expect(onImport).toHaveBeenCalled())
    const [{ learned, expenses }] = onImport.mock.calls[0]
    expect(learned).toEqual([])
    expect(expenses[0].categoryId).toBe('cat-transporte')
    expect(expenses[1].categoryId).toBe('cat-comida')
  })

  it('leaves out the ones already imported and unticks the ones that look loaded', async () => {
    const expenses = [
      { id: 'imp-c1-2026-05-02-004411', cardId: 'c1', date: '2026-05-02', description: 'Taxi', amount: 2300, installments: 1, voucher: '004411' },
      // Rounded when it was typed.
      { id: 'e2', cardId: 'c1', date: '2026-05-03', description: 'Kiosco', amount: 4500, installments: 1 },
    ]
    const { choose } = open({ expenses })
    await choose()
    expect(screen.getByLabelText('Importar PAYU*AR*TAXI').disabled).toBe(true)
    expect(screen.getByText(/Ya importado/)).toBeTruthy()
    expect(screen.getByLabelText('Importar KIOSCO LA ESQUINA').checked).toBe(false)
    expect(screen.getByText(/Parecido a uno cargado: «Kiosco» \(\$\s4\.500\)/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Importar 0 consumos' }).disabled).toBe(true)
  })

  it('unticks a purchase already written down in the expense manager, and says when', async () => {
    const movements = [{ id: 'm1', date: '2026-05-20', type: 'expense', amount: 4500, description: 'Kiosco del barrio' }]
    const { choose } = open({ movements })
    await choose()
    expect(screen.getByLabelText('Importar KIOSCO LA ESQUINA').checked).toBe(false)
    expect(screen.getByText(/Parecido a un gasto del gestor de gastos: «Kiosco del barrio» \(\$\s4\.500 · 20\/05\/2026\)/)).toBeTruthy()
  })

  it('replaces the ones already loaded with the statement, all at once or one by one', async () => {
    const movements = [{ id: 'm1', date: '2026-05-20', type: 'expense', amount: 4500, description: 'Kiosco del barrio' }]
    const { choose, onImport } = open({ movements })
    await choose()
    expect(screen.getByText(/Un consumo se parece a un gasto que ya cargaste/)).toBeTruthy()
    expect(screen.getByText('Te quedás con el que ya está')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Con los del resumen' }))
    expect(screen.getByLabelText('Importar KIOSCO LA ESQUINA').checked).toBe(true)
    expect(screen.getByLabelText('Qué hacer con «Kiosco del barrio»').value).toBe('replace')
    expect(screen.getByText(/Se borra un gasto ya cargado \(1 del gestor de gastos\)/)).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Categoría de KIOSCO LA ESQUINA'), { target: { value: 'cat-comida' } })

    // Keeping both deletes nothing.
    fireEvent.change(screen.getByLabelText('Qué hacer con «Kiosco del barrio»'), { target: { value: 'both' } })
    expect(screen.getByRole('button', { name: 'Importar 2 consumos' })).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Qué hacer con «Kiosco del barrio»'), { target: { value: 'replace' } })
    fireEvent.click(screen.getByRole('button', { name: 'Importar 2 consumos y borrar 1' }))
    await waitFor(() => expect(onImport).toHaveBeenCalled())
    expect(onImport.mock.calls[0][0].replaced).toEqual({ expenses: [], movements: ['m1'] })
  })

  it('goes back to the ones already loaded, and leaves them out of "Elegir todos"', async () => {
    const expenses = [{ id: 'e2', cardId: 'c1', date: '2026-05-03', description: 'Kiosco', amount: 4500, installments: 1 }]
    const { choose } = open({ expenses })
    await choose()
    fireEvent.click(screen.getByRole('button', { name: 'Con los del resumen' }))
    expect(screen.getByText(/1 cargado a mano en la tarjeta/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Con los que ya están' }))
    expect(screen.getByLabelText('Importar KIOSCO LA ESQUINA').checked).toBe(false)
    fireEvent.click(screen.getByLabelText('Elegir todos'))
    fireEvent.click(screen.getByLabelText('Elegir todos'))
    expect(screen.getByLabelText('Importar KIOSCO LA ESQUINA').checked).toBe(false)
  })

  it('says why a file could not be read', async () => {
    const { container } = render(
      <StatementImportModal
        cards={[visa]}
        expenses={[]}
        merchants={[]}
        categories={categories}
        today={TODAY}
        readFile={vi.fn().mockRejectedValue(new Error('No se pudo abrir el archivo: no es un PDF.'))}
        onImport={vi.fn()}
        onClose={() => {}}
      />,
    )
    fireEvent.change(container.querySelector('input[type="file"]'), { target: { files: [new File(['x'], 'foto.png')] } })
    expect(await screen.findByText('No se pudo abrir el archivo: no es un PDF.')).toBeTruthy()
  })
})
