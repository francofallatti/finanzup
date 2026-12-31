// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import BudgetApp from './BudgetApp.jsx'
import { fetchDollarHistory, fetchDollarRates } from './services/dolarApi.js'
import { restoreBackup, saveBudget } from './services/dataStore.js'
import { budgetToBackup, toBackupCsv } from './utils/backup.js'

vi.mock('./services/dataStore.js', () => ({
  restoreBackup: vi.fn().mockResolvedValue(),
  saveBudget: vi.fn().mockResolvedValue(),
}))
vi.mock('./services/dolarApi.js', () => ({ fetchDollarHistory: vi.fn(), fetchDollarRates: vi.fn() }))

// Recharts measures its container, and jsdom has nothing to measure with.
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-10T12:00:00'))
  fetchDollarRates.mockResolvedValue({ ccl: 1500, card: 1900, official: 1450, mep: 1480, blue: 1520 })
  fetchDollarHistory.mockResolvedValue(new Map())
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  vi.useRealTimers()
  localStorage.clear()
})

const categories = [{ id: 'k1', name: 'Salidas', color: '#4ade80', icon: 'utensils', kind: 'expense' }]
const cards = [{ id: 'c1', name: 'Visa', limit: 1000000, color: '#60a5fa' }]
const expense = { id: 'e1', cardId: 'c1', date: '2026-12-02', description: 'Cena', amount: 30000, installments: 1, categoryId: 'k1' }
const budget = {
  income: 1000000,
  groups: [{ id: 'g1', name: 'Ocio', color: '#f87171', percent: 10, categoryIds: ['k1'] }],
}
const setup = (initial = {}) =>
  render(<BudgetApp initial={{ budget, categories, cards, expenses: [expense], movements: [], recurring: [], repeating: [], accounts: [], transfers: [], ...initial }} />)

describe('BudgetApp: its backup', () => {
  const choose = (container, csv) =>
    fireEvent.change(container.querySelector('input[type="file"]'), {
      target: { files: [{ name: 'budget-backup.csv', text: async () => csv }] },
    })

  it('restores the income and the parts, and shows them', async () => {
    const other = { income: 800000, groups: [{ id: 'g2', name: 'Fijos', color: '#60a5fa', amount: 250000, categoryIds: [] }] }
    const { container } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Backup' }))
    expect(screen.getByRole('dialog', { name: 'Backup del presupuesto' })).toBeTruthy()
    choose(container, toBackupCsv(budgetToBackup(other)))

    fireEvent.click(await screen.findByRole('button', { name: 'Restaurar este backup' }))
    expect(restoreBackup).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar: reemplazar todo' }))
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Fijos' })).toBeTruthy())
    expect(restoreBackup).toHaveBeenCalledWith(budgetToBackup(other))
    expect(screen.queryByRole('heading', { name: 'Ocio' })).toBeNull()

    // The field of the income follows: leaving it does not save the old one over the restored.
    const income = screen.getByLabelText('Ingreso del mes (ARS)')
    expect(income.value).toBe('800000')
    fireEvent.blur(income)
    expect(saveBudget).not.toHaveBeenCalled()
  })
})

describe('BudgetApp: the movements of the expense manager', () => {
  const salary = { id: 'm1', date: '2026-11-20', type: 'income', amount: 2000000, description: 'Sueldo', categoryId: 'k9' }
  const extra = { ...salary, id: 'm2', date: '2026-12-01', amount: 50000 }
  const outing = { id: 'm3', date: '2026-12-05', type: 'expense', amount: 20000, description: 'Cine', categoryId: 'k1' }
  const part = () => within(screen.getByRole('heading', { name: 'Ocio' }).closest('article'))
  // Intl puts a non-breaking space after the sign.
  const text = (element) => element.textContent.replace(/\s/g, ' ')

  it('fills the parts with them too, and splits the income of the last whole month while this one is not all in', () => {
    setup({ movements: [salary, extra, outing] })
    expect(screen.queryByLabelText('Ingreso del mes (ARS)')).toBeNull()
    expect(text(screen.getByText('Ingreso de nov 26').parentElement)).toContain('$ 2.000.000En dic 26 entraron $ 50.000')
    // The 30.000 of the card and the 20.000 of the manager, of a 10% of the income.
    expect(text(part().getByText(/de \$/).parentElement)).toBe('$ 50.000 de $ 200.000')
  })

  it('counts what came in on a month that is over', () => {
    setup({ movements: [salary, extra, outing] })
    fireEvent.click(screen.getByRole('button', { name: 'Mes anterior' }))
    expect(text(screen.getByText('Ingreso de nov 26').parentElement)).toContain('Lo que entró en el gestor de gastos.')
    fireEvent.click(screen.getByRole('button', { name: 'Mes anterior' }))
    expect(screen.getByText('Sin ingresos en oct 26')).toBeTruthy()
  })

  it('keeps the income typed by hand out of what it saves', async () => {
    setup({ movements: [salary] })
    fireEvent.click(screen.getByRole('button', { name: 'Editar Ocio' }))
    expect(screen.getByText(/con el ingreso de/).textContent.replace(/\s/g, ' ')).toContain('Son $ 200.000 por mes, con el ingreso de $ 2.000.000')
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(saveBudget).toHaveBeenCalledWith(budget))
  })

  it('asks for the official dollar when the manager has movements in dollars', async () => {
    fetchDollarHistory.mockResolvedValue(new Map([['2026-12-04', 1000]]))
    setup({ expenses: [], movements: [salary, { ...outing, amount: 10, currency: 'USD' }] })
    await waitFor(() => expect(text(part().getByText(/de \$/).parentElement)).toBe('$ 10.000 de $ 200.000'))
  })
})

describe('BudgetApp: the expenses of a category', () => {
  const clean = (element) => element.textContent.replace(/\s/g, ' ')
  const row = (name) => screen.getByRole('button', { name })

  it('lists what its row adds up, with dollars in pesos and without its subcategories', async () => {
    fetchDollarHistory.mockResolvedValue(new Map([['2026-12-04', 1000]]))
    const bars = { id: 'k2', name: 'Bares', color: '#4ade80', icon: 'utensils', kind: 'expense', parentId: 'k1' }
    const move = { id: 'm1', date: '2026-12-05', type: 'expense', amount: 10, currency: 'USD', description: 'Cine', categoryId: 'k1' }
    const beer = { id: 'm2', date: '2026-12-06', type: 'expense', amount: 7000, description: 'Cerveza', categoryId: 'k2' }
    const old = { id: 'm3', date: '2026-11-06', type: 'expense', amount: 20000, description: 'Teatro', categoryId: 'k1' }
    setup({ categories: [...categories, bars], movements: [move, beer, old] })
    // The 30.000 of the card and the US$10 of the manager.
    await waitFor(() => expect(clean(row(/^Salidas\s*\$/))).toBe('Salidas$ 40.000'))

    fireEvent.click(row(/^Salidas\s*\$/))
    const panel = within(screen.getByRole('dialog', { name: 'Salidas' }))
    expect(clean(screen.getByRole('dialog'))).toContain('$ 40.000en dic 26+100')
    expect(panel.getAllByRole('listitem').map((item) => clean(item))).toEqual([
      'GastoCine05/12/2026 · en dólares$ 10.000',
      'TarjetaCena02/12/2026 · Visa$ 30.000',
    ])
    expect(panel.queryByText('Teatro')).toBeNull()

    fireEvent.click(panel.getByRole('button', { name: 'Cerrar' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(row(/Bares/))
    expect(within(screen.getByRole('dialog', { name: 'Salidas › Bares' })).getByText('Cerveza')).toBeTruthy()
  })

  it('opens one that no part has too', () => {
    setup({ budget: { income: 0, groups: [] } })
    fireEvent.click(row(/^Salidas\s*\$/))
    expect(within(screen.getByRole('dialog', { name: 'Salidas' })).getByText('Cena')).toBeTruthy()
  })
})

describe('BudgetApp: how the month will end', () => {
  const text = (element) => element.textContent.replace(/\s/g, ' ')
  const move = (id, date, amount, fields = {}) => ({ id, date, type: 'expense', amount, description: 'Cine', categoryId: 'k1', ...fields })
  const movements = [
    move('m0', '2026-11-01', 1000),
    move('m1', '2026-11-20', 90000),
    move('m2', '2026-11-02', 1000000, { type: 'income', categoryId: 'k9' }),
    move('m3', '2026-12-08', 40000),
  ]

  it('says it for the month and for each part, and from which day it counts', () => {
    setup({ movements })
    // 30.000 of the card, 40.000 spent, and 51.000 up to what November took.
    expect(text(screen.getByText(/te quedarían/).parentElement)).toBe('A fin de mes, unos $ 121.000: te quedarían $ 879.000')
    expect(screen.getByText('Contando desde el 08/12/2026, tu último movimiento cargado')).toBeTruthy()
    const part = within(screen.getByRole('heading', { name: 'Ocio' }).closest('article'))
    expect(text(part.getByText(/te pasarías/))).toBe('A fin de mes, unos $ 121.000: te pasarías por $ 21.000')
  })

  it('shows the sum behind it when it is clicked', () => {
    const rent = { id: 'r1', type: 'expense', description: 'Abono', amount: 5000, categoryId: 'k1', day: 28, last: '2026-11' }
    setup({ movements, repeating: [rent] })
    const part = within(screen.getByRole('heading', { name: 'Ocio' }).closest('article'))
    const button = part.getByRole('button', { name: /A fin de mes/ })
    expect(part.queryByText('Ya gastado')).toBeNull()
    fireEvent.click(button)
    expect(button.getAttribute('aria-expanded')).toBe('true')
    expect(text(part.getByText('Ya gastado').closest('dl'))).toBe(
      'Ya gastado$ 70.000Salidas · lo que solés gastar+$ 51.000Salidas · se repite este mes+$ 5.000A fin de mes$ 126.000',
    )
    expect(part.getByText(/después del día 8 en el último mes/)).toBeTruthy()
    fireEvent.click(button)
    expect(part.queryByText('Ya gastado')).toBeNull()
  })

  it('is only for the month going on, and only with a past to go by', () => {
    setup({ movements })
    fireEvent.click(screen.getByRole('button', { name: 'Mes anterior' }))
    expect(screen.queryByText(/A fin de mes/)).toBeNull()
    cleanup()
    setup()
    expect(screen.queryByText(/A fin de mes/)).toBeNull()
  })
})

describe('BudgetApp: the money of the reserved accounts', () => {
  const clean = (element) => element.textContent.replace(/\s/g, ' ')
  const accounts = [
    { id: 'a1', name: 'Banco', color: '#60a5fa', currency: 'ARS', balance: 0 },
    { id: 'a2', name: 'Fondo', color: '#f87171', currency: 'ARS', balance: 0, reserved: true },
  ]
  const move = (id, type, amount, accountId, categoryId) => ({ id, date: '2026-11-20', type, amount, description: 'x', categoryId, accountId })

  it('splits only what is left after setting money aside', () => {
    setup({
      accounts,
      transfers: [{ id: 't1', date: '2026-11-21', fromId: 'a1', toId: 'a2', amount: 500000 }],
      movements: [
        move('m1', 'income', 2000000, 'a1', 'k9'),
        // Through the reserved one: neither income nor spent.
        move('m2', 'income', 700000, 'a2', 'k9'),
        move('m3', 'expense', 90000, 'a2', 'k1'),
      ],
    })
    expect(clean(screen.getByText('Disponible de nov 26').parentElement)).toContain('$ 1.500.000')
    expect(clean(screen.getByText('Entró en nov 26').parentElement)).toContain('$ 2.000.000')
    expect(clean(screen.getByText('Apartado en nov 26').parentElement)).toContain('-$ 500.000')
    expect(screen.queryByText(/A fin de mes/)).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Editar Ocio' }))
    expect(clean(screen.getByText(/con el ingreso de/))).toContain('$ 1.500.000')
  })
})

describe('BudgetApp: the limit of a part', () => {
  const clean = (element) => element.textContent.replace(/\s/g, ' ')
  const open = (value) => {
    fireEvent.click(screen.getByRole('button', { name: 'Agregar parte' }))
    const form = within(screen.getByRole('dialog'))
    fireEvent.change(form.getByLabelText('Nombre'), { target: { value: 'Fijos' } })
    fireEvent.change(form.getByLabelText('Porcentaje'), { target: { value } })
    return form
  }

  it('does not save more than what is left, and says how much that is', async () => {
    setup()
    const form = open('95')
    expect(clean(form.getByText(/Te pasás/))).toBe('Te pasás: te queda 90% ($ 900.000) sin repartir. Usar todo')
    fireEvent.click(form.getByRole('button', { name: 'Guardar' }))
    expect(clean(form.getByText(/Es más de lo que te queda/))).toContain('como mucho, 90% ($ 900.000)')
    expect(saveBudget).not.toHaveBeenCalled()

    fireEvent.click(form.getByRole('button', { name: 'Usar todo' }))
    fireEvent.click(form.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(saveBudget).toHaveBeenCalled())
    expect(saveBudget.mock.calls[0][0].groups[1]).toMatchObject({ name: 'Fijos', percent: 90 })
  })

  it('says it too for one that is already over, which can still be lowered', async () => {
    const over = { ...budget, groups: [...budget.groups, { id: 'g2', name: 'Fijos', color: '#60a5fa', percent: 99, categoryIds: [] }] }
    setup({ budget: over })
    fireEvent.click(screen.getByRole('button', { name: 'Editar Fijos' }))
    const form = within(screen.getByRole('dialog'))
    expect(form.getByText(/Te pasás: te queda/)).toBeTruthy()
    fireEvent.change(form.getByLabelText('Porcentaje'), { target: { value: '95' } })
    fireEvent.click(form.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(saveBudget).toHaveBeenCalled())
  })

  it('goes by the income of the month going on, whatever month is on screen', () => {
    const income = (date, amount) => ({ id: date, date, type: 'income', amount, description: 'Sueldo', categoryId: 'k9' })
    setup({ movements: [income('2026-10-20', 500), income('2026-11-20', 2000000)] })
    fireEvent.click(screen.getByRole('button', { name: 'Mes anterior' }))
    fireEvent.click(screen.getByRole('button', { name: 'Mes anterior' }))
    expect(clean(open('5').getByText(/Te queda/))).toContain('90% ($ 1.800.000)')
  })
})

describe('BudgetApp: near the limit', () => {
  const clean = (element) => element.textContent.replace(/\s/g, ' ')
  const part = () => screen.getByRole('heading', { name: 'Ocio' }).closest('article')
  const withGroup = (changes) => ({ ...budget, groups: [{ ...budget.groups[0], ...changes }] })

  it('warns from 90% of what a part is worth, until it goes over', () => {
    setup()
    expect(clean(part())).toContain('Quedan $ 70.000')
    cleanup()
    setup({ budget: withGroup({ percent: 3.2 }) })
    expect(clean(part())).toContain('Cerca del tope: quedan $ 2.000')
    expect(part().querySelector('.budget-group__bar.is-near')).toBeTruthy()
    cleanup()
    setup({ budget: withGroup({ percent: 2 }) })
    expect(clean(part())).toContain('Te pasaste por $ 10.000')
    expect(part().querySelector('.is-near')).toBeNull()
  })

  it('shows the limit of a category under its row, with its subcategories', () => {
    const bars = { id: 'k2', name: 'Bares', color: '#4ade80', icon: 'utensils', kind: 'expense', parentId: 'k1' }
    const beer = { id: 'm2', date: '2026-12-06', type: 'expense', amount: 7000, description: 'Cerveza', categoryId: 'k2' }
    setup({
      categories: [...categories, bars],
      movements: [beer],
      budget: withGroup({ limits: [{ categoryId: 'k1', amount: 35000 }] }),
    })
    expect(clean(part())).toContain('Con sus subcategorías, $ 37.000. Tope de $ 35.000: te pasaste por $ 2.000')
  })

  it('sets the limit of a category in the form of its part, and takes it out', async () => {
    setup()
    const edit = () => {
      fireEvent.click(screen.getByRole('button', { name: 'Editar Ocio' }))
      return within(screen.getByRole('dialog'))
    }
    let form = edit()
    const field = () => form.getByLabelText('Tope de Salidas por mes (ARS)')
    fireEvent.change(field(), { target: { value: '0' } })
    fireEvent.click(form.getByRole('button', { name: 'Guardar' }))
    expect(form.getByText(/El tope de Salidas tiene que ser más que 0/)).toBeTruthy()
    expect(saveBudget).not.toHaveBeenCalled()

    fireEvent.change(field(), { target: { value: '40000' } })
    fireEvent.click(form.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(clean(part())).toContain('Tope de $ 40.000: quedan $ 10.000'))
    expect(saveBudget).toHaveBeenLastCalledWith({ ...withGroup({ limits: [{ categoryId: 'k1', amount: 40000 }] }), past: [{ until: '2026-11', groups: budget.groups }] })

    form = edit()
    expect(field().value).toBe('40000')
    // Without the category there is no limit to set.
    fireEvent.click(form.getByRole('checkbox', { name: /Salidas/ }))
    expect(form.queryByLabelText(/^Tope de/)).toBeNull()
    fireEvent.click(form.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(saveBudget).toHaveBeenLastCalledWith({ ...withGroup({ categoryIds: [] }), past: [{ until: '2026-11', groups: budget.groups }] }))
  })
})

describe('BudgetApp: assigning a category from "Sin asignar"', () => {
  const loose = { ...budget, groups: [{ ...budget.groups[0], categoryIds: [] }] }
  const picker = () => screen.getByLabelText('Asignar Salidas a una parte')

  it('sends it to the part picked, and undoes it', async () => {
    setup({ budget: loose })
    fireEvent.change(picker(), { target: { value: 'g1' } })
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Salidas quedó en Ocio.'))
    expect(saveBudget).toHaveBeenLastCalledWith({ ...budget, past: [{ until: '2026-11', groups: loose.groups }] })
    expect(screen.queryByRole('heading', { name: 'Sin asignar' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }))
    await waitFor(() => expect(picker()).toBeTruthy())
    expect(saveBudget).toHaveBeenLastCalledWith(loose)
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('leaves it where it was when it can not be saved', async () => {
    saveBudget.mockRejectedValueOnce(new Error('No se pudo guardar.'))
    setup({ budget: loose })
    fireEvent.change(picker(), { target: { value: 'g1' } })
    expect(await screen.findByText('No se pudo guardar.')).toBeTruthy()
    expect(picker().disabled).toBe(false)
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('makes a new part with it already picked', () => {
    setup({ budget: { income: 0, groups: [] } })
    fireEvent.change(picker(), { target: { value: 'new' } })
    const form = within(screen.getByRole('dialog', { name: 'Agregar parte' }))
    expect(form.getByRole('checkbox', { name: /Salidas/ }).checked).toBe(true)
    expect(saveBudget).not.toHaveBeenCalled()
  })

  it('is not offered in the rows of a part', () => {
    setup()
    expect(screen.queryByLabelText(/^Asignar/)).toBeNull()
  })
})

describe('BudgetApp: a budget for each month', () => {
  const clean = (element) => element.textContent.replace(/\s/g, ' ')
  const share = () => clean(screen.getByRole('heading', { name: 'Ocio' }).closest('article')).match(/(\d+)% del ingreso/)[1]
  const before = () => fireEvent.click(screen.getByRole('button', { name: 'Mes anterior' }))
  const after = () => fireEvent.click(screen.getByRole('button', { name: 'Mes siguiente' }))
  const edit = async (percent, scope) => {
    fireEvent.click(screen.getByRole('button', { name: 'Editar Ocio' }))
    const form = within(screen.getByRole('dialog'))
    expect(form.getByText(scope)).toBeTruthy()
    fireEvent.change(form.getByLabelText('Porcentaje'), { target: { value: percent } })
    fireEvent.click(form.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  }

  it('changes from the month on screen on, and leaves the past ones as they were', async () => {
    setup()
    await edit('25', 'Vale desde dic 26 en adelante.')
    const group = budget.groups[0]
    expect(saveBudget).toHaveBeenCalledWith({ income: 1000000, groups: [{ ...group, percent: 25 }], past: [{ until: '2026-11', groups: [group] }] })
    expect(share()).toBe('25')
    before()
    expect(share()).toBe('10')
    after()
    after()
    expect(share()).toBe('25')
  })

  it('changes one month alone, and goes back', async () => {
    setup()
    fireEvent.click(screen.getByRole('button', { name: 'Solo dic 26' }))
    await edit('25', 'Vale solo para dic 26.')
    expect(share()).toBe('25')
    after()
    expect(share()).toBe('10')
    // Another month starts from the usual: it is not left on.
    expect(screen.getByRole('button', { name: 'Desde ene 27' }).getAttribute('aria-pressed')).toBe('true')
    before()
    expect(screen.getByText(/El reparto es distinto al de nov 26/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Volver a ese' }))
    await waitFor(() => expect(share()).toBe('10'))
    expect(saveBudget).toHaveBeenLastCalledWith(budget)
    expect(screen.queryByText(/El reparto es distinto/)).toBeNull()
  })
})

describe('BudgetApp: a part for saving', () => {
  const clean = (element) => element.textContent.replace(/\s/g, ' ')
  const accounts = [
    { id: 'a1', name: 'Banco', color: '#60a5fa', currency: 'ARS', balance: 0 },
    { id: 'a2', name: 'Vacaciones', color: '#f87171', currency: 'USD', balance: 400, reserved: true },
  ]
  const transfers = [{ id: 't1', date: '2026-12-05', fromId: 'a1', toId: 'a2', amount: 145000, received: 100 }]
  const trip = (saving, rest = {}) => ({ id: 's1', name: 'Viaje', color: '#4ade80', amount: 200000, categoryIds: [], saving, ...rest })
  const card = () => screen.getByRole('heading', { name: 'Viaje' }).closest('article')
  const withTrip = (saving) => ({ ...budget, groups: [...budget.groups, trip(saving)] })

  it('is filled by what is moved to its account, which stays in the income', async () => {
    setup({ accounts, transfers, budget: withTrip({ accountId: 'a2', goal: 2000, by: '2027-07' }) })
    expect(clean(card())).toContain('$ 145.000 de $ 200.000')
    expect(clean(card())).toContain('Faltan $ 55.000')
    expect(clean(card())).toContain('US$500.00 de US$2,000.00')
    // US$1,500 left at 1.450, plus what was already saved this month, in 7 months.
    await waitFor(() => expect(clean(card())).toContain('Para llegar a jul 27 hacen falta $ 331.429 por mes: $ 131.429 más.'))
    expect(clean(screen.getByText('Ahorrado en dic 26').parentElement)).toContain('$ 145.000')
    // The category picker of the parts doesn't offer it.
    expect(within(card()).queryByText(/Todavía no tiene categorías/)).toBeNull()
  })

  it('saves what is left of the months that are over', () => {
    const income = (date) => ({ id: date, date, type: 'income', amount: 500000, description: 'Sueldo', categoryId: 'k9' })
    const out = (date, amount) => ({ id: `o${date}`, date, type: 'expense', amount, description: 'Bar', categoryId: 'k1' })
    setup({
      movements: [income('2026-10-01'), out('2026-10-05', 200000), income('2026-11-01'), out('2026-11-05', 600000)],
      budget: withTrip({ since: '2026-10', goal: 1000000 }),
    })
    // 300.000 were left in October and November went 100.000 over.
    expect(clean(card())).toContain('$ 200.000 de $ 1.000.000')
    fireEvent.click(screen.getByRole('button', { name: 'Mes anterior' }))
    expect(clean(card())).toContain('Faltaron $ 200.000')
    fireEvent.click(screen.getByRole('button', { name: 'Mes anterior' }))
    expect(clean(card())).toContain('Llegaste a lo del mes, con $ 100.000 de más')
  })

  it('is made in the form, which says how much per month the goal takes', async () => {
    setup({ accounts, transfers })
    fireEvent.click(screen.getByRole('button', { name: 'Agregar parte' }))
    const form = within(screen.getByRole('dialog'))
    fireEvent.change(form.getByLabelText('Nombre'), { target: { value: 'Viaje' } })
    fireEvent.click(form.getByRole('button', { name: 'Ahorrar' }))
    expect(form.queryByText('Categorías que entran')).toBeNull()
    // The reserved account is the first one it offers.
    expect(form.getByLabelText('Se llena con').value).toBe('a2')
    fireEvent.change(form.getByLabelText('Objetivo (USD), opcional'), { target: { value: '1500' } })
    fireEvent.change(form.getByLabelText('Para cuándo'), { target: { value: '2027-07' } })
    fireEvent.click(await form.findByRole('button', { name: /Usar \$\s227\.858 por mes/ }))
    expect(form.getByLabelText('Monto por mes (ARS)').value).toBe('227858')
    expect(clean(form.getByRole('status'))).toContain('llegás para jul 27')
    fireEvent.click(form.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(saveBudget).toHaveBeenCalled())
    expect(saveBudget.mock.calls[0][0].groups[1]).toMatchObject({
      name: 'Viaje', amount: 227858, categoryIds: [], saving: { accountId: 'a2', goal: 1500, by: '2027-07' },
    })
  })
})

describe('BudgetApp: the history of the parts', () => {
  const movement = (id, date, type, amount, rest = {}) => ({ id, date, type, amount, description: id, ...rest })
  const movements = [
    movement('pay10', '2026-10-01', 'income', 100000),
    movement('out10', '2026-10-05', 'expense', 15000, { categoryId: 'k1' }),
    movement('pay11', '2026-11-01', 'income', 200000),
    movement('out11', '2026-11-05', 'expense', 5000, { categoryId: 'k1' }),
  ]
  const history = () => screen.queryByRole('region', { name: 'Historia de las partes' })

  it('says how much each part took every month and in which ones it went over', () => {
    setup({ movements })
    const row = within(history()).getByRole('row', { name: /Ocio/ })
    expect(row.textContent).toMatch(/Se pasó en 1 de 2 meses/)
    expect(row.textContent).toMatch(/Promedio \$\s10\.000/)
    const [october, november, december] = within(row).getAllByRole('cell')
    expect(october.textContent).toMatch(/\$\s15\.000de \$\s10\.000\+\$\s5\.000/)
    expect(november.textContent).toMatch(/\$\s5\.000de \$\s20\.000$/)
    expect(december.textContent).toMatch(/\$\s30\.000/)
    expect(within(history()).getByRole('button', { name: /dic 26 \(en curso\)/ })).toBeTruthy()
  })

  it('counts what was left after setting money aside', () => {
    setup({
      movements,
      accounts: [
        { id: 'a1', name: 'Banco', currency: 'ARS', balance: 0, color: '#60a5fa' },
        { id: 'a2', name: 'Fondo', currency: 'ARS', balance: 0, color: '#4ade80', reserved: true },
      ],
      transfers: [{ id: 't1', date: '2026-11-10', fromId: 'a1', toId: 'a2', amount: 160000 }],
    })
    // 10% of the 40.000 left in November: the 5.000 went over.
    expect(within(history()).getByRole('row', { name: /Ocio/ }).textContent).toMatch(/Se pasó en 2 de 2 meses/)
  })

  it('shows the month clicked on the screen', () => {
    setup({ movements })
    fireEvent.click(within(history()).getByRole('button', { name: 'oct 26' }))
    expect(screen.getByText('Gastado en oct 26')).toBeTruthy()
    expect(within(history()).queryByText(/en curso/)).toBeNull()
  })

  it('is not there until a month is over', () => {
    setup()
    expect(history()).toBeNull()
  })
})

describe('BudgetApp: the dollar in the menu', () => {
  const connections = () => within(screen.getByText('Conexiones').parentElement)

  it('is paused while no expense is in dollars', () => {
    setup()
    expect(connections().getByText('Dólar de hoy')).toBeTruthy()
    expect(connections().getByText('Dólar histórico')).toBeTruthy()
    expect(connections().getAllByText(/En pausa/)).toHaveLength(2)
    expect(fetchDollarRates).not.toHaveBeenCalled()
  })

  it('says when a rate does not load', async () => {
    fetchDollarRates.mockRejectedValue(new Error('down'))
    setup({ expenses: [{ ...expense, currency: 'USD', amount: 20 }] })
    expect(await connections().findByText(/Cargado/)).toBeTruthy()
    expect(await connections().findByText(/Sin conexión|Error|No responde/)).toBeTruthy()
    expect(connections().queryByText(/En pausa/)).toBeNull()
  })
})
