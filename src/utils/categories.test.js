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
  isNameTaken,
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
