// Offered by the color picker and assigned to new assets. Light tones, so the
// dark initial on the asset icon stays readable.
export const ASSET_COLORS = [
  '#f87171',
  '#fb923c',
  '#f59e0b',
  '#facc15',
  '#a3e635',
  '#4ade80',
  '#34d399',
  '#2dd4bf',
  '#22d3ee',
  '#38bdf8',
  '#60a5fa',
  '#818cf8',
  '#a78bfa',
  '#c084fc',
  '#e879f9',
  '#f472b6',
  '#fb7185',
]

export const CASH_COLOR = '#a3e635'

// What has no color of its own: an account that is gone, the expenses without a category.
export const NEUTRAL_COLOR = '#6b7280'

// The color of what is drawn on top of `color` (a `#rrggbb`): dark, or light when the
// background is too dark for it to show (black, navy, a deep red). It goes by how bright
// the eye sees the color (green counts the most, blue the least), not by its numbers.
export function readableOn(color) {
  const [red, green, blue] = [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16))
  const brightness = (red * 299 + green * 587 + blue * 114) / 1000
  return brightness < 110 ? '#f4f4f5' : '#111111'
}

// Stable per symbol, skipping colors other assets (or cash) already use while any is free.
export function pickColor(symbol, usedColors = []) {
  const taken = [CASH_COLOR, ...usedColors]
  const start = [...symbol].reduce((sum, char) => sum + char.charCodeAt(0), 0) % ASSET_COLORS.length
  const rotated = [...ASSET_COLORS.slice(start), ...ASSET_COLORS.slice(0, start)]
  return rotated.find((color) => !taken.includes(color)) ?? rotated[0]
}
