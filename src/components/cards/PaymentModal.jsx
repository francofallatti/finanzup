import { useRef, useState } from 'react'
import { X } from 'lucide-react'
import ConfirmButton from '../ConfirmButton.jsx'
import { useCloseOnEscape } from '../../hooks/useCloseOnEscape.js'
import { DOLLAR_NAMES, PAYMENT_EXPENSES, addMonths, dollarKind, isPartialPayment, rateOn } from '../../utils/cards.js'
import { nowTime } from '../../utils/movements.js'
import { formatARS, formatMonth, formatPesosAndDollars, formatUSD } from '../../utils/format.js'

const monthLabel = (month) => formatMonth(new Date(`${month}-15T12:00`))
const KINDS = [
  { key: 'card', label: 'En pesos, al dólar tarjeta' },
  { key: 'official', label: 'En pesos, al dólar oficial' },
  { key: 'other', label: 'A otro dólar (el de mi banco, o el que compré)' },
]

// Records how a statement of `card` was paid, or edits its payment: the day, whether all of
// it or a part (what is left goes on to the next statement) and, when it has dollars, the
// dollar they were paid at: the card one, the official one or any other rate.
// `statement` is its summary (statementSummary), with `payment` when it already has one.
// `dollars` are the rates (`{ card, official, history? }`) the form starts from.
// `accounts` are the ones in pesos it can be paid from (it is paid in pesos, its dollars at
// their rate), in the order of the accounts screen. One has to be chosen: the payment comes
// out of it. A new payment starts on the main one, the first that is not reserved (or the
// first at all); without any, it sends to make one.
// `usdAccounts` are the ones in dollars: with any, the dollars of the statement can come out of
// one of them, in dollars ("Los dólares salen de"), instead of being paid in pesos at a rate. Then
// the payment has `usdAccountId` and no rate. A new payment starts paying them in pesos.
// "En el gestor de gastos" says how it shows there (`expenses`), and it always does: as one
// expense or as each expense of the statement (only when all of it is paid). A new payment
// starts with what the last one chose (`payment-expenses` in localStorage).
// `time` is when a new payment was loaded (HH:mm), which orders it in its day in the expense
// manager; editing keeps it.
// `onSubmit` gets the payment (`{ month, date, time?, pesos?, usd?, dollar?, rate?, accountId, usdAccountId?, expenses }`), or null to
// take it back, and throws with the reason when it can't be saved.
const EXPENSES_KEY = 'payment-expenses'
const lastExpenses = () => {
  try {
    const saved = localStorage.getItem(EXPENSES_KEY)
    return PAYMENT_EXPENSES.includes(saved) ? saved : 'detail'
  } catch {
    return 'detail'
  }
}

export default function PaymentModal({
  card,
  statement,
  dollars,
  accounts = [],
  usdAccounts = [],
  today,
  onSubmit,
  onClose,
}) {
  const { payment, pesos, usd, month } = statement
  // The rate of a kind on the day of the payment: that day's when it is in the past.
  const rateFor = (kind, date) => (date < today && rateOn(dollars?.history?.[kind], date)) || dollars?.[kind] || ''
  const [form, setForm] = useState(() => {
    const date = payment?.date ?? (statement.due < today ? statement.due : today)
    const dollar = payment?.dollar ?? dollarKind(card)
    return {
      date,
      part: isPartialPayment(payment) ? 'part' : 'all',
      pesos: String(payment?.pesos ?? pesos),
      usd: String(payment?.usd ?? usd),
      dollar,
      rate: String(payment?.rate ?? rateFor(dollar, date)),
      // An account that is gone is not kept: another has to be chosen.
      accountId: accounts.some((account) => account.id === payment?.accountId)
        ? payment.accountId
        : payment
          ? ''
          : ((accounts.find((account) => !account.reserved) ?? accounts[0])?.id ?? ''),
      expenses: payment?.expenses ?? lastExpenses(),
      // '' pays the dollars in pesos at a rate; an id, out of that account in dollars.
      usdAccountId: usdAccounts.some((account) => account.id === payment?.usdAccountId) ? payment.usdAccountId : '',
    }
  })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const pressedBackdrop = useRef(false)
  useCloseOnEscape(onClose)

  const update = (field) => (event) => setForm((prev) => ({ ...prev, [field]: event.target.value }))
  // Another day or another dollar brings its own rate; "other" keeps what is typed.
  const follow = (field) => (event) =>
    setForm((prev) => {
      const next = { ...prev, [field]: event.target.value }
      return next.dollar === 'other' ? next : { ...next, rate: String(rateFor(next.dollar, next.date)) }
    })

  const inPart = form.part === 'part'
  const paidPesos = inPart ? Number(form.pesos || 0) : pesos
  const paidUsd = inPart ? Number(form.usd || 0) : usd
  const rate = Number(form.rate)
  const withDollars = usd > 0 && paidUsd > 0
  const usdAccount = withDollars ? usdAccounts.find((account) => account.id === form.usdAccountId) : undefined
  // Paid in pesos at a rate: the dollars count in the pesos that come out of the account.
  const atRate = withDollars && !usdAccount
  const leftPesos = Math.max(Math.round((pesos - paidPesos) * 100) / 100, 0)
  const leftUsd = Math.max(Math.round((usd - paidUsd) * 100) / 100, 0)
  const hasLeft = leftPesos > 0 || leftUsd > 0
  // A part of a statement can't go expense by expense: they would add up to more than was paid.
  const expenses = hasLeft && form.expenses === 'detail' ? 'total' : form.expenses

  const send = async (value) => {
    setError('')
    setSaving(true)
    try {
      await onSubmit(value)
    } catch (saveError) {
      setError(saveError.message)
      setSaving(false)
    }
  }

  const submit = (event) => {
    event.preventDefault()
    if (!form.date || form.date > today) return setError('La fecha del pago no puede ser futura.')
    if (!(paidPesos >= 0 && paidPesos <= pesos)) return setError(`Los pesos pagados van de 0 a ${formatARS(pesos)}.`)
    if (!(paidUsd >= 0 && paidUsd <= usd)) return setError(`Los dólares pagados van de 0 a US${formatUSD(usd)}.`)
    if (atRate && !(rate > 0)) return setError('Poné a cuánto pagaste el dólar.')
    if (!form.accountId) return setError('Elegí de qué cuenta sale el pago.')
    send({
      month,
      date: form.date,
      ...(payment ? payment.time && { time: payment.time } : { time: nowTime() }),
      ...(hasLeft && { pesos: paidPesos, usd: paidUsd }),
      ...(atRate && { dollar: form.dollar, rate }),
      accountId: form.accountId,
      ...(usdAccount && { usdAccountId: usdAccount.id }),
      expenses,
    })
    try {
      localStorage.setItem(EXPENSES_KEY, form.expenses)
    } catch {
      // Without storage the next payment just starts with the default.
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
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="payment-modal-title">
        <div className="modal__header">
          <h3 id="payment-modal-title">
            Pago de {card.name} · {monthLabel(month)}
          </h3>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        <form className="modal__form" onSubmit={submit}>
          <p className="modal__hint">
            El resumen suma <strong>{formatPesosAndDollars(pesos, usd)}</strong>
            {(statement.carried.pesos > 0 || statement.carried.usd > 0) &&
              `, con ${formatPesosAndDollars(statement.carried.pesos, statement.carried.usd)} que quedaron del anterior`}
            .
          </p>

          <div className="modal__row">
            <label>
              Fecha del pago
              <input type="date" max={today} value={form.date} onChange={follow('date')} />
            </label>
            <label>
              Pagué
              <select value={form.part} onChange={update('part')}>
                <option value="all">Todo el resumen</option>
                <option value="part">Una parte (o el mínimo)</option>
              </select>
            </label>
          </div>

          {inPart && (
            <div className="modal__row">
              <label>
                Pesos pagados
                <input type="number" step="any" min="0" value={form.pesos} onChange={update('pesos')} />
              </label>
              {usd > 0 && (
                <label>
                  Dólares pagados (US$)
                  <input type="number" step="any" min="0" value={form.usd} onChange={update('usd')} />
                </label>
              )}
            </div>
          )}

          {accounts.length === 0 ? (
            <p className="modal__hint">
              El pago sale de una cuenta en pesos y todavía no tenés ninguna: <a href="/accounts">creá una</a> para
              poder registrarlo.
            </p>
          ) : (
            <label>
              Sale de la cuenta
              <select value={form.accountId} onChange={update('accountId')}>
                {!form.accountId && <option value="">Elegí una cuenta</option>}
                {accounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          {withDollars && usdAccounts.length > 0 && (
            <label>
              Los dólares salen de
              <select value={form.usdAccountId} onChange={update('usdAccountId')}>
                <option value="">La cuenta del pago, en pesos</option>
                {usdAccounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.name} (en dólares)
                  </option>
                ))}
              </select>
            </label>
          )}

          {atRate && (
            <>
              <div className="modal__row">
                <label>
                  Los dólares los pagué
                  <select value={form.dollar} onChange={follow('dollar')}>
                    {KINDS.map(({ key, label }) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Pesos por dólar
                  <input type="number" step="any" min="0" value={form.rate} onChange={update('rate')} />
                </label>
              </div>
              <p className="modal__hint">
                {form.dollar === 'other'
                  ? 'Poné a cuántos pesos pagaste cada dólar.'
                  : `Se completa con el dólar ${DOLLAR_NAMES[form.dollar]} de la fecha del pago: corregilo con el que figura en tu resumen.`}{' '}
                Los US{formatUSD(paidUsd)} quedan guardados en dólares
                {rate > 0 && `, y en pesos son ${formatARS(paidUsd * rate)}`}.
              </p>
            </>
          )}

          <label>
            En el gestor de gastos
            <select value={expenses} onChange={update('expenses')}>
              <option value="total">Un solo gasto: «Pago {card.name}»</option>
              <option value="detail" disabled={hasLeft}>
                Cada gasto del resumen, con su categoría
              </option>
            </select>
          </label>
          <p className="modal__hint">
            {expenses === 'detail'
              ? `Cada gasto del resumen aparece en el gestor de gastos el día del pago, ${
                  usdAccount ? 'en su moneda' : 'en pesos'
                } y con su categoría.`
              : 'Aparece en el gestor de gastos como un gasto sin categoría, el día del pago.'}
            {hasLeft && ' Al pagar una parte va siempre como un solo gasto, por lo pagado.'}
          </p>

          <p className="modal__hint">
            {usdAccount ? (
              <>
                Pagás <strong>{formatARS(paidPesos)}</strong> en pesos y <strong>US{formatUSD(paidUsd)}</strong> desde{' '}
                {usdAccount.name}.
              </>
            ) : (
              <>
                Pagás en total <strong>{formatARS(paidPesos + (atRate && rate > 0 ? paidUsd * rate : 0))}</strong>.
              </>
            )}
            {hasLeft &&
              ` Quedan ${formatPesosAndDollars(leftPesos, leftUsd)} sin pagar: pasan al resumen de ${monthLabel(
                addMonths(month, 1),
              )} y siguen ocupando límite. El banco les suma intereses: cargalos como un gasto cuando lleguen.`}
          </p>
          {error && <p className="modal__error">{error}</p>}

          <div className="modal__actions">
            {payment && (
              <ConfirmButton
                className="ghost-button"
                ariaLabel="Quitar el pago"
                confirmLabel="¿Quitar el pago?"
                onConfirm={() => send(null)}
              >
                Quitar el pago
              </ConfirmButton>
            )}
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
