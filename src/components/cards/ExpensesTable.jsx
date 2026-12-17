import { useState } from 'react'
import { Pencil, Plus, Repeat, Trash2 } from 'lucide-react'
import ConfirmButton from '../ConfirmButton.jsx'
import CategoryIcon from '../categories/CategoryIcon.jsx'
import { dollarKind, expenseStatus, isRefund } from '../../utils/cards.js'
import { categoryLabel } from '../../utils/categories.js'
import { formatARS, formatIn, formatIsoDate } from '../../utils/format.js'

// Every expense, the newest first, with where its installments stand `today`
// (expenseStatus). The tabs narrow it to one card, and the chart with it.
// `expenses` come already narrowed; `cardFilter` is 'all' or the id of that card.
// Each expense shows its category when it has one (`categories`: all of them).
// A refund (a negative amount) says so where the installments go, and shows in negative.
// An expense in dollars shows in dollars, with what it is in pesos at today's dollar of its
// card on hover (`dollars`: `{ card, official }`, null without a rate).
// `repeatingIds` are the rules of the expenses that still repeat: their charges carry a
// mark, and deleting one asks first (`onDeleteRepeating`) whether it is to stop.
export default function ExpensesTable({
  expenses,
  cards,
  categories,
  today,
  dollars,
  cardFilter,
  onFilterChange,
  onOpenBackup,
  onOpenImport,
  onAdd,
  onEdit,
  onDelete,
  repeatingIds,
  onDeleteRepeating,
}) {
  const [error, setError] = useState('')
  const cardOf = (expense) => cards.find((card) => card.id === expense.cardId)
  const categoryOf = (expense) => categories.find((category) => category.id === expense.categoryId)
  // Same day: the one loaded last goes first.
  const rows = expenses
    .map((expense, index) => ({ expense, index, status: expenseStatus(expense, cardOf(expense), today) }))
    .sort((a, b) => b.expense.date.localeCompare(a.expense.date) || b.index - a.index)

  const remove = async (id) => {
    setError('')
    try {
      await onDelete(id)
    } catch (deleteError) {
      setError(deleteError.message)
    }
  }

  return (
    <section className="assets">
      <div className="assets__toolbar">
        <h3>Gastos</h3>

        <div className="tabs tabs--wrap" role="tablist">
          <button type="button" role="tab" aria-selected={cardFilter === 'all'} onClick={() => onFilterChange('all')}>
            Todas
          </button>
          {cards.map((card) => (
            <button
              key={card.id}
              type="button"
              role="tab"
              aria-selected={cardFilter === card.id}
              onClick={() => onFilterChange(card.id)}
            >
              {card.name}
            </button>
          ))}
        </div>

        <div className="assets__actions">
          <button type="button" className="ghost-button" onClick={onOpenBackup}>
            Backup
          </button>
          {onOpenImport && (
            <button
              type="button"
              className="ghost-button"
              disabled={cards.length === 0}
              title={cards.length === 0 ? 'Primero agregá una tarjeta' : 'Cargar los consumos desde el PDF del resumen'}
              onClick={onOpenImport}
            >
              Importar resumen
            </button>
          )}
          <button
            type="button"
            className="add-button"
            disabled={cards.length === 0}
            title={cards.length === 0 ? 'Primero agregá una tarjeta' : undefined}
            onClick={onAdd}
          >
            <Plus size={16} /> Agregar gasto
          </button>
        </div>
      </div>

      {error && <p className="modal__error">{error}</p>}

      <div className="table-wrapper">
        <table className="expenses-table">
          {/* Fixed widths: the columns stay where they are whichever card is chosen. */}
          <colgroup>
            <col className="expenses-table__date" />
            <col />
            <col className="expenses-table__category" />
            <col className="expenses-table__card" />
            <col className="expenses-table__installments" />
            <col className="expenses-table__amount" />
            <col className="expenses-table__amount" />
            <col className="expenses-table__amount" />
            <col className="expenses-table__actions" />
          </colgroup>
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Descripción</th>
              <th>Categoría</th>
              <th>Tarjeta</th>
              <th>Cuotas</th>
              <th className="num">Cuota</th>
              <th className="num">Total</th>
              <th className="num">Resta pagar</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map(({ expense, status }) => {
              const card = cardOf(expense)
              const category = categoryOf(expense)
              const inInstallments = expense.installments > 1
              const inDollars = expense.currency === 'USD'
              const refund = isRefund(expense)
              const money = (amount) => formatIn(amount, inDollars ? 'USD' : 'ARS')
              const official = dollarKind(card) === 'official'
              const usdRate = dollars?.[dollarKind(card)]
              const pesos = (amount) =>
                inDollars && usdRate
                  ? `${formatARS(amount * usdRate)} al dólar ${official ? 'oficial' : 'tarjeta'} de hoy`
                  : undefined
              return (
                <tr key={expense.id}>
                  <td>{formatIsoDate(expense.date)}</td>
                  <td
                    title={
                      expense.statementText
                        ? `${expense.description} · en el resumen: ${expense.statementText}`
                        : expense.description
                    }
                  >
                    {expense.description}
                    {repeatingIds.has(expense.recurringId) && (
                      <span className="expense-repeats" title="Se repite todos los meses">
                        <Repeat size={12} aria-label="Se repite todos los meses" />
                      </span>
                    )}
                  </td>
                  <td title={category ? categoryLabel(category, categories) : undefined}>
                    {category ? (
                      <span className="asset-name">
                        <CategoryIcon icon={category.icon} color={category.color} small />
                        {categoryLabel(category, categories)}
                      </span>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                  <td>
                    {/* Only its color: the name would repeat on every row. It is in the tooltip. */}
                    <span
                      className="card-list__chip"
                      style={{ '--card-color': card?.color }}
                      role="img"
                      title={card?.name ?? 'Tarjeta borrada'}
                      aria-label={card?.name ?? 'Tarjeta borrada'}
                    />
                  </td>
                  <td
                    title={`${refund ? 'Se descuenta del resumen que vence' : inInstallments ? 'La última cuota vence' : 'Vence'} el ${formatIsoDate(status.lastDue)}`}
                  >
                    {refund && !inInstallments ? 'Devolución' : inInstallments ? `${status.current} de ${expense.installments}` : '1 pago'}
                  </td>
                  <td className="num" title={pesos(status.installmentAmount)}>
                    {money(status.installmentAmount)}
                  </td>
                  <td className="num" title={pesos(expense.amount)}>
                    <strong className={refund ? 'up' : undefined}>{money(expense.amount)}</strong>
                  </td>
                  <td
                    className={`num${status.finished ? ' muted' : ''}`}
                    title={status.finished ? undefined : pesos(status.remaining)}
                  >
                    {status.finished ? (refund ? 'Descontada' : 'Pagado') : money(status.remaining)}
                  </td>
                  <td>
                    <div className="order__actions expenses__actions">
                      <button
                        type="button"
                        className="order__edit"
                        aria-label={`Editar ${expense.description}`}
                        onClick={() => onEdit(expense)}
                      >
                        <Pencil size={14} />
                      </button>
                      {repeatingIds.has(expense.recurringId) ? (
                        <button
                          type="button"
                          className="order__delete"
                          aria-label={`Borrar ${expense.description}`}
                          onClick={() => onDeleteRepeating(expense)}
                        >
                          <Trash2 size={14} />
                        </button>
                      ) : (
                        <ConfirmButton
                          className="order__delete"
                          ariaLabel={`Borrar ${expense.description}`}
                          confirmLabel="¿Borrar?"
                          onConfirm={() => remove(expense.id)}
                        >
                          <Trash2 size={14} />
                        </ConfirmButton>
                      )}
                    </div>
                  </td>
                </tr>
              )
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={9} className="empty">
                  {cards.length === 0
                    ? 'Agregá una tarjeta para empezar a cargar gastos.'
                    : 'Todavía no hay gastos cargados.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}
