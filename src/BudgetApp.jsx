import { useCallback, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from 'lucide-react'
import AppMenu, { MenuButton, useAppMenu } from './components/AppMenu.jsx'
import BackupModal from './components/BackupModal.jsx'
import ConfirmButton from './components/ConfirmButton.jsx'
import BudgetGroupModal from './components/budget/BudgetGroupModal.jsx'
import CategoryIcon from './components/categories/CategoryIcon.jsx'
import { cardDollarConnections, useCardDollars } from './hooks/useCardDollars.js'
import { restoreBackup, saveBudget } from './services/dataStore.js'
import { backupToBudget, budgetToBackup } from './utils/backup.js'
import { budgetSummary, monthSpending } from './utils/budget.js'
import { addMonths, monthOf, usedShare } from './utils/cards.js'
import { categoriesOfKind, categoryLabel } from './utils/categories.js'
import { formatARS, formatMonth } from './utils/format.js'
import { localDay } from './utils/validation.js'

// What the field of the income shows: nothing while there is none.
const incomeField = (income) => (income ? String(income) : '')

// 'dic 26', from '2026-12'.
const monthLabel = (month) => formatMonth(new Date(`${month}-15T12:00`))

// One part of the budget (or what no part takes, without `onEdit`): how full it is and the
// categories that fill it.
function BudgetGroup({ group, categories, onEdit, onDelete }) {
  const over = group.remaining < 0
  return (
    <article className="budget-group">
      <div className="budget-group__header">
        <span className="budget-group__dot" style={{ background: group.color }} />
        <h4>{group.name}</h4>
        {group.percent !== undefined && <span className="muted">{group.percent}% del ingreso</span>}
        {onEdit && (
          <>
            <button type="button" className="order__delete order__edit" aria-label={`Editar ${group.name}`} onClick={onEdit}>
              <Pencil size={16} />
            </button>
            <ConfirmButton
              className="order__delete"
              ariaLabel={`Quitar ${group.name}`}
              confirmLabel="¿Quitar?"
              onConfirm={onDelete}
            >
              <Trash2 size={16} />
            </ConfirmButton>
          </>
        )}
      </div>

      <p className="budget-group__amounts">
        <strong>{formatARS(group.spent)}</strong>
        {group.budgeted !== undefined && <span className="muted"> de {formatARS(group.budgeted)}</span>}
      </p>
      {group.budgeted !== undefined && (
        <>
          <div className={`budget-group__bar${over ? ' is-over' : ''}`}>
            <span style={{ width: `${usedShare(group.spent, group.budgeted)}%`, background: over ? undefined : group.color }} />
          </div>
          <p className={`budget-group__left${over ? ' down' : ''}`}>
            {over ? `Te pasaste por ${formatARS(-group.remaining)}` : `Quedan ${formatARS(group.remaining)}`}
          </p>
        </>
      )}

      {group.items.length > 0 ? (
        <ul className="budget-group__items">
          {group.items.map(({ category, spent }) => (
            <li key={category?.id ?? 'none'}>
              {category ? (
                <CategoryIcon icon={category.icon} color={category.color} small />
              ) : (
                <span className="budget-group__none" />
              )}
              <span className="budget-group__name">{category ? categoryLabel(category, categories) : 'Sin categoría'}</span>
              <span>{formatARS(spent)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="modal__hint">Todavía no tiene categorías: editala para elegir cuáles entran.</p>
      )}
    </article>
  )
}

// The budget screen (/budget): the income of the month split in parts, and how the expenses
// of the cards fill each one. It keeps its own document (budget.json); categories, cards and
// expenses are only read.
export default function BudgetApp({ initial }) {
  const [budget, setBudget] = useState(initial.budget)
  const { cards, expenses } = initial
  const categories = useMemo(() => categoriesOfKind(initial.categories, 'expense'), [initial.categories])
  const today = localDay()
  // The month on screen, as 'YYYY-MM'. The budget is the same for every month.
  const [month, setMonth] = useState(() => monthOf(today))
  // null when closed; `group` is the part being edited.
  const [modal, setModal] = useState(null)
  const [incomeText, setIncomeText] = useState(() => incomeField(initial.budget.income))
  const [error, setError] = useState('')
  const menu = useAppMenu()
  const closeModal = useCallback(() => setModal(null), [])
  const [backupOpen, setBackupOpen] = useState(false)
  const closeBackup = useCallback(() => setBackupOpen(false), [])

  const cardDollars = useCardDollars(cards, expenses)
  const { withDollars, dollarKinds, dollars } = cardDollars
  const connections = cardDollarConnections(cardDollars)
  const summary = useMemo(
    () => budgetSummary(budget, categories, monthSpending(expenses, cards, month, today, dollars)),
    [budget, categories, expenses, cards, month, today, dollars],
  )

  // The whole document is saved at once.
  const save = async (next) => {
    await saveBudget(next)
    setBudget(next)
  }

  const saveIncome = async () => {
    const income = incomeText.trim() === '' ? 0 : Number(incomeText)
    if (income === budget.income) return
    if (!Number.isFinite(income) || income < 0) return setError('El ingreso tiene que ser un número, 0 o más.')
    setError('')
    try {
      await save({ ...budget, income })
    } catch (saveError) {
      setError(saveError.message)
    }
  }

  const saveGroup = async (group) => {
    const exists = budget.groups.some((other) => other.id === group.id)
    await save({
      ...budget,
      groups: exists ? budget.groups.map((other) => (other.id === group.id ? group : other)) : [...budget.groups, group],
    })
    setModal(null)
  }

  const deleteGroup = async (id) => {
    setError('')
    try {
      await save({ ...budget, groups: budget.groups.filter((group) => group.id !== id) })
    } catch (deleteError) {
      setError(deleteError.message)
    }
  }

  // Replaces the income and the parts with the ones in a backup.
  const restore = async (backup) => {
    await restoreBackup(backup)
    const restored = backupToBudget(backup)
    setBudget(restored)
    setIncomeText(incomeField(restored.income))
    setError('')
  }

  const missingRate = withDollars && dollarKinds.some((kind) => !dollars[kind])

  return (
    <div className="app">
      <AppMenu menu={menu} current="/budget" connections={connections} />
      <header className="header">
        <div className="header__aside">
          <MenuButton menu={menu} connections={connections} />
        </div>
        <div className="header__total">
          <div className="budget-month">
            <button type="button" className="icon-button" aria-label="Mes anterior" onClick={() => setMonth(addMonths(month, -1))}>
              <ChevronLeft size={18} />
            </button>
            <span className="label">Gastado en {monthLabel(month)}</span>
            <button type="button" className="icon-button" aria-label="Mes siguiente" onClick={() => setMonth(addMonths(month, 1))}>
              <ChevronRight size={18} />
            </button>
          </div>
          <div className="header__value">
            <strong>{formatARS(summary.spent)}</strong>
          </div>
          <span className="label">
            {budget.income > 0 ? `de ${formatARS(budget.income)} de ingreso` : 'Cargá tu ingreso del mes para empezar'}
          </span>
          {missingRate && <span className="label down">Sin cotización del dólar: los gastos en US$ no cuentan</span>}
        </div>

        <div className="gain-card gain-card--neutral">
          <label className="budget-income">
            <span className="label">Ingreso del mes (ARS)</span>
            <input
              type="number"
              step="any"
              min="0"
              placeholder="0"
              value={incomeText}
              onChange={(event) => setIncomeText(event.target.value)}
              onBlur={saveIncome}
              onKeyDown={(event) => event.key === 'Enter' && event.target.blur()}
            />
          </label>
          <dl className="gain-card__breakdown">
            <div>
              <dt>Repartido en partes</dt>
              <dd>{formatARS(summary.budgeted)}</dd>
            </div>
            <div>
              <dt>{summary.free < 0 ? 'Repartiste de más' : 'Sin repartir'}</dt>
              <dd className={summary.free < 0 ? 'down' : undefined}>{formatARS(Math.abs(summary.free))}</dd>
            </div>
          </dl>
        </div>
      </header>

      {error && <p className="modal__error">{error}</p>}

      <section className="budget">
        <div className="assets__toolbar">
          <h3>Partes del presupuesto</h3>
          <div className="assets__actions">
            <button type="button" className="ghost-button" onClick={() => setBackupOpen(true)}>
              Backup
            </button>
            <button type="button" className="add-button" onClick={() => setModal({ group: null })}>
              <Plus size={16} /> Agregar parte
            </button>
          </div>
        </div>

        {budget.groups.length === 0 && (
          <p className="categories__empty">
            Partí tu ingreso en partes (gastos fijos, ocio, ahorro…) y elegí qué categorías entran en cada una. Se van
            llenando con las cuotas de las tarjetas que vencen en el mes.
          </p>
        )}

        <div className="budget__groups">
          {summary.groups.map((group) => (
            <BudgetGroup
              key={group.id}
              group={group}
              categories={categories}
              onEdit={() => setModal({ group: budget.groups.find((other) => other.id === group.id) })}
              onDelete={() => deleteGroup(group.id)}
            />
          ))}
          {summary.unassigned.spent > 0 && (
            <BudgetGroup
              group={{ name: 'Sin asignar', color: 'var(--muted)', ...summary.unassigned }}
              categories={categories}
            />
          )}
        </div>
        {summary.unassigned.spent > 0 && (
          <p className="modal__hint">
            "Sin asignar" son gastos de categorías que no están en ninguna parte, o sin categoría (se la ponés en
            Tarjetas de crédito).
          </p>
        )}
      </section>

      {backupOpen && <BackupModal {...budgetToBackup(budget)} onRestore={restore} onClose={closeBackup} />}

      {modal && (
        <BudgetGroupModal
          editing={modal.group}
          budget={budget}
          categories={categories}
          onSubmit={saveGroup}
          onClose={closeModal}
        />
      )}
    </div>
  )
}
