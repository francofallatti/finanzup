import { Tag } from 'lucide-react'
import { CATEGORY_ICON_COMPONENTS } from './categoryIcons.js'

// A category's icon on its color, the way it is shown in the list and the form.
export default function CategoryIcon({ icon, color, size = 18 }) {
  const Icon = CATEGORY_ICON_COMPONENTS[icon] ?? Tag
  return (
    <span className="category-icon" style={{ background: color }}>
      <Icon size={size} />
    </span>
  )
}
