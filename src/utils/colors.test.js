import { describe, expect, it } from 'vitest'
import { ASSET_COLORS, CASH_COLOR, readableOn } from './colors.js'

describe('readableOn', () => {
  const DARK = '#111111'
  const LIGHT = '#f4f4f5'

  it('draws light on black and on colors too dark to show a dark icon', () => {
    for (const color of ['#000000', '#111111', '#1f2937', '#0b1f4d', '#5b0f0f', '#14532d']) {
      expect(readableOn(color)).toBe(LIGHT)
    }
  })

  it('draws dark on white and on bright colors', () => {
    for (const color of ['#ffffff', '#FACC15', '#4ade80', '#f87171', '#9ca3af']) expect(readableOn(color)).toBe(DARK)
  })

  it('keeps every color of the palette with its dark icon', () => {
    for (const color of [...ASSET_COLORS, CASH_COLOR]) expect(readableOn(color)).toBe(DARK)
  })
})
