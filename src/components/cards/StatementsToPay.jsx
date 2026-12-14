import { DOLLAR_NAMES, dollarKind, isPartialPayment } from '../../utils/cards.js'
import { formatARS, formatIsoDate, formatMonth, formatPesosAndDollars } from '../../utils/format.js'

const shortDay = (date) => formatIsoDate(date).slice(0, 5)

const monthLabel = (month) => formatMonth(new Date(`${month}-15T12:00`))

// What a closed statement with dollars adds up to all in pesos, and at which dollar: the one
// of its payment, or today's of its card while it has none.
const pesosNote = (card) => {
  const { pesos, usd, rate, payment } = card.closed
  const dollar = payment?.rate
    ? `al ${payment.dollar === 'other' ? 'dólar' : `dólar ${DOLLAR_NAMES[payment.dollar]}`} de ${formatARS(rate)}`
    : `al dólar ${DOLLAR_NAMES[dollarKind(card)]} de hoy (${formatARS(rate)})`
  return `Todo en pesos: ${formatARS(pesos + usd * rate)}, ${dollar}`
}

const hasAmounts = ({ pesos, usd }) => pesos > 0 || usd > 0

// The statements to pay, in a strip of its own above the cards: the ones that closed, are
// still to fall due and have something on them. `cards` come with their usage (cardUsage).
// It lists the ones of every card, whichever is chosen below, so it only changes when a
// statement closes or falls due: nothing under it moves when going through the cards.
// `onPay(card, month)` opens the form of the payment: from then on the statement stops taking
// limit, but for what the payment leaves unpaid. With dollars on it, it says what it all adds
// up to in pesos and at which dollar. `financed` (`{ pesos, usd }`, of all the cards) is what
// a statement paid in part left unpaid: it goes in the same strip, for the same reason.
// Nothing to pay and nothing financed, nothing to show.
export default function StatementsToPay({ cards, financed, onPay }) {
  const toPay = cards.filter(({ closed }) => closed.pending && hasAmounts(closed))
  const owes = Boolean(financed) && hasAmounts(financed)
  if (toPay.length === 0 && !owes) return null

  return (
    <section className="card to-pay">
      <div className="to-pay__header">
        {toPay.length > 0 && (
          <span className="label" id="to-pay-title">
            Resúmenes para pagar
          </span>
        )}
        {owes && (
          <span
            className="label"
            title="Lo que quedó sin pagar de un resumen pagado en parte: está en el resumen siguiente y ocupa límite"
          >
            Saldo financiado: <strong>{formatPesosAndDollars(financed.pesos, financed.usd)}</strong>
          </span>
        )}
      </div>
      {toPay.length > 0 && (
        <ul className="to-pay__list" aria-labelledby="to-pay-title">
          {toPay.map((card) => {
            const { closed } = card
            const partial = isPartialPayment(closed.payment)
            return (
              <li key={card.id} className="card-list__item">
                <span className="card-list__chip" style={{ '--card-color': card.color }} />
                <span className="statement-list__text">
                  <span>
                    {card.name} · resumen de {monthLabel(closed.month)}
                  </span>
                  <span className="muted">
                    {formatPesosAndDollars(closed.pesos, closed.usd)} ·{' '}
                    {closed.paid
                      ? `${partial ? 'pago parcial' : 'pagado'} el ${shortDay(closed.paid)}`
                      : `vence el ${shortDay(closed.due)}${closed.estimated ? ' (estimado)' : ''}`}
                  </span>
                  {hasAmounts(closed.carried) && (
                    <span className="muted">
                      Incluye {formatPesosAndDollars(closed.carried.pesos, closed.carried.usd)} del resumen anterior
                    </span>
                  )}
                  {closed.usd > 0 && closed.rate && <span className="muted">{pesosNote(card)}</span>}
                  {hasAmounts(closed.unpaid) && (
                    <span className="down">
                      Sin pagar: {formatPesosAndDollars(closed.unpaid.pesos, closed.unpaid.usd)} (pasa al resumen
                      siguiente)
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  className={closed.paid ? 'ghost-button' : 'add-button add-button--small'}
                  title={
                    closed.paid
                      ? 'Cambiar la fecha, el monto o el dólar del pago, o quitarlo'
                      : 'Lo pagado deja de ocupar límite desde ese día. Lo comprado después del cierre sigue en el resumen que viene.'
                  }
                  onClick={() => onPay(card, closed.month)}
                >
                  {closed.paid ? 'Editar pago' : 'Registrar pago'}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
