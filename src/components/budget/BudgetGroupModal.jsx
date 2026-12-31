import { useRef, useState } from 'react'
import { X } from 'lucide-react'
import ColorPicker from '../ColorPicker.jsx'
import CategoryIcon from '../categories/CategoryIcon.jsx'
import { useCloseOnEscape } from '../../hooks/useCloseOnEscape.js'
import { groupAmount, groupsByCategory, leftFor, takesTooMuch, withLimits } from '../../utils/budget.js'
import { categoryLabel, categoryTree, isArchived } from '../../utils/categories.js'
import { pickColor } from '../../utils/colors.js'
import { formatARS, formatIn, formatMonth } from '../../utils/format.js'
import { addMonths } from '../../utils/cards.js'
import { savingProgress } from '../../utils/savings.js'
import { GoalPace } from './SavingGroup.jsx'

// What fills a part for saving when it is not an account: what is left of the month.
const REST = 'rest'
// How far the month of a goal can be.
const GOAL_MONTHS = 60
const monthLabel = (month) => formatMonth(new Date(`${month}-15T12:00`))

// What is worth knowing of what fills a part for saving.
function SourceHint({ account, rest }) {
  if (rest) {
    return <p className="modal__hint">Lo que entra menos lo que gastás y lo que ya ahorrás en una cuenta. Un mes que te pasás, resta.</p>
  }
  if (!account) return null
  if (account.portfolio) {
    return <p className="modal__hint">Cuentan tus transferencias a la cuenta y lo que ponés directo en el portfolio. Su objetivo se carga en Cuentas.</p>
  }
  if (account.reserved) {
    return <p className="modal__hint">Cuentan tus transferencias a la cuenta. Como es reservada, lo que pagues desde ahí no cuenta como gasto del mes.</p>
  }
  return (
    <p className="modal__hint">
      Cuentan tus transferencias a la cuenta. Marcala como reservada en Cuentas para que lo que pagues desde ahí (el viaje) no
      cuente como gasto del mes.
    </p>
  )
}

// Adds a part of the budget, or edits `editing`: its name, what it is worth (a fixed amount
// or a share of the income) and the categories that count against it, each with an optional
// limit of its own. Or it is for saving (utils/savings.js): what fills it and, if it has one,
// its goal. `budget` is the one of
// the month with the income to split (a part can't take more than what the others leave, and a
// category already in another one can't be picked) and `categories` the ones for
// expenses. A new part starts with `initialCategoryIds` picked. `scope` says which months it
// counts in, `month` is the one going on and `since` the one a new part starts in. `fundOf` gives what there is of a
// saving (`{ currency, saved, filled, rate }`, null when it can't have a goal).
// `onSubmit` gets the whole part and throws with the reason when it can't be saved.
export default function BudgetGroupModal({ editing = null, initialCategoryIds = [], budget, categories, accounts = [], scope, month, since, fundOf, onSubmit, onClose }) {
  const otherRest = budget.groups.some((group) => group.id !== editing?.id && group.saving?.since)
  const firstSource = accounts.find((account) => account.reserved && !account.portfolio)?.id ?? (otherRest ? accounts[0]?.id : REST) ?? ''
  const [form, setForm] = useState(() => ({
    name: editing?.name ?? '',
    color: editing?.color ?? pickColor(`budget-${budget.groups.length}`, budget.groups.map((group) => group.color)),
    // 'percent' of the income, or a fixed 'amount'.
    mode: editing?.amount !== undefined ? 'amount' : 'percent',
    value: editing ? String(editing.amount ?? editing.percent) : '',
    // The ones that no longer exist are dropped on saving.
    categoryIds: (editing?.categoryIds ?? initialCategoryIds).filter((id) => categories.some((category) => category.id === id)),
    // What each category can take, as typed; the ones of the categories not picked are not saved.
    saves: Boolean(editing?.saving),
    source: editing?.saving ? (editing.saving.accountId ?? REST) : firstSource,
    goal: editing?.saving?.goal ? String(editing.saving.goal) : '',
    by: editing?.saving?.by ?? '',
    limits: Object.fromEntries((editing?.limits ?? []).map(({ categoryId, amount }) => [categoryId, String(amount)])),
  }))
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const pressedBackdrop = useRef(false)
  useCloseOnEscape(onClose)

  const update = (field) => (event) => setForm((prev) => ({ ...prev, [field]: event.target.value }))
  const toggle = (id) =>
    setForm((prev) => ({
      ...prev,
      categoryIds: prev.categoryIds.includes(id) ? prev.categoryIds.filter((other) => other !== id) : [...prev.categoryIds, id],
    }))

  const value = Number(form.value)
  const taken = groupsByCategory({ groups: budget.groups.filter((group) => group.id !== editing?.id) })
  const worth = form.mode === 'percent' && value > 0 ? groupAmount({ percent: value }, budget.income) : null

  // The saving as it would be saved, and how it would go.
  const goal = Number(form.goal)
  const source = form.source === REST ? { since: editing?.saving?.since ?? since } : { accountId: form.source }
  const fund = form.saves && form.source ? fundOf(source) : null
  const plan = { ...source, ...(fund && goal > 0 && { goal, ...(form.by && { by: form.by }) }) }
  const monthly = value > 0 ? groupAmount({ [form.mode]: value }, budget.income) : 0
  const progress = fund && savingProgress(plan, { ...fund, budgeted: monthly, month })
  const byMonths = Array.from({ length: GOAL_MONTHS }, (_, index) => addMonths(month, index + 1))
  if (form.by && !byMonths.includes(form.by)) byMonths.unshift(form.by)

  const left = leftFor(budget, editing?.id)
  const leftText =
    form.mode === 'percent'
      ? `${left.percent.toLocaleString('es-AR')}%${left.amount === null ? '' : ` (${formatARS(left.amount)})`}`
      : left.amount !== null && formatARS(left.amount)
  // Over what is left: always said, though one that already was over can be saved while it doesn't grow.
  const over = form.mode === 'percent' ? value > left.percent : left.amount !== null && value > left.amount
  const tooMuch = value > 0 && takesTooMuch(budget, { id: editing?.id, [form.mode]: value })

  const submit = async (event) => {
    event.preventDefault()
    const name = form.name.trim()
    if (!name) return setError('Ponele un nombre a la parte.')
    if (budget.groups.some((group) => group.id !== editing?.id && group.name.trim().toLowerCase() === name.toLowerCase())) {
      return setError('Ya hay una parte con ese nombre.')
    }
    if (!(value > 0)) return setError('Decí cuánto vale: tiene que ser más que 0.')
    if (form.mode === 'percent' && value > 100) return setError('No puede ser más del 100% del ingreso.')

    if (tooMuch) {
      return setError(
        left.percent > 0
          ? `Es más de lo que te queda del ingreso: como mucho, ${leftText}.`
          : 'Ya repartiste todo el ingreso: bajá otra parte para hacerle lugar.',
      )
    }

    if (form.saves && !accounts.some(({ id }) => id === form.source) && form.source !== REST) {
      return setError('Elegí con qué se llena.')
    }
    if (form.saves && fund && form.goal !== '' && !(goal > 0)) return setError('El objetivo tiene que ser más que 0, o quedar vacío.')

    const limits = (form.saves ? [] : form.categoryIds)
      .filter((id) => (form.limits[id] ?? '') !== '')
      .map((id) => ({ categoryId: id, amount: Number(form.limits[id]) }))
    const wrong = limits.find(({ amount }) => !(amount > 0))
    if (wrong) {
      const category = categories.find(({ id }) => id === wrong.categoryId)
      return setError(`El tope de ${categoryLabel(category, categories)} tiene que ser más que 0, o quedar vacío.`)
    }

    setError('')
    setSaving(true)
    try {
      const group = {
        id: editing?.id ?? crypto.randomUUID(),
        name,
        color: form.color,
        [form.mode]: value,
        categoryIds: form.saves ? [] : form.categoryIds,
        ...(form.saves && { saving: plan }),
      }
      await onSubmit(withLimits(group, limits))
    } catch (saveError) {
      setError(saveError.message)
      setSaving(false)
    }
  }

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        pressedBackdrop.current = event.target === event.currentTarget
      }}
      onClick={(event) => pressedBackdrop.current && event.target === event.currentTarget && onClose()}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="budget-group-title">
        <div className="modal__header">
          <h3 id="budget-group-title">{editing ? 'Editar parte' : 'Agregar parte'}</h3>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        <form className="modal__form" onSubmit={submit}>
          <label>
            Nombre
            <input type="text" value={form.name} onChange={update('name')} placeholder="Gastos fijos, ocio, ahorro…" autoFocus />
          </label>

          <div className="field">
            Es para
            <div className="segmented" role="group" aria-label="Para qué es">
              {[false, true].map((saves) => (
                <button key={String(saves)} type="button" aria-pressed={form.saves === saves} onClick={() => setForm((prev) => ({ ...prev, saves }))}>
                  {saves ? 'Ahorrar' : 'Gastar'}
                </button>
              ))}
            </div>
          </div>

          {form.saves && (
            <>
              <label>
                Se llena con
                <select value={form.source} onChange={update('source')}>
                  {!form.source && <option value="">Elegí…</option>}
                  {accounts.map((account) => (
                    <option key={account.id} value={account.id}>
                      Lo que paso a {account.name} ({account.currency})
                    </option>
                  ))}
                  <option value={REST} disabled={otherRest}>
                    Lo que no gasto en el mes
                  </option>
                </select>
              </label>
              <SourceHint account={accounts.find(({ id }) => id === form.source)} rest={form.source === REST} />
              {fund && (
                <div className="modal__row">
                  <label>
                    Objetivo ({fund.currency}), opcional
                    <input type="number" step="any" min="0" value={form.goal} onChange={update('goal')} />
                  </label>
                  <label>
                    Para cuándo
                    <select value={form.by} onChange={update('by')} disabled={!(goal > 0)}>
                      <option value="">Sin fecha</option>
                      {byMonths.map((each) => (
                        <option key={each} value={each}>
                          {monthLabel(each)}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              )}
              {progress && (
                <div className="budget-goal-hint" role="status">
                  <p className="modal__hint">Ya tenés {formatIn(progress.saved, fund.currency)}.</p>
                  {monthly > 0 || progress.reached || progress.late ? (
                    <GoalPace progress={progress} budgeted={monthly} currency={fund.currency} />
                  ) : (
                    <p className="modal__hint">
                      Faltan {formatIn(progress.left, fund.currency)}
                      {progress.needed !== null && `: ${formatARS(progress.needed)} por mes para llegar a ${monthLabel(progress.by)}`}.
                    </p>
                  )}
                  {progress.needed !== null && progress.needed !== monthly && (
                    <button
                      type="button"
                      className="link-button"
                      onClick={() => setForm((prev) => ({ ...prev, mode: 'amount', value: String(progress.needed) }))}
                    >
                      Usar {formatARS(progress.needed)} por mes
                    </button>
                  )}
                  {!fund.rate && <p className="modal__hint">Sin la cotización del dólar no se puede decir cuánto es por mes.</p>}
                </div>
              )}
            </>
          )}

          <div className="modal__row">
            <label>
              Cuánto vale
              <select value={form.mode} onChange={update('mode')}>
                <option value="percent">Un % del ingreso</option>
                <option value="amount">Un monto fijo</option>
              </select>
            </label>
            <label>
              {form.mode === 'percent' ? 'Porcentaje' : 'Monto por mes (ARS)'}
              <input
                type="number"
                step="any"
                min="0"
                max={form.mode === 'percent' ? 100 : undefined}
                value={form.value}
                onChange={update('value')}
              />
            </label>
          </div>
          {leftText && (
            <p className={`modal__hint${over ? ' down' : ''}`}>
              {left.percent > 0 ? (
                <>
                  {over ? 'Te pasás: te queda ' : 'Te queda '}
                  {leftText} sin repartir.{' '}
                  <button
                    type="button"
                    className="link-button"
                    onClick={() => setForm((prev) => ({ ...prev, value: String(prev.mode === 'percent' ? left.percent : left.amount) }))}
                  >
                    Usar todo
                  </button>
                </>
              ) : (
                'Ya repartiste todo el ingreso en las otras partes.'
              )}
            </p>
          )}
          {worth !== null && (
            <p className="modal__hint">
              {budget.income > 0
                ? `Son ${formatARS(worth)} por mes, con el ingreso de ${formatARS(budget.income)}.`
                : 'Cuando haya un ingreso vas a ver cuánto es en pesos.'}
            </p>
          )}

          <div className="field">
            Color
            <ColorPicker inline value={form.color} onChange={(color) => setForm((prev) => ({ ...prev, color }))} />
          </div>

          {!form.saves && <div className="field">
            Categorías que entran
            {categories.length === 0 ? (
              <p className="modal__hint">Todavía no hay categorías de gastos.</p>
            ) : (
              <ul className="budget-categories">
                {categoryTree(categories).map((category) => {
                  const other = taken.get(category.id)
                  const picked = form.categoryIds.includes(category.id)
                  return (
                    <li key={category.id} className={category.parentId ? 'budget-categories__sub' : undefined}>
                      <label className={other ? 'is-taken' : undefined}>
                        <input
                          type="checkbox"
                          checked={picked}
                          disabled={Boolean(other)}
                          onChange={() => toggle(category.id)}
                        />
                        <CategoryIcon icon={category.icon} color={category.color} small />
                        <span>{category.name}</span>
                        {isArchived(category, categories) && <span className="muted">archivada</span>}
                        {other && <span className="muted">en {other.name}</span>}
                      </label>
                      {picked && (
                        <input
                          type="number"
                          step="any"
                          min="0"
                          className="budget-categories__limit"
                          aria-label={`Tope de ${categoryLabel(category, categories)} por mes (ARS)`}
                          placeholder="Sin tope"
                          value={form.limits[category.id] ?? ''}
                          onChange={(event) => {
                            const limit = event.target.value
                            setForm((prev) => ({ ...prev, limits: { ...prev.limits, [category.id]: limit } }))
                          }}
                        />
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
            <p className="modal__hint">Una subcategoría sin marcar va con su categoría. Marcala para ponerla en otra parte.</p>
            <p className="modal__hint">El tope es opcional: lo máximo por mes, en pesos, para esa categoría y las subcategorías que van con ella.</p>
          </div>}

          {scope && <p className="modal__hint">{scope}</p>}

          {error && <p className="modal__error">{error}</p>}

          <div className="modal__actions">
            <button type="button" className="ghost-button" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="add-button" disabled={saving}>
              {saving ? 'Guardando…' : 'Guardar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
