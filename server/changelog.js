// The history of changes on disk: `changelog.txt` next to the data, one entry per line (a
// JSON object with its time). Writing appends; reading keeps the last 30 days and drops the
// older lines from the file. What each entry says comes from src/utils/changelog.js.
import fs from 'node:fs'
import path from 'node:path'
import { CHANGELOG_FILE, entryTime, readEntries } from '../src/utils/changelog.js'

export function createChangelog(dataDir, { now = () => new Date() } = {}) {
  const file = path.join(dataDir, CHANGELOG_FILE)
  const readText = () => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '')

  // Keeps the entries (`{ action, area, text, item?, before? }`), all with the same time.
  // The history is only informative: a write that went through is not failed by it.
  const record = (entries) => {
    if (!entries.length) return
    const at = entryTime(now())
    try {
      fs.appendFileSync(file, entries.map((entry) => `${JSON.stringify({ at, ...entry })}\n`).join(''))
    } catch {
      // Without the history, the data is still saved.
    }
  }

  // The entries of the last 30 days, the newest first. The older ones leave the file.
  const read = () => {
    const text = readText()
    const { entries, kept } = readEntries(text, now())
    const left = kept.length ? `${kept.join('\n')}\n` : ''
    if (left !== text) {
      try {
        fs.writeFileSync(file, left)
      } catch {
        // They are dropped next time.
      }
    }
    return entries
  }

  return { record, read }
}
