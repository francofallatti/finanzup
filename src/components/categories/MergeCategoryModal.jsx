import { useRef, useState } from 'react'
import { ArrowUpDown, X } from 'lucide-react'
import CategoryIcon from './CategoryIcon.jsx'
import { useCloseOnEscape } from '../../hooks/useCloseOnEscape.js'
import { activeCategories, categoryLabel, categoryTree, findMergeError, subcategoriesOf } from '../../utils/categories.js'

// Merges two categories of a kind. `category` is the one the merge was asked from, and the
// one that stays: what is filed under the chosen one, its keywords and its subcategories
// come to it, and the chosen one is gone. "Invertir" turns it around (`swapped`): then
// `category` is the one that goes. `categories` are all the ones of its kind. `onConfirm` gets the id of the one that goes
// and the id of the one that stays, and throws with the reason when they can't be merged.
export default function MergeCategoryModal({ category, categories, onConfirm, onClose }) {
  // The ones it can be merged with, one way or the other: not itself and not an archived one.
  const others = categoryTree(activeCategories(categories)).filter(
    (other) =>
      other.id !== category.id &&
      (!findMergeError(categories, other.id, category.id) || !findMergeError(categories, category.id, other.id)),
  )
  const [otherId, setOtherId] = useState('')
  const [swapped, setSwapped] = useState(false)
  const [error, setError] = useState('')
  const [merging, setMerging] = useState(false)
  const pressedBackdrop = useRef(false)
  useCloseOnEscape(onClose)

  const other = others.find((each) => each.id === otherId)
  // The one that goes and the one that stays.
  const [from, to] = swapped ? [category, other] : [other, category]
  // Why they can't be merged this way round (the other way may do).
  const blocked = other ? findMergeError(categories, from.id, to.id) : null

  const submit = async (event) => {
    event.preventDefault()
    if (!other) return setError('Elegí con qué categoría se une.')
    if (blocked) return
    setError('')
    setMerging(true)
    try {
      await onConfirm(from.id, to.id)
    } catch (mergeError) {
      setError(mergeError.message)
      setMerging(false)
    }
  }

  const noun = category.kind === 'income' ? 'ingreso' : 'gasto'
  // What moves with the one that goes: "sus gastos", or "sus gastos y subcategorías". Its
  // keywords go too, without saying so.
  const moving = () => `sus ${noun}s${subcategoriesOf(categories, from.id).length > 0 ? ' y subcategorías' : ''}`
  const tag = (stays) => (
    <span className={`merge-row__tag ${stays ? 'up' : 'down'}`}>{stays ? 'Queda' : 'Se borra'}</span>
  )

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
          <h3 id="merge-category-title">Unir categorías</h3>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        <form className="modal__form" onSubmit={submit}>
          <div className="merge-row">
            <CategoryIcon icon={category.icon} color={category.color} />
            <span className="merge-row__name">{categoryLabel(category, categories)}</span>
            {tag(!swapped)}
          </div>

          {others.length === 0 ? (
            <p className="modal__hint">No hay otra categoría con la que se pueda unir.</p>
          ) : (
            <>
              <button
                type="button"
                className="ghost-button merge-swap"
                title="Cambia cuál queda y cuál se borra"
                onClick={() => setSwapped(!swapped)}
              >
                <ArrowUpDown size={14} /> Invertir
              </button>
              <div className="merge-row">
                {other ? <CategoryIcon icon={other.icon} color={other.color} /> : <span className="merge-row__empty" />}
                <select aria-label="Unir con" value={otherId} onChange={(event) => setOtherId(event.target.value)} autoFocus>
                  <option value="">Elegí una categoría</option>
                  {others.map((each) => (
                    <option key={each.id} value={each.id}>
                      {categoryLabel(each, categories)}
                    </option>
                  ))}
                </select>
                {tag(swapped)}
              </div>
            </>
          )}

          {other && !blocked && (
            <p className="modal__hint">
              {from.name} se borra, {moving()} pasan a la categoría {categoryLabel(to, categories)}.
            </p>
          )}
          {blocked && (
            <p className="modal__error">
              {subcategoriesOf(categories, from.id).length > 0 && to.parentId
                ? 'No puedes unir una categoría con subcategorías'
                : `No se pueden unir: ${blocked}.`}
            </p>
          )}

          {error && <p className="modal__error">{error}</p>}

          <div className="modal__actions">
            <button type="button" className="ghost-button" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="danger-button" disabled={merging || others.length === 0 || Boolean(blocked)}>
              {merging ? 'Uniendo…' : 'Unir'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
