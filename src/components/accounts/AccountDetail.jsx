import { useMemo, useState } from 'react'
import { ArrowLeftRight, ChartSpline, Lock, Pencil, Trash2, X } from 'lucide-react'
import ConfirmButton from '../ConfirmButton.jsx'
import CategoryIcon from '../categories/CategoryIcon.jsx'
import { useCloseOnEscape } from '../../hooks/useCloseOnEscape.js'
import { DEFAULT_ACCOUNT_ICON, PORTFOLIO_DOLLARS, PORTFOLIO_LINKS, accountLedger } from '../../utils/accounts.js'
import { formatARS, formatIsoDate, formatMonth, formatUSD, trendClass } from '../../utils/format.js'

// Side panel for an account: what it has, and every movement that changed it (its transfers
// and its `entries`: the payments of card statements made from it and its movements of the
// expense manager), the newest first, each with the balance it left. `accounts` are all of
// them, to name the other side of each transfer; with fewer than two there is nothing to
// transfer. A payment is changed from its card and a movement from the expense manager.
// An account tied to the portfolio has `value`, what its part of it is worth now in the
// currency of the account (null in pesos without the rate of its dollar): that is what it has, and its movements are only listed, without the balance each one left.
export default function AccountDetail({
  account,
  accounts,
  transfers,
  entries,
  value,
  onClose,
  onTransfer,
  onEditTransfer,
  onDeleteTransfer,
}) {
  const [error, setError] = useState('')
  const ledger = useMemo(() => accountLedger(account, transfers, entries), [account, transfers, entries])
  const movements = useMemo(() => [...ledger.movements].reverse(), [ledger])
  useCloseOnEscape(onClose)
  const link = PORTFOLIO_LINKS.find((candidate) => candidate.key === account.portfolio)
  // " · Saldo …" after the date of a movement; nothing in an account tied to the portfolio.
  const balanceNote = (balanceAfter) => (link ? '' : ` · Saldo ${money(balanceAfter)}`)

  const money = (value) => (account.currency === 'USD' ? `US${formatUSD(value)}` : formatARS(value))
  const signed = (value) => `${value < 0 ? '−' : '+'}${money(Math.abs(value))}`
  const nameOf = (id) => accounts.find((candidate) => candidate.id === id)?.name ?? 'una cuenta borrada'

  const remove = async (id) => {
    setError('')
    try {
      await onDeleteTransfer(id)
    } catch (deleteError) {
      setError(deleteError.message)
    }
  }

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
            <CategoryIcon icon={account.icon ?? DEFAULT_ACCOUNT_ICON} color={account.color} />
            <h3 id="drawer-title">{account.name}</h3>
            {account.reserved && (
              <span className="account-badge" title="Suma en el total, pero no en lo disponible">
                <Lock size={11} /> Reservada
              </span>
            )}
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        <div className="drawer__price">
          <strong>{link ? (value === null ? '—' : money(value)) : money(ledger.balance)}</strong>
          <span className="label">{link ? 'en el portfolio, ahora' : 'en la cuenta'}</span>
        </div>
        {link && (
          <p className="modal__hint">
            <ChartSpline size={13} /> El saldo es lo que valen hoy {link.key === 'stock' ? 'las acciones y el efectivo' : 'las cripto'}{' '}
            del <a href="/portfolio">portfolio</a>
            {account.dollar && `, al dólar ${PORTFOLIO_DOLLARS.find((dollar) => dollar.key === account.dollar).label} de hoy`}.
            {value === null && ' Todavía no hay cotización de ese dólar.'} Las transferencias de abajo no lo cambian.
          </p>
        )}

        <dl className="stats">
          <div>
            <dt>Entró</dt>
            <dd>{money(ledger.entered)}</dd>
          </div>
          <div>
            <dt>Salió</dt>
            <dd>{money(ledger.left)}</dd>
          </div>
          {!link && (
            <div>
              <dt title="Lo que tendría la cuenta sin ninguno de sus movimientos: el saldo que se le cargó a mano">
                Saldo cargado
              </dt>
              <dd>{money(account.balance)}</dd>
            </div>
          )}
        </dl>

        {accounts.length > 1 && (
          <div className="drawer__actions">
            <button type="button" className="add-button add-button--small" onClick={onTransfer}>
              <ArrowLeftRight size={14} /> Transferir
            </button>
          </div>
        )}

        <section className="drawer__section">
          <div className="drawer__section-header">
            <h4>Movimientos ({movements.length})</h4>
          </div>

          {error && <p className="modal__error">{error}</p>}

          {movements.length === 0 && <p className="modal__hint">Todavía no entró ni salió nada de esta cuenta.</p>}

          <ul className="orders">
            {movements.map(({ transfer, entry, amount, balanceAfter }) => {
              const incoming = amount > 0
              if (entry) {
                const { payment, movement } = entry
                return (
                  <li key={entry.id} className="order">
                    <span className={`order__type order__type--${incoming ? 'deposit' : 'withdrawal'}`}>
                      {payment ? 'Pago' : incoming ? 'Ingreso' : 'Gasto'}
                    </span>
                    <div className="order__main">
                      <strong>
                        {payment
                          ? `${payment.card.name} · resumen de ${formatMonth(new Date(`${payment.month}-15T12:00`))}`
                          : movement.description}
                      </strong>
                      <span className="order__meta">
                        {formatIsoDate(entry.date)}
                        {balanceNote(balanceAfter)}
                      </span>
                    </div>
                    <span className={`order__result ${trendClass(amount)}`}>{signed(amount)}</span>
                    <span className="order__delete-placeholder" />
                  </li>
                )
              }
              return (
                <li key={transfer.id} className="order">
                  <span className={`order__type order__type--${incoming ? 'deposit' : 'withdrawal'}`}>
                    {incoming ? 'Entró' : 'Salió'}
                  </span>
                  <div className="order__main">
                    <strong>{incoming ? `Desde ${nameOf(transfer.fromId)}` : `Hacia ${nameOf(transfer.toId)}`}</strong>
                    <span className="order__meta">
                      {formatIsoDate(transfer.date)}
                      {balanceNote(balanceAfter)}
                    </span>
                  </div>
                  <span className={`order__result ${trendClass(amount)}`}>{signed(amount)}</span>
                  <div className="order__actions">
                    <button
                      type="button"
                      className="order__edit"
                      aria-label="Editar transferencia"
                      onClick={() => onEditTransfer(transfer)}
                    >
                      <Pencil size={16} />
                    </button>
                    <ConfirmButton
                      className="order__delete"
                      ariaLabel="Borrar transferencia"
                      confirmLabel="¿Borrar?"
                      onConfirm={() => remove(transfer.id)}
                    >
                      <Trash2 size={16} />
                    </ConfirmButton>
                  </div>
                </li>
              )
            })}
          </ul>
        </section>

        <div className="drawer__footer">
          <p className="modal__hint">
            Acá aparecen las transferencias con otras cuentas, los pagos de resúmenes de tarjeta hechos desde esta
            cuenta (se cambian desde la pantalla de tarjetas) y los ingresos y gastos que la nombran (se cambian desde
            el gestor de gastos).
          </p>
        </div>
      </aside>
    </div>
  )
}
