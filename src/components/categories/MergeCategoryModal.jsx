import { useRef, useState } from 'react'
import { X } from 'lucide-react'
import CategoryIcon from './CategoryIcon.jsx'
import { useCloseOnEscape } from '../../hooks/useCloseOnEscape.js'
import { activeCategories, categoryLabel, categoryTree, findMergeError, subcategoriesOf } from '../../utils/categories.js'

// Merges `category` into another one of its kind: what is filed under it, its keywords and
// its subcategories go to the chosen one, and it is gone. `count` is how many expenses it
// has and `categories` all the ones of its kind. `onConfirm` gets the id of the chosen one
// and throws with the reason when they can't be merged.
export default function MergeCategoryModal({ category, count, categories, onConfirm, onClose }) {
  // The ones it can go into: not itself, not an archived one, and none the merge wouldn't fit in.
  const targets = categoryTree(activeCategories(categories)).filter(
    (other) => other.id !== category.id && !findMergeError(categories, category.id, other.id),
  )
  const [toId, setToId] = useState('')
  const [error, setError] = useState('')
  const [merging, setMerging] = useState(false)
  const pressedBackdrop = useRef(false)
  useCloseOnEscape(onClose)

  const submit = async (event) => {
    event.preventDefault()
    if (!toId) return setError('Elegí con qué categoría se une.')
    setError('')
    setMerging(true)
    try {
      await onConfirm(toId)
    } catch (mergeError) {
      setError(mergeError.message)
      setMerging(false)
    }
  }

  const target = targets.find((other) => other.id === toId)
  const noun = category.kind === 'income' ? 'ingreso' : 'gasto'
  const subcategories = subcategoriesOf(categories, category.id).length
  // What moves with it, as a sentence: "Sus 3 gastos, sus palabras clave y sus 2 subcategorías".
  const moving = [
    count > 0 && (count === 1 ? `su ${noun}` : `sus ${count} ${noun}s`),
    category.keywords?.length > 0 && 'sus palabras clave',
    subcategories > 0 && (subcategories === 1 ? 'su subcategoría' : `sus ${subcategories} subcategorías`),
  ].filter(Boolean)
  const list = moving.length > 1 ? `${moving.slice(0, -1).join(', ')} y ${moving[moving.length - 1]}` : (moving[0] ?? '')
  // "Su gasto pasa", "Sus 3 gastos pasan".
  const moves = list && `${list[0].toUpperCase()}${list.slice(1)} ${moving.length > 1 || list.startsWith('sus') ? 'pasan' : 'pasa'}`

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        pressedBackdrop.current = event.target === event.currentTarget
      }}
      onClick={(event) => pressedBackdrop.current && event.target === event.currentTarget && onClose()}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="merge-category-title">
        <div className="modal__header">
          <h3 id="merge-category-title">Unir categoría</h3>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        <form className="modal__form" onSubmit={submit}>
          <div className="category-preview">
            <CategoryIcon icon={category.icon} color={category.color} />
            <span>{categoryLabel(category, categories)}</span>
          </div>

          {targets.length === 0 ? (
            <p className="modal__hint">No hay otra categoría con la que se pueda unir.</p>
          ) : (
            <label>
              Unir con
              <select value={toId} onChange={(event) => setToId(event.target.value)} autoFocus>
                <option value="">Elegí una categoría</option>
                {targets.map((other) => (
                  <option key={other.id} value={other.id}>
                    {categoryLabel(other, categories)}
                  </option>
                ))}
              </select>
            </label>
          )}

          {target && (
            <p className="modal__hint">
              {moves && `${moves} a ${categoryLabel(target, categories)}. `}
              {category.name} se borra y queda solo {categoryLabel(target, categories)}. No se borra ningún {noun}.
            </p>
          )}

          {error && <p className="modal__error">{error}</p>}

          <div className="modal__actions">
            <button type="button" className="ghost-button" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="danger-button" disabled={merging || targets.length === 0}>
              {merging ? 'Uniendo…' : 'Unir'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
