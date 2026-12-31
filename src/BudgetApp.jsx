import { useCallback, useMemo, useState } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, FolderInput, Pencil, Plus, Trash2 } from 'lucide-react'
import AppMenu, { MenuButton, useAppMenu } from './components/AppMenu.jsx'
import BackupModal from './components/BackupModal.jsx'
import ConfirmButton from './components/ConfirmButton.jsx'
import BudgetGroupModal from './components/budget/BudgetGroupModal.jsx'
import BudgetHistory from './components/budget/BudgetHistory.jsx'
import SavingGroup from './components/budget/SavingGroup.jsx'
import CategoryIcon from './components/categories/CategoryIcon.jsx'
import CategoryDetail from './components/stats/CategoryDetail.jsx'
import { useBudgetMonths } from './hooks/useBudgetMonths.js'
import { cardDollarConnections } from './hooks/useCardDollars.js'
import { restoreBackup, saveBudget } from './services/dataStore.js'
import { backupToBudget, budgetToBackup } from './utils/backup.js'
import { currentBalance, accountEntries } from './utils/accounts.js'
import { budgetHistory, budgetSummary, monthInstallments, monthProjection, monthSpending, movementsInPesos, withoutReserved } from './utils/budget.js'
import { assignCategory, changeMonth, changedIn, dropGroup, groupsOf, putGroup } from './utils/budgetMonths.js'
import { accountPayments, addMonths, monthOf, upcomingCharges, usedShare } from './utils/cards.js'
import { categoriesOfKind, categoryItems, categoryLabel, categoryMonth, categorySeries, monthByCategory, monthsBetween } from './utils/categories.js'
import { formatARS, formatIsoDate, formatMonth } from './utils/format.js'
import { savedIn, savingAccounts, savingProgress } from './utils/savings.js'
import { localDay } from './utils/validation.js'

const NONE = []

// What the field of the income shows: nothing while there is none.
const incomeField = (income) => (income ? String(income) : '')

// How many months the chart of a category shows, up to the one on screen.
const TREND_MONTHS = 12

// How many months the history of the parts shows.
const HISTORY_MONTHS = 6

// A projection is an estimate: to the nearest thousand, so it doesn't look exact.
const formatAbout = (amount) => formatARS(Math.round(amount / 1000) * 1000)

// The option of AssignPicker that makes a part for the category (a part's id is never this).
const NEW_GROUP = 'new'

// 'dic 26', from '2026-12'.
const monthLabel = (month) => formatMonth(new Date(`${month}-15T12:00`))

// The button of a category no part takes: a native list with the parts, under an icon.
function AssignPicker({ label, groups, disabled, onPick }) {
  return (
    <span className="budget-group__assign" title="Asignar a una parte">
      <FolderInput size={16} aria-hidden="true" />
      <select aria-label={`Asignar ${label} a una parte`} value="" disabled={disabled} onChange={(event) => onPick(event.target.value)}>
        <option value="" disabled>
          Asignar a…
        </option>
        {groups.map((group) => (
          <option key={group.id} value={group.id}>
            {group.name}
          </option>
        ))}
        <option value={NEW_GROUP}>Nueva parte…</option>
      </select>
    </span>
  )
}

// A bar in its own color, yellow when it is near the limit and red over it.
function LimitBar({ spent, worth, color, near, over }) {
  return (
    <div className={`budget-group__bar${over ? ' is-over' : near ? ' is-near' : ''}`}>
      <span style={{ width: `${usedShare(spent, worth)}%`, background: over || near ? undefined : color }} />
    </div>
  )
}

const limitClass = ({ near, over }) => (over ? ' down' : near ? ' is-near' : '')

// How a category stands against its own limit, under its row. What it takes counts the
// subcategories without a place of their own, so it can be more than its row says.
function CategoryLimit({ category, limit, spent }) {
  const left = limit.over ? `te pasaste por ${formatARS(-limit.remaining)}` : `quedan ${formatARS(limit.remaining)}`
  return (
    <div className="budget-group__limit">
      <LimitBar {...limit} worth={limit.amount} color={category.color} />
      <span className={`budget-group__left${limitClass(limit)}`}>
        {limit.spent !== spent && `Con sus subcategorías, ${formatARS(limit.spent)}. `}
        Tope de {formatARS(limit.amount)}: {left}
      </span>
    </div>
  )
}

// What each thing summed to a projection is (`source` in monthProjection).
const SOURCE_LABELS = { card: 'falta que lo cobre la tarjeta', repeating: 'se repite este mes', usual: 'lo que solés gastar' }

// What a part will have taken by the end of the month. Clicking it shows the sum: what it took
// so far and what is `added` to it, category by category. `usualText` says how what is usually
// spent is worked out.
function PartProjection({ group, projected, categories, usualText }) {
  const [open, setOpen] = useState(false)
  const { spent, added } = projected
  const passes = !group.over && spent > group.budgeted
  const text = `A fin de mes, unos ${formatAbout(spent)}${passes ? `: te pasarías por ${formatAbout(spent - group.budgeted)}` : ''}`
  const className = `budget-group__left${passes ? ' down' : ''}`
  if (added.length === 0) return <p className={className}>{text}</p>
  return (
    <div>
      <button type="button" className={`budget-group__projection ${className}`} aria-expanded={open} onClick={() => setOpen(!open)}>
        {text}
        {open ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />}
      </button>
      {open && (
        <div className="budget-group__sum">
          <dl>
            <div>
              <dt>Ya gastado</dt>
              <dd>{formatARS(group.spent)}</dd>
            </div>
            {added.map(({ category, source, amount }) => (
              <div key={`${source}:${category.id}`}>
                <dt>
                  {categoryLabel(category, categories)} <span className="muted">· {SOURCE_LABELS[source]}</span>
                </dt>
                <dd>{amount < 0 ? `-${formatARS(-amount)}` : `+${formatARS(amount)}`}</dd>
              </div>
            ))}
            <div>
              <dt>A fin de mes</dt>
              <dd>{formatARS(spent)}</dd>
            </div>
          </dl>
          {added.some(({ source }) => source === 'usual') && <p className="modal__hint">{usualText}</p>}
        </div>
      )}
    </div>
  )
}

// One part of the budget (or what no part takes, without `onEdit`): how full it is and the
// categories that fill it. `onOpen` gets the category clicked and `assign` gives
// what goes at the end of its row, if anything. `projected` is what it will have taken by the
// end of the month (`{ spent, added }`), null when it is not known.
function BudgetGroup({ group, projected = null, usualText, categories, onEdit, onDelete, onOpen, assign }) {
  const { over } = group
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
          <LimitBar {...group} worth={group.budgeted} />
          <p className={`budget-group__left${limitClass(group)}`}>
            {over
              ? `Te pasaste por ${formatARS(-group.remaining)}`
              : `${group.near ? 'Cerca del tope: quedan' : 'Quedan'} ${formatARS(group.remaining)}`}
          </p>
          {projected !== null && (
            <PartProjection group={group} projected={projected} categories={categories} usualText={usualText} />
          )}
        </>
      )}

      {group.items.length > 0 ? (
        <ul className="budget-group__items">
          {group.items.map(({ category, spent, limit }) => (
            <li key={category?.id ?? 'none'}>
              {category ? (
                <button type="button" className="budget-group__open" title="Ver sus gastos del mes" onClick={() => onOpen(category.id)}>
                  <CategoryIcon icon={category.icon} color={category.color} small />
                  <span className="budget-group__name">{categoryLabel(category, categories)}</span>
                  <span>{formatARS(spent)}</span>
                </button>
              ) : (
                <>
                  <span className="budget-group__none" />
                  <span className="budget-group__name">Sin categoría</span>
                  <span>{formatARS(spent)}</span>
                </>
              )}
              {category && assign?.(category)}
              {limit && <CategoryLimit category={category} limit={limit} spent={spent} />}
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
// of the cards and of the expense manager fill each one. It keeps its own document
// (budget.json); the rest is only read, the income too (it comes from the manager).
export default function BudgetApp({ initial }) {
  const [budget, setBudget] = useState(initial.budget)
  const { cards, expenses, recurring, accounts, transfers, assets = NONE, transactions = NONE } = initial
  const repeating = useMemo(() => withoutReserved(initial.repeating, accounts), [initial.repeating, accounts])
  const categories = useMemo(() => categoriesOfKind(initial.categories, 'expense'), [initial.categories])
  const today = localDay()
  // The month on screen, as 'YYYY-MM', and the parts it has.
  const [month, showMonth] = useState(() => monthOf(today))
  const groups = useMemo(() => groupsOf(budget, month), [budget, month])
  // Whether what is changed counts only in the month on screen, or from it on.
  const [only, setOnly] = useState(false)
  const setMonth = (next) => {
    showMonth(next)
    setOnly(false)
  }
  // null when closed; `group` is the part being edited, and `categoryIds` the ones a new one starts with.
  const [modal, setModal] = useState(null)
  const [incomeText, setIncomeText] = useState(() => incomeField(initial.budget.income))
  const [error, setError] = useState('')
  const menu = useAppMenu()
  const closeModal = useCallback(() => setModal(null), [])
  const [backupOpen, setBackupOpen] = useState(false)
  const closeBackup = useCallback(() => setBackupOpen(false), [])

  const { movements, cardDollars, movesOf, incomeOf, monthData } = useBudgetMonths({
    budget,
    cards,
    expenses,
    movements: initial.movements,
    accounts,
    transfers,
    assets,
    transactions,
    today,
    // The form of a part can set a goal in any account in dollars.
    anyGoal: modal !== null,
  })
  const { withDollars, dollarKinds, dollars } = cardDollars
  const connections = cardDollarConnections(cardDollars)
  const source = useMemo(() => incomeOf(month), [incomeOf, month])
  // Typed by hand only while the manager has no income at all.
  const typed = source.month === null
  // Of the last whole month: the one on screen is not all in yet.
  const borrowed = !typed && source.month !== month
  // The budget as it counts on the month on screen: what is saved is `budget`.
  const counted = useMemo(() => ({ income: source.income, groups }), [groups, source.income])
  // What the form of a part splits: the income of the month going on, whatever month is on
  // screen, unless the change is only for that one.
  const splitting = useMemo(() => ({ groups, income: incomeOf(only ? month : monthOf(today)).income }), [groups, incomeOf, only, month, today])
  const { spending, saved } = useMemo(() => monthData(month), [monthData, month])
  const summary = useMemo(() => budgetSummary(counted, categories, spending, saved), [counted, categories, spending, saved])
  // What there is to spend: the income without what was already saved.
  const toSpend = source.income - summary.saved
  const setAside = source.reserved > 0 || summary.saved > 0
  // How the month going on will end: the same summary, with what is still to be spent.
  const projection = useMemo(() => {
    if (month !== monthOf(today)) return null
    const charges = monthSpending(upcomingCharges(recurring, cards, today), cards, month, today, dollars)
    const projected = monthProjection(spending, { movements, rules: repeating, charges, today, dollars })
    return projected && { ...projected, ...budgetSummary(counted, categories, projected.spending, saved) }
  }, [month, today, recurring, repeating, cards, movements, dollars, spending, saved, counted, categories])

  // What a part will have taken, with what that adds to what it took so far.
  const projectedOf = (id) => {
    if (!projection) return null
    const { spent, items } = projection.groups.find((group) => group.id === id)
    const byId = new Map(items.map(({ category }) => [category.id, category]))
    const added = projection.added
      .filter(({ categoryId }) => byId.has(categoryId))
      .map((each) => ({ ...each, category: byId.get(each.categoryId) }))
      .sort((a, b) => b.amount - a.amount)
    return { spent, added }
  }
  const usualText =
    projection &&
    `Lo que solés gastar es el promedio por mes de ${
      projection.from ? `lo que gastaste después del día ${Number(projection.from.slice(8))}` : 'lo que gastaste'
    } en ${projection.months === 1 ? 'el último mes' : `los últimos ${projection.months} meses`}, sin pasar lo de un mes entero. Un día con muchos gastos juntos lo agranda.`

  // How each part went in the last months, up to the one on screen (never one to come).
  const history = useMemo(() => {
    const last = month < monthOf(today) ? month : monthOf(today)
    const months = Array.from({ length: HISTORY_MONTHS }, (_, index) => addMonths(last, index - HISTORY_MONTHS + 1)).map(monthData)
    return budgetHistory(categories, months, monthOf(today))
  }, [month, today, monthData, categories])

  // What there is today of a `saving` (see savingProgress), with its currency: what its account
  // has, or what was left of the months that are over. null for an account that is gone, and
  // for the ones tied to the portfolio: their goal is in the accounts screen.
  const fundOf = (saving) => {
    const current = monthOf(today)
    if (saving.since) {
      const total = monthsBetween(saving.since, addMonths(current, -1))
        .map(monthData)
        .reduce((sum, each) => {
          const taken = [...each.spending.values(), ...each.saved.values()].reduce((all, amount) => all + amount, 0)
          return sum + each.income - taken
        }, 0)
      return { currency: 'ARS', saved: Math.max(0, Math.round(total * 100) / 100), filled: 0, rate: 1 }
    }
    const account = accounts.find(({ id }) => id === saving.accountId)
    if (!account || account.portfolio) return null
    const entries = accountEntries(accountPayments(cards, expenses, today, dollars), initial.movements).filter((entry) => entry.currency === account.currency)
    return {
      currency: account.currency,
      saved: currentBalance(account, transfers, entries),
      filled: savedIn(account.id, movesOf(new Set([...savingAccounts(groups), account.id])).saved, current, dollars),
      rate: account.currency === 'USD' ? (dollars.official ?? null) : 1,
    }
  }

  // The whole document is saved at once.
  const save = async (next) => {
    await saveBudget(next)
    setBudget(next)
    setAssigned(null)
  }

  // Changes the parts of the month on screen, and of the next ones unless it is only for it.
  const saveChange = (change) => save(changeMonth(budget, month, change, { only }))

  // The last category sent to a part from its row (`{ category, group, before }`), to undo it.
  const [assigned, setAssigned] = useState(null)
  const [assigning, setAssigning] = useState(false)
  // Saves `next` with every row locked: each save sends the whole budget, so two at once
  // would lose the first.
  const saveAssignment = async (next, done) => {
    setError('')
    setAssigning(true)
    try {
      await save(next)
      setAssigned(done)
    } catch (assignError) {
      setError(assignError.message)
    } finally {
      setAssigning(false)
    }
  }
  const assign = (category, groupId) => {
    if (groupId === NEW_GROUP) return setModal({ group: null, categoryIds: [category.id] })
    const group = groups.find((other) => other.id === groupId)
    return saveAssignment(changeMonth(budget, month, assignCategory(category.id, groupId), { only }), { category, group, before: budget })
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
    await saveChange(putGroup(group, { isNew: modal.group === null }))
    setModal(null)
  }

  // For what is changed without a form: the reason it can't be saved goes on the screen.
  const changeHere = async (change) => {
    setError('')
    try {
      await saveChange(change)
    } catch (changeError) {
      setError(changeError.message)
    }
  }

  // Replaces the income and the parts with the ones in a backup.
  const restore = async (backup) => {
    await restoreBackup(backup)
    const restored = backupToBudget(backup)
    setBudget(restored)
    setAssigned(null)
    setIncomeText(incomeField(restored.income))
    setError('')
  }

  // The category open in the side panel: what its row adds up, one by one. Each subcategory
  // has its own row, so the panel gets the category alone; and all in pesos, like the row.
  const [detailId, setDetailId] = useState(null)
  const closeDetail = useCallback(() => setDetailId(null), [])
  const detail = useMemo(() => {
    const category = categories.find((candidate) => candidate.id === detailId)
    if (!category) return null
    const alone = [category]
    const inPesos = movementsInPesos(movements, dollars)
    const months = Array.from({ length: TREND_MONTHS }, (_, index) => addMonths(month, index - TREND_MONTHS + 1)).map((each) => ({
      month: each,
      byCategory: monthByCategory(monthSpending(expenses, cards, each, today, dollars), inPesos, each),
    }))
    return {
      category: { ...category, name: categoryLabel(category, categories) },
      categories: alone,
      items: categoryItems(category, alone, monthInstallments(expenses, cards, month, today, dollars), inPesos, month),
      spent: categoryMonth(category, alone, months.at(-1).byCategory, months.at(-2).byCategory),
      series: categorySeries(category, alone, months),
    }
  }, [detailId, categories, movements, expenses, cards, month, today, dollars])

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
            {source.income > 0
              ? `de ${formatARS(source.income)} ${source.reserved ? 'disponibles' : 'de ingreso'}${borrowed ? ` (el de ${monthLabel(source.month)})` : ''}`
              : typed
                ? 'Cargá un ingreso en el gestor de gastos para empezar'
                : source.reserved
                  ? 'Apartaste todo lo que entró'
                  : `Sin ingresos en ${monthLabel(month)}`}
          </span>
          {projection && (
            <span
              className="label budget-projection"
              title={`Lo que ya gastaste, las cuotas y lo que se repite, más lo que solés gastar ${
                projection.from ? `después del día ${Number(projection.from.slice(8))}` : 'en el mes'
              }, según ${projection.months === 1 ? 'el último mes' : `los últimos ${projection.months} meses`}.`}
            >
              A fin de mes, unos <strong>{formatAbout(projection.spent)}</strong>
              {source.income > 0 && (
                <span className={projection.spent > toSpend ? 'down' : 'up'}>
                  {projection.spent > toSpend
                    ? `: ${formatAbout(projection.spent - toSpend)} más que ${setAside ? 'lo disponible' : 'el ingreso'}`
                    : `: te quedarían ${formatAbout(toSpend - projection.spent)}`}
                </span>
              )}
            </span>
          )}
          {projection && projection.from !== today && (
            <span className="label">
              {projection.from
                ? `Contando desde el ${formatIsoDate(projection.from)}, tu último movimiento cargado`
                : 'Todavía no cargaste movimientos este mes'}
            </span>
          )}
          {missingRate && <span className="label down">Sin cotización del dólar: los montos en US$ no cuentan</span>}
        </div>

        <div className="gain-card gain-card--neutral">
          {typed ? (
            <div className="budget-income">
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
              <span className="modal__hint">Con ingresos en el gestor de gastos, sale solo de ahí.</span>
            </div>
          ) : (
            <div className="budget-income">
              <span className="label">
                {source.reserved ? 'Disponible' : 'Ingreso'} de {monthLabel(source.month)}
              </span>
              <strong>{formatARS(source.income)}</strong>
              <span className="modal__hint">
                {borrowed
                  ? `En ${monthLabel(month)} entraron ${formatARS(source.received)}: hasta que lo pase, cuenta el de ${monthLabel(source.month)}.`
                  : source.reserved
                    ? 'Lo que entró, sin lo que pasaste a cuentas reservadas.'
                    : 'Lo que entró en el gestor de gastos.'}
              </span>
            </div>
          )}
          <dl className="gain-card__breakdown">
            {source.reserved > 0 && (
              <>
                <div>
                  <dt>Entró en {monthLabel(source.month)}</dt>
                  <dd>{formatARS(source.entered)}</dd>
                </div>
                <div title="Lo que pasaste a tus cuentas reservadas, menos lo que volvió de ellas">
                  <dt>Apartado en {monthLabel(source.reservedMonth)}</dt>
                  <dd>-{formatARS(source.reserved)}</dd>
                </div>
              </>
            )}
            {summary.saved > 0 && (
              <div title="Lo que pasaste a las cuentas de tus partes de ahorro. No cuenta como gastado.">
                <dt>Ahorrado en {monthLabel(month)}</dt>
                <dd>{formatARS(summary.saved)}</dd>
              </div>
            )}
            <div>
              <dt>Repartido en partes</dt>
              <dd>{formatARS(summary.budgeted)}</dd>
            </div>
            <div>
              <dt>{summary.free < 0 ? 'Repartiste de más' : 'Sin repartir'}</dt>
              <dd className={summary.free < 0 ? 'down' : undefined}>
                {formatARS(Math.abs(summary.free))}
                {source.income > 0 && ` (${Math.round((Math.abs(summary.free) / source.income) * 100)}%)`}
              </dd>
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

        {groups.length > 0 && (
          <div className="budget__scope">
            <span className="label">Lo que cambies vale</span>
            <div className="segmented" role="group" aria-label="Para qué meses valen los cambios">
              <button type="button" aria-pressed={!only} onClick={() => setOnly(false)}>
                Desde {monthLabel(month)}
              </button>
              <button type="button" aria-pressed={only} onClick={() => setOnly(true)}>
                Solo {monthLabel(month)}
              </button>
            </div>
            {changedIn(budget, month) && (
              <span className="muted">
                El reparto es distinto al de {monthLabel(addMonths(month, -1))}.{' '}
                <button type="button" className="link-button" onClick={() => changeHere(() => groupsOf(budget, addMonths(month, -1)))}>
                  Volver a ese
                </button>
              </span>
            )}
          </div>
        )}

        {groups.length === 0 && (
          <p className="categories__empty">
            Partí tu ingreso en partes (gastos fijos, ocio, ahorro…) y elegí qué categorías entran en cada una. Se van
            llenando con las cuotas de las tarjetas que vencen en el mes y los gastos del gestor.
          </p>
        )}

        {assigned && (
          <p className="budget__assigned" role="status">
            {categoryLabel(assigned.category, categories)} quedó en {assigned.group.name}
            {categories.some((category) => category.parentId === assigned.category.id) &&
              ', con sus subcategorías que no están en otra parte'}
            .
            <button
              type="button"
              className="link-button"
              disabled={assigning}
              onClick={() => saveAssignment(assigned.before, null)}
            >
              Deshacer
            </button>
          </p>
        )}

        <div className="budget__groups">
          {summary.groups.map((group) => {
            const onEdit = () => setModal({ group: groups.find((other) => other.id === group.id) })
            const onDelete = () => changeHere(dropGroup(group.id))
            if (group.saving) {
              const now = month === monthOf(today)
              const fund = now && group.saving.goal ? fundOf(group.saving) : null
              return (
                <SavingGroup
                  key={group.id}
                  group={group}
                  account={accounts.find(({ id }) => id === group.saving.accountId)}
                  progress={fund && savingProgress(group.saving, { ...fund, budgeted: group.budgeted, month })}
                  currency={fund?.currency}
                  when={now ? 'now' : month < monthOf(today) ? 'past' : 'next'}
                  estimate={projection ? projection.groups.find(({ id }) => id === group.id).spent : null}
                  onEdit={onEdit}
                  onDelete={onDelete}
                />
              )
            }
            return (
              <BudgetGroup
                key={group.id}
                group={group}
                projected={projectedOf(group.id)}
                usualText={usualText}
                categories={categories}
                onEdit={onEdit}
                onDelete={onDelete}
                onOpen={setDetailId}
              />
            )
          })}
          {summary.unassigned.spent > 0 && (
            <BudgetGroup
              group={{ name: 'Sin asignar', color: 'var(--muted)', ...summary.unassigned }}
              categories={categories}
              onOpen={setDetailId}
              assign={(category) => (
                <AssignPicker
                  label={categoryLabel(category, categories)}
                  groups={groups.filter((group) => !group.saving)}
                  disabled={assigning}
                  onPick={(groupId) => assign(category, groupId)}
                />
              )}
            />
          )}
        </div>
        {summary.unassigned.spent > 0 && (
          <p className="modal__hint">
            "Sin asignar" son gastos de categorías que no están en ninguna parte: mandalas a una con el botón de cada
            fila.
          </p>
        )}
      </section>

      {history && <BudgetHistory history={history} month={month} onPick={setMonth} />}

      {detail && (
        <CategoryDetail
          {...detail}
          month={month}
          monthLabel={monthLabel(month)}
          previousLabel={`En ${monthLabel(addMonths(month, -1))}`}
          onPickMonth={setMonth}
          onClose={closeDetail}
        />
      )}

      {backupOpen && <BackupModal {...budgetToBackup(budget)} onRestore={restore} onClose={closeBackup} />}

      {modal && (
        <BudgetGroupModal
          editing={modal.group}
          initialCategoryIds={modal.categoryIds}
          // Without a rate the income in dollars is missing: no limit in pesos to go by.
          budget={missingRate ? { ...splitting, income: 0 } : splitting}
          categories={categories}
          accounts={accounts}
          scope={only ? `Vale solo para ${monthLabel(month)}.` : `Vale desde ${monthLabel(month)} en adelante.`}
          month={monthOf(today)}
          since={month}
          fundOf={fundOf}
          onSubmit={saveGroup}
          onClose={closeModal}
        />
      )}
    </div>
  )
}
