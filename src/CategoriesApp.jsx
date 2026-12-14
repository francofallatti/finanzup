import { useCallback, useMemo, useState } from 'react'
import {
  ArchiveRestore,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  GripHorizontal,
  Pencil,
  Plus,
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
import { deleteItems, mergeCategory, reorderItems, restoreBackup, saveItem, updateItem } from './services/dataStore.js'
import { useCardDollars } from './hooks/useCardDollars.js'
import { monthSpending } from './utils/budget.js'
import { addMonths, monthOf } from './utils/cards.js'
import { formatMonth, formatPesosAndDollars } from './utils/format.js'
import { localDay } from './utils/validation.js'
import {
  CATEGORY_KINDS,
  KIND_LABELS,
  categoriesOfKind,
  categoryLabel,
  categoryMonth,
  categoryTree,
  isArchived,
  monthByCategory,
  pendingByRules,
  placeCategory,
  subcategoriesOf,
} from './utils/categories.js'

const monthLabel = (month) => formatMonth(new Date(`${month}-15T12:00`))
const hasAmounts = ({ pesos, usd }) => pesos > 0 || usd > 0

// "+12%" or "−5%"; from 1000% on, without decimals worth reading, just "+999%".
const formatChange = (change) => `${change > 0 ? '+' : change < 0 ? '−' : ''}${Math.min(Math.abs(change), 999).toFixed(0)}%`

// What a category (or a whole list) took in the month, with how it moved against the one
// before. `spent` is `{ pesos, usd, previous, change }`. More is bad news for an expense and
// good news for an income, and the color says so.
function MonthAmount({ spent, kind, previousLabel }) {
  if (!hasAmounts(spent) && !hasAmounts(spent.previous)) return null
  const before = `${previousLabel}: ${formatPesosAndDollars(spent.previous.pesos, spent.previous.usd)}`
  const rose = spent.change > 0
  const tone = spent.change === null || spent.change === 0 ? 'muted' : rose === (kind === 'income') ? 'up' : 'down'
  return (
    <span className="categories__spent" title={before}>
      {formatPesosAndDollars(spent.pesos, spent.usd)}
      {spent.change !== null && <span className={tone}>{formatChange(spent.change)}</span>}
      {spent.change === null && hasAmounts(spent) && <span className="muted">nuevo</span>}
    </span>
  )
}

// The categories screen (/categories): the categories of the whole app, apart into the ones
// for expenses and the ones for income. It keeps its own document (categories.json); the
// expenses of the cards and the movements of the expense manager are only read: to know
// which categories are in use, and how much went through each one in the month on screen.
export default function CategoriesApp({ initial }) {
  const [categories, setCategories] = useState(initial.categories)
  // The names of the shops (edited in the settings): they go in the backup of the categories.
  const [merchants, setMerchants] = useState(initial.merchants ?? [])
  const [cardExpenses, setCardExpenses] = useState(initial.cardExpenses)
  const [movements, setMovements] = useState(initial.movements)
  // Everything filed under a category, both together.
  const expenses = useMemo(() => [...cardExpenses, ...movements], [cardExpenses, movements])
  const { cards } = initial
  const today = localDay()
  // The month whose totals are shown, as 'YYYY-MM'.
  const [month, setMonth] = useState(() => monthOf(today))
  const { withDollars, dollarKinds, dollars } = useCardDollars(cards, cardExpenses)
  // What went through each category in the month on screen and in the one before.
  const [current, previous] = useMemo(
    () =>
      [month, addMonths(month, -1)].map((each) =>
        monthByCategory(monthSpending(cardExpenses, cards, each, today, dollars), movements, each),
      ),
    [month, cardExpenses, cards, movements, today, dollars],
  )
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
  const missingRate = withDollars && dollarKinds.some((kind) => !dollars[kind])
  // How many expenses each category has, by its id.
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

  // Removes a category that has expenses: they move to `moveTo`, or are left without one (null).
  const removeUsed = async (moveTo) => {
    const { id } = removing
    await deleteItems('/api/categories', [id], { moveTo })
    const move = (list) =>
      list.map((expense) => {
        if (expense.categoryId !== id) return expense
        const moved = { ...expense, categoryId: moveTo }
        if (!moveTo) delete moved.categoryId
        return moved
      })
    setCardExpenses(move)
    setMovements(move)
    setCategories((prev) => prev.filter((category) => category.id !== id))
    setRemoving(null)
  }

  // Merges the category being merged into `toId`: its expenses follow it there.
  const merge = async (toId) => {
    const { id } = merging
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
          <div className="budget-month categories__month">
            <button type="button" className="icon-button" aria-label="Mes anterior" onClick={() => setMonth(addMonths(month, -1))}>
              <ChevronLeft size={18} />
            </button>
            <span className="label">Montos de {monthLabel(month)}</span>
            <button type="button" className="icon-button" aria-label="Mes siguiente" onClick={() => setMonth(addMonths(month, 1))}>
              <ChevronRight size={18} />
            </button>
          </div>
          {missingRate && <span className="label down">Sin cotización del dólar: los gastos en US$ de las tarjetas no cuentan</span>}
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
          // The archived ones go apart, below the list, with the subcategories of an archived one.
          const active = ofKind.filter((category) => !isArchived(category, ofKind))
          const archived = categoryTree(ofKind.filter((category) => isArchived(category, ofKind)))
          const showsArchived = archivedOpen.has(kind)
          const countLabel = (count) =>
            `${count} ${kind === 'income' ? (count === 1 ? 'ingreso' : 'ingresos') : count === 1 ? 'gasto' : 'gastos'}`
          // While putting them in order, every subcategory is in sight.
          const list = categoryTree(active).filter(
            (category) =>
              isSorting || !ofKind.some((parent) => parent.id === category.parentId) || expanded.has(category.parentId),
          )
          // The whole list in the month: every main category with its subcategories.
          const months = ofKind.filter((category) => !category.parentId).map((category) => categoryMonth(category, ofKind, current, previous))
          const sum = (pick) => Math.round(months.reduce((all, each) => all + pick(each) * 100, 0)) / 100
          const before = { pesos: sum((each) => each.previous.pesos), usd: sum((each) => each.previous.usd) }
          const whole = {
            pesos: sum((each) => each.pesos),
            usd: sum((each) => each.usd),
            previous: before,
            change: before.pesos > 0 ? ((sum((each) => each.pesos) - before.pesos) / before.pesos) * 100 : null,
          }
          const previousLabel = `En ${monthLabel(addMonths(month, -1))}`
          return (
            <div key={kind} className="categories__group">
              <div className="assets__toolbar">
                <h3>
                  {KIND_LABELS[kind]} <MonthAmount spent={whole} kind={kind} previousLabel={previousLabel} />
                </h3>
                <div className="assets__actions">
                  {active.length > 1 && (
                    <button
                      type="button"
                      className="ghost-button categories__sort"
                      aria-pressed={isSorting}
                      onClick={() => {
                        setDrag(null)
                        setSorting(isSorting ? null : kind)
                      }}
                    >
                      {isSorting ? 'Listo' : 'Ordenar'}
                    </button>
                  )}
                  <button
                    type="button"
                    className="add-button add-button--small"
                    onClick={() => setModal({ kind, category: null })}
                  >
                    <Plus size={14} /> Agregar
                  </button>
                </div>
              </div>

              {list.length === 0 ? (
                archived.length === 0 && (
                  <p className="categories__empty">Todavía no hay categorías de {KIND_LABELS[kind].toLowerCase()}.</p>
                )
              ) : (
                <ul className="categories__list">
                  {list.map((category) => {
                    // `own` are the expenses filed right under it; a main category shows them
                    // together with the ones of its subcategories.
                    const own = usage.get(category.id) ?? 0
                    // An archived subcategory still counts in its category, but is listed apart.
                    const subcategories = subcategoriesOf(active, category.id)
                    const inSubcategories = subcategoriesOf(ofKind, category.id).reduce((sum, sub) => sum + (usage.get(sub.id) ?? 0), 0)
                    const count = own + inSubcategories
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
                        {!isSorting && (
                          <MonthAmount
                            spent={categoryMonth(category, ofKind, current, previous)}
                            kind={kind}
                            previousLabel={previousLabel}
                          />
                        )}
                        {count > 0 && (
                          <span
                            className="categories__count"
                            title={
                              inSubcategories > 0 ? `${own} en la categoría y ${inSubcategories} en sus subcategorías` : undefined
                            }
                          >
                            {countLabel(count)}
                          </span>
                        )}
                        {isSorting ? null : (
                          <>
                            {!category.parentId && (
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
                            <button
                              type="button"
                              className="order__delete order__edit"
                              aria-label={`Editar ${category.name}`}
                              onClick={() => setModal({ kind, category })}
                            >
                              <Pencil size={16} />
                            </button>
                            {removeButton(category)}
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
                      {archived.map((category) => {
                        const count = [category, ...subcategoriesOf(ofKind, category.id)].reduce(
                          (sum, each) => sum + (usage.get(each.id) ?? 0),
                          0,
                        )
                        return (
                          <li key={category.id} className="categories__item categories__item--archived">
                            <CategoryIcon icon={category.icon} color={category.color} />
                            <span className="categories__name">{categoryLabel(category, ofKind)}</span>
                            <MonthAmount
                              spent={categoryMonth(category, ofKind, current, previous)}
                              kind={kind}
                              previousLabel={previousLabel}
                            />
                            {count > 0 && <span className="categories__count">{countLabel(count)}</span>}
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
                        )
                      })}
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
          onMerge={() => {
            setMerging(modal.category)
            setModal(null)
          }}
          onArchive={() => setArchived(modal.category, true)}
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
          count={usage.get(merging.id) ?? 0}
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
