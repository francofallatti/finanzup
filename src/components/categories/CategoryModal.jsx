import { useRef, useState } from 'react'
import { X } from 'lucide-react'
import ColorPicker from '../ColorPicker.jsx'
import CategoryIcon from './CategoryIcon.jsx'
import IconField from './IconField.jsx'
import IconPickerModal from './IconPickerModal.jsx'
import { useCloseOnEscape } from '../../hooks/useCloseOnEscape.js'
import {
  MAIN_ICONS,
  KIND_LABELS,
  findKeywordError,
  isArchived,
  isNameTaken,
  parseKeywords,
  subcategoriesOf,
} from '../../utils/categories.js'
import { pickColor } from '../../utils/colors.js'

// Adds a category of `kind`, or edits `editing` (its kind stays). `categories` are all the
// existing ones: they keep a name from repeating inside its kind and let a new one start
// with a color of its own. `parentId` is the category a new one starts under, as its
// subcategory, with its icon and color. Its keywords are the rules that file an expense
// under it on their own. `onSubmit` gets the whole category and throws with the reason
// when it can't be saved. `onMerge` and `onArchive` (optional, for one being edited) leave
// the form to merge it into another one or to archive it.
export default function CategoryModal({ editing = null, kind, parentId, categories, onSubmit, onMerge, onArchive, onClose }) {
  const startsUnder = categories.find((category) => category.id === parentId)
  const [form, setForm] = useState(() => ({
    name: editing?.name ?? '',
    icon: editing?.icon ?? startsUnder?.icon ?? MAIN_ICONS[0],
    color:
      editing?.color ??
      startsUnder?.color ??
      pickColor(`category-${categories.length}`, categories.map((category) => category.color)),
    // '' is a main category.
    parentId: editing?.parentId ?? parentId ?? '',
    // As they are typed: 'YPF, Shell'.
    keywords: (editing?.keywords ?? []).join(', '),
  }))
  // The main categories of the kind it can hang from, without the archived ones (but the one
  // it is under). One that has subcategories stays a main one.
  const parents = categories.filter(
    (category) =>
      category.kind === kind &&
      category.parentId === undefined &&
      category.id !== editing?.id &&
      (!isArchived(category, categories) || category.id === editing?.parentId),
  )
  const hasSubcategories = editing ? subcategoriesOf(categories, editing.id).length > 0 : false
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [pickingIcon, setPickingIcon] = useState(false)
  const pressedBackdrop = useRef(false)
  // While the whole list is open it takes the form's place; Escape only goes back to the form.
  useCloseOnEscape(pickingIcon ? () => setPickingIcon(false) : onClose)

  const submit = async (event) => {
    event.preventDefault()
    const name = form.name.trim()
    if (!name) return setError('Ponele un nombre a la categoría.')
    const under = form.parentId || undefined
    if (isNameTaken(categories, { name, kind, parentId: under, exceptId: editing?.id })) {
      return setError(
        under
          ? 'Ya hay una subcategoría con ese nombre en esa categoría.'
          : `Ya hay una categoría de ${KIND_LABELS[kind].toLowerCase()} con ese nombre.`,
      )
    }

    const keywords = parseKeywords(form.keywords)
    const category = {
      id: editing?.id ?? crypto.randomUUID(),
      name,
      color: form.color,
      icon: form.icon,
      kind,
      ...(under && { parentId: under }),
      ...(keywords.length > 0 && { keywords }),
    }
    const taken = findKeywordError(category, categories)
    if (taken) return setError(`${taken}: una palabra clave va en una sola categoría.`)

    setError('')
    setSaving(true)
    try {
      await onSubmit(category)
    } catch (saveError) {
      setError(saveError.message)
      setSaving(false)
    }
  }

  if (pickingIcon) {
    return (
      <IconPickerModal
        selected={form.icon}
        onSelect={(icon) => {
          setForm((prev) => ({ ...prev, icon }))
          setPickingIcon(false)
        }}
        onClose={() => setPickingIcon(false)}
      />
    )
  }

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        pressedBackdrop.current = event.target === event.currentTarget
      }}
      onClick={(event) => pressedBackdrop.current && event.target === event.currentTarget && onClose()}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="category-modal-title">
        <div className="modal__header">
          <h3 id="category-modal-title">
            {editing ? 'Editar' : 'Agregar'} {form.parentId ? 'subcategoría' : 'categoría'} · {KIND_LABELS[kind]}
          </h3>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        <form className="modal__form" onSubmit={submit}>
          <label>
            Nombre
            <input
              type="text"
              value={form.name}
              onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
              placeholder={kind === 'income' ? 'Sueldo…' : 'Supermercado…'}
              autoFocus
            />
          </label>

          {!hasSubcategories && parents.length > 0 && (
            <label>
              Dentro de
              <select
                value={form.parentId}
                onChange={(event) => setForm((prev) => ({ ...prev, parentId: event.target.value }))}
              >
                <option value="">Ninguna: es una categoría principal</option>
                {parents.map((parent) => (
                  <option key={parent.id} value={parent.id}>
                    {parent.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          <IconField
            value={form.icon}
            icons={MAIN_ICONS}
            onChange={(icon) => setForm((prev) => ({ ...prev, icon }))}
            onMore={() => setPickingIcon(true)}
          />

          <div className="field">
            Color
            <ColorPicker inline value={form.color} onChange={(color) => setForm((prev) => ({ ...prev, color }))} />
          </div>

          <label>
            Palabras clave (opcional)
            <input
              type="text"
              value={form.keywords}
              onChange={(event) => setForm((prev) => ({ ...prev, keywords: event.target.value }))}
              placeholder={kind === 'income' ? 'Haberes, honorarios…' : 'YPF, Shell, Axion…'}
              autoComplete="off"
            />
          </label>
          <p className="modal__hint">
            Separadas por comas. Al cargar {kind === 'income' ? 'un ingreso' : 'un gasto'} cuya descripción tenga
            alguna, se propone esta categoría.
          </p>

          <div className="category-preview">
            <CategoryIcon icon={form.icon} color={form.color} />
            <span>{form.name.trim() || 'Vista previa'}</span>
          </div>

          {editing && (onMerge || onArchive) && (
            <p className="modal__hint category-more">
              {onMerge && (
                <button type="button" className="statement__reset" onClick={onMerge}>
                  Unir con otra categoría…
                </button>
              )}
              {onArchive && (
                <button type="button" className="statement__reset" onClick={onArchive}>
                  Archivar
                </button>
              )}
            </p>
          )}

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
