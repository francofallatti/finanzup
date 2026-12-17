import { useRef, useState } from 'react'
import { Download, Upload, X } from 'lucide-react'
import ConfirmButton from './ConfirmButton.jsx'
import { useCloseOnEscape } from '../hooks/useCloseOnEscape.js'
import { BACKUP_TEXTS, backupChanges, backupCounts, plural } from './backupTexts.js'
import { downloadBackup } from '../services/backupLog.js'
import { backupKind, findBackupError, parseBackupCsv, summarizeRestore } from '../utils/backup.js'

// Exports the data of a screen to a CSV and restores it from one: the catalog and the
// transactions on the portfolio (`assets`, `transactions`, with its target allocation, `targets`), the credit cards and their
// expenses on the cards screen (`cards`, `expenses`) and the categories on theirs
// (`categories`, with the names of the shops, `merchants`, which also passes the `expenses` that use them, only to warn about the
// ones a restore sends to "Otros", the fallback category) and the accounts and their transfers on theirs
// (`accounts`, `transfers`), the movements on the expense manager (`movements`) and the
// budget, as its backup holds it (`budget`, `groups`). Each
// screen has its own backup, and the settings screen opens the one of any of them.
// `existingCategories` are the categories the app has, for the backups of what is filed
// under them (the cards and the expense manager): what a restore brings under a category
// that is not there goes to "Otros" too, and the form says so first.
export default function BackupModal({
  assets,
  transactions,
  targets,
  cards,
  expenses,
  recurring,
  spending,
  categories,
  merchants,
  accounts,
  transfers,
  movements,
  repeating,
  budget,
  groups,
  existingCategories,
  onRestore,
  onClose,
}) {
  const current = groups
    ? { budget, groups }
    : movements
    ? { movements, repeating: repeating ?? [] }
    : cards
      ? { cards, expenses, recurring: recurring ?? [], spending: spending ?? [] }
      : categories
        ? { categories, merchants: merchants ?? [] }
        : accounts
          ? { accounts, transfers }
          : { assets, transactions, targets: targets ?? [] }
  const kind = backupKind(current)
  const { title, lists, lost, holds, replaces } = BACKUP_TEXTS[kind]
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
      const name = downloadBackup(current)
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
      if (backupKind(backup) !== kind) throw new Error(BACKUP_TEXTS[backupKind(backup)].foreign)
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
      // The server filed things under "Otros": the page starts again with what it left.
      if (uncategorized > 0) return window.location.reload()
      setNotice(`Listo: se restauró ${chosen.name}. Lo que había antes quedó en «Copias anteriores», en la configuración.`)
      setChosen(null)
      setError('')
    } catch (restoreError) {
      setError(restoreError.message)
    } finally {
      setRestoring(false)
    }
  }

  const changes = chosen ? backupChanges(kind, chosen.summary) : []
  const lostList = lists.find((list) => list.key === lost)
  const lostCount = chosen?.summary[lost].removed ?? 0
  // What the restore leaves filed under a category that is not there, and so goes to
  // "Otros": with a backup of the categories, the expenses there are under one it doesn't
  // bring; with one of the cards or of the expense manager, what it brings under a category
  // the app doesn't have.
  const outside = (items, known) => items.filter(({ categoryId }) => !known.some((category) => category.id === categoryId)).length
  const uncategorized = !chosen
    ? 0
    : kind === 'categories'
      ? outside(expenses, chosen.backup.categories)
      : existingCategories && kind === 'cards'
        ? outside(chosen.backup.expenses, existingCategories)
        : existingCategories && kind === 'movements'
          ? outside(chosen.backup.movements, existingCategories)
          : 0
  const counts = (source) => backupCounts(kind, source)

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
                        {plural(uncategorized, kind === 'movements' ? ['movimiento pasa', 'movimientos pasan'] : ['gasto pasa', 'gastos pasan'])}{' '}
                        a la categoría «Otros»: la que {uncategorized === 1 ? 'tiene' : 'tienen'} no está{' '}
                        {kind === 'categories'
                          ? 'en el backup.'
                          : 'en la app. Si tenés el backup de las categorías, restauralo primero.'}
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
