import { formatARS } from '../../utils/format.js'

// The monthly spending limit: the user's own budget for the cards, apart from the limit the
// bank gives each one. `progress` comes from `spendingProgress` (null while no limit is set:
// then there is nothing to show) and `month` is how the month reads ("dic 26"). The line
// fills with what was bought this month and turns red once it is over. It is set, changed
// and removed from the cards' settings (ManageCardsModal).
export default function SpendingLimit({ progress, month }) {
  if (!progress) return null

  const { spent, limit, share, left, over } = progress
  const percent = Math.round((spent / limit) * 100)

  return (
    <section className={`card spending-limit${over ? ' is-over' : ''}`}>
      <div className="spending-limit__row">
        <span
          className="label"
          title="Lo que compraste este mes con todas las tarjetas: cada compra cuenta entera, aunque sea en cuotas"
        >
          Límite de gasto de {month}
        </span>
        <span className="spending-limit__amounts">
          <strong>{formatARS(spent)}</strong> <span className="muted">de {formatARS(limit)}</span>
          <span className={over ? 'down' : 'muted'}>
            {over ? `Te pasaste por ${formatARS(-left)}` : `Quedan ${formatARS(left)}`}
          </span>
        </span>
      </div>
      <div className="spending-limit__bar" role="img" aria-label={`${percent}% del límite de gasto de ${month}`}>
        <span style={{ width: `${share}%` }} />
      </div>
    </section>
  )
}
