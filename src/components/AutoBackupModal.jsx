import { useRef, useState } from 'react'
import { X } from 'lucide-react'
import ConfirmButton from './ConfirmButton.jsx'
import { useCloseOnEscape } from '../hooks/useCloseOnEscape.js'

// Turns the automatic backup on in a folder, changes it, or turns it off. `state` is what
// the server says (`{ on, dir, keep, suggestions }`): the folders that sync to the cloud found
// on this computer are offered with one click. `onSave` gets `{ dir, keep }` (`dir: ''` turns
// it off) and throws with the reason when the folder can't be used.
export default function AutoBackupModal({ state, onSave, onClose }) {
  const [dir, setDir] = useState(state.dir || state.suggestions[0]?.dir || '')
  const [keep, setKeep] = useState(String(state.keep))
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const pressedBackdrop = useRef(false)
  useCloseOnEscape(onClose)

  const count = Number(keep)
  const badKeep = !Number.isInteger(count) || count < 1 || count > 100
  const save = async (config) => {
    setSaving(true)
    setError('')
    try {
      await onSave(config)
    } catch (saveError) {
      setError(saveError.message)
      setSaving(false)
    }
  }
  const submit = (event) => {
    event.preventDefault()
    save({ dir: dir.trim(), keep: count })
  }

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        pressedBackdrop.current = event.target === event.currentTarget
      }}
      onClick={(event) => pressedBackdrop.current && event.target === event.currentTarget && onClose()}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="auto-backup-title">
        <div className="modal__header">
          <h3 id="auto-backup-title">Backup automático</h3>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        <form className="modal__form" onSubmit={submit}>
          <p className="modal__hint">
            Elegí una carpeta que se sincronice con la nube (la de Google Drive para escritorio, OneDrive o Dropbox) y la
            app guarda ahí el backup de toda la app cada vez que cambian los datos, unos segundos después del último
            cambio. El programa de la nube lo saca de la compu. Si la carpeta no existe, se crea.
          </p>
          {state.suggestions.length > 0 && (
            <div className="auto-backup__suggestions" role="group" aria-label="Carpetas encontradas">
              {state.suggestions.map((suggestion) => (
                <button
                  key={suggestion.dir}
                  type="button"
                  className={`ghost-button${suggestion.dir === dir ? ' is-active' : ''}`}
                  title={suggestion.dir}
                  onClick={() => setDir(suggestion.dir)}
                >
                  {suggestion.name}
                </button>
              ))}
            </div>
          )}
          <label>
            Carpeta
            <input
              type="text"
              value={dir}
              onChange={(event) => setDir(event.target.value)}
              placeholder="G:\Mi unidad\FinanzUp"
              autoComplete="off"
              spellCheck={false}
            />
          </label>
          <label>
            Cuántos guardar
            <input type="number" min="1" max="100" value={keep} onChange={(event) => setKeep(event.target.value)} />
          </label>
          <p className="modal__hint">
            Quedan los {badKeep ? 'últimos' : `últimos ${count}`}; los más viejos se borran solos. Un backup que bajaste a
            mano en esa carpeta no se toca.
          </p>
          {error && <p className="modal__error">{error}</p>}

          <div className="modal__actions">
            {state.on && (
              <ConfirmButton
                className="ghost-button modal__actions-start"
                confirmLabel="Confirmar: apagar"
                ariaLabel="Apagar el backup automático"
                disabled={saving}
                onConfirm={() => save({ dir: '' })}
              >
                Apagar
              </ConfirmButton>
            )}
            <button type="button" className="ghost-button" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="add-button" disabled={saving || !dir.trim() || badKeep}>
              {saving ? 'Guardando…' : state.on ? 'Guardar' : 'Activar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
