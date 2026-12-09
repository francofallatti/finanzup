// DolarApi: public Argentine exchange rates, no API key, with CORS.
const RATES_URL = 'https://dolarapi.com/v1/dolares'

// The CCL dollar ("contadoconliqui"), in pesos per dollar at its selling price, and when
// it was updated. `card` is the card dollar ("tarjeta": the official one plus the taxes on
// a purchase in dollars paid in pesos), `official` the official one, `mep` the MEP ("bolsa")
// and `blue` the informal one, or null if missing.
export async function fetchDollarRates() {
  const response = await fetch(RATES_URL)
  if (!response.ok) throw new Error(`DolarApi ${response.status}`)

  const quotes = await response.json()
  const ccl = quotes.find((quote) => quote.casa === 'contadoconliqui')
  if (!ccl) throw new Error('DolarApi has no CCL')

  const card = quotes.find((quote) => quote.casa === 'tarjeta')
  const official = quotes.find((quote) => quote.casa === 'oficial')
  const mep = quotes.find((quote) => quote.casa === 'bolsa')
  const blue = quotes.find((quote) => quote.casa === 'blue')
  return {
    ccl: ccl.venta,
    card: card?.venta ?? null,
    official: official?.venta ?? null,
    mep: mep?.venta ?? null,
    blue: blue?.venta ?? null,
    updatedAt: Date.parse(ccl.fechaActualizacion),
  }
}

// ArgentinaDatos: the daily history of the same rates (no API key, with CORS).
// The whole history of a rate comes in one response, asked for once per load.
const HISTORY_URL = 'https://api.argentinadatos.com/v1/cotizaciones/dolares'
const HOUSES = { ccl: 'contadoconliqui', card: 'tarjeta', official: 'oficial' }
const histories = {}

// The selling price of every day of the dollar `kind` ('ccl', 'card' or 'official'), as a
// Map of 'YYYY-MM-DD' to pesos per dollar. Days without a market are missing.
export const fetchDollarHistory = (kind) => {
  histories[kind] ??= fetch(`${HISTORY_URL}/${HOUSES[kind]}`)
    .then((response) => {
      if (!response.ok) throw new Error(`ArgentinaDatos ${response.status}`)
      return response.json()
    })
    .then((rows) => new Map(rows.map((row) => [row.fecha, row.venta])))
    .catch((error) => {
      delete histories[kind]
      throw error
    })
  return histories[kind]
}

// The CCL dollar (selling price) of `day` ('YYYY-MM-DD', local): today's live one, or the
// closing one of that day or of the last business day before it.
export async function fetchCclOn(day) {
  // Swedish dates are 'YYYY-MM-DD'.
  if (day >= new Date().toLocaleDateString('sv-SE')) return (await fetchDollarRates()).ccl

  const rates = await fetchDollarHistory('ccl')
  const date = new Date(`${day}T12:00:00Z`)
  for (let i = 0; i < 10; i++, date.setUTCDate(date.getUTCDate() - 1)) {
    const rate = rates.get(date.toISOString().slice(0, 10))
    if (rate) return rate
  }
  throw new Error(`No CCL for ${day}`)
}
