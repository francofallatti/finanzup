import { useRef, useState } from 'react'
import { X } from 'lucide-react'
import ConfirmButton from '../ConfirmButton.jsx'
import { useCloseOnEscape } from '../../hooks/useCloseOnEscape.js'

// Sets, changes or removes the monthly spending limit (`current`, in pesos, or null without
// one). `onSave` gets the new limit, or null to remove it.
export default function SpendingLimitModal({ current, onSave, onClose }) {
  const [value, setValue] = useState(current ? String(current) : '')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const pressedBackdrop = useRef(false)
  useCloseOnEscape(onClose)

  const save = async (limit) => {
    setSaving(true)
    try {
      await onSave(limit)
    } catch (saveError) {
      setError(saveError.message)
      setSaving(false)
    }
  }

  const submit = (event) => {
    event.preventDefault()
    const limit = Number(value)
    if (!(limit > 0)) return setError('Ingresá un monto mayor a 0.')
    save(limit)
  }

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        pressedBackdrop.current = event.target === event.currentTarget
      }}
      onClick={(event) => pressedBackdrop.current && event.target === event.currentTarget && onClose()}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="spending-limit-title">
        <div className="modal__header">
          <h3 id="spending-limit-title">Límite de gasto mensual</h3>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        <form className="modal__form" onSubmit={submit} noValidate>
          <p className="modal__hint">
            Tu propio tope para lo que comprás con las tarjetas en un mes, aparte del límite que te da el banco. Cuenta
            cada compra entera el mes en que la hacés, aunque la pagues en cuotas; las de dólares, en pesos.
          </p>
          <label>
            Límite por mes (ARS)
            <input
              type="number"
              min="0"
              step="any"
              value={value}
              onChange={(event) => setValue(event.target.value)}
              placeholder="500000"
              autoFocus
            />
          </label>
          {error && <p className="modal__error">{error}</p>}

          <div className="modal__actions">
            {current && (
              <ConfirmButton
                className="ghost-button danger"
                confirmLabel="Confirmar: quitar"
                onConfirm={() => save(null)}
                disabled={saving}
              >
                Quitar el límite
              </ConfirmButton>
            )}
            <button type="button" className="ghost-button" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="add-button" disabled={saving || Number(value) === current}>
              {saving ? 'Guardando…' : 'Guardar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
