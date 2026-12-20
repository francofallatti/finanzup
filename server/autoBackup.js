// The automatic backup: with a folder chosen in the settings (the one Google Drive, OneDrive
// or Dropbox sync), the backup of the whole app is written there by itself a while after the
// data changes, keeping the newest `keep` files. The syncing program takes it off the computer.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { readDataFolder } from '../scripts/restoreData.js'
import { hashText, toFullBackupCsv } from '../src/utils/backup.js'

// 'finanzup-backup-2026-12-20T14-30-59.csv': the time tells them from the one downloaded by
// hand ('finanzup-backup-2026-12-20.csv'), which is never deleted.
export const AUTO_FILE = /^finanzup-backup-(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})\.csv$/
export const DEFAULT_KEEP = 10

const stamp = (date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 19).replaceAll(':', '-')

// The automatic backups in a folder, the newest first.
export function autoFiles(dir) {
  if (!dir || !fs.existsSync(dir)) return []
  return fs
    .readdirSync(dir)
    .filter((name) => AUTO_FILE.test(name))
    .sort()
    .reverse()
}

// 'YYYY-MM-DDTHH:mm:ss' (local) of one of those files.
const timeOf = (name) => {
  const [, day, h, m, s] = AUTO_FILE.exec(name)
  return `${day}T${h}:${m}:${s}`
}

// The folders the programs that sync to the cloud usually leave on this computer, with a
// `FinanzUp` folder inside: what the settings offer to choose with one click.
export function suggestedFolders({ env = process.env, home = os.homedir(), exists = fs.existsSync } = {}) {
  const roots = [
    ...(process.platform === 'win32'
      ? 'CDEFGHIJKLMNOPQRSTUVWXYZ'.split('').flatMap((letter) => [
          ['Google Drive', `${letter}:\\Mi unidad`],
          ['Google Drive', `${letter}:\\My Drive`],
        ])
      : []),
    ['Google Drive', path.join(home, 'Google Drive')],
    ['Google Drive', path.join(home, 'My Drive')],
    ['OneDrive', env.OneDrive],
    ['OneDrive', env.OneDriveConsumer],
    ['OneDrive', env.OneDriveCommercial],
    ['OneDrive', path.join(home, 'OneDrive')],
    ['Dropbox', path.join(home, 'Dropbox')],
  ]
  const seen = new Set()
  return roots
    .filter(([, root]) => root && exists(root))
    .map(([name, root]) => ({ name, dir: path.join(root, 'FinanzUp') }))
    .filter(({ dir }) => !seen.has(dir.toLowerCase()) && seen.add(dir.toLowerCase()))
}

// Checks the folder can take the backup, creating it when only the last part is missing.
// Returns it resolved; throws with what is wrong.
export function prepareFolder(dir) {
  const target = path.resolve(String(dir).trim())
  if (!path.isAbsolute(String(dir).trim())) throw new Error('Escribí la ruta completa de la carpeta (por ejemplo G:\\Mi unidad\\FinanzUp).')
  if (!fs.existsSync(target)) {
    if (!fs.existsSync(path.dirname(target))) throw new Error(`No existe la carpeta ${path.dirname(target)}.`)
    fs.mkdirSync(target)
  }
  if (!fs.statSync(target).isDirectory()) throw new Error(`${target} no es una carpeta.`)
  const probe = path.join(target, '.finanzup-probe')
  try {
    fs.writeFileSync(probe, '')
    fs.rmSync(probe)
  } catch {
    throw new Error(`No se puede escribir en ${target}.`)
  }
  return target
}

// `readConfig` gives `{ dir, keep }`, or nothing while it is off. `schedule` is called after
// every save: the backup is written `delay` ms after the last one, and only when the data are
// not the same as in the newest file already there. `run` writes it now. `status` says how
// it went: `{ lastAt, lastFile, error, upToDate }`, `upToDate` when the newest file there has
// the data as they are now.
export function createAutoBackup({ dataDir, readConfig, delay = 15000, now = () => new Date() }) {
  let timer = null
  let fingerprint = null
  let error = ''

  const run = () => {
    clearTimeout(timer)
    timer = null
    const config = readConfig()
    if (!config) return null
    try {
      const { dir, keep } = config
      const csv = toFullBackupCsv(readDataFolder(dataDir).full)
      const hash = hashText(csv)
      const [newest] = autoFiles(dir)
      // After a restart, the newest file there says what was saved last.
      if (fingerprint === null && newest) fingerprint = hashText(fs.readFileSync(path.join(dir, newest), 'utf8'))
      if (hash === fingerprint && newest) {
        error = ''
        return newest
      }
      if (!fs.existsSync(dir)) throw new Error(`No se encuentra la carpeta ${dir}.`)
      const name = `finanzup-backup-${stamp(now())}.csv`
      const temp = path.join(dir, '.finanzup-backup.tmp')
      fs.writeFileSync(temp, csv)
      fs.renameSync(temp, path.join(dir, name))
      fingerprint = hash
      for (const old of autoFiles(dir).slice(keep)) fs.rmSync(path.join(dir, old), { force: true })
      error = ''
      return name
    } catch (runError) {
      error = runError.message
      return null
    }
  }

  return {
    run,
    schedule() {
      if (!readConfig()) return
      clearTimeout(timer)
      timer = setTimeout(run, delay)
      timer.unref?.()
    },
    // A new folder starts over: what was saved in the other one doesn't count.
    reset() {
      fingerprint = null
      error = ''
    },
    status() {
      const config = readConfig()
      if (!config) return { lastAt: null, lastFile: null, error: '', upToDate: false }
      const [lastFile = null] = autoFiles(config.dir)
      let upToDate = false
      try {
        upToDate =
          Boolean(lastFile) &&
          hashText(fs.readFileSync(path.join(config.dir, lastFile), 'utf8')) ===
            hashText(toFullBackupCsv(readDataFolder(dataDir).full))
      } catch {
        // A broken document or a folder that is gone: not up to date.
      }
      return { lastAt: lastFile && timeOf(lastFile), lastFile, error, upToDate, pending: Boolean(timer) }
    },
  }
}
