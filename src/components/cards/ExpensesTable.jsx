import { useState } from 'react'
import { Eye, Pencil, Plus, Repeat, Trash2 } from 'lucide-react'
import ConfirmButton from '../ConfirmButton.jsx'
import CategoryIcon from '../categories/CategoryIcon.jsx'
import { dollarKind, isRefund, openMonth, statementMonth, statementRows } from '../../utils/cards.js'
import { categoryLabel } from '../../utils/categories.js'
import { formatARS, formatIn, formatIsoDate, formatMonth, formatPesosAndDollars } from '../../utils/format.js'

const monthLabel = (month) => formatMonth(new Date(`${month}-15T12:00`))
// The expenses of the open statement, as the bank lists them. With every card, each card's
// own open one: each closes on its own day, so one that already closed (and maybe was paid)
// does not show while another is still open. Its rows: one row per expense
// with an installment on it and the amount of that installment (statementRows), with the
// total of the statement at the foot. The other statements are in "Resúmenes".
// The tabs narrow it to one card, and the chart with it.
// `month` shows another statement instead (the eye of one in "Resúmenes"), with a line above the
// table that says so and goes back to the open one (`onBackToOpen`).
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
  month: viewed = null,
  onBackToOpen,
  onOpenBackup,
  onOpenImport,
  onAdd,
  onEdit,
  onDelete,
  repeatingIds,
  onDeleteRepeating,
}) {
  const [error, setError] = useState('')
  const shownCards = cardFilter === 'all' ? cards : cards.filter((card) => card.id === cardFilter)
  const open = openMonth(shownCards, today)
  const month = viewed ?? open
  // The open month of each card shown; one name when they all share it.
  const openMonths = [...new Set(shownCards.map((card) => statementMonth(today, card)))]
  const byStatement = statementRows(expenses, cards, viewed ?? ((card) => statementMonth(today, card)))
  const footLabel =
    viewed || openMonths.length <= 1 ? `Total del resumen de ${monthLabel(month)}` : 'Total de los resúmenes abiertos'
  const categoryOf = (expense) => categories.find((category) => category.id === expense.categoryId)

  // Each amount in the currency of its expense; one in dollars says on hover what it is in
  // pesos at today's dollar of its card.
  const amounts = (expense, card) => {
    const inDollars = expense.currency === 'USD'
    const official = dollarKind(card) === 'official'
    const usdRate = dollars?.[dollarKind(card)]
    return {
      money: (amount) => formatIn(amount, inDollars ? 'USD' : 'ARS'),
      pesos: (amount) =>
        inDollars && usdRate
          ? `${formatARS(amount * usdRate)} al dólar ${official ? 'oficial' : 'tarjeta'} de hoy`
          : undefined,
    }
  }

  // The cells at the start of a row: the date, the description, the category and the card.
  const leading = (expense, card) => {
    const category = categoryOf(expense)
    return (
      <>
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
      </>
    )
  }

  const actions = (expense) => (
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
  )

  const remove = async (id) => {
    setError('')
    try {
      await onDelete(id)
    } catch (deleteError) {
      setError(deleteError.message)
    }
  }

  return (
    <section className="assets" id="card-expenses">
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

      {month !== open && (
        <p className="expenses-viewing">
          <Eye size={14} /> Estás viendo el resumen de {monthLabel(month)}
          <button type="button" className="link-button" onClick={onBackToOpen}>
            Ir al último resumen
          </button>
        </p>
      )}

      <div className="table-wrapper">
        <table
          className="expenses-table"
          aria-label={viewed || openMonths.length <= 1 ? `Resumen de ${monthLabel(month)}` : 'Resúmenes abiertos'}
        >
          <colgroup>
            <col className="expenses-table__date" />
            <col />
            <col className="expenses-table__category" />
            <col className="expenses-table__card" />
            <col className="expenses-table__installments" />
            <col className="expenses-table__amount" />
            <col className="expenses-table__actions" />
          </colgroup>
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Descripción</th>
              <th>Categoría</th>
              <th>Tarjeta</th>
              <th>Cuota</th>
              <th className="num">En este resumen</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {byStatement.rows.map(({ expense, card, number, amount }) => {
              const { money, pesos } = amounts(expense, card)
              return (
                <tr key={expense.id}>
                  {leading(expense, card)}
                  <td>
                    {isRefund(expense) && expense.installments === 1
                      ? 'Devolución'
                      : `${number}/${expense.installments}`}
                  </td>
                  <td className="num" title={pesos(amount)}>
                    <strong className={amount < 0 ? 'up' : undefined}>{money(amount)}</strong>
                  </td>
                  <td>{actions(expense)}</td>
                </tr>
              )
            })}
            {byStatement.rows.length === 0 && (
              <tr>
                <td colSpan={7} className="empty">
                  {cards.length === 0
                    ? 'Agregá una tarjeta para empezar a cargar gastos.'
                    : 'No hay gastos en este resumen.'}
                </td>
              </tr>
            )}
          </tbody>
          {byStatement.rows.length > 0 && (
            <tfoot>
              <tr>
                <td colSpan={4}>
                  {footLabel} · {byStatement.rows.length} {byStatement.rows.length === 1 ? 'gasto' : 'gastos'}
                </td>
                <td className="num" colSpan={2}>
                  <strong>{formatPesosAndDollars(byStatement.pesos, byStatement.usd)}</strong>
                </td>
                <td />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </section>
  )
}
