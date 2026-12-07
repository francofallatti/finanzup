import { useEffect, useRef, useState } from 'react'
import { saveItem } from '../services/dataStore.js'
import { SNAPSHOT_INTERVAL, buildSnapshot } from '../utils/history.js'

const CHECK_INTERVAL = 60 * 1000

// Saves the portfolio value (total and by asset type) to history.json
// at most once per SNAPSHOT_INTERVAL, only while live quotes are loaded (`ready`).
export function useSnapshots(initialSnapshots, assets, ready) {
  const [snapshots, setSnapshots] = useState(initialSnapshots)
  const latest = useRef({ assets, snapshots })
  const saving = useRef(false)

  latest.current = { assets, snapshots }

  useEffect(() => {
    if (!ready) return

    const check = async () => {
      const lastSnapshot = latest.current.snapshots.at(-1)
      const isDue = !lastSnapshot || Date.now() - Date.parse(lastSnapshot.timestamp) >= SNAPSHOT_INTERVAL
      if (!isDue || saving.current) return

      saving.current = true
      const snapshot = buildSnapshot(latest.current.assets, new Date().toISOString())
      try {
        // With the app open in two tabs, the server keeps the first snapshot of the hour and
        // answers with it: this tab then waits its turn from that one, like the other.
        const saved = await saveItem('/api/history', snapshot)
        setSnapshots((prev) => [...prev, saved])
      } catch {
        // Without the local server there is nowhere to save; retry on the next check.
      } finally {
        saving.current = false
      }
    }

    check()
    const timer = setInterval(check, CHECK_INTERVAL)
    return () => clearInterval(timer)
  }, [ready])

  return snapshots
}
