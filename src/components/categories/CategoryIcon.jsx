import { Tag } from 'lucide-react'
import { CATEGORY_ICON_COMPONENTS } from './categoryIcons.js'
import { readableOn } from '../../utils/colors.js'

// A category's icon on its color, the way it is shown in the list and the form. The icon is
// dark, or light on a color too dark for it to show.
export default function CategoryIcon({ icon, color, small = false }) {
  const Icon = CATEGORY_ICON_COMPONENTS[icon] ?? Tag
  return (
    <span className={`category-icon${small ? ' category-icon--small' : ''}`} style={{ background: color, color: readableOn(color) }}>
      <Icon size={small ? 13 : 18} />
    </span>
  )
}
