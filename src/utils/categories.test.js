import { describe, expect, it } from 'vitest'
import { STARTER_CATEGORIES } from '../../server/starterCategories.js'
import { CATEGORY_ICON_COMPONENTS } from '../components/categories/categoryIcons.js'
import {
  CATEGORY_ICONS,
  ICON_GROUPS,
  activeCategories,
  canLearnKeyword,
  findLearnError,
  toKeyword,
  withKeyword,
  findMergeError,
  isArchived,
  mergeCategories,
  MAIN_ICONS,
  categoriesOfKind,
  categoryItems,
  FALLBACK_CATEGORIES,
  fallbackCategory,
  fileUncategorized,
  withFallback,
  categoryLabel,
  categoryTree,
  findParentError,
  areValidKeywords,
  categoryMonth,
  categorySeries,
  seriesAverage,
  findKeywordError,
  isNameTaken,
  kindMonth,
  monthByCategory,
  monthTotals,
  monthsBetween,
  periodTotals,
  sumByCategory,
  categoryMovements,
  scopeSources,
  statsScopes,
  normalizeText,
  parseKeywords,
  pendingByRules,
  suggestCategory,
  missingStarters,
  placeCategory,
} from './categories.js'

describe('subcategories', () => {
  const services = { id: 's', name: 'Servicios', kind: 'expense' }
  const home = { id: 'h', name: 'Hogar', kind: 'expense' }
  const salary = { id: 'w', name: 'Sueldo', kind: 'income' }
  const power = { id: 'p', name: 'Luz', kind: 'expense', parentId: 's' }
  const gas = { id: 'g', name: 'Gas', kind: 'expense', parentId: 's' }
  const all = [services, power, home, gas, salary]

  it('lists each category followed by its subcategories', () => {
    expect(categoryTree(all).map((category) => category.id)).toEqual(['s', 'p', 'g', 'h', 'w'])
    // One whose parent is missing is listed as a main one.
    expect(categoryTree([power, home]).map((category) => category.id)).toEqual(['p', 'h'])
  })

  it('places a category before or after a sibling, and a subcategory among the ones of its category', () => {
    const ids = (list) => list.map((category) => category.id)
    // Main ones of expenses: s, h. Subcategories of s: p, g.
    expect(ids(placeCategory(all, 'h', 's'))).toEqual(['h', 'p', 's', 'g', 'w'])
    expect(ids(placeCategory(all, 's', 'h', true))).toEqual(['h', 'p', 's', 'g', 'w'])
    expect(ids(placeCategory(all, 'g', 'p'))).toEqual(['s', 'g', 'h', 'p', 'w'])
    expect(ids(categoryTree(placeCategory(all, 'g', 'p')))).toEqual(['s', 'g', 'p', 'h', 'w'])
  })

  it('moves a category several places at once', () => {
    const list = ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id, kind: 'expense' }))
    const ids = (moved) => moved.map((category) => category.id).join('')
    expect(ids(placeCategory(list, 'a', 'd', true))).toBe('bcda')
    expect(ids(placeCategory(list, 'a', 'd'))).toBe('bcad')
    expect(ids(placeCategory(list, 'd', 'a'))).toBe('dabc')
    expect(ids(placeCategory(list, 'c', 'a', true))).toBe('acbd')
  })

  it('leaves the list as it is when it is not a move', () => {
    // Already there, onto itself, of another kind, under another parent, or not a category.
    expect(placeCategory(all, 's', 'h')).toBe(all)
    expect(placeCategory(all, 'g', 'p', true)).toBe(all)
    expect(placeCategory(all, 's', 's')).toBe(all)
    expect(placeCategory(all, 's', 'w')).toBe(all)
    expect(placeCategory(all, 'g', 'h')).toBe(all)
    expect(placeCategory(all, 'g', 'nope')).toBe(all)
  })

  it('names a subcategory with its category', () => {
    expect(categoryLabel(power, all)).toBe('Servicios › Luz')
    expect(categoryLabel(services, all)).toBe('Servicios')
    expect(categoryLabel(power, [power])).toBe('Luz')
  })

  it('only lets a category hang from a main one of its kind', () => {
    expect(findParentError(services, all)).toBeNull()
    expect(findParentError(power, all)).toBeNull()
    expect(findParentError({ ...power, parentId: 'nope' }, all)).toMatch(/no existe/)
    expect(findParentError({ ...power, parentId: 'p' }, all)).toMatch(/no existe/)
    expect(findParentError({ ...power, parentId: 'w' }, all)).toMatch(/otro tipo/)
    expect(findParentError({ ...home, parentId: 'g' }, all)).toMatch(/no puede tener subcategorías/)
    expect(findParentError({ ...services, parentId: 'h' }, all)).toMatch(/con subcategorías/)
  })

  it('lets a name repeat under another category, not under the same one', () => {
    expect(isNameTaken(all, { name: 'luz', kind: 'expense', parentId: 's' })).toBe(true)
    expect(isNameTaken(all, { name: 'Luz', kind: 'expense', parentId: 'h' })).toBe(false)
    expect(isNameTaken(all, { name: 'Luz', kind: 'expense' })).toBe(false)
  })
})
import { isValidCategory } from './validation.js'

const list = [
  { id: 'a', name: 'Supermercado', kind: 'expense' },
  { id: 'b', name: 'Sueldo', kind: 'income' },
]

describe('categories', () => {
  it('has a component for every icon the validator accepts, and no more', () => {
    expect(Object.keys(CATEGORY_ICON_COMPONENTS).sort()).toEqual([...CATEGORY_ICONS].sort())
  })

  it('groups the icons: every group has a main icon, no group is empty or repeated, no icon twice in one', () => {
    expect(ICON_GROUPS.every((group) => group.icons.length > 0)).toBe(true)
    expect(new Set(ICON_GROUPS.map((group) => group.key)).size).toBe(ICON_GROUPS.length)
    expect(ICON_GROUPS.every((group) => new Set(group.icons).size === group.icons.length)).toBe(true)
    expect(MAIN_ICONS).toEqual(ICON_GROUPS.map((group) => group.icons[0]))
  })

  it('splits the list by kind', () => {
    expect(categoriesOfKind(list, 'income').map((category) => category.id)).toEqual(['b'])
  })

  it('finds a name taken in the same kind, ignoring case, but not the one being edited', () => {
    expect(isNameTaken(list, { name: ' supermercado ', kind: 'expense' })).toBe(true)
    expect(isNameTaken(list, { name: 'Supermercado', kind: 'income' })).toBe(false)
    expect(isNameTaken(list, { name: 'Supermercado', kind: 'expense', exceptId: 'a' })).toBe(false)
  })

  it('starts with valid categories, of both kinds, with no id or name repeated', () => {
    expect(STARTER_CATEGORIES.every(isValidCategory)).toBe(true)
    expect(categoriesOfKind(STARTER_CATEGORIES, 'expense').length).toBeGreaterThan(0)
    expect(categoriesOfKind(STARTER_CATEGORIES, 'income').length).toBeGreaterThan(0)
    expect(new Set(STARTER_CATEGORIES.map((category) => category.id)).size).toBe(STARTER_CATEGORIES.length)
    const names = STARTER_CATEGORIES.map((category) => `${category.kind}:${category.name}`)
    expect(new Set(names).size).toBe(names.length)
  })
})

describe('missingStarters', () => {
  const [first, second, third] = STARTER_CATEGORIES

  it('finds nothing missing in a new app', () => {
    expect(missingStarters(STARTER_CATEGORIES, STARTER_CATEGORIES)).toEqual([])
  })

  it('names the ones deleted, but not one whose name was taken again', () => {
    const renamed = { ...first, name: 'Compras' }
    const again = { ...third, id: 'k-own' }
    const categories = [renamed, again, ...STARTER_CATEGORIES.slice(3)]
    expect(missingStarters(categories, STARTER_CATEGORIES)).toEqual([second])
  })

  it('brings one back when its name is only used by a subcategory', () => {
    const child = { ...second, id: 'k-child', parentId: first.id }
    expect(missingStarters([first, child], STARTER_CATEGORIES.slice(0, 2))).toEqual([second])
  })
})

describe('what went through each category in a month', () => {
  const food = { id: 'k1', name: 'Comida', color: '#4ade80', icon: 'utensils', kind: 'expense' }
  const bakery = { ...food, id: 'k2', name: 'Panadería', parentId: 'k1' }
  const pay = { ...food, id: 'k3', name: 'Sueldo', kind: 'income' }
  const all = [food, bakery, pay]
  const movements = [
    { id: 'm1', date: '2026-11-03', type: 'expense', amount: 1000.1, description: 'Pan', categoryId: 'k2' },
    { id: 'm2', date: '2026-11-30', type: 'expense', amount: 2000.2, description: 'Asado', categoryId: 'k1' },
    { id: 'm3', date: '2026-11-10', type: 'expense', amount: 12.5, description: 'Café', categoryId: 'k1', currency: 'USD' },
    { id: 'm4', date: '2026-11-05', type: 'income', amount: 900000, description: 'Sueldo', categoryId: 'k3' },
    { id: 'm5', date: '2026-10-31', type: 'expense', amount: 500, description: 'Pan', categoryId: 'k2' },
    { id: 'm6', date: '2026-11-07', type: 'expense', amount: 300, description: 'Kiosco' },
  ]
  const november = monthByCategory(new Map([['k1', 5000], ['', 700]]), movements, '2026-11')
  const october = monthByCategory(new Map([['k1', 3500]]), movements, '2026-10')

  it('adds the cards to the movements of that month, dollars apart', () => {
    expect(november.get('k1')).toEqual({ pesos: 7000.2, usd: 12.5 })
    expect(november.get('k2')).toEqual({ pesos: 1000.1, usd: 0 })
    expect(november.get('k3')).toEqual({ pesos: 900000, usd: 0 })
    expect(november.get('')).toEqual({ pesos: 1000, usd: 0 })
    expect(october.get('k2')).toEqual({ pesos: 500, usd: 0 })
  })

  it('counts a main category with its subcategories, against the month before', () => {
    const month = categoryMonth(food, all, november, october)
    expect(month).toMatchObject({ pesos: 8000.3, usd: 12.5, previous: { pesos: 4000, usd: 0 } })
    expect(month.change).toBeCloseTo(100.0075, 3)
    expect(categoryMonth(bakery, all, november, october).change).toBeCloseTo(100.02, 5)
  })

  it('has nothing to compare with when the month before had none, and falls to -100 when this one has none', () => {
    expect(categoryMonth(pay, all, november, october)).toEqual({ pesos: 900000, usd: 0, previous: { pesos: 0, usd: 0 }, change: null })
    expect(categoryMonth(pay, all, october, november).change).toBe(-100)
    expect(categoryMonth(pay, all, new Map(), new Map())).toEqual({ pesos: 0, usd: 0, previous: { pesos: 0, usd: 0 }, change: null })
  })
  it('goes month by month as each row of the list does, and averages the months that have something', () => {
    const months = [
      { month: '2026-09', byCategory: new Map() },
      { month: '2026-10', byCategory: october },
      { month: '2026-11', byCategory: november },
    ]
    const series = categorySeries(food, all, months)
    expect(series).toEqual([
      { month: '2026-09', pesos: 0, usd: 0 },
      { month: '2026-10', pesos: 4000, usd: 0 },
      { month: '2026-11', pesos: 8000.3, usd: 12.5 },
    ])
    const { pesos, usd } = categoryMonth(food, all, november, october)
    expect(series[2]).toMatchObject({ pesos, usd })
    expect(seriesAverage(series, 'pesos')).toBe(6000.15)
    expect(seriesAverage(series, 'usd')).toBe(12.5)
    expect(seriesAverage(categorySeries(pay, all, months.slice(0, 1)), 'pesos')).toBeNull()
  })

  it('adds up a whole list as its rows do', () => {
    const expenses = [food, bakery]
    expect(kindMonth(expenses, november, october)).toMatchObject({ pesos: 8000.3, usd: 12.5, previous: { pesos: 4000, usd: 0 } })
    expect(kindMonth([pay], november, october).change).toBeNull()
  })

  it('says what came in, what went out, what was left and where the expenses came from', () => {
    const totals = monthTotals(all, { cardSpending: new Map([['k1', 5000], ['', 700]]), movements, month: '2026-11', previous: october })
    expect(totals.income).toMatchObject({ pesos: 900000, usd: 0, change: null })
    expect(totals.expense).toMatchObject({ pesos: 8000.3, usd: 12.5, previous: { pesos: 4000, usd: 0 } })
    expect(totals.saving).toMatchObject({ pesos: 891999.7, usd: -12.5 })
    expect(totals.saving.share).toBeCloseTo(99.11, 2)
    expect(totals.sources).toEqual({ cards: { pesos: 5000, usd: 0 }, manager: { pesos: 3000.3, usd: 12.5 } })
    expect(monthTotals(all, { cardSpending: new Map(), movements: [], month: '2026-11', previous: new Map() }).saving.share).toBeNull()
  })

  it('lists the months of a range, across a year', () => {
    expect(monthsBetween('2026-11', '2027-02')).toEqual(['2026-11', '2026-12', '2027-01', '2027-02'])
    expect(monthsBetween('2026-11', '2026-11')).toEqual(['2026-11'])
    expect(monthsBetween('2026-12', '2026-11')).toEqual([])
  })

  it('adds several months up by category, in cents', () => {
    const both = sumByCategory([october, november])
    expect(both.get('k1')).toEqual({ pesos: 10500.2, usd: 12.5 })
    expect(both.get('k2')).toEqual({ pesos: 1500.1, usd: 0 })
    expect(sumByCategory([]).size).toBe(0)
  })

  it('totals a range of months as the sum of its months', () => {
    const cards = sumByCategory([monthByCategory(new Map([['k1', 3500]]), [], '2026-10'), monthByCategory(new Map([['k1', 5000]]), [], '2026-11')])
    const manager = sumByCategory(['2026-10', '2026-11'].map((month) => monthByCategory(new Map(), movements, month)))
    const totals = periodTotals(all, { current: sumByCategory([october, november]), previous: new Map(), cards, manager })
    expect(totals.expense).toMatchObject({ pesos: 12000.3, usd: 12.5, change: null })
    expect(totals.income.pesos).toBe(900000)
    expect(totals.sources).toEqual({ cards: { pesos: 8500, usd: 0 }, manager: { pesos: 3500.3, usd: 12.5 } })
  })

  it('turns what each expense category took into movements of one currency, for the charts', () => {
    expect(categoryMovements(november, all)).toEqual([
      { type: 'expense', categoryId: 'k1', amount: 7000.2 },
      { type: 'expense', categoryId: 'k2', amount: 1000.1 },
    ])
    expect(categoryMovements(november, all, 'USD')).toEqual([{ type: 'expense', categoryId: 'k1', amount: 12.5 }])
  })
})

describe('the rules that file an expense on their own', () => {
  const base = { color: '#4ade80', icon: 'car', kind: 'expense' }
  const transport = { ...base, id: 'k1', name: 'Transporte', keywords: ['YPF', 'Estación'] }
  const services = { ...base, id: 'k2', name: 'Servicios', keywords: ['YPF Gas'] }
  const light = { ...base, id: 'k3', name: 'Luz', parentId: 'k2', keywords: ['edesur'] }
  const pay = { ...base, id: 'k4', name: 'Sueldo', kind: 'income', keywords: ['haberes', 'YPF'] }
  const plain = { ...base, id: 'k5', name: 'Hogar' }
  const all = [transport, services, light, pay, plain]
  const forExpenses = all.filter((category) => category.kind === 'expense')

  it('compares texts without minding capitals, accents or spaces', () => {
    expect(normalizeText('  Estación   de  Servicio ')).toBe('estacion de servicio')
    expect(parseKeywords(' YPF, shell ,, ypf,  Estación  Sur ')).toEqual(['YPF', 'shell', 'Estación Sur'])
    expect(parseKeywords(' , ')).toEqual([])
  })

  it('accepts a list of keywords with something in each, none twice', () => {
    expect(areValidKeywords(['YPF', 'Shell'])).toBe(true)
    expect(areValidKeywords([])).toBe(false)
    expect(areValidKeywords(['YPF', 'ypf'])).toBe(false)
    expect(areValidKeywords(['YPF', ' '])).toBe(false)
    expect(areValidKeywords([' YPF'])).toBe(false)
    expect(areValidKeywords(['YPF', 5])).toBe(false)
    expect(areValidKeywords('YPF')).toBe(false)
  })

  it('proposes the category whose keyword is in the description', () => {
    expect(suggestCategory('ypf full pilar', forExpenses)).toEqual({ category: transport, keyword: 'YPF' })
    expect(suggestCategory('ESTACION del sol', forExpenses)).toEqual({ category: transport, keyword: 'Estación' })
    expect(suggestCategory('Pago Edesur', forExpenses).category).toBe(light)
    expect(suggestCategory('Verdulería', forExpenses)).toBeNull()
    expect(suggestCategory('', forExpenses)).toBeNull()
    expect(suggestCategory('ypf', [plain])).toBeNull()
  })

  it('lets the longest keyword win, as the most specific one', () => {
    expect(suggestCategory('YPF GAS factura', forExpenses)).toEqual({ category: services, keyword: 'YPF Gas' })
    expect(suggestCategory('YPF GAS factura', [services, transport]).category).toBe(services)
  })

  it('keeps a keyword in one category of its kind', () => {
    expect(findKeywordError(transport, all)).toBeNull()
    // The same word in a category of the other kind is another rule.
    expect(findKeywordError(pay, all)).toBeNull()
    expect(findKeywordError({ ...plain, keywords: ['edesur', 'ypf'] }, all)).toBe('"YPF" ya es una palabra clave de Transporte')
    expect(findKeywordError({ ...plain, keywords: ['EDESUR'] }, all)).toBe('"edesur" ya es una palabra clave de Servicios › Luz')
    expect(findKeywordError(plain, all)).toBeNull()
  })

  it('finds what the rules would file among what has no category', () => {
    const cardExpenses = [
      { id: 'e1', cardId: 'c1', date: '2026-11-02', description: 'YPF Pilar', amount: 30000, installments: 1 },
      { id: 'e2', cardId: 'c1', date: '2026-11-03', description: 'YPF Ruta 8', amount: 28000, installments: 1, categoryId: 'k5' },
      { id: 'e3', cardId: 'c1', date: '2026-11-04', description: 'Edesur', amount: 15000, installments: 1, categoryId: 'gone' },
      { id: 'e4', cardId: 'c1', date: '2026-11-05', description: 'Kiosco', amount: 900, installments: 1 },
    ]
    const movements = [
      { id: 'm1', date: '2026-11-01', type: 'income', amount: 900000, description: 'Haberes YPF' },
      { id: 'm2', date: '2026-11-06', type: 'expense', amount: 5000, description: 'haberes de un amigo' },
    ]
    expect(pendingByRules(all, cardExpenses, movements)).toEqual([
      { item: cardExpenses[0], source: 'card', category: transport, keyword: 'YPF' },
      { item: cardExpenses[2], source: 'card', category: light, keyword: 'edesur' },
      { item: movements[0], source: 'movement', category: pay, keyword: 'haberes' },
    ])
    expect(pendingByRules([plain], cardExpenses, movements)).toEqual([])
    // An archived category proposes nothing, and neither do the subcategories it took along.
    const shelved = all.map((category) => (category.id === 'k2' ? { ...category, archived: true } : category))
    expect(pendingByRules(shelved, cardExpenses, movements).map(({ item }) => item.id)).toEqual(['e1', 'm1'])
  })
})

describe('archived categories', () => {
  const base = { color: '#4ade80', icon: 'car', kind: 'expense' }
  const services = { ...base, id: 'k1', name: 'Servicios', archived: true }
  const light = { ...base, id: 'k2', name: 'Luz', parentId: 'k1' }
  const home = { ...base, id: 'k3', name: 'Hogar' }
  const rent = { ...base, id: 'k4', name: 'Alquiler', parentId: 'k3', archived: true }
  const all = [services, light, home, rent]

  it('takes the subcategories of an archived category along', () => {
    expect(all.filter((category) => isArchived(category, all)).map((category) => category.id)).toEqual(['k1', 'k2', 'k4'])
  })

  it('offers the ones in use, and the one an item being edited already has', () => {
    expect(activeCategories(all)).toEqual([home])
    expect(activeCategories(all, 'k2')).toEqual([light, home])
    expect(activeCategories(all, 'gone')).toEqual([home])
  })
})

describe('merging two categories', () => {
  const base = { color: '#4ade80', icon: 'car', kind: 'expense' }
  const transport = { ...base, id: 'k1', name: 'Transporte', keywords: ['YPF'] }
  const fuel = { ...base, id: 'k2', name: 'Nafta', keywords: ['Shell', 'ypf'] }
  const services = { ...base, id: 'k3', name: 'Servicios' }
  const light = { ...base, id: 'k4', name: 'Luz', parentId: 'k3' }
  const home = { ...base, id: 'k5', name: 'Hogar' }
  const homeLight = { ...base, id: 'k6', name: 'luz', parentId: 'k5' }
  const pay = { ...base, id: 'k7', name: 'Sueldo', kind: 'income' }
  const all = [transport, fuel, services, light, home, homeLight, pay]

  it('merges two different categories of one kind', () => {
    expect(findMergeError(all, 'k2', 'k1')).toBeNull()
    expect(findMergeError(all, 'k4', 'k1')).toBeNull()
    expect(findMergeError(all, 'k4', 'k3')).toBeNull()
    expect(findMergeError(all, 'k2', 'k2')).toMatch(/ella misma/)
    expect(findMergeError(all, 'k2', 'k7')).toMatch(/mismo tipo/)
    expect(findMergeError(all, 'k2', 'gone')).toMatch(/no existe/)
  })

  it('sends one with subcategories only into a main one that has none by those names', () => {
    expect(findMergeError(all, 'k3', 'k1')).toBeNull()
    expect(findMergeError(all, 'k3', 'k4')).toMatch(/categoría principal/)
    expect(findMergeError(all, 'k3', 'k6')).toMatch(/categoría principal/)
    expect(findMergeError(all, 'k3', 'k5')).toBe('las dos tienen una subcategoría "Luz": unilas primero')
  })

  it('leaves one category with the keywords of both, each once', () => {
    expect(mergeCategories(all, 'k2', 'k1')).toEqual([
      { ...transport, keywords: ['YPF', 'Shell'] },
      services,
      light,
      home,
      homeLight,
      pay,
    ])
    // The one that stays had none; the one that goes had none.
    expect(mergeCategories(all, 'k1', 'k5').find((category) => category.id === 'k5').keywords).toEqual(['YPF'])
    expect(mergeCategories(all, 'k5', 'k7').find((category) => category.id === 'k7')).toEqual(pay)
  })

  it('moves the subcategories to the one that stays', () => {
    expect(mergeCategories(all, 'k3', 'k1')).toEqual([transport, fuel, { ...light, parentId: 'k1' }, home, homeLight, pay])
  })
})

describe('learning a keyword from a category chosen by hand', () => {
  const base = { color: '#4ade80', icon: 'car', kind: 'expense' }
  const transport = { ...base, id: 'k1', name: 'Transporte', keywords: ['YPF'] }
  const home = { ...base, id: 'k2', name: 'Hogar' }
  const all = [transport, home]

  it('makes one keyword out of free text', () => {
    expect(toKeyword('  Estación,  Ruta 8 ')).toBe('Estación Ruta 8')
    expect(toKeyword(' , ')).toBe('')
  })

  it('adds the keyword to the category, unless it has it or there is none', () => {
    expect(withKeyword(home, ' Ferretería ')).toEqual({ ...home, keywords: ['Ferretería'] })
    expect(withKeyword(transport, 'Shell')).toEqual({ ...transport, keywords: ['YPF', 'Shell'] })
    expect(withKeyword(transport, 'ypf')).toBe(transport)
    expect(withKeyword(home, '  ')).toBe(home)
  })

  it('does not learn a very short keyword, or one of another category', () => {
    expect(findLearnError('Ferretería', home, all)).toBeNull()
    expect(findLearnError('ab', home, all)).toMatch(/al menos 3 letras/)
    expect(findLearnError('ypf', home, all)).toBe('"YPF" ya es una palabra clave de Transporte: una palabra clave va en una sola categoría.')
    // Longer than the one another category has, it is a rule of its own.
    expect(findLearnError('YPF Gas', home, all)).toBeNull()
  })

  it('offers it when the description does not already lead to that category', () => {
    expect(canLearnKeyword('Ferretería Sur', home, all)).toBe(true)
    expect(canLearnKeyword('YPF Gas', home, all)).toBe(true)
    expect(canLearnKeyword('YPF Ruta 8', transport, all)).toBe(false)
    expect(canLearnKeyword('  ', home, all)).toBe(false)
    expect(canLearnKeyword('Ferretería', undefined, all)).toBe(false)
  })
})

describe('categoryItems', () => {
  const food = { id: 'food', name: 'Comida', kind: 'expense' }
  const bakery = { id: 'bakery', name: 'Panadería', kind: 'expense', parentId: 'food' }
  const fun = { id: 'fun', name: 'Ocio', kind: 'expense' }
  const all = [food, bakery, fun]
  const visa = { id: 'c1', name: 'Visa' }
  const installments = [
    { expense: { id: 'e1', date: '2026-10-20', description: 'Heladera', installments: 6, categoryId: 'food' }, card: visa, number: 2, amount: 100 },
    { expense: { id: 'e2', date: '2026-11-08', description: 'Hosting', installments: 1, currency: 'USD', categoryId: 'bakery' }, card: visa, number: 1, amount: 15000 },
    { expense: { id: 'e3', date: '2026-11-09', description: 'Cine', installments: 1, categoryId: 'fun' }, card: visa, number: 1, amount: 900 },
  ]
  const movements = [
    { id: 'm1', date: '2026-11-12', type: 'expense', amount: 60.5, description: 'Pan', categoryId: 'bakery' },
    { id: 'm2', date: '2026-11-03', type: 'expense', amount: 25, currency: 'USD', description: 'Café', categoryId: 'food' },
    { id: 'm3', date: '2026-10-30', type: 'expense', amount: 999, description: 'Otro mes', categoryId: 'food' },
  ]

  it('lists what a main category and its subcategories took in the month, the newest first', () => {
    const items = categoryItems(food, all, installments, movements, '2026-11')
    expect(items.map((item) => item.id)).toEqual(['m1', 'e2-1', 'm2', 'e1-2'])
    expect(items[3]).toEqual({
      id: 'e1-2',
      source: 'card',
      date: '2026-10-20',
      description: 'Heladera',
      amount: 100,
      currency: 'ARS',
      categoryId: 'food',
      card: visa,
      installment: { number: 2, count: 6 },
    })
    expect(items[1].inDollars).toBe(true)
    expect(items[2]).toMatchObject({ source: 'movement', amount: 25, currency: 'USD' })
  })

  it('lists only its own for a subcategory', () => {
    expect(categoryItems(bakery, all, installments, movements, '2026-11').map((item) => item.id)).toEqual(['m1', 'e2-1'])
  })

  it('adds up to what categoryMonth gives', () => {
    const spending = new Map([['food', 100], ['bakery', 15000], ['fun', 900]])
    const month = categoryMonth(food, all, monthByCategory(spending, movements, '2026-11'), new Map())
    const items = categoryItems(food, all, installments, movements, '2026-11')
    const sum = (currency) => items.filter((item) => item.currency === currency).reduce((total, item) => total + item.amount, 0)
    expect({ pesos: sum('ARS'), usd: sum('USD') }).toEqual({ pesos: month.pesos, usd: month.usd })
  })
})

describe('the fallback category', () => {
  const food = { id: 'food', name: 'Comida', kind: 'expense' }
  const salary = { id: 'pay', name: 'Sueldo', kind: 'income' }

  it('is the one with its id, or a main one called "Otros"', () => {
    const renamed = { ...FALLBACK_CATEGORIES.expense, name: 'Varios' }
    expect(fallbackCategory([food, renamed], 'expense')).toBe(renamed)
    const others = { id: 'x', name: ' otros ', kind: 'expense' }
    expect(fallbackCategory([food, others], 'expense')).toBe(others)
    // Not a subcategory, and not one of the other kind.
    expect(fallbackCategory([food, { ...others, parentId: 'food' }, { ...others, id: 'y', kind: 'income' }], 'expense')).toBeUndefined()
  })

  it('is made when it is not there, and brought back when it was archived', () => {
    const made = withFallback([food], 'expense')
    expect(made.fallback).toEqual(FALLBACK_CATEGORIES.expense)
    expect(made.categories).toEqual([food, FALLBACK_CATEGORIES.expense])
    expect(isValidCategory(made.fallback)).toBe(true)

    const archived = { id: 'x', name: 'Otros', kind: 'expense', archived: true }
    const back = withFallback([food, archived], 'expense')
    expect(back.fallback).toEqual({ id: 'x', name: 'Otros', kind: 'expense' })
    expect(back.categories).toEqual([food, back.fallback])

    const there = [food, FALLBACK_CATEGORIES.expense]
    expect(withFallback(there, 'expense').categories).toBe(there)
  })

  it('takes another id when its own is in use by something else', () => {
    const moved = { ...FALLBACK_CATEGORIES.expense, name: 'Kiosco', parentId: 'food' }
    expect(withFallback([food, moved], 'expense').fallback.id).toBe('cat-otros-gastos-2')
  })

  it('files what has no category, or one that is gone or of the other kind, each under the one of its kind', () => {
    const expenses = [
      { id: 'e1', categoryId: 'food' },
      { id: 'e2' },
      { id: 'e3', categoryId: 'gone' },
    ]
    const movements = [
      { id: 'm1', type: 'income', categoryId: 'pay' },
      { id: 'm2', type: 'income', categoryId: 'food' },
      { id: 'm3', type: 'expense', categoryId: 'food' },
    ]
    const result = fileUncategorized([food, salary], { expenses, movements })
    expect(result.moved).toBe(3)
    expect(result.categories).toEqual([food, salary, FALLBACK_CATEGORIES.expense, FALLBACK_CATEGORIES.income])
    expect(result.lists.expenses.map((item) => item.categoryId)).toEqual(['food', 'cat-otros-gastos', 'cat-otros-gastos'])
    expect(result.lists.movements.map((item) => item.categoryId)).toEqual(['pay', 'cat-otros-ingresos', 'food'])
  })

  it('changes nothing when everything has its category', () => {
    const expenses = [{ id: 'e1', categoryId: 'food' }]
    const categories = [food]
    const result = fileUncategorized(categories, { expenses })
    expect(result).toEqual({ categories, lists: { expenses }, moved: 0 })
    expect(result.categories).toBe(categories)
    expect(result.lists.expenses).toBe(expenses)
  })
})

describe('cutting the statistics to one source', () => {
  const cards = [{ id: 'c1', name: 'Visa', color: '#60a5fa' }, { id: 'c2', name: 'Master', color: '#f87171' }]
  const accounts = [{ id: 'a1', name: 'Banco', color: '#34d399' }, { id: 'a2', name: 'Efectivo', color: '#fbbf24' }]
  const expenses = [{ id: 'e1', cardId: 'c1' }, { id: 'e2', cardId: 'c1' }]
  const movements = [{ id: 'm1', accountId: 'a2' }, { id: 'm2' }]

  it('keeps one card, or the movements of one account, or everything', () => {
    expect(scopeSources(expenses, movements, 'all')).toEqual({ cardExpenses: expenses, movements })
    expect(scopeSources(expenses, movements, 'card:c1')).toEqual({ cardExpenses: expenses, movements: [] })
    expect(scopeSources(expenses, movements, 'account:a2')).toEqual({ cardExpenses: [], movements: [movements[0]] })
  })

  it('offers the cards and the accounts that have something, cards first', () => {
    expect(statsScopes(cards, accounts, expenses, movements)).toEqual([
      { scope: 'card:c1', name: 'Visa', color: '#60a5fa' },
      { scope: 'account:a2', name: 'Efectivo', color: '#fbbf24' },
    ])
  })
})
