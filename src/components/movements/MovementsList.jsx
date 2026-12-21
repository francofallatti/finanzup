import { useState } from 'react'
import { Copy, CreditCard, Pencil, Plus, Repeat, Search, Trash2 } from 'lucide-react'
import ConfirmButton from '../ConfirmButton.jsx'
import CategoryIcon from '../categories/CategoryIcon.jsx'
import { categoryLabel, categoryTree } from '../../utils/categories.js'
import { formatIn, formatLongDay } from '../../utils/format.js'
import {
  MOVEMENT_CURRENCIES,
  NO_FILTERS,
  currencyOf,
  filterMovements,
  groupByDay,
  hasFilters,
} from '../../utils/movements.js'

const FILTERS = [
  { key: 'all', label: 'Todos' },
  { key: 'expense', label: 'Gastos' },
  { key: 'income', label: 'Ingresos' },
]

const signed = (amount, currency) => `${amount < 0 ? '−' : '+'}${formatIn(Math.abs(amount), currency)}`

// The movements of the month, by day (groupByDay): the newest day first, each with what it
// left, in each currency it has movements in. The tabs narrow the list to the expenses or the income. `categories` are all of them,
// and `accounts` the ones a movement can name. One saved without its category or its account
// (from before they had to be chosen, or left without by deleting them) carries an amber dot.
// One that comes from the payment of a card statement (`card`) names its card and is not
// changed here: it links to the cards screen. `repeatingIds` are the rules of the movements
// that still repeat: the ones they loaded carry a mark, and deleting one asks first
// (`onDeleteRepeating`) whether it is to stop.
// Under the tabs, the search: a text of the description, a category, an account and the
// amount, from and up to (filterMovements). It offers the categories and the accounts the
// month has movements in, and says how many are left; it is kept when the month changes.
// The cards screen on the statement a payment comes from: its card, its month.
const statementLink = (card, month) =>
  `/credit-card?${new URLSearchParams({ card: card.id, ...(month && { statement: month }) })}`

export default function MovementsList({
  movements,
  categories,
  accounts = [],
  repeatingIds = new Set(),
  onAdd,
  onEdit,
  onCopy,
  onDelete,
  onDeleteRepeating,
  onBackup,
}) {
  const [filter, setFilter] = useState('all')
  const [error, setError] = useState('')
  const [filters, setFilters] = useState(NO_FILTERS)
  const setField = (key) => (event) => setFilters((current) => ({ ...current, [key]: event.target.value }))
  const filtering = hasFilters(filters)
  const ofType = filter === 'all' ? movements : movements.filter((movement) => movement.type === filter)
  const shown = filterMovements(ofType, filters, { categories, accounts })
  const categoryOf = (movement) => categories.find((category) => category.id === movement.categoryId)

  // What the search offers: the categories and the accounts of the movements of the month,
  // plus the one chosen. A main category is offered for its subcategories too.
  const usedCategories = new Set([filters.categoryId])
  for (const movement of movements) {
    const category = categoryOf(movement)
    if (category) usedCategories.add(category.id).add(category.parentId)
  }
  const categoryOptions = categoryTree(categories).filter((category) => usedCategories.has(category.id))
  const accountOptions = accounts.filter(
    (account) => account.id === filters.accountId || movements.some((movement) => movement.accountId === account.id),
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
    <section className="assets">
      <div className="assets__toolbar">
        <h3>Movimientos</h3>

        <div className="tabs" role="tablist">
          {FILTERS.map((item) => (
            <button key={item.key} type="button" role="tab" aria-selected={filter === item.key} onClick={() => setFilter(item.key)}>
              {item.label}
            </button>
          ))}
        </div>

        <div className="assets__actions">
          <button type="button" className="ghost-button" onClick={onBackup}>
            Backup
          </button>
          <button type="button" className="add-button" onClick={() => onAdd(filter === 'income' ? 'income' : 'expense')}>
            <Plus size={16} /> Agregar movimiento
          </button>
        </div>
      </div>

      {(movements.length > 0 || filtering) && (
        <div className="movements__filters" role="search" aria-label="Buscar movimientos">
          <label className="movements__search">
            <Search size={14} aria-hidden="true" />
            <input
              type="search"
              placeholder="Buscar por descripción"
              aria-label="Buscar por descripción"
              value={filters.text}
              onChange={setField('text')}
            />
          </label>
          <select aria-label="Categoría" value={filters.categoryId} onChange={setField('categoryId')}>
            <option value="">Todas las categorías</option>
            {categoryOptions.map((category) => (
              <option key={category.id} value={category.id}>
                {category.parentId ? `↳ ${category.name}` : category.name}
              </option>
            ))}
            <option value="none">Sin categoría</option>
          </select>
          <select aria-label="Cuenta" value={filters.accountId} onChange={setField('accountId')}>
            <option value="">Todas las cuentas</option>
            {accountOptions.map((account) => (
              <option key={account.id} value={account.id}>
                {account.name}
              </option>
            ))}
            <option value="none">Sin cuenta</option>
          </select>
          <input
            type="number"
            min="0"
            step="any"
            className="movements__amount"
            placeholder="Monto desde"
            aria-label="Monto desde"
            value={filters.min}
            onChange={setField('min')}
          />
          <input
            type="number"
            min="0"
            step="any"
            className="movements__amount"
            placeholder="Monto hasta"
            aria-label="Monto hasta"
            value={filters.max}
            onChange={setField('max')}
          />
          {filtering && (
            <>
              <span className="muted" aria-live="polite">
                {shown.length} de {ofType.length}
              </span>
              <button type="button" className="ghost-button" onClick={() => setFilters(NO_FILTERS)}>
                Limpiar
              </button>
            </>
          )}
        </div>
      )}

      {error && <p className="modal__error">{error}</p>}

      {shown.length === 0 && (
        <p className="movements__empty">
          {movements.length === 0
            ? 'Todavía no hay movimientos en este mes. Cargá lo que entra y lo que sale con "Agregar movimiento".'
            : filtering
              ? 'Ningún movimiento del mes coincide con la búsqueda.'
              : 'No hay movimientos de este tipo en el mes.'}
        </p>
      )}

      {groupByDay(shown).map((day) => (
        <div key={day.date} className="movements__day">
          <div className="movements__day-header">
            <span>{formatLongDay(day.date)}</span>
            <span className="movements__net">
              {MOVEMENT_CURRENCIES.filter((currency) => day.movements.some((movement) => currencyOf(movement) === currency)).map(
                (currency) => (
                  <span key={currency} className={day.net[currency] < 0 ? undefined : 'up'}>
                    {signed(day.net[currency], currency)}
                  </span>
                ),
              )}
            </span>
          </div>
          <ul className="movements__list">
            {day.movements.map((movement) => {
              const category = categoryOf(movement)
              const account = accounts.find((candidate) => candidate.id === movement.accountId)
              const isIncome = movement.type === 'income'
              const { card } = movement
              const missing = card ? '' : [!category && 'la categoría', !account && 'la cuenta'].filter(Boolean).join(' y ')
              return (
                <li key={movement.id} className="movements__item">
                  {category ? (
                    <CategoryIcon icon={category.icon} color={category.color} />
                  ) : card ? (
                    // The payment of a whole statement has no category of its own: it shows its card.
                    <CategoryIcon icon="credit-card" color={card.color} />
                  ) : (
                    <span className="movements__none" />
                  )}
                  <div className="movements__main">
                    <span className="movements__description">
                      {movement.description}
                      {repeatingIds.has(movement.recurringId) && (
                        <span className="expense-repeats" title="Se repite todos los meses">
                          <Repeat size={12} aria-label="Se repite todos los meses" />
                        </span>
                      )}
                    </span>
                    <span className="muted">
                      {category ? categoryLabel(category, categories) : card ? 'Resumen de tarjeta' : 'Sin categoría'}
                      {card ? (
                        <>
                          {account && ` · ${account.name}`}
                          {' · '}
                          {/* The color of its card, as in the table of the cards screen. */}
                          <span className="card-list__chip card-list__chip--small" style={{ '--card-color': card.color }} aria-hidden="true" />
                          {card.name}
                        </>
                      ) : (
                        ` · ${account ? account.name : 'Sin cuenta'}`
                      )}
                    </span>
                  </div>
                  {missing && (
                    <span className="movements__missing" role="img" aria-label={`Falta ${missing}`} title={`Falta ${missing}: editalo para completarlo`} />
                  )}
                  <strong className={isIncome ? 'up' : undefined}>
                    {signed(isIncome ? movement.amount : -movement.amount, currencyOf(movement))}
                  </strong>
                  {card ? (
                    <div className="order__actions">
                      <a
                        className="order__edit"
                        href={statementLink(card, movement.month)}
                        aria-label={`Ver el resumen de ${card.name}`}
                        title="Viene del pago de un resumen: se cambia en Tarjetas de crédito"
                      >
                        <CreditCard size={14} />
                      </a>
                    </div>
                  ) : (
                    <div className="order__actions">
                      {onCopy && (
                        <button
                          type="button"
                          className="order__edit"
                          aria-label={`Duplicar ${movement.description}`}
                          title="Duplicar"
                          onClick={() => onCopy(movement)}
                        >
                          <Copy size={14} />
                        </button>
                      )}
                      <button
                        type="button"
                        className="order__edit"
                        aria-label={`Editar ${movement.description}`}
                        onClick={() => onEdit(movement)}
                      >
                        <Pencil size={14} />
                      </button>
                      {repeatingIds.has(movement.recurringId) ? (
                        <button
                          type="button"
                          className="order__delete"
                          aria-label={`Borrar ${movement.description}`}
                          onClick={() => onDeleteRepeating(movement)}
                        >
                          <Trash2 size={14} />
                        </button>
                      ) : (
                        <ConfirmButton
                          className="order__delete"
                          ariaLabel={`Borrar ${movement.description}`}
                          confirmLabel="¿Borrar?"
                          onConfirm={() => remove(movement.id)}
                        >
                          <Trash2 size={14} />
                        </ConfirmButton>
                      )}
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </section>
  )
}
