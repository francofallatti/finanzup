import { describe, expect, it } from 'vitest'
import { compareVersions, isVersion } from './version.js'

describe('compareVersions', () => {
  it('orders by date and then by the release of that day', () => {
    expect(compareVersions('v2026.12.12', 'v2026.12.12')).toBe(0)
    expect(compareVersions('v2026.12.11', 'v2026.12.12')).toBeLessThan(0)
    expect(compareVersions('v2027.01.02', 'v2026.12.30')).toBeGreaterThan(0)
    expect(compareVersions('v2026.12.12', 'v2026.12.12.2')).toBeLessThan(0)
    expect(compareVersions('v2026.12.12.10', 'v2026.12.12.9')).toBeGreaterThan(0)
  })
})

describe('isVersion', () => {
  it('accepts the tags of the releases and nothing else', () => {
    expect(isVersion('v2026.12.12.3')).toBe(true)
    expect(isVersion('2026.12.12')).toBe(false)
    expect(isVersion('v1.x')).toBe(false)
    expect(isVersion(null)).toBe(false)
  })
})
