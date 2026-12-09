import { useRef, useState } from 'react'
import { Download, Upload, X } from 'lucide-react'
import ConfirmButton from './ConfirmButton.jsx'
import { useCloseOnEscape } from '../hooks/useCloseOnEscape.js'
import {
  backupFileName,
  backupKind,
  findBackupError,
  parseBackupCsv,
  summarizeRestore,
  toBackupCsv,
} from '../utils/backup.js'

function download(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  URL.revokeObjectURL(url)
}

const plural = (count, [one, many]) => `${count} ${count === 1 ? one : many}`

// "2 nuevas, 1 distinta y 3 que no están en el backup", or null when nothing changes.
function describeChanges({ added, changed, removed }, { fresh, different }) {
  const parts = [
    added && plural(added, fresh),
    changed && plural(changed, different),
    removed && `${removed} que no ${removed === 1 ? 'está' : 'están'} en el backup`,
  ].filter(Boolean)
  if (!parts.length) return null
  return listed(parts)
}

// "a, b y c"
const listed = (parts) => (parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} y ${parts.at(-1)}`)

const FEMININE = { fresh: ['nueva', 'nuevas'], different: ['distinta', 'distintas'] }
const MASCULINE = { fresh: ['nuevo', 'nuevos'], different: ['distinto', 'distintos'] }

// What changes between the backups of the portfolio, the credit cards, the categories and the accounts:
// the lists each one holds (`key` in the backup) and how the texts name them. `lost` is the
// list whose items missing from the backup get a warning, and `foreign` what is said when
// its file is chosen on another screen.
const KINDS = {
  portfolio: {
    title: 'Backup del portfolio',
    lists: [
      { key: 'transactions', name: ['transacción', 'transacciones'], label: 'Transacciones', words: FEMININE },
      { key: 'assets', name: ['activo', 'activos'], label: 'Activos', words: MASCULINE },
    ],
    lost: 'transactions',
    holds: 'del catálogo: todo lo necesario para reconstruir el portfolio',
    replaces: 'las transacciones y el catálogo',
    foreign: 'Es un backup del portfolio: se restaura desde la pantalla del portfolio.',
  },
  cards: {
    title: 'Backup de las tarjetas',
    lists: [
      { key: 'cards', name: ['tarjeta', 'tarjetas'], label: 'Tarjetas', words: FEMININE },
      { key: 'expenses', name: ['gasto', 'gastos'], label: 'Gastos', words: MASCULINE },
    ],
    lost: 'expenses',
    holds: 'todo lo necesario para reconstruir las tarjetas',
    replaces: 'las tarjetas y sus gastos',
    foreign: 'Es un backup de las tarjetas: se restaura desde la pantalla de tarjetas.',
  },
  categories: {
    title: 'Backup de las categorías',
    lists: [{ key: 'categories', name: ['categoría', 'categorías'], label: 'Categorías', words: FEMININE }],
    lost: 'categories',
    holds: 'las de gastos y las de ingresos',
    replaces: 'las categorías',
    foreign: 'Es un backup de las categorías: se restaura desde la pantalla de categorías.',
  },
  accounts: {
    title: 'Backup de las cuentas',
    lists: [
      { key: 'accounts', name: ['cuenta', 'cuentas'], label: 'Cuentas', words: FEMININE },
      { key: 'transfers', name: ['transferencia', 'transferencias'], label: 'Transferencias', words: FEMININE },
    ],
    lost: 'accounts',
    holds: 'todo lo necesario para reconstruir los saldos',
    replaces: 'las cuentas y sus transferencias',
    foreign: 'Es un backup de las cuentas: se restaura desde la pantalla de cuentas.',
  },
  movements: {
    title: 'Backup del gestor de gastos',
    lists: [{ key: 'movements', name: ['movimiento', 'movimientos'], label: 'Movimientos', words: MASCULINE }],
    lost: 'movements',
    holds: 'los gastos y los ingresos de todos los meses',
    replaces: 'los movimientos',
    foreign: 'Es un backup del gestor de gastos: se restaura desde la pantalla del gestor de gastos.',
  },
}

// Exports the data of a screen to a CSV and restores it from one: the catalog and the
// transactions on the portfolio (`assets`, `transactions`), the credit cards and their
// expenses on the cards screen (`cards`, `expenses`) and the categories on theirs
// (`categories`, which also passes the `expenses` that use them, only to warn about the
// ones a restore leaves without a category) and the accounts and their transfers on theirs
// (`accounts`, `transfers`), and the movements on the expense manager (`movements`). Each
// screen has its own backup.
export default function BackupModal({
  assets,
  transactions,
  cards,
  expenses,
  categories,
  accounts,
  transfers,
  movements,
  onRestore,
  onClose,
}) {
  const current = movements
    ? { movements }
    : cards
      ? { cards, expenses }
      : categories
        ? { categories }
        : accounts
          ? { accounts, transfers }
          : { assets, transactions }
  const kind = backupKind(current)
  const { title, lists, lost, holds, replaces } = KINDS[kind]
  // The file chosen to restore: `{ name, backup, summary }`.
  const [chosen, setChosen] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [restoring, setRestoring] = useState(false)
  const fileInput = useRef(null)
  const pressedBackdrop = useRef(false)
  useCloseOnEscape(onClose)

  const exportBackup = () => {
    setNotice('')
    try {
      const name = backupFileName(new Date(), kind)
      download(name, toBackupCsv(current))
      setError('')
      setNotice(`Se descargó ${name}. Guardalo fuera de esta compu (por ejemplo en Drive).`)
    } catch (exportError) {
      setError(exportError.message)
    }
  }

  const chooseFile = async (event) => {
    const [file] = event.target.files
    // Cleared so choosing the same file again (after fixing it) fires the event.
    event.target.value = ''
    if (!file) return

    setChosen(null)
    setNotice('')
    try {
      const backup = parseBackupCsv(await file.text())
      if (backupKind(backup) !== kind) throw new Error(KINDS[backupKind(backup)].foreign)
      const backupError = findBackupError(backup)
      if (backupError) throw new Error(`No se puede restaurar: ${backupError}.`)
      setChosen({ name: file.name, backup, summary: summarizeRestore(current, backup) })
      setError('')
    } catch (fileError) {
      setError(fileError.message)
    }
  }

  const restore = async () => {
    setRestoring(true)
    try {
      await onRestore(chosen.backup)
      setNotice(`Listo: se restauró ${chosen.name}. Lo que había antes quedó en la carpeta backups/.`)
      setChosen(null)
      setError('')
    } catch (restoreError) {
      setError(restoreError.message)
    } finally {
      setRestoring(false)
    }
  }

  const count = (source, { key, name }) => plural(source[key].total ?? source[key].length, name)
  const changes = chosen
    ? lists
        .map((list) => ({ label: list.label, text: describeChanges(chosen.summary[list.key], list.words) }))
        .filter(({ text }) => text)
    : []
  const lostList = lists.find((list) => list.key === lost)
  const lostCount = chosen?.summary[lost].removed ?? 0
  // Expenses filed under a category the backup doesn't bring.
  const uncategorized =
    chosen && kind === 'categories'
      ? expenses.filter(
          ({ categoryId }) =>
            categoryId !== undefined && !chosen.backup.categories.some((category) => category.id === categoryId),
        ).length
      : 0
  const counts = (source) => listed(lists.map((list) => count(source, list)))

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        pressedBackdrop.current = event.target === event.currentTarget
      }}
      onClick={(event) => pressedBackdrop.current && event.target === event.currentTarget && onClose()}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="backup-title">
        <div className="modal__header">
          <h3 id="backup-title">{title}</h3>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        <div className="backup">
          <section className="backup__section">
            <h4>Exportar</h4>
            <p className="modal__hint">
              Un CSV con {counts(current)}
              {kind === 'portfolio' ? ' ' : ': '}
              {holds}.
            </p>
            <button type="button" className="add-button backup__button" onClick={exportBackup}>
              <Download size={16} /> Descargar backup
            </button>
          </section>

          <section className="backup__section">
            <h4>Restaurar</h4>
            <p className="modal__hint">
              Reemplaza {replaces} por lo que trae un backup exportado desde acá. No lo abras ni lo guardes con
              Excel: cambia los números.
            </p>
            <input ref={fileInput} type="file" accept=".csv,text/csv" hidden onChange={chooseFile} />
            <button type="button" className="ghost-button backup__button" onClick={() => fileInput.current.click()}>
              <Upload size={16} /> Elegir archivo…
            </button>

            {chosen && (
              <div className="backup__preview">
                <p>
                  <strong>{chosen.name}</strong> tiene {counts(chosen.summary)}.
                </p>
                {changes.length > 0 ? (
                  <>
                    <p>Comparado con lo que hay ahora:</p>
                    <ul>
                      {changes.map(({ label, text }) => (
                        <li key={label}>
                          {label}: {text}.
                        </li>
                      ))}
                    </ul>
                    {lostCount > 0 && (
                      <p className="modal__error">
                        Se van a perder {plural(lostCount, lostList.name)} que no {lostCount === 1 ? 'está' : 'están'}{' '}
                        en el backup.
                      </p>
                    )}
                    {uncategorized > 0 && (
                      <p className="modal__error">
                        {plural(uncategorized, ['gasto queda', 'gastos quedan'])} sin categoría: la que{' '}
                        {uncategorized === 1 ? 'tiene' : 'tienen'} no está en el backup.
                      </p>
                    )}
                    <ConfirmButton
                      className="danger-button backup__button"
                      confirmLabel="Confirmar: reemplazar todo"
                      onConfirm={restore}
                    >
                      {restoring ? 'Restaurando…' : 'Restaurar este backup'}
                    </ConfirmButton>
                  </>
                ) : (
                  <p>Es igual a lo que hay ahora: no hay nada para restaurar.</p>
                )}
              </div>
            )}
          </section>

          {notice && <p className="modal__hint backup__notice">{notice}</p>}
          {error && <p className="modal__error">{error}</p>}
        </div>
      </div>
    </div>
  )
}
