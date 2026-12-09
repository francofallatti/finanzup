import { createContext, useContext, useEffect, useState } from 'react'
import { fetchDollarHistory, fetchDollarRates } from '../services/dolarApi.js'
import { moneyFormatters } from '../utils/format.js'

const REFRESH_INTERVAL = 10 * 60 * 1000

// The formatters for the display currency (moneyFormatters). App provides them;
// without a provider, amounts show in dollars.
export const MoneyContext = createContext(moneyFormatters(null))

export const useMoney = () => useContext(MoneyContext)

// Today's dollars (`{ ccl, card, official, mep, blue, updatedAt }`, fetchDollarRates), or null until
// it loads or if it fails. Fetched only while `enabled`, and refreshed every 10 minutes.
export function useDollarRates(enabled) {
  const [rates, setRates] = useState(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!enabled) return
    let cancelled = false

    const load = async () => {
      try {
        const latest = await fetchDollarRates()
        if (cancelled) return
        setRates(latest)
        setFailed(false)
      } catch {
        // Keeps the last rates, if there were any.
        if (!cancelled) setFailed(true)
      }
    }

    load()
    const timer = setInterval(load, REFRESH_INTERVAL)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [enabled])

  // Loading: wanted, not here yet and not failed.
  return { rates, failed, loading: enabled && !rates && !failed }
}

// The past rates of the dollars `kinds` (an array of 'card' and 'official'), as
// `{ [kind]: Map }` (fetchDollarHistory), or null until they load. Asked for once per kind.
export function useDollarHistory(kinds) {
  const key = kinds.join(',')
  const [state, setState] = useState({ history: null, failed: false })

  useEffect(() => {
    if (!key) return
    let cancelled = false
    const wanted = key.split(',')
    Promise.all(wanted.map(fetchDollarHistory))
      .then((maps) => {
        if (cancelled) return
        setState({ history: Object.fromEntries(wanted.map((kind, index) => [kind, maps[index]])), failed: false })
      })
      .catch(() => {
        if (!cancelled) setState((prev) => ({ ...prev, failed: true }))
      })
    return () => {
      cancelled = true
    }
  }, [key])

  return state
}
