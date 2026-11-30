import { useRef, useState } from 'react'
import { X } from 'lucide-react'
import { useCloseOnEscape } from '../../hooks/useCloseOnEscape.js'
import { installmentPlan } from '../../utils/cards.js'
import { formatARS, formatIsoDate, formatMonth } from '../../utils/format.js'

const MAX_INSTALLMENTS = 120

// Adds an expense, or edits `editing`. `onSubmit` gets the whole expense and throws with
// the reason when it can't be saved. A new one starts on `initialCardId`, dated `today`.
export default function ExpenseModal({ cards, initialCardId, editing = null, today, onSubmit, onClose }) {
  const [form, setForm] = useState(() => ({
    cardId: editing?.cardId ?? initialCardId,
    date: editing?.date ?? today,
    description: editing?.description ?? '',
    amount: editing ? String(editing.amount) : '',
    installments: String(editing?.installments ?? 1),
  }))
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const pressedBackdrop = useRef(false)
  useCloseOnEscape(onClose)

  const update = (field) => (event) => setForm((prev) => ({ ...prev, [field]: event.target.value }))

  const amount = Number(form.amount)
  const installments = Number(form.installments)
  const validPlan =
    amount > 0 && Number.isInteger(installments) && installments >= 1 && installments <= MAX_INSTALLMENTS && form.date
  const card = cards.find((item) => item.id === form.cardId)
  const plan = validPlan ? installmentPlan({ date: form.date, amount, installments }, card) : null
  // With a closing day the exact day is known; without one, only the month.
  const dueLabel = ({ due }) =>
    card?.closingDay || card?.statements?.length ? `el ${formatIsoDate(due)}` : `en ${formatMonth(new Date(`${due.slice(0, 7)}-15T12:00`))}`

  const submit = async (event) => {
    event.preventDefault()
    const description = form.description.trim()
    if (!form.cardId) return setError('Elegí una tarjeta.')
    if (!form.date || form.date > today) return setError('La fecha no puede ser futura.')
    if (!description) return setError('Contá en qué fue el gasto.')
    if (!(amount > 0)) return setError('El monto debe ser mayor a 0.')
    if (!plan) return setError(`Las cuotas van de 1 a ${MAX_INSTALLMENTS}.`)

    setError('')
    setSaving(true)
    try {
      await onSubmit({
        id: editing?.id ?? crypto.randomUUID(),
        cardId: form.cardId,
        date: form.date,
        description,
        // Pesos with cents at most.
        amount: Math.round(amount * 100) / 100,
        installments,
      })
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
          <h3 id="expense-modal-title">{editing ? 'Editar gasto' : 'Agregar gasto'}</h3>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        <form className="modal__form" onSubmit={submit}>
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
              onChange={update('description')}
              placeholder="Supermercado, nafta, pasajes…"
              autoFocus
            />
          </label>

          <div className="modal__row">
            <label>
              Monto total (ARS)
              <input type="number" step="any" min="0" value={form.amount} onChange={update('amount')} />
            </label>
            <label>
              Cuotas
              <input
                type="number"
                step="1"
                min="1"
                max={MAX_INSTALLMENTS}
                value={form.installments}
                onChange={update('installments')}
              />
            </label>
          </div>

          {plan && plan.length > 1 && (
            <p className="modal__hint">
              Son {plan.length} cuotas de {formatARS(plan[0].amount)}: la primera vence {dueLabel(plan[0])} y la
              última {dueLabel(plan.at(-1))}.
            </p>
          )}
          {plan && plan.length === 1 && (card?.closingDay || card?.statements?.length > 0) && (
            <p className="modal__hint">Entra en el resumen que vence {dueLabel(plan[0])}.</p>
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
