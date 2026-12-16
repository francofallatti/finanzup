import { useRef, useState } from 'react'
import { Upload, X } from 'lucide-react'
import ConfirmButton from './ConfirmButton.jsx'
import { BACKUP_TEXTS, backupChanges, backupCounts, listed } from './backupTexts.js'
import { useCloseOnEscape } from '../hooks/useCloseOnEscape.js'
import { SCREENS } from '../screens.js'
import { BACKUP_KINDS, findBackupError, isFullBackupCsv, parseBackupCsv, parseFullBackupCsv, summarizeFullRestore } from '../utils/backup.js'

const screenLabel = (kind) => SCREENS.find((screen) => screen.path === BACKUP_TEXTS[kind].path).label

// Restores the backup of the whole app, from the settings screen: one file that replaces the
// data of every screen it holds. `current` is what there is now, each backup by its kind.
export default function FullBackupModal({ current, onRestore, onClose }) {
  // The file chosen: `{ name, backup, parts }`, with what each part holds and changes.
  const [chosen, setChosen] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [restoring, setRestoring] = useState(false)
  const fileInput = useRef(null)
  const pressedBackdrop = useRef(false)
  useCloseOnEscape(onClose)

  const chooseFile = async (event) => {
    const [file] = event.target.files
    // Cleared so choosing the same file again (after fixing it) fires the event.
    event.target.value = ''
    if (!file) return

    setChosen(null)
    setNotice('')
    try {
      const text = await file.text()
      if (!isFullBackupCsv(text)) {
        // Reading it as the file of one screen says which it is, or what is wrong with it.
        parseBackupCsv(text)
        throw new Error('Es el backup de una sola pantalla: se restaura con "Restaurar" en su fila.')
      }
      const backup = parseFullBackupCsv(text)
      const backupError = findBackupError(backup)
      if (backupError) throw new Error(`No se puede restaurar: ${backupError}.`)
      const summary = summarizeFullRestore(current, backup)
      const parts = BACKUP_KINDS.filter((kind) => backup.full[kind]).map((kind) => ({
        kind,
        counts: backupCounts(kind, summary[kind]),
        changes: backupChanges(kind, summary[kind]),
      }))
      setChosen({ name: file.name, backup, parts })
      setError('')
    } catch (fileError) {
      setError(fileError.message)
    }
  }

  const restore = async () => {
    setRestoring(true)
    try {
      await onRestore(chosen.backup)
      setNotice(`Listo: se restauró ${chosen.name}. Lo que había antes quedó en «Copias anteriores», en la configuración.`)
      setChosen(null)
      setError('')
    } catch (restoreError) {
      setError(restoreError.message)
    } finally {
      setRestoring(false)
    }
  }

  const changed = chosen?.parts.some(({ changes }) => changes.length > 0)
  // The screens the file doesn't bring (one from before they had a backup): they stay as they are.
  const missing = chosen ? BACKUP_KINDS.filter((kind) => !chosen.backup.full[kind]).map(screenLabel) : []

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        pressedBackdrop.current = event.target === event.currentTarget
      }}
      onClick={(event) => pressedBackdrop.current && event.target === event.currentTarget && onClose()}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="full-backup-title">
        <div className="modal__header">
          <h3 id="full-backup-title">Restaurar toda la app</h3>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        <div className="backup">
          <section className="backup__section">
            <p className="modal__hint">
              Reemplaza los datos de todas las pantallas por lo que trae un backup completo (finanzup-backup-….csv). No
              lo abras ni lo guardes con Excel: cambia los números.
            </p>
            <input ref={fileInput} type="file" accept=".csv,text/csv" hidden onChange={chooseFile} />
            <button type="button" className="ghost-button backup__button" onClick={() => fileInput.current.click()}>
              <Upload size={16} /> Elegir archivo…
            </button>

            {chosen && (
              <div className="backup__preview">
                <p>
                  <strong>{chosen.name}</strong>, comparado con lo que hay ahora:
                </p>
                <ul>
                  {chosen.parts.map(({ kind, counts, changes }) => (
                    <li key={kind}>
                      <strong>{screenLabel(kind)}</strong> ({counts}):{' '}
                      {changes.length > 0
                        ? changes.map(({ label, text }) => `${label.toLowerCase()}, ${text}`).join('; ')
                        : 'sin cambios'}
                      .
                    </li>
                  ))}
                </ul>
                {missing.length > 0 && <p>No trae {listed(missing)}: eso queda como está.</p>}
                {changed ? (
                  <>
                    <p className="modal__error">Lo que no está en el backup se pierde.</p>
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
