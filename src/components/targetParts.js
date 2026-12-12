// How the parts of the target allocation are named and colored: TargetCard and TargetModal
// read them.
import { CASH_COLOR, NEUTRAL_COLOR } from '../utils/colors.js'
import { CASH_SYMBOL } from '../utils/portfolio.js'

// The asset types, in the order the form lists them.
export const TARGET_TYPES = [
  { key: 'stock', label: 'Acciones', color: '#a855f7' },
  { key: 'crypto', label: 'Criptomonedas', color: '#f59e0b' },
  { key: 'cash', label: 'Efectivo', color: CASH_COLOR },
]

export const KIND_LABELS = { type: 'Por tipo', asset: 'Por activo' }

// `{ label, color }` of the part `key` of a target of `kind`. `catalog` gives the color of an asset.
export function targetPart(kind, key, catalog) {
  if (kind === 'type') return TARGET_TYPES.find((type) => type.key === key) ?? { label: key, color: NEUTRAL_COLOR }
  if (key === CASH_SYMBOL) return { label: 'Efectivo (USD)', color: CASH_COLOR }
  return { label: key, color: catalog.find((asset) => asset.symbol === key)?.color ?? NEUTRAL_COLOR }
}
