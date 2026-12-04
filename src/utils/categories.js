// Categories (categories.json) are shared by the whole app: every expense and income will
// point at one. They are either for expenses or for income.
export const CATEGORY_KINDS = ['expense', 'income']

export const KIND_LABELS = { expense: 'Gastos', income: 'Ingresos' }

// The icons a category can have, by name. The components map each name to its Lucide icon
// (components/categories/categoryIcons.js); the validator only accepts these.
export const CATEGORY_ICONS = [
  'tag',
  'shopping-cart',
  'utensils',
  'coffee',
  'house',
  'zap',
  'wifi',
  'smartphone',
  'car',
  'bus',
  'fuel',
  'plane',
  'heart-pulse',
  'pill',
  'dumbbell',
  'shirt',
  'graduation-cap',
  'film',
  'music',
  'gamepad',
  'gift',
  'paw-print',
  'baby',
  'wrench',
  'receipt',
  'banknote',
  'briefcase',
  'trending-up',
  'landmark',
  'circle-dollar-sign',
]

// The categories of one kind, in the order they were created.
export const categoriesOfKind = (categories, kind) => categories.filter((category) => category.kind === kind)

// Whether `name` is already taken by another category of the same kind (ignoring case and
// the one being edited, `exceptId`).
export const isNameTaken = (categories, { name, kind, exceptId }) =>
  categories.some(
    (category) =>
      category.id !== exceptId &&
      category.kind === kind &&
      category.name.trim().toLowerCase() === name.trim().toLowerCase(),
  )
