import { useRef, useState } from 'react'
import { AlertTriangle, X } from 'lucide-react'
import { useCloseOnEscape } from '../../hooks/useCloseOnEscape.js'
import { findDuplicate, installmentPlan } from '../../utils/cards.js'
import CategoryIcon from '../categories/CategoryIcon.jsx'
import LearnKeyword from '../categories/LearnKeyword.jsx'
import {
  activeCategories,
  canLearnKeyword,
  categoryLabel,
  categoryTree,
  findLearnError,
  suggestCategory,
  toKeyword,
} from '../../utils/categories.js'
import { formatARS, formatIsoDate, formatMonth, formatUSD } from '../../utils/format.js'

const MAX_INSTALLMENTS = 120

// Adds an expense, or edits `editing`. `onSubmit` gets the whole expense and throws with
// the reason when it can't be saved. A new one starts on `initialCardId`, dated `today`.
// `categories` are the ones for expenses it can be filed under (optional). `repeating` says
// that `editing` is a charge of an expense that still repeats; `onSubmit` also gets
// `{ repeats }`, whether it is to repeat every month from now on.
// "Devolución" loads a refund: the same expense with its amount in negative, in one
// payment and never repeating. The form always asks for the amount in positive.
// Before saving, it looks among `expenses` (all of them) for one just like it (findDuplicate:
// the same card, month, amount and currency) and, if there is one, asks first: "Cancelar" goes
// back to the form and "Guardar" saves it anyway. Editing asks only when one of those changed.
export default function ExpenseModal({
  cards,
  categories,
  initialCardId,
  editing = null,
  repeating = false,
  expenses = [],
  today,
  onSubmit,
  onClose,
}) {
  const [form, setForm] = useState(() => ({
    cardId: editing?.cardId ?? initialCardId,
    date: editing?.date ?? today,
    description: editing?.description ?? '',
    amount: editing ? String(Math.abs(editing.amount)) : '',
    refund: editing ? editing.amount < 0 : false,
    currency: editing?.currency ?? 'ARS',
    // A category that no longer exists counts as none: another has to be chosen to save.
    categoryId: categories.some((category) => category.id === editing?.categoryId) ? editing.categoryId : '',
    installments: String(editing?.installments ?? 1),
    repeats: repeating,
  }))
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  // While it asks about a possible duplicate: the expense to save, what goes with it and the
  // one it looks like.
  const [duplicate, setDuplicate] = useState(null)
  const similarCategory = duplicate && categories.find((item) => item.id === duplicate.similar.categoryId)
  const pressedBackdrop = useRef(false)
  // Escape on the warning of a duplicate goes back to the form, as "Cancelar" does.
  useCloseOnEscape(duplicate ? () => setDuplicate(null) : onClose)

  const update = (field) => (event) => setForm((prev) => ({ ...prev, [field]: event.target.value }))
  // The category follows the description (the keywords of the categories) until one is
  // chosen by hand; an expense being edited keeps the one it has.
  const [picked, setPicked] = useState(editing !== null)
  // An archived category is not offered, unless the expense being edited is already in it.
  const offered = activeCategories(categories, editing?.categoryId)
  const suggested = picked ? null : suggestCategory(form.description, offered)
  const changeDescription = (event) => {
    const description = event.target.value
    setForm((prev) => ({
      ...prev,
      description,
      ...(!picked && { categoryId: suggestCategory(description, offered)?.category.id ?? '' }),
    }))
  }
  const changeCategory = (event) => {
    setPicked(true)
    setByHand(true)
    setForm((prev) => ({ ...prev, categoryId: event.target.value }))
  }
  // Once the category is chosen by hand, the form offers to keep a word of the description
  // as a keyword of it: null until that box is checked, then the text to keep.
  const [byHand, setByHand] = useState(false)
  const [keyword, setKeyword] = useState(null)
  const category = offered.find((candidate) => candidate.id === form.categoryId)
  const learns = byHand && canLearnKeyword(form.description, category, offered)

  const amount = Number(form.amount)
  // One that repeats is charged whole every month, and a refund comes back whole.
  const repeats = form.repeats && !form.refund
  const installments = repeats || form.refund ? 1 : Number(form.installments)
  const validPlan =
    amount > 0 && Number.isInteger(installments) && installments >= 1 && installments <= MAX_INSTALLMENTS && form.date
  const card = cards.find((item) => item.id === form.cardId)
  const plan = validPlan ? installmentPlan({ date: form.date, amount, installments }, card) : null
  // With a closing day the exact day is known; without one, only the month.
  const dueLabel = ({ due }) =>
    card?.closingDay || card?.statements?.length
      ? `el ${formatIsoDate(due)}`
      : `en ${formatMonth(new Date(`${due.slice(0, 7)}-15T12:00`))}`

  const submit = async (event) => {
    event.preventDefault()
    const description = form.description.trim()
    if (!form.cardId) return setError('Elegí una tarjeta.')
    if (!form.date || form.date > today) return setError('La fecha no puede ser futura.')
    if (!description) return setError('Contá en qué fue el gasto.')
    if (!(amount > 0)) return setError('El monto debe ser mayor a 0.')
    if (!plan) return setError(`Las cuotas van de 1 a ${MAX_INSTALLMENTS}.`)
    if (!form.categoryId) return setError('Elegí una categoría.')
    const learn = learns && keyword !== null ? { categoryId: category.id, keyword: toKeyword(keyword) } : null
    const learnError = learn && findLearnError(learn.keyword, category, categories)
    if (learnError) return setError(learnError)

    setError('')
    const expense = {
      id: editing?.id ?? crypto.randomUUID(),
      cardId: form.cardId,
      date: form.date,
      description,
      // Cents at most.
      amount: (form.refund ? -1 : 1) * (Math.round(amount * 100) / 100),
      installments,
      ...(form.currency === 'USD' && { currency: 'USD' }),
      categoryId: form.categoryId,
    }
    const extra = { repeats, ...(learn && { learn }) }
    const changed =
      !editing ||
      ['cardId', 'amount'].some((field) => editing[field] !== expense[field]) ||
      (editing.currency ?? 'ARS') !== (expense.currency ?? 'ARS') ||
      editing.date.slice(0, 7) !== expense.date.slice(0, 7)
    const similar = changed && findDuplicate(expense, expenses)
    if (similar) return setDuplicate({ expense, extra, similar })
    await save(expense, extra)
  }

  const save = async (expense, extra) => {
    setSaving(true)
    try {
      await onSubmit(expense, extra)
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
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="expense-modal-title">
        <div className="modal__header">
          <h3 id="expense-modal-title">
            {editing ? 'Editar' : 'Agregar'} {form.refund ? 'devolución' : 'gasto'}
          </h3>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        {duplicate && (
          <div
            className="modal__form"
            role="alertdialog"
            aria-labelledby="duplicate-title"
            aria-describedby="duplicate-text"
          >
            <h4 id="duplicate-title" className="duplicate__title">
              <AlertTriangle size={18} /> Posible gasto duplicado
            </h4>
            <p id="duplicate-text">
              Ya registraste un consumo similar este mes en esta tarjeta. ¿Estás seguro de que querés guardarlo?
            </p>
            {/* The one already loaded, with the icon of its category, as in the table. */}
            <div className="duplicate__match">
              {similarCategory ? (
                <CategoryIcon icon={similarCategory.icon} color={similarCategory.color} />
              ) : (
                <span className="movements__none" />
              )}
              <div className="duplicate__text">
                <strong>{duplicate.similar.description}</strong>
                <span className="muted">
                  {similarCategory ? categoryLabel(similarCategory, categories) : 'Sin categoría'} ·{' '}
                  {formatIsoDate(duplicate.similar.date)}
                </span>
              </div>
              <strong>
                {duplicate.similar.currency === 'USD'
                  ? `US${formatUSD(Math.abs(duplicate.similar.amount))}`
                  : formatARS(Math.abs(duplicate.similar.amount))}
              </strong>
            </div>
            {error && <p className="modal__error">{error}</p>}
            <div className="modal__actions">
              <button type="button" className="ghost-button" onClick={() => setDuplicate(null)}>
                Cancelar
              </button>
              <button
                type="button"
                className="add-button"
                disabled={saving}
                autoFocus
                onClick={() => save(duplicate.expense, duplicate.extra)}
              >
                {saving ? 'Guardando…' : 'Guardar'}
              </button>
            </div>
          </div>
        )}

        <form className="modal__form" onSubmit={submit} style={duplicate ? { display: 'none' } : undefined}>
          <div className="segmented segmented--full" role="group" aria-label="Tipo de gasto">
            {[
              { refund: false, label: 'Compra' },
              { refund: true, label: 'Devolución' },
            ].map((type) => (
              <button
                key={type.label}
                type="button"
                aria-pressed={form.refund === type.refund}
                onClick={() => setForm((prev) => ({ ...prev, refund: type.refund }))}
              >
                {type.label}
              </button>
            ))}
          </div>

          <div className="modal__row">
            <label>
              Tarjeta
              <select value={form.cardId} onChange={update('cardId')}>
                {cards.map((card) => (
                  <option key={card.id} value={card.id}>
                    {card.name}
                    {card.last4 ? ` ···· ${card.last4}` : ''}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Fecha
              <input type="date" max={today} value={form.date} onChange={update('date')} required />
            </label>
          </div>

          <label>
            Descripción
            <input
              type="text"
              value={form.description}
              onChange={changeDescription}
              placeholder={form.refund ? 'Qué te devolvieron' : 'Supermercado, nafta, pasajes…'}
              autoFocus
            />
          </label>

          <label>
            Categoría
            <select value={form.categoryId} onChange={changeCategory}>
              <option value="">Elegí una categoría</option>
              {categoryTree(offered).map((category) => (
                <option key={category.id} value={category.id}>
                  {category.parentId ? `↳ ${category.name}` : category.name}
                </option>
              ))}
            </select>
          </label>
          {/* Nothing to choose from: it is made in its own screen first. */}
          {offered.length === 0 && (
            <p className="modal__hint">
              Todavía no hay categorías de gastos: <a href="/categories">creá una</a> para poder guardar.
            </p>
          )}
          {suggested && (
            <p className="modal__hint">Sugerida por «{suggested.keyword}», una palabra clave de la categoría.</p>
          )}
          {learns && (
            <LearnKeyword category={category} description={form.description} keyword={keyword} onChange={setKeyword} />
          )}

          <div className="modal__row">
            <label>
              Moneda
              <select value={form.currency} onChange={update('currency')}>
                <option value="ARS">Pesos</option>
                <option value="USD">Dólares</option>
              </select>
            </label>
            <label>
              {form.refund ? 'Monto devuelto' : 'Monto total'} ({form.currency})
              <input type="number" step="any" min="0" value={form.amount} onChange={update('amount')} />
            </label>
          </div>

          {!form.refund && (
            <>
              <div className="modal__row">
                <label>
                  Cuotas
                  <input
                    type="number"
                    step="1"
                    min="1"
                    max={MAX_INSTALLMENTS}
                    value={form.repeats ? '1' : form.installments}
                    onChange={update('installments')}
                    disabled={form.repeats}
                  />
                </label>
              </div>

              <label className="account-reserved">
                <input
                  type="checkbox"
                  checked={form.repeats}
                  onChange={(event) => setForm((prev) => ({ ...prev, repeats: event.target.checked }))}
                />
                <span>Se repite todos los meses (suscripción, débito automático)</span>
              </label>
              {form.repeats && form.date && (
                <p className="modal__hint">
                  Se carga solo cada mes, el día {Number(form.date.slice(8))}, con estos datos. Si cambia el precio,
                  editá el último: vale para ese y los que vienen, los anteriores no cambian.
                </p>
              )}
              {repeating && !form.repeats && (
                <p className="modal__hint">Deja de cargarse desde ahora. Los que ya están quedan.</p>
              )}
            </>
          )}
          {form.refund && (
            <p className="modal__hint">
              Resta de lo que se debe, del límite en uso y de lo gastado en su categoría: elegí la de la compra que te
              devolvieron.
            </p>
          )}

          {plan && plan.length > 1 && (
            <p className="modal__hint">
              Son {plan.length} cuotas de{' '}
              {form.currency === 'USD' ? `US${formatUSD(plan[0].amount)}` : formatARS(plan[0].amount)}: la primera vence{' '}
              {dueLabel(plan[0])} y la última {dueLabel(plan.at(-1))}.
            </p>
          )}
          {plan && plan.length === 1 && (card?.closingDay || card?.statements?.length > 0) && (
            <p className="modal__hint">
              {form.refund ? 'Se descuenta del' : 'Entra en el'} resumen que vence {dueLabel(plan[0])}.
            </p>
          )}
          {form.currency === 'USD' && (
            <p className="modal__hint">
              Se guarda en dólares y cuenta contra el límite al dólar de cada día (el tarjeta, o el oficial si la
              tarjeta lo tiene elegido).
            </p>
          )}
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
