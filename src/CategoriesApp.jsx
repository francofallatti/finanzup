import { useCallback, useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import AppMenu, { MenuButton, useAppMenu } from './components/AppMenu.jsx'
import ConfirmButton from './components/ConfirmButton.jsx'
import CategoryIcon from './components/categories/CategoryIcon.jsx'
import CategoryModal from './components/categories/CategoryModal.jsx'
import { deleteItems, saveItem, updateItem } from './services/dataStore.js'
import { CATEGORY_KINDS, KIND_LABELS, categoriesOfKind } from './utils/categories.js'

// The categories screen (/categories): the categories of the whole app, apart into the ones
// for expenses and the ones for income. It keeps its own document (categories.json).
export default function CategoriesApp({ initial }) {
  const [categories, setCategories] = useState(initial)
  // null when closed; `kind` is the list it was opened from and `category` the one being edited.
  const [modal, setModal] = useState(null)
  const [error, setError] = useState('')
  const menu = useAppMenu()
  const closeModal = useCallback(() => setModal(null), [])

  const save = async (category) => {
    if (modal.category) {
      // The kind stays: the server only edits the name, the color and the icon.
      const { id, name, color, icon } = category
      await updateItem('/api/categories', id, { name, color, icon })
      setCategories((prev) => prev.map((item) => (item.id === id ? { ...item, name, color, icon } : item)))
    } else {
      await saveItem('/api/categories', category)
      setCategories((prev) => [...prev, category])
    }
    setModal(null)
  }

  const remove = async (id) => {
    setError('')
    try {
      await deleteItems('/api/categories', [id])
      setCategories((prev) => prev.filter((category) => category.id !== id))
    } catch (deleteError) {
      setError(deleteError.message)
    }
  }

  return (
    <div className="app">
      <AppMenu menu={menu} current="/categories" />
      <header className="header">
        <div className="header__aside">
          <MenuButton menu={menu} />
        </div>
        <div className="header__total">
          <span className="label">Categorías</span>
          <div className="header__value">
            <strong>{categories.length}</strong>
          </div>
          <span className="label">
            {categoriesOfKind(categories, 'expense').length} de gastos y {categoriesOfKind(categories, 'income').length}{' '}
            de ingresos
          </span>
        </div>
      </header>

      {error && <p className="modal__error">{error}</p>}

      <section className="categories">
        {CATEGORY_KINDS.map((kind) => {
          const list = categoriesOfKind(categories, kind)
          return (
            <div key={kind} className="categories__group">
              <div className="assets__toolbar">
                <h3>{KIND_LABELS[kind]}</h3>
                <button
                  type="button"
                  className="add-button add-button--small"
                  onClick={() => setModal({ kind, category: null })}
                >
                  <Plus size={14} /> Agregar
                </button>
              </div>

              {list.length === 0 ? (
                <p className="categories__empty">Todavía no hay categorías de {KIND_LABELS[kind].toLowerCase()}.</p>
              ) : (
                <ul className="categories__list">
                  {list.map((category) => (
                    <li key={category.id} className="categories__item">
                      <CategoryIcon icon={category.icon} color={category.color} />
                      <span className="categories__name">{category.name}</span>
                      <button
                        type="button"
                        className="order__delete order__edit"
                        aria-label={`Editar ${category.name}`}
                        onClick={() => setModal({ kind, category })}
                      >
                        <Pencil size={16} />
                      </button>
                      <ConfirmButton
                        className="order__delete"
                        ariaLabel={`Quitar ${category.name}`}
                        confirmLabel="¿Quitar?"
                        onConfirm={() => remove(category.id)}
                      >
                        <Trash2 size={16} />
                      </ConfirmButton>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )
        })}
      </section>

      {modal && (
        <CategoryModal
          editing={modal.category}
          kind={modal.kind}
          categories={categories}
          onSubmit={save}
          onClose={closeModal}
        />
      )}
    </div>
  )
}
