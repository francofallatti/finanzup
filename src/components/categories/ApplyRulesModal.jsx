import { useRef, useState } from 'react'
import { X } from 'lucide-react'
import ConfirmButton from '../ConfirmButton.jsx'
import CategoryIcon from './CategoryIcon.jsx'
import { useCloseOnEscape } from '../../hooks/useCloseOnEscape.js'
import { categoryLabel } from '../../utils/categories.js'
import { formatIn, formatIsoDate } from '../../utils/format.js'

// What the rules would file among what has no category: `pending` is what pendingByRules
// gives. It lists each one with the category it would get and the keyword that says so, and
// confirms in two clicks. `onConfirm` throws with the reason when it can't be saved.
export default function ApplyRulesModal({ pending, categories, onConfirm, onClose }) {
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const pressedBackdrop = useRef(false)
  useCloseOnEscape(onClose)

  const apply = async () => {
    setError('')
    setSaving(true)
    try {
      await onConfirm()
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
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="apply-rules-title">
        <div className="modal__header">
          <h3 id="apply-rules-title">Aplicar las reglas</h3>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        <div className="modal__form">
          <p className="modal__hint">
            Estos no tienen categoría y su descripción coincide con una palabra clave. Los que ya tienen
            categoría no se tocan.
          </p>
          <ul className="rules-list">
            {pending.map(({ item, source, category, keyword }) => (
              <li key={`${source}-${item.id}`}>
                <span className="rules-list__text">
                  <span>{item.description}</span>
                  <span className="muted">
                    {formatIsoDate(item.date)} · {formatIn(item.amount, item.currency)} ·{' '}
                    {source === 'card' ? 'tarjeta' : item.type === 'income' ? 'ingreso' : 'gasto'} · por «{keyword}»
                  </span>
                </span>
                <span className="rules-list__category">
                  <CategoryIcon icon={category.icon} color={category.color} small />
                  {categoryLabel(category, categories)}
                </span>
              </li>
            ))}
          </ul>

          {error && <p className="modal__error">{error}</p>}

          <div className="modal__actions">
            <button type="button" className="ghost-button" onClick={onClose}>
              Cancelar
            </button>
            <ConfirmButton
              className="add-button"
              ariaLabel="Aplicar"
              confirmLabel={`¿Categorizar ${pending.length}?`}
              disabled={saving}
              onConfirm={apply}
            >
              {saving ? 'Guardando…' : 'Aplicar'}
            </ConfirmButton>
          </div>
        </div>
      </div>
    </div>
  )
}
