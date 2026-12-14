import { ChevronLeft, ChevronRight, History, Plus, Settings } from 'lucide-react'
import CardDeck from './CardDeck.jsx'
import { DOLLAR_NAMES, NEARLY_FULL, dollarKind, isPartialPayment, usedShare } from '../../utils/cards.js'
import { formatARS, formatIsoDate, formatMonth, formatPesosAndDollars } from '../../utils/format.js'

const shortDay = (date) => formatIsoDate(date).slice(0, 5)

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

const meterClass = (share) => (share >= NEARLY_FULL ? ' is-full' : '')

// The frame of a card that is not there yet, grey and dashed, with a plus in the middle:
// touching it adds the first one.
function EmptyCard({ onAdd }) {
  return (
    <button
      type="button"
      className="card-face card-face--empty"
      aria-label="Agregar tarjeta"
      title="Agregar tarjeta"
      onClick={onAdd}
    >
      <Plus size={40} strokeWidth={1.5} />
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

// The cards, as a deck (CardDeck): the selected one on top (or the first) and the meter of how much of
// the limit is in use, of that card or of all of them. The round buttons under it go through
// them like a carousel, and so does dragging the card on top: all of them, then each card,
// and back to all. The gear in the header (`onManage`) opens the list where they are edited,
// deleted and added (ManageCardsModal).
// `cards` come with their usage (cardUsage) and `total` is the one of all (totalUsage).
// What is measured against the limit is in pesos, dollars included; what falls due is
// listed per currency.
// `selectedId` (null for all) also narrows the chart and the table; `onSelect` gets an id or 'all'.
// A statement that closed and is still to fall due is listed to load its payment
// (`onPay(card, month)` opens the form): from then on it stops taking limit, but for what
// the payment leaves unpaid. With dollars on it, it says what it all adds up to in pesos and
// at which dollar. `onOpenHistory` opens the list of the statements that already closed.
// While a card's current statements still have estimated dates, the gear carries a dot: the
// real ones are loaded from the settings.
export default function CardsPanel({
  cards,
  total,
  selectedId,
  onSelect,
  onAdd,
  onManage,
  onPay,
  onOpenHistory,
}) {
  const metered = cards.find((card) => card.id === selectedId) ?? null
  // The stops of the carousel: all the cards together, then each one.
  const stops = ['all', ...cards.map((card) => card.id)]
  const step = (by) => {
    const at = stops.indexOf(metered ? metered.id : 'all')
    onSelect(stops[(at + by + stops.length) % stops.length])
  }

  // The statements to pay: closed, not yet due and with something on them.
  const toPay = (metered ? [metered] : cards).filter(
    ({ closed }) => closed.pending && (closed.pesos > 0 || closed.usd > 0),
  )

  // Something is still to be loaded in the settings: a statement on estimated dates.
  const pending = cards.some((card) => card.toConfirm.length > 0)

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
            <button
              type="button"
              className="ghost-button ghost-button--icon"
              aria-label="Configuración de tarjetas"
              title={
                pending
                  ? 'Configuración: hay resúmenes con fechas estimadas para cargar'
                  : 'Configuración: las tarjetas (editar, quitar, agregar) y el límite de gasto mensual'
              }
              onClick={onManage}
            >
              <Settings size={16} />
              {pending && <span className="ghost-button__dot" data-testid="settings-pending" />}
            </button>
          </div>
        )}
      </div>

      {cards.length === 0 ? (
        <div className="cards-panel__empty">
          <EmptyCard onAdd={onAdd} />
          <p className="chart__note">Todavía no hay tarjetas. Tocá el + para agregar la primera y empezar a cargar gastos.</p>
        </div>
      ) : (
        <>
          <div className="cards-panel__top">
            <div className="card-stack">
              <CardDeck cards={cards} activeId={metered?.id} spread={!metered} onStep={step} />
              {cards.length > 1 && (
                <div className="card-stack__nav">
                  <button
                    type="button"
                    className="card-stack__toggle"
                    aria-label="Tarjeta anterior"
                    title="Tarjeta anterior"
                    onClick={() => step(-1)}
                  >
                    <ChevronLeft size={18} />
                  </button>
                  <span className="card-stack__position" aria-live="polite">
                    {metered ? `${metered.name} · ${cards.indexOf(metered) + 1} de ${cards.length}` : 'Todas las tarjetas'}
                  </span>
                  <button
                    type="button"
                    className="card-stack__toggle"
                    aria-label="Tarjeta siguiente"
                    title="Tarjeta siguiente"
                    onClick={() => step(1)}
                  >
                    <ChevronRight size={18} />
                  </button>
                </div>
              )}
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

        </>
      )}
    </div>
  )
}
