import { useRef, useState } from 'react'
import { X } from 'lucide-react'
import ColorPicker from '../ColorPicker.jsx'
import CategoryIcon from '../categories/CategoryIcon.jsx'
import { useCloseOnEscape } from '../../hooks/useCloseOnEscape.js'
import { groupAmount, groupsByCategory } from '../../utils/budget.js'
import { categoryTree, isArchived } from '../../utils/categories.js'
import { pickColor } from '../../utils/colors.js'
import { formatARS } from '../../utils/format.js'

// Adds a part of the budget, or edits `editing`: its name, what it is worth (a fixed amount
// or a share of the income) and the categories that count against it. `budget` is the whole
// budget (a category already in another part can't be picked) and `categories` the ones for
// expenses. `onSubmit` gets the whole part and throws with the reason when it can't be saved.
export default function BudgetGroupModal({ editing = null, budget, categories, onSubmit, onClose }) {
  const [form, setForm] = useState(() => ({
    name: editing?.name ?? '',
    color: editing?.color ?? pickColor(`budget-${budget.groups.length}`, budget.groups.map((group) => group.color)),
    // 'percent' of the income, or a fixed 'amount'.
    mode: editing?.amount !== undefined ? 'amount' : 'percent',
    value: editing ? String(editing.amount ?? editing.percent) : '',
    // The ones that no longer exist are dropped on saving.
    categoryIds: (editing?.categoryIds ?? []).filter((id) => categories.some((category) => category.id === id)),
  }))
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const pressedBackdrop = useRef(false)
  useCloseOnEscape(onClose)

  const update = (field) => (event) => setForm((prev) => ({ ...prev, [field]: event.target.value }))
  const toggle = (id) =>
    setForm((prev) => ({
      ...prev,
      categoryIds: prev.categoryIds.includes(id) ? prev.categoryIds.filter((other) => other !== id) : [...prev.categoryIds, id],
    }))

  const value = Number(form.value)
  const taken = groupsByCategory({ groups: budget.groups.filter((group) => group.id !== editing?.id) })
  const worth = form.mode === 'percent' && value > 0 ? groupAmount({ percent: value }, budget.income) : null

  const submit = async (event) => {
    event.preventDefault()
    const name = form.name.trim()
    if (!name) return setError('Ponele un nombre a la parte.')
    if (budget.groups.some((group) => group.id !== editing?.id && group.name.trim().toLowerCase() === name.toLowerCase())) {
      return setError('Ya hay una parte con ese nombre.')
    }
    if (!(value > 0)) return setError('Decí cuánto vale: tiene que ser más que 0.')
    if (form.mode === 'percent' && value > 100) return setError('No puede ser más del 100% del ingreso.')

    setError('')
    setSaving(true)
    try {
      await onSubmit({
        id: editing?.id ?? crypto.randomUUID(),
        name,
        color: form.color,
        [form.mode]: value,
        categoryIds: form.categoryIds,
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
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="budget-group-title">
        <div className="modal__header">
          <h3 id="budget-group-title">{editing ? 'Editar parte' : 'Agregar parte'}</h3>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        <form className="modal__form" onSubmit={submit}>
          <label>
            Nombre
            <input type="text" value={form.name} onChange={update('name')} placeholder="Gastos fijos, ocio, ahorro…" autoFocus />
          </label>

          <div className="modal__row">
            <label>
              Cuánto vale
              <select value={form.mode} onChange={update('mode')}>
                <option value="percent">Un % del ingreso</option>
                <option value="amount">Un monto fijo</option>
              </select>
            </label>
            <label>
              {form.mode === 'percent' ? 'Porcentaje' : 'Monto por mes (ARS)'}
              <input
                type="number"
                step="any"
                min="0"
                max={form.mode === 'percent' ? 100 : undefined}
                value={form.value}
                onChange={update('value')}
              />
            </label>
          </div>
          {worth !== null && (
            <p className="modal__hint">
              {budget.income > 0
                ? `Son ${formatARS(worth)} por mes, con el ingreso de ${formatARS(budget.income)}.`
                : 'Cargá el ingreso del mes para ver cuánto es en pesos.'}
            </p>
          )}

          <div className="field">
            Color
            <ColorPicker inline value={form.color} onChange={(color) => setForm((prev) => ({ ...prev, color }))} />
          </div>

          <div className="field">
            Categorías que entran
            {categories.length === 0 ? (
              <p className="modal__hint">Todavía no hay categorías de gastos.</p>
            ) : (
              <ul className="budget-categories">
                {categoryTree(categories).map((category) => {
                  const other = taken.get(category.id)
                  return (
                    <li key={category.id} className={category.parentId ? 'budget-categories__sub' : undefined}>
                      <label className={other ? 'is-taken' : undefined}>
                        <input
                          type="checkbox"
                          checked={form.categoryIds.includes(category.id)}
                          disabled={Boolean(other)}
                          onChange={() => toggle(category.id)}
                        />
                        <CategoryIcon icon={category.icon} color={category.color} small />
                        <span>{category.name}</span>
                        {isArchived(category, categories) && <span className="muted">archivada</span>}
                        {other && <span className="muted">en {other.name}</span>}
                      </label>
                    </li>
                  )
                })}
              </ul>
            )}
            <p className="modal__hint">Una subcategoría sin marcar va con su categoría. Marcala para ponerla en otra parte.</p>
          </div>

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
