import { X } from 'lucide-react'
import CategoryIcon from '../categories/CategoryIcon.jsx'
import CategoryTrend from './CategoryTrend.jsx'
import { useCloseOnEscape } from '../../hooks/useCloseOnEscape.js'
import { formatChange, formatIn, formatIsoDate, formatPesosAndDollars } from '../../utils/format.js'

const TYPES = {
  card: { label: 'Tarjeta', tone: 'split' },
  expense: { label: 'Gasto', tone: 'withdrawal' },
  income: { label: 'Ingreso', tone: 'deposit' },
}

// The pesos and the dollars of some items, each added up in cents.
const totalOf = (items) => {
  const cents = (currency) =>
    items.filter((item) => item.currency === currency).reduce((sum, item) => sum + Math.round(item.amount * 100), 0)
  return { pesos: cents('ARS') / 100, usd: cents('USD') / 100 }
}
const money = ({ pesos, usd }) => (pesos > 0 || usd > 0 ? formatPesosAndDollars(pesos, usd) : '—')

// Side panel of the statistics and the budget screens: what makes up the month of a category. `items` come
// from categoryItems (the installments of the cards due in the month and the movements of
// the expense manager), `spent` from categoryMonth and `categories` are the ones of its
// kind, to name the subcategory of each item. It only reads: each thing is changed in its
// own screen. `series` is how it went in the last months up to `month` (from categorySeries),
// and `onPickMonth` moves the screen to the one clicked in its chart.
export default function CategoryDetail({
  category,
  categories,
  items,
  spent,
  series,
  month,
  monthLabel,
  previousLabel,
  onPickMonth,
  onClose,
}) {
  useCloseOnEscape(onClose)
  const income = category.kind === 'income'
  const noun = (count) => (income ? (count === 1 ? 'ingreso' : 'ingresos') : count === 1 ? 'gasto' : 'gastos')
  const nameOf = (id) => categories.find((candidate) => candidate.id === id)?.name
  const fromCards = items.filter((item) => item.source === 'card')
  const fromMovements = items.filter((item) => item.source === 'movement')
  const rose = spent.change > 0
  const tone = spent.change === null || spent.change === 0 ? 'muted' : rose === income ? 'up' : 'down'

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside
        className="drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="drawer__header">
          <div className="asset-name">
            <CategoryIcon icon={category.icon} color={category.color} />
            <h3 id="drawer-title">{category.name}</h3>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        <div className="drawer__price">
          <strong>{formatPesosAndDollars(spent.pesos, spent.usd)}</strong>
          <span className="label">en {monthLabel}</span>
          {spent.change !== null && <span className={tone}>{formatChange(spent.change)}</span>}
        </div>

        <dl className="stats">
          {!income && (
            <div>
              <dt title="Las cuotas de los gastos de las tarjetas que vencen este mes">De las tarjetas</dt>
              <dd>{money(totalOf(fromCards))}</dd>
            </div>
          )}
          <div>
            <dt>Del gestor de gastos</dt>
            <dd>{money(totalOf(fromMovements))}</dd>
          </div>
          <div>
            <dt>{previousLabel}</dt>
            <dd>{money(spent.previous)}</dd>
          </div>
        </dl>

        <CategoryTrend series={series} month={month} color={category.color} onPick={onPickMonth} />

        <section className="drawer__section">
          <div className="drawer__section-header">
            <h4>
              {items.length} {noun(items.length)} en {monthLabel}
            </h4>
          </div>

          {items.length === 0 && <p className="modal__hint">No hay nada en esta categoría en {monthLabel}.</p>}

          <ul className="orders">
            {items.map((item) => {
              // A refund of a card comes in negative.
              const type =
                item.source === 'card' && item.amount < 0
                  ? { label: 'Devolución', tone: 'deposit' }
                  : TYPES[item.source === 'card' ? 'card' : category.kind]
              const details = [
                formatIsoDate(item.date),
                item.card?.name,
                item.installment && `cuota ${item.installment.number}/${item.installment.count}`,
                item.inDollars && 'en dólares',
                item.categoryId !== category.id && nameOf(item.categoryId),
              ].filter(Boolean)
              return (
                <li key={item.id} className="order">
                  <span className={`order__type order__type--${type.tone}`}>{type.label}</span>
                  <div className="order__main">
                    <strong>{item.description}</strong>
                    <span className="order__meta">
                      {/* The color of its card, as in the table of the cards screen. */}
                      {item.source === 'card' && (
                        <span className="card-list__chip card-list__chip--small" style={{ '--card-color': item.card?.color }} aria-hidden="true" />
                      )}
                      {details.join(' · ')}
                    </span>
                  </div>
                  <span className="order__result">{formatIn(item.amount, item.currency)}</span>
                </li>
              )
            })}
          </ul>
        </section>

        <div className="drawer__footer">
          <p className="modal__hint">
            {income ? (
              <>
                Los ingresos se cambian desde el <a href="/">gestor de gastos</a>.
              </>
            ) : (
              <>
                Los gastos de tarjeta cuentan por la cuota que vence en el mes y se cambian desde{' '}
                <a href="/credit-card">Tarjetas de crédito</a>; los demás, desde el <a href="/">gestor de gastos</a>.
              </>
            )}
          </p>
        </div>
      </aside>
    </div>
  )
}
