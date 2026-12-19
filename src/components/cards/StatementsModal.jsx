import { useRef, useState } from 'react'
import { Eye, X } from 'lucide-react'
import { useCloseOnEscape } from '../../hooks/useCloseOnEscape.js'
import { DOLLAR_NAMES, dollarKind, isPartialPayment, statementHistory } from '../../utils/cards.js'
import { formatARS, formatIsoDate, formatMonth, formatPesosAndDollars, formatUSD } from '../../utils/format.js'

const monthLabel = (month) => formatMonth(new Date(`${month}-15T12:00`))
const hasAmounts = ({ pesos, usd }) => pesos > 0 || usd > 0

// How a statement stands: paid (when, all of it or a part), still to be paid, or past its
// due day without a payment loaded, which counts as paid in full.
const stateOf = (statement) => {
  if (statement.payment) {
    return `${isPartialPayment(statement.payment) ? 'Pago parcial' : 'Pagado'} el ${formatIsoDate(statement.payment.date)}`
  }
  return statement.pending
    ? `Vence el ${formatIsoDate(statement.due)}`
    : `Venció el ${formatIsoDate(statement.due)}: se da por pagado`
}

// The dollars of a statement stay in dollars; next to them, what they were in pesos and at
// which dollar: the one of its payment, or an estimate while it has none.
const dollarNote = (card, statement, paidUsd) => {
  if (!statement.rate) return 'sin cotización'
  const { payment } = statement
  const kind = payment?.rate ? payment.dollar : dollarKind(card)
  const name = kind === 'other' ? 'a otro dólar' : `al dólar ${DOLLAR_NAMES[kind]}`
  const when = payment?.rate ? '' : statement.pending && !payment ? ' de hoy' : ' de ese día, estimado'
  return `${formatARS(paidUsd * statement.rate)} ${name}${when} (${formatARS(statement.rate)})`
}

// The statements of `cards` that already closed, the newest first: what each one added up
// to in pesos and in dollars, how it was paid and at which dollar. `onPay(card, month)`
// opens the payment of one, to load it or correct it, and the eye next to it shows it in the
// table of expenses (`onView(card, month)`).
// With several cards, one tab each, so a card with many statements does not push the next one
// out of reach. It starts on the first card with a statement to pay (closed, not due yet and
// without a payment), or on the first one.
// A statement without a payment loaded carries a yellow dot on its button, and so does the tab
// of its card.
export default function StatementsModal({ cards, expenses, today, dollars, onPay, onView, onClose }) {
  const pressedBackdrop = useRef(false)
  useCloseOnEscape(onClose)
  const histories = cards.map((card) => ({
    card,
    statements: statementHistory(card, expenses, today, dollars).filter(
      (statement) => hasAmounts(statement) || statement.payment,
    ),
  }))
  const toPay = histories.find(({ statements }) =>
    statements.some((statement) => statement.pending && !statement.payment && hasAmounts(statement)),
  )
  const missingPayment = (statements) => statements.some((statement) => !statement.payment)
  const [chosenId, setChosenId] = useState((toPay ?? histories[0])?.card.id)
  const shown = histories.length > 1 ? histories.filter(({ card }) => card.id === chosenId) : histories

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        pressedBackdrop.current = event.target === event.currentTarget
      }}
      onClick={(event) => pressedBackdrop.current && event.target === event.currentTarget && onClose()}
    >
      <div
        className="modal modal--wide modal--statements"
        role="dialog"
        aria-modal="true"
        aria-labelledby="statements-modal-title"
      >
        <div className="modal__header">
          <h3 id="statements-modal-title">Resúmenes</h3>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        {histories.length > 1 && (
          <div className="tabs tabs--wrap statement-history__tabs" role="tablist" aria-label="Tarjetas">
            {histories.map(({ card, statements }) => (
              <button
                key={card.id}
                type="button"
                role="tab"
                aria-selected={card.id === chosenId}
                onClick={() => setChosenId(card.id)}
              >
                <span className="card-list__chip" style={{ '--card-color': card.color }} /> {card.name}
                {missingPayment(statements) && (
                  <span className="statement-history__dot" title="Tiene resúmenes sin el pago cargado" />
                )}
              </button>
            ))}
          </div>
        )}

        {shown.map(({ card, statements }) => (
          <section key={card.id} className="statement-history" aria-label={card.name}>
            {/* With tabs, the chosen tab already names the card. */}
            {histories.length === 1 && (
              <h4>
                <span className="card-list__chip" style={{ '--card-color': card.color }} /> {card.name}
              </h4>
            )}
            {statements.length === 0 && <p className="modal__hint">Todavía no cerró ningún resumen con gastos.</p>}
            <ul>
              {statements.map((statement) => {
                const paidPesos = statement.pesos - statement.unpaid.pesos
                const paidUsd = statement.usd - statement.unpaid.usd
                const inPesos = paidPesos + paidUsd * (statement.rate ?? 0)
                return (
                  <li key={statement.month}>
                    <div className="statement-history__main">
                      <strong>{monthLabel(statement.month)}</strong>
                      <span>{formatPesosAndDollars(statement.pesos, statement.usd)}</span>
                      <span className="muted">{stateOf(statement)}</span>
                      {hasAmounts(statement.carried) && (
                        <span className="muted">
                          Incluye {formatPesosAndDollars(statement.carried.pesos, statement.carried.usd)} del resumen
                          anterior
                        </span>
                      )}
                      {statement.usd > 0 && paidUsd > 0 && statement.payment?.usdAccountId !== undefined && (
                        <span className="muted">US{formatUSD(paidUsd)} pagados en dólares, desde una cuenta en dólares</span>
                      )}
                      {statement.usd > 0 && paidUsd > 0 && statement.payment?.usdAccountId === undefined && (
                        <span className="muted">
                          US{formatUSD(paidUsd)} = {dollarNote(card, statement, paidUsd)}
                          {statement.rate ? ` · todo en pesos: ${formatARS(inPesos)}` : ''}
                        </span>
                      )}
                      {hasAmounts(statement.unpaid) && (
                        <span className="down">
                          Sin pagar: {formatPesosAndDollars(statement.unpaid.pesos, statement.unpaid.usd)} (pasó al
                          resumen siguiente)
                        </span>
                      )}
                    </div>
                    <div className="statement-history__actions">
                      <button
                        type="button"
                        className="ghost-button ghost-button--icon"
                        title="Ver resumen"
                        aria-label={`Ver el resumen de ${monthLabel(statement.month)}`}
                        onClick={() => onView(card, statement.month)}
                      >
                        <Eye size={16} />
                      </button>
                      <button
                        type="button"
                        className={`ghost-button${statement.payment ? '' : ' statement-history__missing'}`}
                        onClick={() => onPay(card, statement.month)}
                      >
                        {statement.payment ? 'Editar pago' : 'Cargar pago'}
                        {!statement.payment && <span className="ghost-button__dot" data-testid="missing-payment" />}
                      </button>
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  )
}
