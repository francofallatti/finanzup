import { useRef, useState } from 'react'
import { LayoutGrid, X } from 'lucide-react'
import ColorPicker from '../ColorPicker.jsx'
import CategoryIcon from './CategoryIcon.jsx'
import IconPickerModal from './IconPickerModal.jsx'
import { CATEGORY_ICON_COMPONENTS } from './categoryIcons.js'
import { useCloseOnEscape } from '../../hooks/useCloseOnEscape.js'
import { ICON_GROUPS, MAIN_ICONS, KIND_LABELS, isNameTaken, subcategoriesOf } from '../../utils/categories.js'
import { pickColor } from '../../utils/colors.js'

// Adds a category of `kind`, or edits `editing` (its kind stays). `categories` are all the
// existing ones: they keep a name from repeating inside its kind and let a new one start
// with a color of its own. `parentId` is the category a new one starts under, as its
// subcategory, with its icon and color. `onSubmit` gets the whole category and throws with the reason
// when it can't be saved.
export default function CategoryModal({ editing = null, kind, parentId, categories, onSubmit, onClose }) {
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
  }))
  // The main categories of the kind it can hang from. One that has subcategories stays a main one.
  const parents = categories.filter(
    (category) => category.kind === kind && category.parentId === undefined && category.id !== editing?.id,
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

    setError('')
    setSaving(true)
    try {
      await onSubmit({
        id: editing?.id ?? crypto.randomUUID(),
        name,
        color: form.color,
        icon: form.icon,
        kind,
        ...(under && { parentId: under }),
      })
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

  // The main icon of each group, plus the chosen one when it came from the whole list.
  const shownIcons = MAIN_ICONS.includes(form.icon) ? MAIN_ICONS : [form.icon, ...MAIN_ICONS]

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

          <div className="field">
            Ícono
            <div className="icon-picker" role="group" aria-label="Íconos">
              {shownIcons.map((icon) => {
                const Icon = CATEGORY_ICON_COMPONENTS[icon]
                const group = ICON_GROUPS.find((candidate) => candidate.icons[0] === icon)
                return (
                  <button
                    key={icon}
                    type="button"
                    className="icon-picker__option"
                    title={group?.label ?? icon}
                    aria-label={group?.label ?? icon}
                    aria-pressed={icon === form.icon}
                    onClick={() => setForm((prev) => ({ ...prev, icon }))}
                  >
                    <Icon size={18} />
                  </button>
                )
              })}
              <button
                type="button"
                className="icon-picker__option icon-picker__more"
                title="Más íconos"
                aria-label="Más íconos"
                onClick={() => setPickingIcon(true)}
              >
                <LayoutGrid size={16} />
                Más
              </button>
            </div>
          </div>

          <div className="field">
            Color
            <ColorPicker inline value={form.color} onChange={(color) => setForm((prev) => ({ ...prev, color }))} />
          </div>

          <div className="category-preview">
            <CategoryIcon icon={form.icon} color={form.color} />
            <span>{form.name.trim() || 'Vista previa'}</span>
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
