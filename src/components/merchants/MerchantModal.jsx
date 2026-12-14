import { useRef, useState } from 'react'
import { X } from 'lucide-react'
import { useCloseOnEscape } from '../../hooks/useCloseOnEscape.js'
import { findMerchantError, parsePatterns } from '../../utils/merchants.js'

// Adds or edits the name of a shop: the name its expenses are saved under and the texts a
// statement brings it with, one per line. `merchants` are all of them, to tell a repeated
// name or text before saving. `onSubmit` gets `{ id, name, patterns }`.
export default function MerchantModal({ editing, merchants, onSubmit, onClose }) {
  const [name, setName] = useState(editing?.name ?? '')
  const [patterns, setPatterns] = useState(editing?.patterns.join('\n') ?? '')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const pressedBackdrop = useRef(false)
  useCloseOnEscape(onClose)

  const submit = async (event) => {
    event.preventDefault()
    const merchant = {
      id: editing?.id ?? crypto.randomUUID(),
      name: name.replace(/\s+/g, ' ').trim(),
      patterns: parsePatterns(patterns),
    }
    if (!merchant.name) return setError('Ingresá la descripción con la que querés guardarlo.')
    if (!merchant.patterns.length) return setError('Ingresá al menos un texto del resumen.')
    const taken = findMerchantError(merchant, merchants)
    if (taken) return setError(`No se puede guardar: ${taken}.`)

    setSaving(true)
    try {
      await onSubmit(merchant)
    } catch (saveError) {
      setError(saveError.message)
      setSaving(false)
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
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="merchant-title">
        <div className="modal__header">
          <h3 id="merchant-title">{editing ? 'Editar descripción de un gasto' : 'Nueva descripción de un gasto'}</h3>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        <form className="modal__form" onSubmit={submit} noValidate>
          <label>
            Se guarda como
            <input type="text" value={name} onChange={(event) => setName(event.target.value)} placeholder="Uber" autoFocus />
          </label>
          <label>
            Si el resumen dice
            <textarea
              rows={5}
              value={patterns}
              onChange={(event) => setPatterns(event.target.value)}
              placeholder={'UBER\nUBR PENDING'}
            />
          </label>
          <p className="modal__hint">
            Un texto por línea. Alcanza con la parte que se repite: «UBER» también encuentra «UBER TRIP» y «PAYU*AR*UBER».
            No importan las mayúsculas ni los acentos.
          </p>
          {error && <p className="modal__error">{error}</p>}

          <div className="modal__actions">
            <button type="button" className="ghost-button" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="add-button" disabled={saving}>
              {saving ? 'Guardando…' : 'Guardar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
