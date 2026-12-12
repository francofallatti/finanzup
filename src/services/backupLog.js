// Downloads a backup and remembers, in this browser, when the last one of each kind was
// downloaded and what it held: `{ [kind]: { date, fingerprint } }` in `last-backups`.
import { backupFileName, backupFingerprint, backupKind, toBackupCsv, toFullBackupCsv } from '../utils/backup.js'

const STORAGE_KEY = 'last-backups'

export function lastBackups() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY))
    return saved && typeof saved === 'object' ? saved : {}
  } catch {
    return {}
  }
}

function save(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  URL.revokeObjectURL(url)
}

// Downloads the file of `current` (`{ assets, transactions }`, `{ cards, expenses }`…) and
// resolves to its name. Throws when the data can't be exported.
export function downloadBackup(current, date = new Date()) {
  const kind = backupKind(current)
  const name = backupFileName(date, kind)
  save(name, toBackupCsv(current))
  remember({ [kind]: current }, date)
  return name
}

// Downloads the one file of the whole app (`backups`: each backup by its kind). It counts as
// the last backup of every kind it holds.
export function downloadFullBackup(backups, date = new Date()) {
  const name = backupFileName(date, 'full')
  save(name, toFullBackupCsv(backups))
  remember(backups, date)
  return name
}

function remember(backups, date) {
  try {
    const log = lastBackups()
    for (const [kind, current] of Object.entries(backups)) {
      log[kind] = { date: date.toISOString(), fingerprint: backupFingerprint(current) }
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(log))
  } catch {
    // Without storage the file is downloaded all the same: only the date is not remembered.
  }
}
