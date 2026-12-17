import { useCallback, useMemo, useState } from 'react'
import {
  Archive,
  ArchiveRestore,
  ChevronDown,
  ChevronRight,
  GripHorizontal,
  Pencil,
  Plus,
  Repeat,
  Trash2,
  WandSparkles,
} from 'lucide-react'
import AppMenu, { MenuButton, useAppMenu } from './components/AppMenu.jsx'
import BackupModal from './components/BackupModal.jsx'
import ConfirmButton from './components/ConfirmButton.jsx'
import CategoryIcon from './components/categories/CategoryIcon.jsx'
import CategoryModal from './components/categories/CategoryModal.jsx'
import ApplyRulesModal from './components/categories/ApplyRulesModal.jsx'
import DeleteCategoryModal from './components/categories/DeleteCategoryModal.jsx'
import MergeCategoryModal from './components/categories/MergeCategoryModal.jsx'
import { loadCategoryData, deleteItems, mergeCategory, reorderItems, restoreBackup, saveItem, updateItem } from './services/dataStore.js'
import {
  CATEGORY_KINDS,
  KIND_LABELS,
  categoriesOfKind,
  categoryLabel,
  categoryTree,
  isArchived,
  pendingByRules,
  placeCategory,
  subcategoriesOf,
} from './utils/categories.js'

// The categories screen (/categories): the categories of the whole app, apart into the ones
// for expenses and the ones for income. It keeps its own document (categories.json); the
// expenses of the cards and the movements of the expense manager are only read: to know
// which categories are in use and what its keywords would file. How much went through each
// one is in the statistics screen (/stats).
export default function CategoriesApp({ initial }) {
  const [categories, setCategories] = useState(initial.categories)
  // The names of the shops (edited in the settings): they go in the backup of the categories.
  const [merchants, setMerchants] = useState(initial.merchants ?? [])
  const [cardExpenses, setCardExpenses] = useState(initial.cardExpenses)
  const [movements, setMovements] = useState(initial.movements)
  // Everything filed under a category, both together.
  const expenses = useMemo(() => [...cardExpenses, ...movements], [cardExpenses, movements])
  // What the keywords of the categories would file among what has none.
  const pending = useMemo(() => pendingByRules(categories, cardExpenses, movements), [categories, cardExpenses, movements])
  const [applying, setApplying] = useState(false)
  const closeApplying = useCallback(() => setApplying(false), [])
  // Files each one under the category its description proposes. What was saved stays saved
  // if one of them fails.
  const applyRules = async () => {
    const filed = new Map()
    try {
      for (const { item, source, category } of pending) {
        await updateItem(source === 'card' ? '/api/card-expenses' : '/api/movements', item.id, { categoryId: category.id })
        filed.set(item.id, category.id)
      }
    } finally {
      const file = (list) => list.map((item) => (filed.has(item.id) ? { ...item, categoryId: filed.get(item.id) } : item))
      setCardExpenses(file)
      setMovements(file)
    }
    setApplying(false)
  }
  // How many expenses each category has, by its id: one in use asks where they go before it is removed.
  const usage = useMemo(() => {
    const counts = new Map()
    for (const { categoryId } of expenses) counts.set(categoryId, (counts.get(categoryId) ?? 0) + 1)
    return counts
  }, [expenses])
  // The ids of the categories whose subcategories are shown: they start folded.
  const [expanded, setExpanded] = useState(() => new Set())
  const setFolded = (id, folded) =>
    setExpanded((prev) => {
      const next = new Set(prev)
      if (folded) next.delete(id)
      else next.add(id)
      return next
    })
  // The kind whose list is being put in order: its rows are dragged instead of showing their buttons.
  const [sorting, setSorting] = useState(null)
  // The list whose rows show one button instead of the usual ones: `{ kind, action }`, with
  // `action` in 'merge' or 'archive'. Like sorting, it lasts until "Listo".
  const [managing, setManaging] = useState(null)
  // The row being dragged (`id`) and where it would land: on the row `over`, `after` it or before.
  const [drag, setDrag] = useState(null)
  // The category in use that is being removed, while it asks where its expenses go.
  const [removing, setRemoving] = useState(null)
  // The category being merged into another one, while it asks which.
  const [merging, setMerging] = useState(null)
  // The kinds whose archived categories are in sight: they start folded.
  const [archivedOpen, setArchivedOpen] = useState(() => new Set())
  const [backupOpen, setBackupOpen] = useState(false)
  // null when closed; `kind` is the list it was opened from, `category` the one being edited
  // and `parentId` the category a new subcategory goes under.
  const [modal, setModal] = useState(null)
  const [error, setError] = useState('')
  const menu = useAppMenu()
  const closeModal = useCallback(() => setModal(null), [])
  const closeRemoving = useCallback(() => setRemoving(null), [])
  const closeMerging = useCallback(() => setMerging(null), [])
  const closeBackup = useCallback(() => setBackupOpen(false), [])

  const save = async (category) => {
    if (modal.category) {
      // The kind stays: the server doesn't edit it. Without a parent, it is a main category again.
      const { id, name, color, icon, parentId, keywords } = category
      await updateItem('/api/categories', id, { name, color, icon, parentId: parentId ?? null, keywords: keywords ?? null })
      setCategories((prev) => prev.map((item) => (item.id === id ? category : item)))
    } else {
      await saveItem('/api/categories', category)
      setCategories((prev) => [...prev, category])
    }
    // A subcategory just added or moved is left in sight.
    if (category.parentId) setFolded(category.parentId, false)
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

  // Where the dragged category would land if dropped on `row`: next to which sibling
  // (`target`) and on which side, or null when it can't go there. A subcategory moves among
  // the ones of its category; a main one, among the main ones of its kind, and dropped on a
  // subcategory of another it goes after that whole category.
  const landingOn = (row, event) => {
    const dragged = drag && categories.find((category) => category.id === drag.id)
    if (!dragged || row.id === dragged.id || row.kind !== dragged.kind) return null
    const { top, height } = event.currentTarget.getBoundingClientRect()
    if (row.parentId === dragged.parentId) return { target: row.id, after: event.clientY > top + height / 2 }
    if (dragged.parentId || row.parentId === dragged.id) return null
    return { target: row.parentId, after: true }
  }

  const dragOver = (row) => (event) => {
    const landing = landingOn(row, event)
    if (!landing) return
    // Without this the browser doesn't let it be dropped here.
    event.preventDefault()
    setDrag((prev) => (prev.over === row.id && prev.after === landing.after ? prev : { ...prev, over: row.id, after: landing.after }))
  }

  // Saves the new order. The list changes at once and goes back if it can't be saved.
  const drop = (row) => async (event) => {
    const landing = landingOn(row, event)
    setDrag(null)
    if (!landing) return
    event.preventDefault()
    const next = placeCategory(categories, drag.id, landing.target, landing.after)
    if (next === categories) return
    setError('')
    setCategories(next)
    try {
      await reorderItems('/api/categories', next.map((category) => category.id))
    } catch (moveError) {
      setCategories(categories)
      setError(moveError.message)
    }
  }

  // Removes a category that has expenses: they move to `moveTo`. Without one (null, when
  // there is no other to choose) the server files them under "Otros", which it makes if it
  // has to: the screen reads again what it left.
  const removeUsed = async (moveTo) => {
    const { id } = removing
    await deleteItems('/api/categories', [id], { moveTo })
    if (!moveTo) {
      const fresh = await loadCategoryData()
      setCardExpenses(fresh.cardExpenses)
      setMovements(fresh.movements)
      setCategories(fresh.categories)
      return setRemoving(null)
    }
    const move = (list) => list.map((expense) => (expense.categoryId === id ? { ...expense, categoryId: moveTo } : expense))
    setCardExpenses(move)
    setMovements(move)
    setCategories((prev) => prev.filter((category) => category.id !== id))
    setRemoving(null)
  }

  // Merges the category `id` into `toId`: its expenses follow it there.
  const merge = async (id, toId) => {
    const { categories: merged } = await mergeCategory(id, toId)
    const move = (list) => list.map((item) => (item.categoryId === id ? { ...item, categoryId: toId } : item))
    setCardExpenses(move)
    setMovements(move)
    setCategories(merged)
    setMerging(null)
  }

  // Archives a category, or brings it back: nothing filed under it changes.
  const setArchived = async (category, archived) => {
    setError('')
    setModal(null)
    try {
      await updateItem('/api/categories', category.id, { archived: archived ? true : null })
      setCategories((prev) =>
        prev.map((item) => {
          if (item.id !== category.id) return item
          const next = { ...item, archived: true }
          if (!archived) delete next.archived
          return next
        }),
      )
      if (archived) setArchivedOpen((prev) => new Set(prev).add(category.kind))
    } catch (archiveError) {
      setError(archiveError.message)
    }
  }

  // The bin of a row. One with expenses of its own asks first where they go.
  const removeButton = (category) =>
    (usage.get(category.id) ?? 0) > 0 ? (
      <button type="button" className="order__delete" aria-label={`Quitar ${category.name}`} onClick={() => setRemoving(category)}>
        <Trash2 size={16} />
      </button>
    ) : (
      <ConfirmButton
        className="order__delete"
        ariaLabel={`Quitar ${category.name}`}
        confirmLabel="¿Quitar?"
        onConfirm={() => remove(category.id)}
      >
        <Trash2 size={16} />
      </ConfirmButton>
    )

  // Replaces every category with the ones in a backup.
  const restore = async (backup) => {
    await restoreBackup(backup)
    setCategories(backup.categories)
    setMerchants(backup.merchants ?? [])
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
        <button type="button" className="ghost-button categories__backup" onClick={() => setBackupOpen(true)}>
          Backup
        </button>
      </header>

      {error && <p className="modal__error">{error}</p>}

      {pending.length > 0 && (
        <p className="categories__pending">
          <WandSparkles size={14} />
          <span>
            {pending.length === 1
              ? 'Hay 1 movimiento sin categoría que coincide con tus palabras clave.'
              : `Hay ${pending.length} movimientos sin categoría que coinciden con tus palabras clave.`}
          </span>
          <button type="button" className="statement__reset" onClick={() => setApplying(true)}>
            Revisar y aplicar
          </button>
        </p>
      )}

      <section className="categories">
        {CATEGORY_KINDS.map((kind) => {
          const ofKind = categoriesOfKind(categories, kind)
          const isSorting = sorting === kind
          const action = managing?.kind === kind ? managing.action : null
          const isManaging = action !== null
          // The archived ones go apart, below the list, with the subcategories of an archived one.
          const active = ofKind.filter((category) => !isArchived(category, ofKind))
          const archived = categoryTree(ofKind.filter((category) => isArchived(category, ofKind)))
          const showsArchived = archivedOpen.has(kind)
          // While putting them in order, every subcategory is in sight.
          const list = categoryTree(active).filter(
            (category) =>
              isSorting || !ofKind.some((parent) => parent.id === category.parentId) || expanded.has(category.parentId),
          )
          return (
            <div key={kind} className="categories__group">
              <div className="assets__toolbar">
                <h3>{KIND_LABELS[kind]}</h3>
                <div className="assets__actions">
                  {isSorting || isManaging ? (
                    // While one of them is on, it is the only button: "Listo" brings the rest back.
                    <button
                      type="button"
                      className="ghost-button categories__sort"
                      aria-pressed="true"
                      onClick={() => {
                        setDrag(null)
                        setSorting(null)
                        setManaging(null)
                      }}
                    >
                      Listo
                    </button>
                  ) : (
                    <>
                      {active.length > 1 && (
                        <button
                          type="button"
                          className="ghost-button categories__sort"
                          onClick={() => {
                            setManaging(null)
                            setSorting(kind)
                          }}
                        >
                          Ordenar
                        </button>
                      )}
                      {active.length > 1 && (
                        <button
                          type="button"
                          className="ghost-button categories__sort"
                          onClick={() => {
                            setSorting(null)
                            setManaging({ kind, action: 'merge' })
                          }}
                        >
                          Unir
                        </button>
                      )}
                      {active.length > 0 && (
                        <button
                          type="button"
                          className="ghost-button categories__sort"
                          onClick={() => {
                            setSorting(null)
                            setManaging({ kind, action: 'archive' })
                          }}
                        >
                          Archivar
                        </button>
                      )}
                      <button
                        type="button"
                        className="add-button add-button--small"
                        onClick={() => setModal({ kind, category: null })}
                      >
                        <Plus size={14} /> Agregar
                      </button>
                    </>
                  )}
                </div>
              </div>

              {list.length === 0 ? (
                archived.length === 0 && (
                  <p className="categories__empty">Todavía no hay categorías de {KIND_LABELS[kind].toLowerCase()}.</p>
                )
              ) : (
                <ul className="categories__list">
                  {list.map((category) => {
                    // An archived subcategory is listed apart.
                    const subcategories = subcategoriesOf(active, category.id)
                    const open = isSorting || expanded.has(category.id)
                    const landing = drag?.over === category.id ? (drag.after ? ' is-drop-after' : ' is-drop-before') : ''
                    return (
                      <li
                        key={category.id}
                        className={`categories__item${category.parentId ? ' categories__item--sub' : ''}${
                          isSorting ? ' is-sortable' : ''
                        }${drag?.id === category.id ? ' is-dragging' : ''}${landing}`}
                        draggable={isSorting}
                        onDragStart={(event) => {
                          // Firefox only starts a drag that carries something.
                          event.dataTransfer.setData('text/plain', category.id)
                          event.dataTransfer.effectAllowed = 'move'
                          setDrag({ id: category.id, over: null, after: false })
                        }}
                        onDragOver={isSorting ? dragOver(category) : undefined}
                        onDrop={isSorting ? drop(category) : undefined}
                        onDragEnd={() => setDrag(null)}
                      >
                        {isSorting && <GripHorizontal size={16} className="categories__grip" aria-hidden="true" />}
                        <CategoryIcon icon={category.icon} color={category.color} />
                        <span className="categories__name">{category.name}</span>
                        {subcategories.length > 0 && !isSorting && (
                          <button
                            type="button"
                            className="categories__toggle"
                            aria-expanded={open}
                            onClick={() => setFolded(category.id, open)}
                          >
                            {subcategories.length} {subcategories.length === 1 ? 'subcategoría' : 'subcategorías'}
                            {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                          </button>
                        )}
                        {category.keywords?.length > 0 && !isSorting && (
                          <span className="categories__count" title={`Palabras clave: ${category.keywords.join(', ')}`}>
                            {category.keywords.length} {category.keywords.length === 1 ? 'regla' : 'reglas'}
                          </span>
                        )}
                        {isSorting ? null : (
                          <>
                            {!isManaging && !category.parentId && (
                              <button
                                type="button"
                                className="order__delete order__edit"
                                title="Agregar subcategoría"
                                aria-label={`Agregar subcategoría a ${category.name}`}
                                onClick={() => setModal({ kind, category: null, parentId: category.id })}
                              >
                                <Plus size={16} />
                              </button>
                            )}
                            {!isManaging && (
                              <button
                                type="button"
                                className="order__delete order__edit"
                                aria-label={`Editar ${category.name}`}
                                onClick={() => setModal({ kind, category })}
                              >
                                <Pencil size={16} />
                              </button>
                            )}
                            {action === 'merge' && (
                            <button
                              type="button"
                              className="order__delete order__edit"
                              title="Unir con otra categoría"
                              aria-label={`Unir ${category.name} con otra categoría`}
                              onClick={() => setMerging(category)}
                            >
                              <Repeat size={16} />
                            </button>
                            )}
                            {action === 'archive' && (
                            <button
                              type="button"
                              className="order__delete order__edit"
                              title="Archivar"
                              aria-label={`Archivar ${category.name}`}
                              onClick={() => setArchived(category, true)}
                            >
                              <Archive size={16} />
                            </button>
                            )}
                            {!isManaging && removeButton(category)}
                          </>
                        )}
                      </li>
                    )
                  })}
                </ul>
              )}

              {archived.length > 0 && !isSorting && (
                <div className="categories__archived">
                  <button
                    type="button"
                    className="categories__toggle"
                    aria-expanded={showsArchived}
                    onClick={() =>
                      setArchivedOpen((prev) => {
                        const next = new Set(prev)
                        if (!next.delete(kind)) next.add(kind)
                        return next
                      })
                    }
                  >
                    {archived.length === 1 ? '1 archivada' : `${archived.length} archivadas`}
                    {showsArchived ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                  </button>
                  {showsArchived && (
                    <ul className="categories__list">
                      {archived.map((category) => (
                          <li key={category.id} className="categories__item categories__item--archived">
                            <CategoryIcon icon={category.icon} color={category.color} />
                            <span className="categories__name">{categoryLabel(category, ofKind)}</span>
                            {category.archived ? (
                              <button
                                type="button"
                                className="order__delete order__edit"
                                title="Desarchivar"
                                aria-label={`Desarchivar ${category.name}`}
                                onClick={() => setArchived(category, false)}
                              >
                                <ArchiveRestore size={16} />
                              </button>
                            ) : (
                              // Archived with its category: it comes back with it.
                              <span className="categories__count">con su categoría</span>
                            )}
                            {removeButton(category)}
                          </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </section>

      {modal && (
        <CategoryModal
          editing={modal.category}
          kind={modal.kind}
          parentId={modal.parentId}
          categories={categories}
          onSubmit={save}
          onClose={closeModal}
        />
      )}

      {removing && (
        <DeleteCategoryModal
          category={removing}
          count={usage.get(removing.id) ?? 0}
          categories={categoriesOfKind(categories, removing.kind)}
          onConfirm={removeUsed}
          onClose={closeRemoving}
        />
      )}

      {merging && (
        <MergeCategoryModal
          category={merging}
          categories={categoriesOfKind(categories, merging.kind)}
          onConfirm={merge}
          onClose={closeMerging}
        />
      )}

      {applying && (
        <ApplyRulesModal pending={pending} categories={categories} onConfirm={applyRules} onClose={closeApplying} />
      )}

      {backupOpen && (
        <BackupModal categories={categories} merchants={merchants} expenses={expenses} onRestore={restore} onClose={closeBackup} />
      )}
    </div>
  )
}
