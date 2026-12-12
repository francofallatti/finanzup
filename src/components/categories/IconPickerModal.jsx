import { useRef, useState } from 'react'
import { X } from 'lucide-react'
import { CATEGORY_ICON_COMPONENTS } from './categoryIcons.js'
import { iconLabel, searchIcons } from '../../utils/iconLabels.js'

// Every icon a category can have, split by theme. `selected` is the current one; picking
// another gives it to `onSelect`, which also closes the list. The caller closes it on Escape.
// The search leaves the ones whose name, or whose theme, has what was typed.
export default function IconPickerModal({ selected, onSelect, onClose }) {
  const pressedBackdrop = useRef(false)
  const [query, setQuery] = useState('')
  const groups = searchIcons(query)

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        pressedBackdrop.current = event.target === event.currentTarget
      }}
      onClick={(event) => pressedBackdrop.current && event.target === event.currentTarget && onClose()}
    >
      <div className="modal modal--wide" role="dialog" aria-modal="true" aria-labelledby="icon-picker-title">
        <div className="modal__header">
          <h3 id="icon-picker-title">Elegir ícono</h3>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        <input
          type="search"
          className="icon-search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Buscar: auto, café, mascota…"
          aria-label="Buscar un ícono"
          autoComplete="off"
          autoFocus
        />

        {groups.length === 0 && <p className="modal__hint">Ningún ícono coincide con «{query.trim()}».</p>}

        {groups.map((group) => (
          <section key={group.key} className="icon-group">
            <h4 className="icon-group__title">{group.label}</h4>
            <div className="icon-picker" role="group" aria-label={group.label}>
              {group.icons.map((icon) => {
                const Icon = CATEGORY_ICON_COMPONENTS[icon]
                return (
                  <button
                    key={icon}
                    type="button"
                    className="icon-picker__option"
                    title={iconLabel(icon)}
                    aria-label={iconLabel(icon)}
                    aria-pressed={icon === selected}
                    onClick={() => onSelect(icon)}
                  >
                    <Icon size={18} />
                  </button>
                )
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  )
}
