import { useRef, useState } from 'react'
import { X } from 'lucide-react'
import CategoryIcon from './CategoryIcon.jsx'
import { useCloseOnEscape } from '../../hooks/useCloseOnEscape.js'
import { activeCategories, categoryLabel, categoryTree } from '../../utils/categories.js'

// Removes a category that has expenses: asks where they go first. `count` is how many it
// has and `categories` all the ones of its kind: they can move to any other that is not archived. `onConfirm`
// gets the id of the chosen one, or null to leave them without a category, and throws with
// the reason when it can't be removed.
export default function DeleteCategoryModal({ category, count, categories, onConfirm, onClose }) {
  const others = categoryTree(activeCategories(categories)).filter((other) => other.id !== category.id)
  // '' is "without a category". The expenses of a subcategory start going to its parent.
  const [moveTo, setMoveTo] = useState(() =>
    others.some((other) => other.id === category.parentId) ? category.parentId : '',
  )
  const [error, setError] = useState('')
  const [removing, setRemoving] = useState(false)
  const pressedBackdrop = useRef(false)
  useCloseOnEscape(onClose)

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    setRemoving(true)
    try {
      await onConfirm(moveTo || null)
    } catch (removeError) {
      setError(removeError.message)
      setRemoving(false)
    }
  }

  // What is filed under it: expenses, or income under a category for income.
  const noun = category.kind === 'income' ? 'ingreso' : 'gasto'
  const expenses = count === 1 ? `1 ${noun}` : `${count} ${noun}s`
  const target = others.find((other) => other.id === moveTo)

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        pressedBackdrop.current = event.target === event.currentTarget
      }}
      onClick={(event) => pressedBackdrop.current && event.target === event.currentTarget && onClose()}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="delete-category-title">
        <div className="modal__header">
          <h3 id="delete-category-title">Quitar categoría</h3>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        <form className="modal__form" onSubmit={submit}>
          <div className="category-preview">
            <CategoryIcon icon={category.icon} color={category.color} />
            <span>{categoryLabel(category, categories)}</span>
          </div>

          <label>
            Tiene {expenses}. ¿A qué categoría {count === 1 ? 'pasa' : 'pasan'}?
            <select value={moveTo} onChange={(event) => setMoveTo(event.target.value)} autoFocus>
              <option value="">Sin categoría</option>
              {others.map((other) => (
                <option key={other.id} value={other.id}>
                  {categoryLabel(other, categories)}
                </option>
              ))}
            </select>
          </label>

          <p className="modal__hint">
            {target
              ? `${count === 1 ? `El ${noun} pasa` : `Los ${expenses} pasan`} a ${categoryLabel(target, categories)}.`
              : `${count === 1 ? `El ${noun} queda` : `Los ${expenses} quedan`} sin categoría.`}{' '}
            No se borra ningún {noun}.
          </p>

          {error && <p className="modal__error">{error}</p>}

          <div className="modal__actions">
            <button type="button" className="ghost-button" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="danger-button" disabled={removing}>
              {removing ? 'Quitando…' : 'Quitar categoría'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
