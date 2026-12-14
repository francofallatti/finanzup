// The names of the shops: a statement names the same shop in many ways ("UBR PENDING",
// "UBER TRIP", "PAYU*AR*UBER") and each one is kept under one name ("Uber"). A merchant is
// `{ id, name, patterns }`: an imported text that has one of its `patterns` gets its `name`.
// Only an import renames: what is typed by hand stays as it was typed.
import { areValidKeywords, normalizeText } from './categories.js'

// What the form's box becomes, one pattern per line: each one trimmed, once. A pattern can
// have commas and asterisks, as the statement brings them.
export function parsePatterns(text) {
  const seen = new Set()
  return text
    .split(/\r?\n/)
    .map((pattern) => pattern.replace(/\s+/g, ' ').trim())
    .filter((pattern) => {
      const key = normalizeText(pattern)
      if (!key || seen.has(key)) return false
      seen.add(key)
      return true
    })
}

// The patterns as a merchant keeps them: texts with something in them, none twice.
export const areValidPatterns = areValidKeywords

// Why `merchant` can't be kept among `merchants`, or null: two with the same name would be
// one shop listed twice, and a pattern belongs to one, or a text would have two names.
export function findMerchantError(merchant, merchants) {
  const name = normalizeText(merchant.name ?? '')
  const own = new Set((merchant.patterns ?? []).map(normalizeText))
  for (const other of merchants) {
    if (other.id === merchant.id) continue
    if (normalizeText(other.name) === name) return `ya hay un comercio que se llama ${other.name}`
    const taken = other.patterns.find((pattern) => own.has(normalizeText(pattern)))
    if (taken) return `"${taken}" ya es un texto de ${other.name}`
  }
  return null
}

// The merchant a text of a statement belongs to, with the pattern that says so:
// `{ merchant, pattern }`, or null. Texts are compared without minding capitals, accents or
// spaces, and the longest pattern wins, as the most specific one ("UBER EATS" over "UBER").
export function matchMerchant(text, merchants) {
  const key = normalizeText(text ?? '')
  if (!key) return null
  let best = null
  for (const merchant of merchants) {
    for (const pattern of merchant.patterns) {
      const wanted = normalizeText(pattern)
      if (key.includes(wanted) && (!best || wanted.length > best.length)) best = { merchant, pattern, length: wanted.length }
    }
  }
  return best && { merchant: best.merchant, pattern: best.pattern }
}

// How an imported text is saved: under the name of its merchant, or as it came (without the
// spaces around, and one between words) when none claims it.
export const merchantName = (text, merchants) =>
  matchMerchant(text, merchants)?.merchant.name ?? (text ?? '').replace(/\s+/g, ' ').trim()

// `merchants` with `pattern` kept under `name` (what an import learned from a description
// typed over a text of the statement): one more text of the merchant that has that name, or a
// new merchant (`id`). `{ merchants, merchant, isNew }`, or null when it can't be kept: the
// name or the text is empty, or the text is already of another one.
export function learnPattern(merchants, { id, name, pattern }) {
  const tidy = (text) => text.replace(/\s+/g, ' ').trim()
  const known = merchants.find((merchant) => normalizeText(merchant.name) === normalizeText(name))
  const wanted = tidy(pattern)
  const merchant = known
    ? { ...known, patterns: [...known.patterns, wanted] }
    : { id, name: tidy(name), patterns: [wanted] }
  if (!merchant.name || !normalizeText(wanted) || !areValidPatterns(merchant.patterns)) return null
  if (findMerchantError(merchant, merchants)) return null
  return {
    merchants: known ? merchants.map((item) => (item === known ? merchant : item)) : [...merchants, merchant],
    merchant,
    isNew: !known,
  }
}
