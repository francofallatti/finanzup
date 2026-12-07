import { useRef } from 'react'
import { X } from 'lucide-react'
import { CATEGORY_ICON_COMPONENTS } from './categoryIcons.js'
import { ICON_GROUPS } from '../../utils/categories.js'

// Every icon a category can have, split by theme. `selected` is the current one; picking
// another gives it to `onSelect`, which also closes the list. The caller closes it on Escape.
export default function IconPickerModal({ selected, onSelect, onClose }) {
  const pressedBackdrop = useRef(false)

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

        {ICON_GROUPS.map((group) => (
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
                    title={icon}
                    aria-label={icon}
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
