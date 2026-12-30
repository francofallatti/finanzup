import { usedShare } from '../../utils/cards.js'
import { formatARS, formatMonth } from '../../utils/format.js'

const monthLabel = (month) => formatMonth(new Date(`${month}-15T12:00`))

function overText({ compared, overCount }) {
  if (compared === 0) return 'Sin ingresos para comparar'
  if (overCount === 0) return compared === 1 ? 'No se pasó' : `No se pasó en ${compared} meses`
  return `Se pasó en ${overCount} de ${compared} ${compared === 1 ? 'mes' : 'meses'}`
}

// How each part of the budget went in the last months (`history`, from budgetHistory): a row
// per part and a column per month, with what it took, what it was worth and a bar, red when
// it went over. Clicking a month shows it on the screen (`onPick`); `month` is the one there.
export default function BudgetHistory({ history, month, onPick }) {
  return (
    <section className="budget-history" aria-label="Historia de las partes">
      <h3>Historia de las partes</h3>
      <div className="budget-history__scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">Parte</th>
              {history.months.map((each) => (
                <th key={each.month} scope="col">
                  <button
                    type="button"
                    className="budget-history__month"
                    aria-pressed={each.month === month}
                    title="Ver este mes"
                    onClick={() => onPick(each.month)}
                  >
                    {monthLabel(each.month)}
                    {each.open && ' (en curso)'}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {history.groups.map((group) => (
              <tr key={group.id}>
                <th scope="row">
                  <span className="budget-history__name">
                    <span className="budget-group__dot" style={{ background: group.color }} />
                    {group.name}
                  </span>
                  <span className={group.overCount > 0 ? 'down' : 'muted'}>{overText(group)}</span>
                  <span className="muted">Promedio {formatARS(group.average)}</span>
                </th>
                {group.points.map((point) => (
                  <td key={point.month}>
                    <strong className={point.over ? 'down' : undefined}>{formatARS(point.spent)}</strong>
                    <span className="muted">{point.budgeted === null ? 'sin ingresos' : `de ${formatARS(point.budgeted)}`}</span>
                    {point.budgeted !== null && (
                      <div className={`budget-group__bar${point.over ? ' is-over' : ''}`}>
                        <span
                          style={{
                            width: `${usedShare(point.spent, point.budgeted)}%`,
                            background: point.over ? undefined : group.color,
                          }}
                        />
                      </div>
                    )}
                    {point.over && <span className="down">+{formatARS(point.spent - point.budgeted)}</span>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="modal__hint">
        Cada mes va contra tus partes de hoy, sobre lo que tenías disponible ese mes.
        {history.months.some(({ open }) => open) && ' El mes en curso no entra en el promedio ni en la cuenta de los que se pasaron.'}
      </p>
    </section>
  )
}
