import { describe, expect, it } from 'vitest'
import { STARTER_CATEGORIES } from '../../server/starterCategories.js'
import { CATEGORY_ICON_COMPONENTS } from '../components/categories/categoryIcons.js'
import {
  CATEGORY_ICONS,
  ICON_GROUPS,
  MAIN_ICONS,
  categoriesOfKind,
  categoryLabel,
  categoryTree,
  findParentError,
  categoryMonth,
  isNameTaken,
  monthByCategory,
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
})
