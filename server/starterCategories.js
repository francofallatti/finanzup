// The categories of an app with none yet: the usual ones, to change or delete from the
// categories screen. Their ids are fixed so the starting document is always the same.
export const STARTER_CATEGORIES = [
  { id: 'cat-supermercado', name: 'Supermercado', color: '#4ade80', icon: 'shopping-cart', kind: 'expense' },
  { id: 'cat-comida', name: 'Comida y salidas', color: '#fb923c', icon: 'utensils', kind: 'expense' },
  { id: 'cat-servicios', name: 'Servicios', color: '#facc15', icon: 'zap', kind: 'expense' },
  { id: 'cat-hogar', name: 'Hogar', color: '#a78bfa', icon: 'house', kind: 'expense' },
  { id: 'cat-transporte', name: 'Transporte', color: '#38bdf8', icon: 'car', kind: 'expense' },
  { id: 'cat-salud', name: 'Salud', color: '#f87171', icon: 'heart-pulse', kind: 'expense' },
  { id: 'cat-ropa', name: 'Ropa', color: '#f472b6', icon: 'shirt', kind: 'expense' },
  { id: 'cat-entretenimiento', name: 'Entretenimiento', color: '#c084fc', icon: 'film', kind: 'expense' },
  { id: 'cat-educacion', name: 'Educación', color: '#60a5fa', icon: 'graduation-cap', kind: 'expense' },
  { id: 'cat-regalos', name: 'Regalos', color: '#fb7185', icon: 'gift', kind: 'expense' },
  // "Otros" is the fallback of each kind (`FALLBACK_CATEGORIES` in utils/categories.js): what
  // would be left without a category goes there.
  { id: 'cat-otros-gastos', name: 'Otros', color: '#a3e635', icon: 'circle-question-mark', kind: 'expense' },
  { id: 'cat-sueldo', name: 'Sueldo', color: '#34d399', icon: 'briefcase', kind: 'income' },
  { id: 'cat-inversiones', name: 'Inversiones', color: '#2dd4bf', icon: 'trending-up', kind: 'income' },
  { id: 'cat-otros-ingresos', name: 'Otros', color: '#22d3ee', icon: 'circle-question-mark', kind: 'income' },
]
