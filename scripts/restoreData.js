// Replaces the data with a backup: the catalog and the transactions with one of the
// portfolio, the credit cards and their expenses with one of the cards, the categories
// with one of theirs, the accounts and their transfers with one of theirs, or the movements
// of the expense manager with one of theirs, or the budget with one of its own; the one of
// the whole app (`{ full }`) replaces them all at once. A backup only touches the files of its kind. Shared by the local API
// (`PUT /api/backup`), by `npm run restore` and by the executable, for when the app doesn't open.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { BACKUP_KINDS, backupKeys, backupToBudget, budgetToBackup, findBackupError } from '../src/utils/backup.js'
import { writeJson } from '../server/jsonFile.js'
import { fileUncategorizedData } from '../server/uncategorized.js'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const DATA_DIR = path.join(ROOT, 'src', 'data')
const SAFETY_DIR = path.join(ROOT, 'backups')
const FILES = {
  assets: 'assets.json',
  transactions: 'transactions.json',
  targets: 'targets.json',
  cards: 'cards.json',
  expenses: 'card-expenses.json',
  recurring: 'card-recurring.json',
  spending: 'card-spending.json',
  categories: 'categories.json',
  merchants: 'merchants.json',
  accounts: 'accounts.json',
  transfers: 'transfers.json',
  movements: 'movements.json',
  repeating: 'movement-recurring.json',
}
// The budget is one object: it is put back together from the lists of its backup.
const BUDGET_FILE = 'budget.json'

// "3 tarjetas y 12 gastos": what a backup holds, for the commands that restore one.
export const describeBackup = (backup) =>
  backup.full
    ? `toda la app (${Object.values(backup.full).map(describeBackup).join('; ')})`
    : backup.groups
    ? `el presupuesto, con ${backup.groups.length} partes`
    : backup.movements
    ? `${backup.movements.length} movimientos`
    : backup.accounts
    ? `${backup.accounts.length} cuentas y ${backup.transfers.length} transferencias`
    : backup.categories
      ? `${backup.categories.length} categorías`
      : backup.cards
        ? `${backup.cards.length} tarjetas y ${backup.expenses.length} gastos`
        : `${backup.transactions.length} transacciones y ${backup.assets.length} activos`

// '2026-11-05T14-30-59': sorts by time and is a valid folder name on Windows.
const stamp = (date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 19).replaceAll(':', '-')

// The copies `restoreData` left in `safetyDir`, the newest first: `{ id, reason, at, counts }`.
// `id` is the name of its folder, `reason` why the data was being replaced (`restore`,
// `reset`, `import`, `return`), `at` when (`YYYY-MM-DDTHH:mm:ss`, local) and `counts` how
// many items each list had (`{ movements: 12, … }`; a file that can't be read is not counted).
// Two in the same second go in their own folders: the second one ends in `-2`, and so on.
const COPY = /^before-([a-z]+)-(\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2})(?:-\d+)?$/
export function listCopies(safetyDir = SAFETY_DIR) {
  if (!fs.existsSync(safetyDir)) return []
  const length = (file) => {
    try {
      const content = JSON.parse(fs.readFileSync(file, 'utf8'))
      return Array.isArray(content) ? content.length : null
    } catch {
      return null
    }
  }
  return fs
    .readdirSync(safetyDir)
    .map((id) => ({ id, match: COPY.exec(id) }))
    .filter(({ id, match }) => match && fs.statSync(path.join(safetyDir, id)).isDirectory())
    .map(({ id, match: [, reason, when] }) => ({
      id,
      reason,
      at: `${when.slice(0, 10)}T${when.slice(11).replaceAll('-', ':')}`,
      counts: Object.fromEntries(
        Object.entries(FILES)
          .map(([key, file]) => [key, length(path.join(safetyDir, id, file))])
          .filter(([, count]) => count !== null),
      ),
    }))
    .sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id))
}

// What a copy holds, as a backup of the whole app (`{ full }`): each kind with the lists the
// copy has (one that was not there yet, empty), and no kind at all when the copy has none of
// its files. Throws when there is no such copy or one of its files is broken.
export function readCopy(id, safetyDir = SAFETY_DIR) {
  const folder = path.join(safetyDir, String(id))
  if (!COPY.test(String(id)) || !fs.existsSync(folder)) throw new Error('No se puede volver: esa copia no existe.')
  return readDataFolder(folder, (file) => `No se puede volver: el archivo ${file} de esa copia está roto.`)
}

// What a folder of data holds (the data folder, or a copy), as a backup of the whole app
// (`{ full }`). `broken` says what to throw when one of its files can't be read.
export function readDataFolder(folder, broken = (file) => `El archivo ${file} está roto.`) {
  const read = (file) => {
    const target = path.join(folder, file)
    if (!fs.existsSync(target)) return undefined
    try {
      return JSON.parse(fs.readFileSync(target, 'utf8'))
    } catch {
      throw new Error(broken(file))
    }
  }
  const full = {}
  for (const kind of BACKUP_KINDS) {
    if (kind === 'budget') {
      const budget = read(BUDGET_FILE)
      if (budget) full[kind] = budgetToBackup(budget)
      continue
    }
    const lists = backupKeys(kind).map((key) => [key, read(FILES[key])])
    if (lists.some(([, list]) => list !== undefined)) full[kind] = Object.fromEntries(lists.map(([key, list]) => [key, list ?? []]))
  }
  return { full }
}

// Deletes the copies named in `ids` (the names of their folders) and returns the ones left.
// Every id has to be a copy that is there: otherwise it throws and deletes none.
export function deleteCopies(ids, safetyDir = SAFETY_DIR) {
  const valid =
    Array.isArray(ids) &&
    ids.length > 0 &&
    ids.every((id) => typeof id === 'string' && COPY.test(id) && fs.existsSync(path.join(safetyDir, id)))
  if (!valid) throw new Error('No se puede borrar: alguna de esas copias no existe.')
  for (const id of new Set(ids)) fs.rmSync(path.join(safetyDir, id), { recursive: true, force: true })
  return listCopies(safetyDir)
}

// Throws if the backup can't be restored; nothing is written in that case.
// Returns the folder where the files it replaced were kept: `before-restore-<when>`, or
// `before-<reason>-<when>` when it is replacing them for another `reason` (starting over,
// importing from another app, going back to a copy).
export function restoreData(
  backup,
  { dataDir = DATA_DIR, safetyDir = SAFETY_DIR, now = new Date(), reason = 'restore' } = {},
) {
  const error = findBackupError(backup)
  if (error) throw new Error(`No se puede restaurar: ${error}.`)

  // The files are copied as they are, without reading them: a broken JSON is kept too.
  const base = path.join(safetyDir, `before-${reason}-${stamp(now)}`)
  let keptIn = base
  for (let n = 2; fs.existsSync(keptIn); n++) keptIn = `${base}-${n}`
  fs.mkdirSync(keptIn, { recursive: true })
  for (const file of [...Object.values(FILES), BUDGET_FILE]) {
    const current = path.join(dataDir, file)
    if (fs.existsSync(current)) fs.copyFileSync(current, path.join(keptIn, file))
  }

  // A crash can't leave a file half written (`writeJson`); what they had is already in `keptIn`.
  const write = (file, content) => writeJson(path.join(dataDir, file), content)
  for (const part of backup.full ? Object.values(backup.full) : [backup]) {
    for (const [key, file] of Object.entries(FILES)) {
      if (part[key] !== undefined) write(file, part[key])
    }
    if (part.groups !== undefined) write(BUDGET_FILE, backupToBudget(part))
  }
  // What the backup left without its category (expenses of a category it does not bring, or
  // from before the category was asked for) goes to "Otros".
  fileUncategorizedData(dataDir)
  return keptIn
}
