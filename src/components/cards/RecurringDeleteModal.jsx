import { useRef, useState } from 'react'
import { X } from 'lucide-react'
import { useCloseOnEscape } from '../../hooks/useCloseOnEscape.js'
import { formatIsoDate } from '../../utils/format.js'

// Deletes a charge of an expense that repeats: only that one (`onDelete`), or that one and
// its rule, so it is not charged again (`onStop`). Both throw with the reason when they
// can't. The charges of other months stay either way. The expense manager uses it too, for a
// movement that repeats: `noun` is what the text calls it ('gasto' or 'ingreso').
export default function RecurringDeleteModal({ expense, noun = 'gasto', onDelete, onStop, onClose }) {
  const [error, setError] = useState('')
  const [working, setWorking] = useState(false)
  const pressedBackdrop = useRef(false)
  useCloseOnEscape(onClose)

  const run = (action) => async () => {
    setWorking(true)
    try {
      await action()
    } catch (deleteError) {
      setError(deleteError.message)
      setWorking(false)
    }
  }

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        pressedBackdrop.current = event.target === event.currentTarget
      }}
      onClick={(event) => pressedBackdrop.current && event.target === event.currentTarget && onClose()}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="recurring-delete-title">
        <div className="modal__header">
          <h3 id="recurring-delete-title">Borrar {expense.description}</h3>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        <div className="modal__form">
          <p className="modal__hint">
            Es un {noun} que se repite todos los meses. Podés borrar solo el del {formatIsoDate(expense.date)}, o borrarlo
            y que no se cargue más. Los de los otros meses quedan como están.
          </p>
          {error && <p className="modal__error">{error}</p>}

          <div className="modal__actions modal__actions--stacked">
            <button type="button" className="ghost-button" disabled={working} onClick={run(onDelete)}>
              Borrar solo este
            </button>
            <button type="button" className="ghost-button danger" disabled={working} onClick={run(onStop)}>
              Borrar y que no se repita más
            </button>
            <button type="button" className="ghost-button" onClick={onClose}>
              Cancelar
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
