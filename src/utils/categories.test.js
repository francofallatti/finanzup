import { describe, expect, it } from 'vitest'
import { STARTER_CATEGORIES } from '../../server/starterCategories.js'
import { CATEGORY_ICON_COMPONENTS } from '../components/categories/categoryIcons.js'
import { CATEGORY_ICONS, ICON_GROUPS, MAIN_ICONS, categoriesOfKind, isNameTaken } from './categories.js'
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
