import { useState } from 'react'
import { CalendarClock, ChevronDown, ChevronUp, History, Pencil, Plus, Trash2 } from 'lucide-react'
import ConfirmButton from '../ConfirmButton.jsx'
import { DOLLAR_NAMES, dollarKind, isPartialPayment, usedShare } from '../../utils/cards.js'
import { formatARS, formatIsoDate, formatMonth, formatPesosAndDollars } from '../../utils/format.js'

// Only the last four digits are ever kept; a card without them shows none.
const maskedNumber = (card) => (card.last4 ? `•••• ${card.last4}` : '••••')

// When the open statement closes and is paid ('· cierra el 28/11, vence el 04/12'), for a
// card that has its days or the real dates loaded.
const shortDay = (date) => formatIsoDate(date).slice(0, 5)
const closingNote = ({ closingDay, statement }) =>
  closingDay || !statement.estimated
    ? ` · cierra el ${shortDay(statement.closing)}, vence el ${shortDay(statement.due)}${statement.estimated ? ' (estimado)' : ''}`
    : ''

const monthLabel = (month) => formatMonth(new Date(`${month}-15T12:00`))

// Under what falls due this month (`field` 'due') or the next one ('dueNext'): how much of
// it is already paid ("Ya pagado", or what is left). Nothing while none of it is.
export function DueNote({ usage, field = 'due' }) {
  const owed = `${field}Owed`
  if (usage[owed] >= usage[field]) return null
  return (
    <span className="label up">
      {usage[owed] > 0 ? `Falta pagar ${formatPesosAndDollars(usage.pesos[owed], usage.usd[owed])}` : 'Ya pagado'}
    </span>
  )
}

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

// "el resumen de dic 26 tiene" or "los resúmenes de nov 26 y dic 26 tienen".
const estimatedNote = (statements) => {
  const names = statements.map(({ month }) => monthLabel(month)).join(' y ')
  return statements.length === 1 ? `el resumen de ${names} tiene` : `los resúmenes de ${names} tienen`
}

// From this share of the limit on, the meters turn red.
const NEARLY_FULL = 90
const meterClass = (share) => (share >= NEARLY_FULL ? ' is-full' : '')

// The card itself, in its color.
function CardFace({ card }) {
  return (
    <div className="card-face" style={{ '--card-color': card.color }}>
      <div className="card-face__row">
        <span>Tarjeta de crédito</span>
        <span>{maskedNumber(card)}</span>
      </div>
      <strong className="card-face__name">{card.name}</strong>
      <div className="card-face__row">
        <span>Límite</span>
        <span>{formatARS(card.limit)}</span>
      </div>
    </div>
  )
}

// The empty frame of a card: where the next one goes.
function EmptyCard({ onAdd }) {
  return (
    <button type="button" className="card-face card-face--empty" onClick={onAdd}>
      <Plus size={20} />
      Agregar tarjeta
    </button>
  )
}

// A tall bar that fills up with what is in use of a limit.
function LimitMeter({ label, used, limit }) {
  const share = usedShare(used, limit)
  return (
    <div
      className="limit-meter"
      title={`${formatARS(used)} en uso de ${formatARS(limit)} (${share.toFixed(0)}%)`}
    >
      <span className="label">{label}</span>
      <strong>{formatARS(used)}</strong>
      <span className="label">/ {formatARS(limit)}</span>
      <div
        className={`limit-meter__track${meterClass(share)}`}
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(share)}
      >
        <span style={{ height: `${share}%` }} />
      </div>
    </div>
  )
}

// The cards, stacked: the selected one on top (or the first) and the meter of how much of
// the limit is in use, of that card or of all of them. The round button unfolds the list,
// with a bar per card, where they are edited, deleted and added.
// `cards` come with their usage (cardUsage) and `total` is the one of all (totalUsage).
// What is measured against the limit is in pesos, dollars included; what falls due is
// listed per currency.
// `selectedId` (null for all) also narrows the chart and the table; `onSelect` gets an id or 'all'.
// A statement that closed and is still to fall due is listed to load its payment
// (`onPay(card, month)` opens the form): from then on it stops taking limit, but for what
// the payment leaves unpaid. With dollars on it, it says what it all adds up to in pesos and
// at which dollar. `onOpenHistory` opens the list of the statements that already closed.
// A card whose current statements still have estimated dates says so, with a button that
// opens its form to load the real ones.
export default function CardsPanel({
  cards,
  total,
  selectedId,
  onSelect,
  onAdd,
  onEdit,
  onDelete,
  onPay,
  onOpenHistory,
}) {
  const [expanded, setExpanded] = useState(false)
  const [error, setError] = useState('')
  const top = cards.find((card) => card.id === selectedId) ?? cards[0]
  const behind = cards.filter((card) => card !== top).slice(0, 2)
  const metered = cards.find((card) => card.id === selectedId) ?? null

  // The statements to pay: closed, not yet due and with something on them.
  const toPay = (metered ? [metered] : cards).filter(
    ({ closed }) => closed.pending && (closed.pesos > 0 || closed.usd > 0),
  )

  // The cards with a statement still on estimated dates.
  const toConfirm = (metered ? [metered] : cards).filter((card) => card.toConfirm.length > 0)

  const remove = async (card) => {
    setError('')
    try {
      await onDelete(card.id)
    } catch (deleteError) {
      setError(deleteError.message)
    }
  }

  return (
    <div className="card cards-panel">
      <div className="card__header">
        <h3>Tarjetas</h3>
        {cards.length > 0 && (
          <div className="card__actions">
            <button
              type="button"
              className="ghost-button"
              title="Los resúmenes que ya cerraron: cuánto sumaron, cómo se pagaron y a qué dólar"
              onClick={onOpenHistory}
            >
              <History size={14} /> Resúmenes
            </button>
            <button type="button" className="add-button add-button--small" onClick={onAdd}>
              <Plus size={14} /> Agregar tarjeta
            </button>
          </div>
        )}
      </div>

      {cards.length === 0 ? (
        <div className="cards-panel__empty">
          <EmptyCard onAdd={onAdd} />
          <p className="chart__note">Todavía no hay tarjetas. Agregá la primera para empezar a cargar gastos.</p>
        </div>
      ) : (
        <>
          <div className="cards-panel__top">
            <div className="card-stack">
              <CardFace card={top} />
              {behind.map((card) => (
                <span key={card.id} className="card-stack__peek" style={{ '--card-color': card.color }} />
              ))}
              <button
                type="button"
                className="card-stack__toggle"
                aria-expanded={expanded}
                aria-label={expanded ? 'Plegar las tarjetas' : 'Ver todas las tarjetas'}
                title={expanded ? 'Plegar las tarjetas' : 'Ver todas las tarjetas'}
                onClick={() => setExpanded(!expanded)}
              >
                {expanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
              </button>
            </div>

            <LimitMeter
              label={metered ? metered.name : 'Límite total'}
              used={(metered ?? total).used}
              limit={(metered ?? total).limit}
            />
          </div>

          <dl className="stats cards-panel__stats">
            <div>
              <dt>Disponible{metered ? ` · ${metered.name}` : ''}</dt>
              <dd className={(metered ?? total).available < 0 ? 'down' : undefined}>
                {formatARS((metered ?? total).available)}
              </dd>
            </div>
            <div>
              <dt>Vence este mes</dt>
              <dd>
                {formatPesosAndDollars((metered ?? total).pesos.due, (metered ?? total).usd.due)}
                <DueNote usage={metered ?? total} />
              </dd>
            </div>
            <div>
              <dt>Vence el mes que viene</dt>
              <dd>
                {formatPesosAndDollars((metered ?? total).pesos.dueNext, (metered ?? total).usd.dueNext)}
                <DueNote usage={metered ?? total} field="dueNext" />
              </dd>
            </div>
          </dl>

          {hasAmounts((metered ?? total).financed) && (
            <p className="chart__note" title="Lo que quedó sin pagar de un resumen pagado en parte: está en el resumen siguiente y ocupa límite">
              Saldo financiado:{' '}
              {formatPesosAndDollars((metered ?? total).financed.pesos, (metered ?? total).financed.usd)}
            </p>
          )}

          {toPay.length > 0 && (
            <ul className="card-list statement-list" aria-label="Resúmenes para pagar">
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

          {toConfirm.length > 0 && (
            <ul className="estimate-list" aria-label="Resúmenes con fechas estimadas">
              {toConfirm.map((card) => (
                <li key={card.id}>
                  <CalendarClock size={14} />
                  <span>
                    {card.name}: {estimatedNote(card.toConfirm)} fechas estimadas.
                  </span>
                  <button
                    type="button"
                    className="statement__reset"
                    title="El banco corre el cierre y el vencimiento unos días cada mes: cargá las de tu resumen"
                    onClick={() => onEdit(card)}
                  >
                    Cargar fechas
                  </button>
                </li>
              ))}
            </ul>
          )}

          {expanded && (
            <ul className="card-list">
              {cards.map((card) => {
                const share = usedShare(card.used, card.limit)
                const selected = card.id === selectedId
                return (
                  <li key={card.id} className={`card-list__item${selected ? ' is-selected' : ''}`}>
                    <button
                      type="button"
                      className="card-list__main"
                      aria-pressed={selected}
                      title={selected ? 'Ver todas las tarjetas' : `Ver solo ${card.name}`}
                      onClick={() => onSelect(selected ? 'all' : card.id)}
                    >
                      <span className="card-list__chip" style={{ '--card-color': card.color }} />
                      <span className="card-list__name">
                        {card.name}{' '}
                        <span className="muted">
                          {maskedNumber(card)}
                          {closingNote(card)}
                        </span>
                      </span>
                      <span className="card-list__amounts">
                        {formatARS(card.used)} <span className="muted">/ {formatARS(card.limit)}</span>
                      </span>
                      <span className={`card-list__bar${meterClass(share)}`}>
                        <span style={{ width: `${share}%` }} />
                      </span>
                    </button>
                    <div className="order__actions">
                      <button
                        type="button"
                        className="order__edit"
                        aria-label={`Editar ${card.name}`}
                        onClick={() => onEdit(card)}
                      >
                        <Pencil size={14} />
                      </button>
                      <ConfirmButton
                        className="order__delete"
                        ariaLabel={`Quitar ${card.name}`}
                        confirmLabel={
                          card.expenseCount > 1
                            ? `¿Quitar con sus ${card.expenseCount} gastos?`
                            : card.expenseCount
                              ? '¿Quitar con su gasto?'
                              : '¿Quitar?'
                        }
                        onConfirm={() => remove(card)}
                      >
                        <Trash2 size={14} />
                      </ConfirmButton>
                    </div>
                  </li>
                )
              })}
              <li>
                <EmptyCard onAdd={onAdd} />
              </li>
            </ul>
          )}
          {error && <p className="modal__error">{error}</p>}
        </>
      )}
    </div>
  )
}
