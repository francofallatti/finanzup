import { describe, expect, it } from 'vitest'
import { CATEGORY_ICONS, ICON_GROUPS } from './categories.js'
import { ICON_LABELS, iconLabel, searchIcons } from './iconLabels.js'

const found = (query) => searchIcons(query).flatMap((group) => group.icons)

describe('the names of the icons', () => {
  it('names every icon a category can have, and no other', () => {
    expect(Object.keys(ICON_LABELS).sort()).toEqual([...CATEGORY_ICONS].sort())
    expect(Object.values(ICON_LABELS).every((label) => label.trim() !== '')).toBe(true)
  })

  it('shows the first name of each', () => {
    expect(iconLabel('car')).toBe('auto')
    expect(iconLabel('piggy-bank')).toBe('alcancía')
    expect(iconLabel('not-an-icon')).toBe('not-an-icon')
  })
})

describe('searching an icon', () => {
  it('gives every icon while nothing is typed', () => {
    expect(searchIcons('')).toBe(ICON_GROUPS)
    expect(searchIcons('   ')).toBe(ICON_GROUPS)
  })

  it('finds by any of its names, without minding capitals or accents', () => {
    expect(found('AUTO')).toEqual(expect.arrayContaining(['car', 'car-front', 'ev-charger']))
    expect(found('cafe')).toContain('coffee')
    expect(found('Alcancía')).toEqual(['piggy-bank'])
    expect(found('veterinaria')).toEqual(['paw-print'])
  })

  it('finds by what Lucide calls it', () => {
    expect(found('shopping cart')).toEqual(['shopping-cart'])
    expect(found('piggy')).toEqual(['piggy-bank'])
  })

  it('brings a whole theme by its name, and keeps the icons under their themes', () => {
    const salud = searchIcons('salud')
    expect(salud.find((group) => group.key === 'salud').icons).toEqual(ICON_GROUPS.find((group) => group.key === 'salud').icons)
    // An icon that is in two themes shows in both.
    expect(searchIcons('celular').map((group) => group.key)).toEqual(['shopping', 'cuentas'])
  })

  it('finds nothing for a word no icon answers to', () => {
    expect(searchIcons('xyzzy')).toEqual([])
  })
})
