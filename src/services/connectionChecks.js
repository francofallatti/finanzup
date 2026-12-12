// Asks each service the app talks to whether it answers, for the settings screen: the other
// screens only know about the ones they use.
import { fetchDollarHistory, fetchDollarRates } from './dolarApi.js'
import { isFinnhubKeyAccepted } from './finnhubQuotes.js'
import { fetchStockPrices } from './yahooChart.js'
import { formatARS } from '../utils/format.js'

const BINANCE_PING = 'https://data-api.binance.vision/api/v3/ping'
const WEEK = 7 * 24 * 60 * 60 * 1000

// Each service: what the app calls it (`name`), who it is (`source`), what it is used for
// (`use`) and `run`, which resolves to `{ status, label?, detail? }` (the statuses of the
// menu) or throws when it doesn't answer. `run` gets the Finnhub key.
export const CONNECTION_CHECKS = [
  {
    id: 'binance',
    name: 'Cripto',
    source: 'Binance',
    use: 'Cotizaciones en vivo, precios pasados y el buscador de cripto.',
    run: async () => {
      const response = await fetch(BINANCE_PING)
      if (!response.ok) throw new Error(`Binance ${response.status}`)
      return { status: 'live', label: 'Responde' }
    },
  },
  {
    id: 'finnhub',
    name: 'Acciones',
    source: 'Finnhub',
    use: 'Cotizaciones en vivo y el buscador de acciones y ETFs. Necesita una key.',
    run: async (key) => {
      if (!key) return { status: 'disabled' }
      return (await isFinnhubKeyAccepted(key))
        ? { status: 'live', label: 'Key aceptada' }
        : { status: 'error', label: 'Key rechazada' }
    },
  },
  {
    id: 'yahoo',
    name: 'Precios pasados de acciones',
    source: 'Yahoo Finance',
    use: 'La historia del portfolio y el gráfico de precio de cada acción.',
    run: async () => {
      await fetchStockPrices('SPY', 'day', Date.now() - WEEK)
      return { status: 'live', label: 'Responde' }
    },
  },
  {
    id: 'dolarapi',
    name: 'Dólar de hoy',
    source: 'dolarapi',
    use: 'El oficial, el CCL, el MEP, el blue y el dólar tarjeta de hoy.',
    run: async () => {
      const { official, ccl } = await fetchDollarRates()
      const detail = [official && `Oficial ${formatARS(official)}`, `CCL ${formatARS(ccl)}`].filter(Boolean).join(' · ')
      return { status: 'live', label: 'Responde', detail }
    },
  },
  {
    id: 'argentinadatos',
    name: 'Dólar de días pasados',
    source: 'argentinadatos',
    use: 'El dólar del día de una orden en pesos y el del pago de un resumen.',
    run: async () => {
      await fetchDollarHistory('official')
      return { status: 'live', label: 'Responde' }
    },
  },
]

// Runs every check; `onResult(id, result)` is called as each one answers.
export function runConnectionChecks(key, onResult) {
  for (const { id, run } of CONNECTION_CHECKS) {
    run(key).then(
      (result) => onResult(id, result),
      (error) =>
        onResult(id, navigator.onLine === false ? { status: 'offline' } : { status: 'error', label: 'No responde', hint: error.message }),
    )
  }
}
