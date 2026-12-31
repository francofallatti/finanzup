import { Pencil, Trash2 } from 'lucide-react'
import ConfirmButton from '../ConfirmButton.jsx'
import { usedShare } from '../../utils/cards.js'
import { formatARS, formatIn, formatMonth } from '../../utils/format.js'

const monthLabel = (month) => formatMonth(new Date(`${month}-15T12:00`))

// How the saving goes against its goal (`progress`, from savingProgress), and what it takes
// to get there. `budgeted` is what the part is worth per month.
export function GoalPace({ progress, budgeted, currency }) {
  const { reached, late, left, by, needed, arrives } = progress
  if (reached) return <p className="budget-group__left up">Objetivo alcanzado</p>
  const missing = formatIn(left, currency)
  if (late) return <p className="budget-group__left down">Ya es {monthLabel(by)} y faltan {missing}</p>
  if (needed !== null && needed > budgeted) {
    return (
      <p className="budget-group__left down">
        Faltan {missing}. Para llegar a {monthLabel(by)} hacen falta {formatARS(needed)} por mes: {formatARS(needed - budgeted)} más.
      </p>
    )
  }
  return (
    <p className="budget-group__left">
      Faltan {missing}
      {arrives && (
        <>
          . Con {formatARS(budgeted)} por mes <span className={by ? 'up' : undefined}>llegás para {monthLabel(arrives)}</span>
          {by && by !== arrives && `, antes de ${monthLabel(by)}`}
        </>
      )}
    </p>
  )
}

// A part of the budget for saving: how much of what it is worth was saved in the month and,
// with a goal, how far it is (`progress`, null when there is nothing to show). `account` is
// the one it is filled from (undefined when it is gone). `when` says where the month stands:
// 'past', 'now' or 'next'. `estimate` is, for the one that saves what is left, what the month
// going on will leave (null when it is not known).
export default function SavingGroup({ group, account, progress, currency, when, estimate, onEdit, onDelete }) {
  const rest = group.saving.since !== undefined
  // What is left is known when the month is over: until then it is an estimate.
  const amount = rest && when !== 'past' ? estimate : group.spent
  const missing = Math.round((group.budgeted - (amount ?? 0)) * 100) / 100
  return (
    <article className="budget-group">
      <div className="budget-group__header">
        <span className="budget-group__dot" style={{ background: group.color }} />
        <h4>{group.name}</h4>
        <span className="muted">Ahorro</span>
        <button type="button" className="order__delete order__edit" aria-label={`Editar ${group.name}`} onClick={onEdit}>
          <Pencil size={16} />
        </button>
        <ConfirmButton className="order__delete" ariaLabel={`Quitar ${group.name}`} confirmLabel="¿Quitar?" onConfirm={onDelete}>
          <Trash2 size={16} />
        </ConfirmButton>
      </div>

      <p className="budget-group__amounts">
        <strong>{amount === null ? '—' : formatARS(amount)}</strong>
        <span className="muted">
          {' '}
          de {formatARS(group.budgeted)}
          {group.percent !== undefined && ` (${group.percent}% del ingreso)`}
        </span>
      </p>
      <div className="budget-group__bar">
        <span style={{ width: `${usedShare(amount ?? 0, group.budgeted)}%`, background: group.color }} />
      </div>
      {amount !== null && when !== 'next' && (
        <p className={`budget-group__left${missing <= 0 ? ' up' : ''}`}>
          {rest && when === 'now' && 'Si el mes termina como viene, '}
          {missing > 0
            ? `${when === 'past' ? 'Faltaron' : rest ? 'faltan' : 'Faltan'} ${formatARS(missing)}`
            : `${rest && when === 'now' ? 'llegás' : 'Llegaste'} a lo del mes${missing < 0 ? `, con ${formatARS(-missing)} de más` : ''}`}
        </p>
      )}
      <p className="modal__hint">
        {rest
          ? 'Se llena con lo que no gastás en el mes.'
          : account
            ? `Se llena con lo que pasás a ${account.name}.`
            : 'Su cuenta ya no está: editala y elegí otra.'}
      </p>

      {progress && (
        <div className="budget-group__goal" role="group" aria-label={`Objetivo de ${group.name}`}>
          <p className="budget-group__goal-title">
            <span>Objetivo{progress.by && ` para ${monthLabel(progress.by)}`}</span>
            <span>
              <strong>{formatIn(progress.saved, currency)}</strong> de {formatIn(progress.goal, currency)}
            </span>
          </p>
          <div className="budget-group__bar">
            <span style={{ width: `${progress.share}%`, background: group.color }} />
          </div>
          <GoalPace progress={progress} budgeted={group.budgeted} currency={currency} />
        </div>
      )}
    </article>
  )
}
