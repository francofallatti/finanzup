// What a screen remembers between visits, in this browser (`localStorage`). A convenience:
// storage can be unavailable, and then nothing is remembered.

// The text saved under `key`, or `fallback` when there is none or `isValid` rejects it.
export function readPreference(key, fallback, isValid = () => true) {
  try {
    const saved = localStorage.getItem(key)
    return saved !== null && isValid(saved) ? saved : fallback
  } catch {
    return fallback
  }
}

export function savePreference(key, value) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Not persisted; the choice still holds for this session.
  }
}
