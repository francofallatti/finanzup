import { useRef, useState } from 'react'
import { X } from 'lucide-react'
import ColorPicker from '../ColorPicker.jsx'
import CategoryIcon from './CategoryIcon.jsx'
import { CATEGORY_ICON_COMPONENTS } from './categoryIcons.js'
import { useCloseOnEscape } from '../../hooks/useCloseOnEscape.js'
import { CATEGORY_ICONS, KIND_LABELS, isNameTaken } from '../../utils/categories.js'
import { pickColor } from '../../utils/colors.js'

// Adds a category of `kind`, or edits `editing` (its kind stays). `categories` are all the
// existing ones: they keep a name from repeating inside its kind and let a new one start
// with a color of its own. `onSubmit` gets the whole category and throws with the reason
// when it can't be saved.
export default function CategoryModal({ editing = null, kind, categories, onSubmit, onClose }) {
  const [form, setForm] = useState(() => ({
    name: editing?.name ?? '',
    icon: editing?.icon ?? CATEGORY_ICONS[0],
    color: editing?.color ?? pickColor(`category-${categories.length}`, categories.map((category) => category.color)),
  }))
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const pressedBackdrop = useRef(false)
  useCloseOnEscape(onClose)

  const submit = async (event) => {
    event.preventDefault()
    const name = form.name.trim()
    if (!name) return setError('Ponele un nombre a la categoría.')
    if (isNameTaken(categories, { name, kind, exceptId: editing?.id })) {
      return setError(`Ya hay una categoría de ${KIND_LABELS[kind].toLowerCase()} con ese nombre.`)
    }

    setError('')
    setSaving(true)
    try {
      await onSubmit({ id: editing?.id ?? crypto.randomUUID(), name, color: form.color, icon: form.icon, kind })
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
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="category-modal-title">
        <div className="modal__header">
          <h3 id="category-modal-title">
            {editing ? 'Editar categoría' : 'Agregar categoría'} · {KIND_LABELS[kind]}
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

          <div className="field">
            Ícono
            <div className="icon-picker" role="group" aria-label="Íconos">
              {CATEGORY_ICONS.map((icon) => {
                const Icon = CATEGORY_ICON_COMPONENTS[icon]
                return (
                  <button
                    key={icon}
                    type="button"
                    className="icon-picker__option"
                    aria-label={icon}
                    aria-pressed={icon === form.icon}
                    onClick={() => setForm((prev) => ({ ...prev, icon }))}
                  >
                    <Icon size={18} />
                  </button>
                )
              })}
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
