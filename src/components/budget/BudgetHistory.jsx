import { useEffect, useRef } from 'react'
import { usedShare } from '../../utils/cards.js'
import { formatARS, formatMonth } from '../../utils/format.js'

const monthLabel = (month) => formatMonth(new Date(`${month}-15T12:00`))

function overText({ compared, count, saving }) {
  if (compared === 0) return 'Nada para comparar'
  if (saving) return `Llegó en ${count} de ${compared} ${compared === 1 ? 'mes' : 'meses'}`
  if (count === 0) return compared === 1 ? 'No se pasó' : `No se pasó en ${compared} meses`
  return `Se pasó en ${count} de ${compared} ${compared === 1 ? 'mes' : 'meses'}`
}

// All a part took in the months that are over, against all it was worth in them.
function Total({ total, saving }) {
  if (!total) return <td className="muted">—</td>
  const left = Math.round((total.budgeted - total.spent) * 100) / 100
  const word = saving ? (left > 0 ? 'faltaron' : 'de más') : left > 0 ? 'sin usar' : 'de más'
  const tone = left === 0 ? 'muted' : saving ? (left < 0 ? 'up' : 'muted') : left < 0 ? 'down' : 'up'
  return (
    <td>
      <strong>{formatARS(total.spent)}</strong>
      <span className="muted">de {formatARS(total.budgeted)}</span>
      <span className={tone}>{left === 0 ? 'Justo' : `${formatARS(Math.abs(left))} ${word}`}</span>
    </td>
  )
}

// How each part of the budget went in the last months (`history`, from budgetHistory): a row
// per part and a column per month, with what it took, what it was worth and a bar, red when
// it went over; the parts for saving, with what was saved. Clicking a month shows it on the screen (`onPick`); `month` is the one there.
// `whole` is the version of the statistics: it has as many months as they ask for, so the names
// stay in sight while they scroll (it starts on the last ones), and a column with the total of
// each part. `actions` goes by the title.
export default function BudgetHistory({ history, month, onPick, whole = false, actions = null }) {
  const scroller = useRef(null)
  const count = history.months.length
  useEffect(() => {
    if (whole && scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth
  }, [whole, count])
  return (
    <section className={`budget-history${whole ? ' budget-history--whole' : ''}`} aria-label="Historia de las partes">
      <div className="budget-history__header">
        <h3>{whole ? 'Historia del presupuesto' : 'Historia de las partes'}</h3>
        {actions}
      </div>
      <div className="budget-history__scroll" ref={scroller}>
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
              {whole && <th scope="col">En total</th>}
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
                  <span className={group.count > 0 && !group.saving ? 'down' : 'muted'}>{overText(group)}</span>
                  {group.average !== null && <span className="muted">Promedio {formatARS(group.average)}</span>}
                </th>
                {group.points.map((point, index) => (point === null ? (
                  <td key={history.months[index].month} className="muted" title="Ese mes no estaba">
                    —
                  </td>
                ) : (
                  <td key={point.month}>
                    <strong className={point.over ? 'down' : point.met ? 'up' : undefined}>
                      {point.spent === null ? '—' : formatARS(point.spent)}
                    </strong>
                    <span className="muted">{point.budgeted === null ? 'sin ingresos' : `de ${formatARS(point.budgeted)}`}</span>
                    {point.budgeted !== null && (
                      <div className={`budget-group__bar${point.over ? ' is-over' : ''}`}>
                        <span
                          style={{
                            width: `${usedShare(point.spent ?? 0, point.budgeted)}%`,
                            background: point.over ? undefined : group.color,
                          }}
                        />
                      </div>
                    )}
                    {point.over && <span className="down">+{formatARS(point.spent - point.budgeted)}</span>}
                  </td>
                )))}
                {whole && <Total total={group.total} saving={group.saving} />}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="modal__hint">
        Cada mes va contra las partes que tenía, sobre lo que tenías disponible ese mes.
        {history.months.some(({ open }) => open) &&
          ` El mes en curso no entra en el promedio${whole ? ', en el total' : ''} ni en la cuenta de los que se pasaron.`}
      </p>
    </section>
  )
}
