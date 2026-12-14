import { describe, expect, it } from 'vitest'
import { findMerchantError, matchMerchant, merchantName, parsePatterns } from './merchants.js'

const uber = { id: 'm1', name: 'Uber', patterns: ['UBER', 'UBR PENDING'] }
const eats = { id: 'm2', name: 'Uber Eats', patterns: ['UBER EATS'] }
const shop = { id: 'm3', name: 'Bazar casa', patterns: ['Bazar del Centro'] }
const merchants = [uber, eats, shop]

describe('parsePatterns', () => {
  it('takes one pattern per line, trimmed and once', () => {
    expect(parsePatterns('UBER\n  ubr   pending \r\n\nuber\nPAYU*AR*UBER, SA')).toEqual(['UBER', 'ubr pending', 'PAYU*AR*UBER, SA'])
    expect(parsePatterns('  \n')).toEqual([])
  })
})

describe('matchMerchant', () => {
  it('finds the merchant whose pattern the text has, whatever the capitals, accents and spaces', () => {
    expect(matchMerchant('PAYU*AR*UBER', merchants)).toEqual({ merchant: uber, pattern: 'UBER' })
    expect(matchMerchant('ubr  pending 1234', merchants)).toEqual({ merchant: uber, pattern: 'UBR PENDING' })
    expect(matchMerchant('BAZÁR DEL CENTRO T', merchants).merchant).toBe(shop)
  })

  it('prefers the longest pattern', () => {
    expect(matchMerchant('UBER EATS PENDING', merchants).merchant).toBe(eats)
    expect(matchMerchant('UBER EATS PENDING', [eats, uber]).merchant).toBe(eats)
  })

  it('is null when no pattern is in the text', () => {
    expect(matchMerchant('CABIFY', merchants)).toBeNull()
    expect(matchMerchant('', merchants)).toBeNull()
    expect(matchMerchant(undefined, merchants)).toBeNull()
    expect(matchMerchant('UBER', [])).toBeNull()
  })
})

describe('merchantName', () => {
  it('gives the name of the merchant, or the text tidied up', () => {
    expect(merchantName('UBER TRIP', merchants)).toBe('Uber')
    expect(merchantName('  CABIFY   VIAJE ', merchants)).toBe('CABIFY VIAJE')
  })
})

describe('findMerchantError', () => {
  it('accepts one that shares nothing with the others, and itself when edited', () => {
    expect(findMerchantError({ id: 'm9', name: 'Cabify', patterns: ['CABIFY'] }, merchants)).toBeNull()
    expect(findMerchantError({ ...uber, patterns: ['UBER'] }, merchants)).toBeNull()
  })

  it('rejects a name or a pattern another one has', () => {
    expect(findMerchantError({ id: 'm9', name: ' uber ', patterns: ['DIDI'] }, merchants)).toMatch(/Uber/)
    expect(findMerchantError({ id: 'm9', name: 'Viajes', patterns: ['ubr pending'] }, merchants)).toMatch(/"UBR PENDING".*Uber/)
  })
})

describe('learnPattern', () => {
  const known = [{ id: 'm1', name: 'Taxi', patterns: ['PAYU*AR*TAXI'] }]

  it('adds a text to the merchant that already has that name', async () => {
    const { learnPattern } = await import('./merchants.js')
    const result = learnPattern(known, { id: 'm2', name: 'taxi', pattern: ' TAXI  PENDING ' })
    expect(result.isNew).toBe(false)
    expect(result.merchant).toEqual({ id: 'm1', name: 'Taxi', patterns: ['PAYU*AR*TAXI', 'TAXI PENDING'] })
    expect(result.merchants).toEqual([result.merchant])
  })

  it('makes a new merchant for a new name', async () => {
    const { learnPattern } = await import('./merchants.js')
    const result = learnPattern(known, { id: 'm2', name: 'Kiosco', pattern: 'KIOSCO LA ESQUINA' })
    expect(result.isNew).toBe(true)
    expect(result.merchants).toEqual([...known, { id: 'm2', name: 'Kiosco', patterns: ['KIOSCO LA ESQUINA'] }])
  })

  it('gives null when the text is already taken, or something is empty', async () => {
    const { learnPattern } = await import('./merchants.js')
    expect(learnPattern(known, { id: 'm2', name: 'Remis', pattern: 'payu*ar*taxi' })).toBeNull()
    expect(learnPattern(known, { id: 'm2', name: 'Taxi', pattern: 'PAYU*AR*TAXI' })).toBeNull()
    expect(learnPattern(known, { id: 'm2', name: ' ', pattern: 'ALGO' })).toBeNull()
    expect(learnPattern(known, { id: 'm2', name: 'Algo', pattern: '  ' })).toBeNull()
  })
})
