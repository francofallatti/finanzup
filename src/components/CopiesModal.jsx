import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import ConfirmButton from './ConfirmButton.jsx'
import { listed } from './backupTexts.js'
import { useCloseOnEscape } from '../hooks/useCloseOnEscape.js'
import { formatDateTime } from '../utils/format.js'

// Why the data was being replaced when each copy was kept.
const REASONS = {
  restore: 'Antes de restaurar un backup',
  import: 'Antes de importar de otra app',
  reset: 'Antes de empezar de cero',
  return: 'Antes de volver a otra copia',
}
// What a copy says it has, the lists that tell one from another.
const COUNTED = [
  ['movements', 'movimiento', 'movimientos'],
  ['expenses', 'gasto de tarjeta', 'gastos de tarjeta'],
  ['transactions', 'transacción', 'transacciones'],
  ['accounts', 'cuenta', 'cuentas'],
  ['categories', 'categoría', 'categorías'],
]
const describe = (counts) => {
  const parts = COUNTED.filter(([key]) => counts[key]).map(([key, one, many]) => `${counts[key]} ${counts[key] === 1 ? one : many}`)
  return parts.length ? listed(parts) : ''
}

// The copies of the data that each restore, import and reset kept, from the settings: the
// list, the newest first, and going back to one (two clicks). Going back replaces all the
// data with what the copy has, and keeps what there is now as one more copy. `load` resolves
// to the copies (`[{ id, reason, at, counts }]`) and `onRestore` gets the id of one and
// throws with the reason when it can't be done.
export default function CopiesModal({ load, onRestore, onClose }) {
  const [copies, setCopies] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [working, setWorking] = useState('')
  const pressedBackdrop = useRef(false)
  useCloseOnEscape(onClose)

  useEffect(() => {
    let live = true
    load()
      .then((list) => live && setCopies(list))
      .catch((loadError) => live && setError(loadError.message))
    return () => {
      live = false
    }
  }, [load])

  const when = (copy) => formatDateTime(new Date(copy.at))
  const restore = async (copy) => {
    setWorking(copy.id)
    try {
      await onRestore(copy.id)
      setNotice(`Listo: los datos volvieron a como estaban el ${when(copy)}. Lo que había quedó como una copia más.`)
      setError('')
      setCopies(await load())
    } catch (restoreError) {
      setError(restoreError.message)
      setNotice('')
    } finally {
      setWorking('')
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
      <div className="modal modal--copies" role="dialog" aria-modal="true" aria-labelledby="copies-title">
        <div className="modal__header">
          <h3 id="copies-title">Copias anteriores</h3>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        <div className="backup">
          <p className="modal__hint">
            Antes de restaurar un backup, importar de otra app o empezar de cero, la app guarda una copia de todos
            los datos como estaban. Volver a una reemplaza todo lo que hay por lo que tenía (la key de Finnhub no
            cambia), y lo de ahora queda guardado como una copia más, así que también se deshace.
          </p>
          {notice && <p className="modal__hint backup__notice">{notice}</p>}
          {error && <p className="modal__error">{error}</p>}
          {!copies && !error && <p className="modal__hint">Cargando…</p>}
          {copies?.length === 0 && <p className="modal__hint">Todavía no hay ninguna copia.</p>}
          {copies?.length > 0 && (
            <ul className="copies">
              {copies.map((copy) => (
                <li key={copy.id} className="copies__row">
                  <div className="copies__main">
                    <strong>{when(copy)}</strong>
                    <span className="muted">{REASONS[copy.reason] ?? 'Copia de los datos'}</span>
                    <span className="muted">{describe(copy.counts) || 'Sin datos'}</span>
                  </div>
                  <ConfirmButton
                    className="ghost-button"
                    confirmLabel="Confirmar: reemplazar todo"
                    ariaLabel={`Volver a la copia del ${when(copy)}`}
                    disabled={Boolean(working)}
                    onConfirm={() => restore(copy)}
                  >
                    {working === copy.id ? 'Volviendo…' : 'Volver a esta'}
                  </ConfirmButton>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}
