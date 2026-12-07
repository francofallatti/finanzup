import { useRef, useState } from 'react'
import { X } from 'lucide-react'
import { useCloseOnEscape } from '../../hooks/useCloseOnEscape.js'
import { categoriesOfKind, categoryTree } from '../../utils/categories.js'

const TYPES = [
  { key: 'expense', label: 'Gasto' },
  { key: 'income', label: 'Ingreso' },
]

// Adds a movement, or edits `editing`. `onSubmit` gets the whole movement and throws with
// the reason when it can't be saved. A new one starts as `initialType`, dated `today`.
// `categories` are all of them: the form offers the ones of the movement's type.
export default function MovementModal({ categories, initialType = 'expense', editing = null, today, onSubmit, onClose }) {
  const [form, setForm] = useState(() => ({
    type: editing?.type ?? initialType,
    date: editing?.date ?? today,
    description: editing?.description ?? '',
    amount: editing ? String(editing.amount) : '',
    // A category that no longer exists counts as none: saving clears it from the movement.
    categoryId: categories.some((category) => category.id === editing?.categoryId) ? editing.categoryId : '',
  }))
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const pressedBackdrop = useRef(false)
  useCloseOnEscape(onClose)

  const update = (field) => (event) => setForm((prev) => ({ ...prev, [field]: event.target.value }))
  // The categories are of one kind: changing the type leaves the movement without one.
  const changeType = (type) => setForm((prev) => (prev.type === type ? prev : { ...prev, type, categoryId: '' }))
  const isIncome = form.type === 'income'

  const submit = async (event) => {
    event.preventDefault()
    const description = form.description.trim()
    const amount = Number(form.amount)
    if (!form.date || form.date > today) return setError('La fecha no puede ser futura.')
    if (!(amount > 0)) return setError('El monto debe ser mayor a 0.')
    if (!description) return setError(isIncome ? 'Contá de dónde vino la plata.' : 'Contá en qué fue el gasto.')

    setError('')
    setSaving(true)
    try {
      await onSubmit({
        id: editing?.id ?? crypto.randomUUID(),
        date: form.date,
        type: form.type,
        // Cents at most.
        amount: Math.round(amount * 100) / 100,
        description,
        ...(form.categoryId && { categoryId: form.categoryId }),
      })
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
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="movement-modal-title">
        <div className="modal__header">
          <h3 id="movement-modal-title">{editing ? 'Editar movimiento' : 'Agregar movimiento'}</h3>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        <form className="modal__form" onSubmit={submit}>
          <div className="segmented segmented--full" role="group" aria-label="Tipo de movimiento">
            {TYPES.map((type) => (
              <button key={type.key} type="button" aria-pressed={form.type === type.key} onClick={() => changeType(type.key)}>
                {type.label}
              </button>
            ))}
          </div>

          <div className="modal__row">
            <label>
              Monto (ARS)
              <input type="number" step="any" min="0" value={form.amount} onChange={update('amount')} autoFocus />
            </label>
            <label>
              Fecha
              <input type="date" max={today} value={form.date} onChange={update('date')} required />
            </label>
          </div>

          <label>
            Descripción
            <input
              type="text"
              value={form.description}
              onChange={update('description')}
              placeholder={isIncome ? 'Sueldo, un trabajo, una venta…' : 'Verdulería, alquiler, un café…'}
            />
          </label>

          <label>
            Categoría (opcional)
            <select value={form.categoryId} onChange={update('categoryId')}>
              <option value="">Sin categoría</option>
              {categoryTree(categoriesOfKind(categories, form.type)).map((category) => (
                <option key={category.id} value={category.id}>
                  {category.parentId ? `↳ ${category.name}` : category.name}
                </option>
              ))}
            </select>
          </label>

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
