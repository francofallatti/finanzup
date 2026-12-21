import { useRef, useState } from 'react'
import { CalendarClock, ChevronDown, ChevronRight, FlaskConical, Pencil, Plus, Store, Trash2, X } from 'lucide-react'
import ConfirmButton from '../ConfirmButton.jsx'
import { useCloseOnEscape } from '../../hooks/useCloseOnEscape.js'
import { NEARLY_FULL, usedShare } from '../../utils/cards.js'
import { formatARS, formatIsoDate, formatMonth } from '../../utils/format.js'

// When the open statement closes and is paid ('· cierra el 28/11, vence el 04/12'), for a
// card that has its days or the real dates loaded.
const shortDay = (date) => formatIsoDate(date).slice(0, 5)
const closingNote = ({ closingDay, statement }) =>
  closingDay || !statement.estimated
    ? `cierra el ${shortDay(statement.closing)}, vence el ${shortDay(statement.due)}${statement.estimated ? ' (estimado)' : ''}`
    : ''

// "El resumen de dic 26 tiene fechas estimadas" or "Los resúmenes de nov 26 y dic 26 tienen…".
const monthLabel = (month) => formatMonth(new Date(`${month}-15T12:00`))
const estimatedNote = (statements) => {
  const names = statements.map(({ month }) => monthLabel(month)).join(' y ')
  return statements.length === 1
    ? `El resumen de ${names} tiene fechas estimadas`
    : `Los resúmenes de ${names} tienen fechas estimadas`
}

// The settings of the cards. Every card, with how much of its limit is in use: where they are
// edited, deleted (two clicks) and added. Below, the monthly spending limit (`monthlyLimit`, null
// without one): `onEditLimit` opens its form, to set it, change it or remove it. `cards` come with their usage (cardUsage) and their `expenseCount`.
// A card whose current statements still have estimated dates (`toConfirm`) carries a calendar
// next to its pencil: `onDates` opens the form with only its dates.
// Choosing one narrows the screen to it (`onSelect` gets its id, or 'all' for the chosen one).
// Below, the names of the shops for importing a statement (`merchants`), the same list as in
// the settings: `merchantEditor` (useMerchantEditor) opens their forms and deletes them.
export default function ManageCardsModal({
  cards,
  merchants = [],
  merchantEditor,
  selectedId,
  monthlyLimit,
  onSelect,
  onAdd,
  onEdit,
  onDates,
  onDelete,
  onEditLimit,
  onClose,
}) {
  const pressedBackdrop = useRef(false)
  const [error, setError] = useState('')
  useCloseOnEscape(onClose)

  const remove = async (card) => {
    setError('')
    try {
      await onDelete(card.id)
    } catch (deleteError) {
      setError(deleteError.message)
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
      <div className="modal modal--wide" role="dialog" aria-modal="true" aria-labelledby="manage-cards-title">
        <div className="modal__header">
          <h3 id="manage-cards-title">Configuración de tarjetas</h3>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        <h4 className="manage-heading">Tarjetas</h4>
        <ul className="card-list card-list--modal">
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
                    {card.name} <span className="muted">{closingNote(card) && `· ${closingNote(card)}`}</span>
                  </span>
                  <span className="card-list__amounts">
                    {formatARS(card.used)} <span className="muted">/ {formatARS(card.limit)}</span>
                  </span>
                  <span className={`card-list__bar${share >= NEARLY_FULL ? ' is-full' : ''}`}>
                    <span style={{ width: `${share}%` }} />
                  </span>
                </button>
                <div className="order__actions">
                  {card.toConfirm.length > 0 && (
                    <button
                      type="button"
                      className="order__edit order__edit--pending"
                      aria-label={`Cargar fechas de ${card.name}`}
                      title={`${estimatedNote(card.toConfirm)}: cargá las de tu resumen`}
                      onClick={() => onDates(card)}
                    >
                      <CalendarClock size={14} />
                    </button>
                  )}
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
        </ul>
        {error && <p className="modal__error">{error}</p>}

        <div className="modal__actions">
          <button type="button" className="add-button add-button--small" onClick={onAdd}>
            <Plus size={14} /> Agregar tarjeta
          </button>
        </div>

        <h4 className="manage-heading manage-heading--spaced">Límite de gasto mensual</h4>
        <div className="manage-setting">
          <span className="manage-setting__text">
            <strong>{monthlyLimit ? `${formatARS(monthlyLimit)} por mes` : 'Sin límite'}</strong>
            <span className="label">
              Un tope propio para lo que comprás con todas las tarjetas en el mes, aparte del límite del banco.
            </span>
          </span>
          <button type="button" className="ghost-button" onClick={onEditLimit}>
            {monthlyLimit ? 'Cambiar' : 'Definir'}
          </button>
        </div>

        {merchantEditor && (
          <>
            <h4 className="manage-heading manage-heading--spaced">Gestionar descripción</h4>
            <div className="manage-setting">
              <span className="manage-setting__text">
                <strong>
                  {merchants.length === 0
                    ? 'Sin descripciones'
                    : merchants.length === 1
                      ? '1 descripción'
                      : `${merchants.length} descripciones`}
                </strong>
                <span className="label">
                  El resumen nombra el mismo consumo de varias formas («UBR PENDING», «UBER TRIP»): con qué descripción
                  se guarda cada uno al importarlo.
                </span>
                {merchants.length > 0 && (
                  <button
                    type="button"
                    className="categories__toggle settings__fold"
                    aria-expanded={merchantEditor.listOpen}
                    onClick={merchantEditor.toggleList}
                  >
                    {merchantEditor.listOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                    {merchantEditor.listOpen ? 'Ocultar' : 'Ver todas'}
                  </button>
                )}
              </span>
              <span className="manage-setting__buttons">
                <button type="button" className="ghost-button" disabled={!merchants.length} onClick={merchantEditor.openTrial}>
                  <FlaskConical size={14} /> Probar
                </button>
                <button type="button" className="ghost-button" onClick={merchantEditor.openNew}>
                  <Plus size={14} /> Agregar
                </button>
              </span>
            </div>
            {merchantEditor.listOpen && merchants.length > 0 && (
              <ul className="manage-merchants">
                {merchants.map((merchant) => (
                  <li key={merchant.id} className="manage-merchants__item">
                    <Store size={16} className="muted" aria-hidden="true" />
                    <span className="manage-setting__text">
                      <strong>{merchant.name}</strong>
                      <span className="label">{merchant.patterns.join(' · ')}</span>
                    </span>
                    <div className="order__actions">
                      <button
                        type="button"
                        className="order__edit"
                        aria-label={`Editar ${merchant.name}`}
                        onClick={() => merchantEditor.openEdit(merchant)}
                      >
                        <Pencil size={14} />
                      </button>
                      <ConfirmButton
                        className="order__delete"
                        ariaLabel={`Quitar ${merchant.name}`}
                        confirmLabel="¿Quitar?"
                        onConfirm={() => merchantEditor.remove(merchant.id)}
                      >
                        <Trash2 size={14} />
                      </ConfirmButton>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {merchantEditor.error && <p className="modal__error">{merchantEditor.error}</p>}
          </>
        )}
      </div>
    </div>
  )
}
