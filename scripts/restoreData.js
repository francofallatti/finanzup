// Replaces the data with a backup: the catalog and the transactions with one of the
// portfolio, the credit cards and their expenses with one of the cards, the categories
// with one of theirs, the accounts and their transfers with one of theirs, or the movements
// of the expense manager with one of theirs, or the budget with one of its own; the one of
// the whole app (`{ full }`) replaces them all at once. A backup only touches the files of its kind. Shared by the local API
// (`PUT /api/backup`), by `npm run restore` and by the executable, for when the app doesn't open.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { backupToBudget, findBackupError } from '../src/utils/backup.js'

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

// Throws if the backup can't be restored; nothing is written in that case.
// Returns the folder where the files it replaced were kept: `before-restore-<when>`, or
// `before-<reason>-<when>` when it is replacing them for another `reason` (starting over).
export function restoreData(
  backup,
  { dataDir = DATA_DIR, safetyDir = SAFETY_DIR, now = new Date(), reason = 'restore' } = {},
) {
  const error = findBackupError(backup)
  if (error) throw new Error(`No se puede restaurar: ${error}.`)

  // The files are copied as they are, without reading them: a broken JSON is kept too.
  const keptIn = path.join(safetyDir, `before-${reason}-${stamp(now)}`)
  fs.mkdirSync(keptIn, { recursive: true })
  for (const file of [...Object.values(FILES), BUDGET_FILE]) {
    const current = path.join(dataDir, file)
    if (fs.existsSync(current)) fs.copyFileSync(current, path.join(keptIn, file))
  }

  // Each file is written next to the real one and then swapped in, so a crash can't leave it half written.
  const write = (file, content) => {
    const target = path.join(dataDir, file)
    fs.writeFileSync(`${target}.tmp`, JSON.stringify(content, null, 2) + '\n')
    fs.renameSync(`${target}.tmp`, target)
  }
  for (const part of backup.full ? Object.values(backup.full) : [backup]) {
    for (const [key, file] of Object.entries(FILES)) {
      if (part[key] !== undefined) write(file, part[key])
    }
    if (part.groups !== undefined) write(BUDGET_FILE, backupToBudget(part))
  }
  return keptIn
}
