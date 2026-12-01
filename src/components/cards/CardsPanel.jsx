import { useState } from 'react'
import { ChevronDown, ChevronUp, Pencil, Plus, Trash2 } from 'lucide-react'
import ConfirmButton from '../ConfirmButton.jsx'
import { usedShare } from '../../utils/cards.js'
import { formatARS, formatIsoDate, formatPesosAndDollars } from '../../utils/format.js'

// Only the last four digits are ever kept; a card without them shows none.
const maskedNumber = (card) => (card.last4 ? `•••• ${card.last4}` : '••••')

// When the open statement closes and is paid ('· cierra el 28/11, vence el 04/12'), for a
// card that has its days or the real dates loaded.
const shortDay = (date) => formatIsoDate(date).slice(0, 5)
const closingNote = ({ closingDay, statement }) =>
  closingDay || !statement.estimated
    ? ` · cierra el ${shortDay(statement.closing)}, vence el ${shortDay(statement.due)}${statement.estimated ? ' (estimado)' : ''}`
    : ''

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
export default function CardsPanel({ cards, total, selectedId, onSelect, onAdd, onEdit, onDelete }) {
  const [expanded, setExpanded] = useState(false)
  const [error, setError] = useState('')
  const top = cards.find((card) => card.id === selectedId) ?? cards[0]
  const behind = cards.filter((card) => card !== top).slice(0, 2)
  const metered = cards.find((card) => card.id === selectedId) ?? null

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
          <button type="button" className="add-button add-button--small" onClick={onAdd}>
            <Plus size={14} /> Agregar tarjeta
          </button>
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
              <dd>{formatPesosAndDollars((metered ?? total).pesos.due, (metered ?? total).usd.due)}</dd>
            </div>
            <div>
              <dt>Vence el mes que viene</dt>
              <dd>{formatPesosAndDollars((metered ?? total).pesos.dueNext, (metered ?? total).usd.dueNext)}</dd>
            </div>
          </dl>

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
                          card.expenseCount ? `¿Quitar con sus ${card.expenseCount} gastos?` : '¿Quitar?'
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
