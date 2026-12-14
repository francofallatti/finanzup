import { useRef, useState } from 'react'
import { X } from 'lucide-react'
import ColorPicker from '../ColorPicker.jsx'
import { useCloseOnEscape } from '../../hooks/useCloseOnEscape.js'
import {
  CARD_DOLLAR_KEY,
  addMonths,
  closedStatements,
  dollarKind,
  estimatedStatements,
  monthOf,
  statementMonth,
  statementOf,
} from '../../utils/cards.js'
import { readPreference } from '../../services/preferences.js'
import { pickColor } from '../../utils/colors.js'
import { formatMonth } from '../../utils/format.js'

const isDay = (day) => Number.isInteger(day) && day >= 1 && day <= 31
// How many older statements each press of "Ver resúmenes anteriores" adds.
const OLDER_STEP = 3
const monthLabel = (month) => formatMonth(new Date(`${month}-15T12:00`))

// Adds a card, or edits `editing`. `onSubmit` gets the whole card and throws with the
// reason when it can't be saved. `usedColors` lets a new card start with a color of its own.
// With the closing and due days filled in, it offers the statements around `today` with
// their estimated dates, to correct them with the real ones of the bank; the older ones,
// back to the first expense of the card, are shown on demand.
// Changing those days only moves the statements still open: the ones already closed are
// saved with the dates they had, so the `expenses` of the card stay on their statement.
// It also asks which dollar the expenses in dollars count at until they are paid.
// With `only="dates"` it shows just the days and the dates of the statements of `editing`:
// the rest of the card is saved as it was.
export default function CardModal({ editing = null, only = null, usedColors, expenses, today, onSubmit, onClose }) {
  const datesOnly = only === 'dates' && editing !== null
  const [form, setForm] = useState(() => ({
    name: editing?.name ?? '',
    last4: editing?.last4 ?? '',
    limit: editing ? String(editing.limit) : '',
    closingDay: editing?.closingDay ? String(editing.closingDay) : '',
    dueDay: editing?.dueDay ? String(editing.dueDay) : '',
    color: editing?.color ?? pickColor(`card-${usedColors.length}`, usedColors),
    // A new card starts with the dollar chosen in the settings.
    dollar: dollarKind(editing ?? { dollar: readPreference(CARD_DOLLAR_KEY, 'card') }),
    network: editing?.network ?? '',
  }))
  // The statements with real dates, by month: `{ closing, due }`. The others are estimated.
  const [statements, setStatements] = useState(() =>
    Object.fromEntries((editing?.statements ?? []).map(({ month, closing, due }) => [month, { closing, due }])),
  )
  // How many statements before last month's are listed.
  const [olderShown, setOlderShown] = useState(0)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const pressedBackdrop = useRef(false)
  useCloseOnEscape(onClose)

  const update = (field) => (event) => setForm((prev) => ({ ...prev, [field]: event.target.value }))

  const days = { closingDay: Number(form.closingDay), dueDay: Number(form.dueDay) }
  const hasValidDays = isDay(days.closingDay) && isDay(days.dueDay)
  // Last month's, this month's and the next one: the ones a purchase can still fall on.
  // The days the card had: its closed statements keep following them.
  const original = editing?.closingDay ? { closingDay: editing.closingDay, dueDay: editing.dueDay } : null
  const daysChanged =
    original !== null && (days.closingDay !== original.closingDay || days.dueDay !== original.dueDay)
  const estimateOf = (month) => {
    const before = original && statementOf(month, original)
    return before && before.closing < today ? before : statementOf(month, days)
  }
  // The statement of the first expense of the card: nothing older is worth correcting.
  const firstMonth = editing
    ? expenses
        .filter((expense) => expense.cardId === editing.id)
        .map((expense) => statementMonth(expense.date, editing))
        .sort()[0]
    : undefined
  const offsets = Array.from({ length: olderShown + 3 }, (_, index) => index - olderShown - 1)
  const rows = offsets
    .map((offset) => ({ offset, month: addMonths(monthOf(today), offset) }))
    .filter(({ offset, month }) => offset >= -1 || month >= firstMonth)
    .map(({ month }) => ({ ...estimateOf(month), ...statements[month], month, estimated: !statements[month] }))
  const hasOlder = firstMonth !== undefined && firstMonth < rows[0].month
  const setStatementDate = (row, field) => (event) =>
    setStatements((prev) => ({
      ...prev,
      [row.month]: { closing: row.closing, due: row.due, [field]: event.target.value },
    }))
  const estimateAgain = (month) =>
    setStatements((prev) => Object.fromEntries(Object.entries(prev).filter(([key]) => key !== month)))

  const submit = async (event) => {
    event.preventDefault()
    const name = form.name.trim()
    const limit = Number(form.limit)
    if (!name) return setError('Ponele un nombre a la tarjeta.')
    if (!(limit > 0)) return setError('El límite debe ser mayor a 0.')
    if (form.last4 && !/^\d{4}$/.test(form.last4)) return setError('Los últimos dígitos son 4 números.')
    const closingDay = Number(form.closingDay)
    const dueDay = Number(form.dueDay)
    const hasDays = form.closingDay !== '' || form.dueDay !== ''
    if (hasDays && !(isDay(closingDay) && isDay(dueDay))) {
      return setError('El cierre y el vencimiento van juntos, y son un día del 1 al 31.')
    }
    const loaded = Object.entries(statements).map(([month, dates]) => ({ month, ...dates }))
    // With other days, what already closed is saved as it was (the loaded dates win).
    const kept = daysChanged ? closedStatements({ ...editing, statements: loaded }, expenses, today) : []
    const saved = [...kept.filter(({ month }) => !statements[month]), ...loaded]
    // Saving confirms the dates on screen: the statements that matter today (the open one
    // and the one still to be paid) stop being an estimate even when nothing was corrected.
    if (hasDays) {
      for (let left = 3; left > 0; left -= 1) {
        const pending = estimatedStatements({ closingDay, dueDay, statements: saved }, today)
        if (pending.length === 0) break
        saved.push(...pending.map(({ month, closing, due }) => ({ month, closing, due })))
      }
    }
    const realStatements = saved.sort((a, b) => a.month.localeCompare(b.month))
    const wrong = loaded.find(
      ({ month, closing, due }) =>
        !closing || !due || due <= closing || monthOf(closing) < addMonths(month, -1) || monthOf(closing) > addMonths(month, 1),
    )
    if (wrong) {
      return setError(
        `Revisá el resumen de ${monthLabel(wrong.month)}: cierra en ese mes (o unos días antes o después) y vence después de cerrar.`,
      )
    }

    setError('')
    setSaving(true)
    try {
      await onSubmit({
        id: editing?.id ?? crypto.randomUUID(),
        name,
        limit,
        color: form.color,
        ...(form.last4 && { last4: form.last4 }),
        ...(hasDays && { closingDay, dueDay }),
        ...(realStatements.length > 0 && { statements: realStatements }),
        // Marked from the panel, not from this form.
        ...(editing?.payments && { payments: editing.payments }),
        ...(form.dollar === 'official' && { dollar: 'official' }),
        ...(form.network && { network: form.network }),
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
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="card-modal-title">
        <div className="modal__header">
          <h3 id="card-modal-title">
            {datesOnly ? `Fechas de ${editing.name}` : editing ? 'Editar tarjeta' : 'Agregar tarjeta'}
          </h3>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        <form className="modal__form" onSubmit={submit}>
          {!datesOnly && (
          <>
          <label>
            Nombre
            <input type="text" value={form.name} onChange={update('name')} placeholder="Visa Banco…" autoFocus />
          </label>

          <div className="modal__row">
            <label>
              Límite (ARS)
              <input type="number" step="any" min="0" value={form.limit} onChange={update('limit')} />
            </label>
            <label>
              Últimos 4 dígitos (opcional)
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={form.last4}
                onChange={update('last4')}
                placeholder="1234"
                autoComplete="off"
              />
            </label>
          </div>
          </>
          )}

          <div className="modal__row">
            <label>
              Día de cierre (opcional)
              <input
                type="number"
                step="1"
                min="1"
                max="31"
                value={form.closingDay}
                onChange={update('closingDay')}
                placeholder="25"
              />
            </label>
            <label>
              Día de vencimiento
              <input
                type="number"
                step="1"
                min="1"
                max="31"
                value={form.dueDay}
                onChange={update('dueDay')}
                placeholder="5"
              />
            </label>
          </div>
          <p className="modal__hint">
            Lo comprado después del cierre entra en el resumen siguiente. Sin estos días, cada cuota se da por
            pagada cuando termina su mes.
          </p>

          {!datesOnly && (
          <>
          <label>
            Marca
            <select value={form.network} onChange={update('network')}>
              <option value="">Según el nombre</option>
              <option value="visa">Visa</option>
              <option value="mastercard">Mastercard</option>
              <option value="amex">American Express</option>
            </select>
          </label>
          <p className="modal__hint">
            Es el logo que se dibuja en la tarjeta. Sin elegirla, sale del nombre («Visa Banco»); si el nombre no
            la dice, va sin logo.
          </p>

          <label>
            Gastos en dólares
            <select value={form.dollar} onChange={update('dollar')}>
              <option value="card">Los pago en pesos (dólar tarjeta)</option>
              <option value="official">Los pago con mis dólares (dólar oficial)</option>
            </select>
          </label>
          <p className="modal__hint">
            Es el dólar al que cuentan contra el límite mientras no se pagan. Al pagar cada resumen se elige a
            cuál se pagó.
          </p>
          </>
          )}

          {hasValidDays && (
            <div className="field">
              Fechas de cada resumen
              <p className="modal__hint">
                El banco las corre unos días cada mes. Corregí las estimadas con las de tu resumen. Al guardar, las
                del resumen abierto y las del que falta pagar quedan confirmadas como están.
              </p>
              {daysChanged && (
                <p className="modal__hint">
                  El cambio de día vale para los resúmenes abiertos: los que ya cerraron conservan sus fechas.
                </p>
              )}
              {hasOlder && (
                <button type="button" className="statement__reset" onClick={() => setOlderShown(olderShown + OLDER_STEP)}>
                  Ver resúmenes anteriores
                </button>
              )}
              {rows.map((row) => (
                <div key={row.month} className="statement">
                  <span className="field__label">
                    Resumen de {monthLabel(row.month)}
                    {row.estimated ? (
                      <span className="muted">estimado</span>
                    ) : (
                      <button type="button" className="statement__reset" onClick={() => estimateAgain(row.month)}>
                        Volver a estimar
                      </button>
                    )}
                  </span>
                  <div className="modal__row">
                    <label>
                      Cierra
                      <input type="date" value={row.closing} onChange={setStatementDate(row, 'closing')} />
                    </label>
                    <label>
                      Vence
                      <input type="date" value={row.due} onChange={setStatementDate(row, 'due')} />
                    </label>
                  </div>
                </div>
              ))}
            </div>
          )}

          {!datesOnly && (
            <>
              <div className="field">
                Color
                <ColorPicker inline value={form.color} onChange={(color) => setForm((prev) => ({ ...prev, color }))} />
              </div>

              <p className="modal__hint">Del número de la tarjeta solo se guardan esos cuatro dígitos.</p>
            </>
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
