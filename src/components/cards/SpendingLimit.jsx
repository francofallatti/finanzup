import { Target } from 'lucide-react'
import { formatARS } from '../../utils/format.js'

const RADIUS = 30
const LENGTH = 2 * Math.PI * RADIUS

// The monthly spending limit: the user's own budget for the cards, apart from the limit the
// bank gives each one. `progress` comes from `spendingProgress` (null while no limit is set)
// and `month` is how the month reads ("dic 26"). The ring fills with what was bought this
// month and turns red once it is over.
export default function SpendingLimit({ progress, month, onEdit }) {
  if (!progress) {
    return (
      <section className="card target target--empty">
        <Target size={18} aria-hidden="true" />
        <p>
          <strong>Límite de gasto mensual.</strong>{' '}
          <span className="muted">
            Ponete un tope propio para lo que comprás con las tarjetas en el mes, aparte del límite que te da el banco,
            y mirá cuánto llevás.
          </span>
        </p>
        <button type="button" className="ghost-button target__edit" onClick={onEdit}>
          Definir
        </button>
      </section>
    )
  }

  const { spent, limit, share, left, over } = progress
  const percent = Math.round((spent / limit) * 100)

  return (
    <section className={`card spending-limit${over ? ' is-over' : ''}`}>
      <div className="spending-limit__ring" role="img" aria-label={`${percent}% del límite de gasto de ${month}`}>
        <svg viewBox="0 0 72 72" aria-hidden="true">
          <circle cx="36" cy="36" r={RADIUS} />
          <circle cx="36" cy="36" r={RADIUS} strokeDasharray={LENGTH} strokeDashoffset={LENGTH * (1 - share / 100)} />
        </svg>
        <span>{percent}%</span>
      </div>

      <div className="spending-limit__text">
        <span
          className="label"
          title="Lo que compraste este mes con todas las tarjetas: cada compra cuenta entera, aunque sea en cuotas"
        >
          Límite de gasto de {month}
        </span>
        <strong>
          {formatARS(spent)} <span className="muted">de {formatARS(limit)}</span>
        </strong>
        <span className={over ? 'down' : 'muted'}>
          {over ? `Te pasaste por ${formatARS(-left)}` : `Quedan ${formatARS(left)}`}
        </span>
      </div>

      <button type="button" className="ghost-button target__edit" onClick={onEdit}>
        Editar
      </button>
    </section>
  )
}
