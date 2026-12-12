import { LayoutGrid } from 'lucide-react'
import { CATEGORY_ICON_COMPONENTS } from './categoryIcons.js'
import { ICON_GROUPS } from '../../utils/categories.js'
import { iconLabel } from '../../utils/iconLabels.js'

// The "Ícono" field of a form: the `icons` offered at hand, plus the chosen one (`value`) when
// it came from the whole list, and "Más", which asks for that list (`onMore`).
export default function IconField({ value, icons, onChange, onMore }) {
  const shown = icons.includes(value) ? icons : [value, ...icons]
  return (
    <div className="field">
      Ícono
      <div className="icon-picker" role="group" aria-label="Íconos">
        {shown.map((icon) => {
          const Icon = CATEGORY_ICON_COMPONENTS[icon]
          // The main icon of a theme stands for it.
          const label = ICON_GROUPS.find((group) => group.icons[0] === icon)?.label ?? iconLabel(icon)
          return (
            <button
              key={icon}
              type="button"
              className="icon-picker__option"
              title={label}
              aria-label={label}
              aria-pressed={icon === value}
              onClick={() => onChange(icon)}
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
          onClick={onMore}
        >
          <LayoutGrid size={16} />
          Más
        </button>
      </div>
    </div>
  )
}
