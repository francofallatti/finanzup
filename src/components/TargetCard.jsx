import { Scale } from 'lucide-react'
import { KIND_LABELS, targetPart } from './targetParts.js'
import { useMoney } from '../hooks/useMoney.js'

// Closer than this to its target (in points), a part counts as on it.
const TOLERANCE = 0.5

const formatShare = (value) => `${value.toFixed(1)}%`
const formatDrift = (value) => `${value > 0 ? '+' : '−'}${Math.abs(value).toFixed(1)} pts`

// The target allocation next to what is held: `balance` comes from `rebalance` (null
// without a target) and `catalog` gives each asset its color. Each part shows what it is
// today against its target, how far it is and the trade that brings it back; under them,
// how much new money does the same without selling.
export default function TargetCard({ balance, catalog, onEdit }) {
  const money = useMoney()

  if (!balance) {
    return (
      <section className="card target target--empty">
        <Scale size={18} aria-hidden="true" />
        <p>
          <strong>Asignación objetivo.</strong>{' '}
          <span className="muted">
            Definí cuánto querés tener en cada parte (por ejemplo 60% acciones y 40% cripto) y mirá cuánto se desvió y
            qué comprar para volver.
          </span>
        </p>
        <button type="button" className="ghost-button target__edit" onClick={onEdit}>
          Definir
        </button>
      </section>
    )
  }

  const { kind, rows, contribution } = balance
  const partOf = (key) => targetPart(kind, key, catalog)
  const onTarget = rows.every((row) => Math.abs(row.drift) < TOLERANCE)

  return (
    <section className="card target">
      <div className="card__header">
        <h3>
          Asignación objetivo <span className="card__scope">· {KIND_LABELS[kind].toLowerCase()}</span>
        </h3>
        <button type="button" className="ghost-button target__edit" onClick={onEdit}>
          Editar
        </button>
      </div>

      <ul className="target__rows">
        {rows.map((row) => {
          const { label, color } = partOf(row.key)
          const off = Math.abs(row.drift) >= TOLERANCE
          return (
            <li key={row.key} className="target__row">
              <span className="target__name">
                <span className="budget-group__dot" style={{ background: color }} />
                {label}
              </span>
              <div className="target__bar" title={`Hoy ${formatShare(row.share)}, objetivo ${formatShare(row.target)}`}>
                <span style={{ width: `${Math.min(row.share, 100)}%`, background: color }} />
                <i style={{ left: `${Math.min(row.target, 100)}%` }} />
              </div>
              <span className="target__share">
                {formatShare(row.share)} <span className="muted">de {formatShare(row.target)}</span>
              </span>
              <span className={`target__drift${off ? ' is-off' : ''}`}>{off ? formatDrift(row.drift) : 'En objetivo'}</span>
              <span className="target__trade">
                {off && `${row.trade > 0 ? 'Comprar' : 'Vender'} ${money.format(Math.abs(row.trade))}`}
              </span>
            </li>
          )
        })}
      </ul>

      {onTarget ? (
        <p className="chart__note">Todo está a menos de {TOLERANCE} puntos de su objetivo.</p>
      ) : contribution ? (
        <p className="chart__note">
          Sin vender nada: aportando <strong>{money.format(contribution.amount)}</strong> vuelve al objetivo
          {contribution.buys.length > 0 &&
            ` (${contribution.buys.map((buy) => `${partOf(buy.key).label} ${money.format(buy.amount)}`).join(' · ')})`}
          .
        </p>
      ) : (
        <p className="chart__note">
          Hay algo que no tiene parte en el objetivo: para volver hay que venderlo, comprar solo no alcanza.
        </p>
      )}
    </section>
  )
}
