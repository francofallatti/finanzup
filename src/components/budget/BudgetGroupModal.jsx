import { useRef, useState } from 'react'
import { X } from 'lucide-react'
import ColorPicker from '../ColorPicker.jsx'
import CategoryIcon from '../categories/CategoryIcon.jsx'
import { useCloseOnEscape } from '../../hooks/useCloseOnEscape.js'
import { groupAmount, groupsByCategory, leftFor, takesTooMuch, withLimits } from '../../utils/budget.js'
import { categoryLabel, categoryTree, isArchived } from '../../utils/categories.js'
import { pickColor } from '../../utils/colors.js'
import { formatARS } from '../../utils/format.js'

// Adds a part of the budget, or edits `editing`: its name, what it is worth (a fixed amount
// or a share of the income) and the categories that count against it, each with an optional
// limit of its own. `budget` is the whole
// budget with the income to split (a part can't take more than what the others leave, and a
// category already in another one can't be picked) and `categories` the ones for
// expenses. A new part starts with `initialCategoryIds` picked. `onSubmit` gets the whole part and throws with the reason when it can't be saved.
export default function BudgetGroupModal({ editing = null, initialCategoryIds = [], budget, categories, onSubmit, onClose }) {
  const [form, setForm] = useState(() => ({
    name: editing?.name ?? '',
    color: editing?.color ?? pickColor(`budget-${budget.groups.length}`, budget.groups.map((group) => group.color)),
    // 'percent' of the income, or a fixed 'amount'.
    mode: editing?.amount !== undefined ? 'amount' : 'percent',
    value: editing ? String(editing.amount ?? editing.percent) : '',
    // The ones that no longer exist are dropped on saving.
    categoryIds: (editing?.categoryIds ?? initialCategoryIds).filter((id) => categories.some((category) => category.id === id)),
    // What each category can take, as typed; the ones of the categories not picked are not saved.
    limits: Object.fromEntries((editing?.limits ?? []).map(({ categoryId, amount }) => [categoryId, String(amount)])),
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

  const left = leftFor(budget, editing?.id)
  const leftText =
    form.mode === 'percent'
      ? `${left.percent.toLocaleString('es-AR')}%${left.amount === null ? '' : ` (${formatARS(left.amount)})`}`
      : left.amount !== null && formatARS(left.amount)
  // Over what is left: always said, though one that already was over can be saved while it doesn't grow.
  const over = form.mode === 'percent' ? value > left.percent : left.amount !== null && value > left.amount
  const tooMuch = value > 0 && takesTooMuch(budget, { id: editing?.id, [form.mode]: value })

  const submit = async (event) => {
    event.preventDefault()
    const name = form.name.trim()
    if (!name) return setError('Ponele un nombre a la parte.')
    if (budget.groups.some((group) => group.id !== editing?.id && group.name.trim().toLowerCase() === name.toLowerCase())) {
      return setError('Ya hay una parte con ese nombre.')
    }
    if (!(value > 0)) return setError('Decí cuánto vale: tiene que ser más que 0.')
    if (form.mode === 'percent' && value > 100) return setError('No puede ser más del 100% del ingreso.')

    if (tooMuch) {
      return setError(
        left.percent > 0
          ? `Es más de lo que te queda del ingreso: como mucho, ${leftText}.`
          : 'Ya repartiste todo el ingreso: bajá otra parte para hacerle lugar.',
      )
    }

    const limits = form.categoryIds
      .filter((id) => (form.limits[id] ?? '') !== '')
      .map((id) => ({ categoryId: id, amount: Number(form.limits[id]) }))
    const wrong = limits.find(({ amount }) => !(amount > 0))
    if (wrong) {
      const category = categories.find(({ id }) => id === wrong.categoryId)
      return setError(`El tope de ${categoryLabel(category, categories)} tiene que ser más que 0, o quedar vacío.`)
    }

    setError('')
    setSaving(true)
    try {
      const group = {
        id: editing?.id ?? crypto.randomUUID(),
        name,
        color: form.color,
        [form.mode]: value,
        categoryIds: form.categoryIds,
      }
      await onSubmit(withLimits(group, limits))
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
          {leftText && (
            <p className={`modal__hint${over ? ' down' : ''}`}>
              {left.percent > 0 ? (
                <>
                  {over ? 'Te pasás: te queda ' : 'Te queda '}
                  {leftText} sin repartir.{' '}
                  <button
                    type="button"
                    className="link-button"
                    onClick={() => setForm((prev) => ({ ...prev, value: String(prev.mode === 'percent' ? left.percent : left.amount) }))}
                  >
                    Usar todo
                  </button>
                </>
              ) : (
                'Ya repartiste todo el ingreso en las otras partes.'
              )}
            </p>
          )}
          {worth !== null && (
            <p className="modal__hint">
              {budget.income > 0
                ? `Son ${formatARS(worth)} por mes, con el ingreso de ${formatARS(budget.income)}.`
                : 'Cuando haya un ingreso vas a ver cuánto es en pesos.'}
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
                  const picked = form.categoryIds.includes(category.id)
                  return (
                    <li key={category.id} className={category.parentId ? 'budget-categories__sub' : undefined}>
                      <label className={other ? 'is-taken' : undefined}>
                        <input
                          type="checkbox"
                          checked={picked}
                          disabled={Boolean(other)}
                          onChange={() => toggle(category.id)}
                        />
                        <CategoryIcon icon={category.icon} color={category.color} small />
                        <span>{category.name}</span>
                        {isArchived(category, categories) && <span className="muted">archivada</span>}
                        {other && <span className="muted">en {other.name}</span>}
                      </label>
                      {picked && (
                        <input
                          type="number"
                          step="any"
                          min="0"
                          className="budget-categories__limit"
                          aria-label={`Tope de ${categoryLabel(category, categories)} por mes (ARS)`}
                          placeholder="Sin tope"
                          value={form.limits[category.id] ?? ''}
                          onChange={(event) => {
                            const limit = event.target.value
                            setForm((prev) => ({ ...prev, limits: { ...prev.limits, [category.id]: limit } }))
                          }}
                        />
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
            <p className="modal__hint">Una subcategoría sin marcar va con su categoría. Marcala para ponerla en otra parte.</p>
            <p className="modal__hint">El tope es opcional: lo máximo por mes, en pesos, para esa categoría y las subcategorías que van con ella.</p>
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
