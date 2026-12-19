import { useMemo, useRef, useState } from 'react'
import { Upload, X } from 'lucide-react'
import { useCloseOnEscape } from '../../hooks/useCloseOnEscape.js'
import { cardNetwork } from '../../utils/cards.js'
import { activeCategories, categoriesOfKind, categoryTree, normalizeText } from '../../utils/categories.js'
import { formatIn, formatIsoDate, formatPesosAndDollars } from '../../utils/format.js'
import { learnPattern } from '../../utils/merchants.js'
import { readStatement, statementDates, statementDrafts } from '../../utils/statementImport.js'

// Why a row is not loaded, or is left unticked.
const STATUS_NOTES = {
  imported: 'Ya importado',
  similar: 'Parecido a uno cargado',
  // Written down by hand in the expense manager (`similarIn: 'movements'`).
  movements: 'Parecido a un gasto del gestor de gastos',
  future: 'Fecha futura',
}

const cents = (amount) => Math.round(amount * 100)

// Imports the statement of a card from the PDF of the bank: reads the file (`readFile`, which
// gives its text as the PDF places it), shows each purchase with the description and the
// category it would be saved with, both editable, and loads the ticked ones.
// `movements` are the ones of the expense manager: a purchase already written down there by
// hand starts unticked, as one loaded by hand on the card does (statementDrafts).
// A row that looks like one already loaded (`similar`) starts unticked: the one there is stays.
// Ticked, the one of the statement takes its place, and the one there is is deleted, unless
// "Conservar los dos" is chosen on the row; two buttons above the table do it for all of them.
// `onImport({ card, expenses, statements, learned, replaced })` saves them: `statements` are the
// real dates the statement brings, `learned` the descriptions typed over a text of the
// statement (`{ name, pattern }`), to keep for the next one, and `replaced` what the ticked
// rows take the place of (`{ expenses, movements }`: the ids of the card expenses and of the
// movements of the expense manager to delete).
export default function StatementImportModal({
  cards,
  expenses,
  movements = [],
  merchants,
  categories,
  today,
  initialCardId,
  readFile,
  onImport,
  onClose,
}) {
  const pressedBackdrop = useRef(false)
  const fileInput = useRef(null)
  useCloseOnEscape(onClose)

  const [cardId, setCardId] = useState(initialCardId ?? cards[0]?.id)
  // The statement read from the file: `{ name, statement }`.
  const [file, setFile] = useState(null)
  // What was changed by hand, by the id of each draft: `{ description?, categoryId?, picked? }`.
  const [edits, setEdits] = useState({})
  const [remember, setRemember] = useState(true)
  const [reading, setReading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const card = cards.find((item) => item.id === cardId)
  const offered = useMemo(() => categoryTree(categoriesOfKind(activeCategories(categories), 'expense')), [categories])
  const drafts = useMemo(
    () => (file && card ? statementDrafts(file.statement, { card, expenses, movements, merchants, categories, today }) : []),
    [file, card, expenses, movements, merchants, categories, today],
  )
  const dates = useMemo(() => (file && card ? statementDates(file.statement, card) : []), [file, card])

  const chooseFile = async (event) => {
    const [chosen] = event.target.files
    event.target.value = ''
    if (!chosen) return
    setError('')
    setReading(true)
    try {
      const statement = readStatement(await readFile(chosen))
      // The card of the statement, when only one of them is of its brand.
      const sameNetwork = cards.filter((item) => cardNetwork(item) === statement.network)
      if (statement.network && sameNetwork.length === 1) setCardId(sameNetwork[0].id)
      setFile({ name: chosen.name, statement })
      setEdits({})
    } catch (readError) {
      setFile(null)
      setError(readError.message)
    } finally {
      setReading(false)
    }
  }

  const rows = drafts.map((draft) => {
    const edit = edits[draft.expense.id] ?? {}
    const blocked = draft.status === 'imported' || draft.status === 'future'
    const similar = draft.status === 'similar'
    const picked = !blocked && (edit.picked ?? (draft.status === 'new' && !draft.row.tax))
    return {
      ...draft,
      blocked,
      similar,
      // Ticked, one that looks like one already loaded takes its place, unless both are kept.
      replaces: similar && picked && !edit.keepBoth,
      // A tax starts unticked: some are paid and some are given back.
      picked,
      description: edit.description ?? draft.expense.description,
      categoryId: edit.categoryId ?? draft.expense.categoryId ?? '',
    }
  })
  const change = (id, changes) => setEdits((prev) => ({ ...prev, [id]: { ...prev[id], ...changes } }))

  const picked = rows.filter((row) => row.picked)
  const similarRows = rows.filter((row) => row.similar)
  const replacing = rows.filter((row) => row.replaces)
  const replacedIn = (where) => replacing.filter((row) => row.similarIn === where).map((row) => row.similarTo.id)
  const replaced = { expenses: replacedIn('cards'), movements: replacedIn('movements') }
  // The ones that look like one already loaded, all at once: the statement's in their place, or none.
  const keepAll = (fromStatement) =>
    setEdits((prev) => ({
      ...prev,
      ...Object.fromEntries(
        similarRows.map((row) => [row.expense.id, { ...prev[row.expense.id], picked: fromStatement, keepBoth: false }]),
      ),
    }))
  const unnamed = picked.some((row) => !row.description.trim())
  // Every expense goes in a category: the ticked rows that still have none hold the import.
  const unfiled = picked.filter((row) => !row.categoryId).length
  const blocker = unnamed
    ? 'Algún consumo elegido no tiene descripción'
    : unfiled > 0
      ? unfiled === 1
        ? 'A un consumo elegido le falta la categoría'
        : `A ${unfiled} consumos elegidos les falta la categoría`
      : ''
  // What the ticked rows add up to on this statement, to compare with its total.
  const sum = (currency) => picked.reduce((total, row) => total + cents(row.row[currency] ?? 0), 0) / 100

  // The descriptions typed over a text of the statement that no merchant has yet.
  const learned = []
  let known = merchants
  for (const row of rows) {
    const name = row.description.trim()
    if (!row.picked || !name || normalizeText(name) === normalizeText(row.row.text)) continue
    if (row.merchant && normalizeText(row.merchant.name) === normalizeText(name)) continue
    const result = learnPattern(known, { id: `learn-${learned.length}`, name, pattern: row.row.text })
    if (!result) continue
    known = result.merchants
    learned.push({ name, pattern: row.row.text })
  }

  const submit = async () => {
    setError('')
    setSaving(true)
    try {
      await onImport({
        card,
        expenses: picked.map(({ expense, description, categoryId }) => {
          const { categoryId: _proposed, ...rest } = expense
          return { ...rest, description: description.trim(), categoryId }
        }),
        statements: dates,
        learned: remember ? learned : [],
        replaced,
      })
    } catch (importError) {
      setError(importError.message)
      setSaving(false)
    }
  }

  const skipped = file?.statement.skipped ?? []
  // "Elegir todos" leaves alone the ones that look like one already loaded: they have their own buttons.
  const pickable = rows.filter((row) => !row.blocked && !row.similar)
  const allPicked = pickable.length > 0 && pickable.every((row) => row.picked)
  const pickAll = (value) =>
    setEdits((prev) => ({
      ...prev,
      ...Object.fromEntries(pickable.map((row) => [row.expense.id, { ...prev[row.expense.id], picked: value }])),
    }))
  const replacedCount = replacing.length
  const replacedNote = [
    replaced.movements.length > 0 &&
      `${replaced.movements.length} del gestor de gastos`,
    replaced.expenses.length > 0 && `${replaced.expenses.length} cargado${replaced.expenses.length === 1 ? '' : 's'} a mano en la tarjeta`,
  ]
    .filter(Boolean)
    .join(' y ')

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        pressedBackdrop.current = event.target === event.currentTarget
      }}
      onClick={(event) => pressedBackdrop.current && event.target === event.currentTarget && onClose()}
    >
      <div className="modal modal--import" role="dialog" aria-modal="true" aria-labelledby="import-title">
        <div className="modal__header">
          <h3 id="import-title">Importar resumen</h3>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        <div className="import">
          <p className="modal__hint">
            Lee el PDF del resumen (Visa o Mastercard del Banco Galicia) y carga sus consumos. El archivo no sale de tu
            compu. Los impuestos y las percepciones vienen sin tildar: elegí cuáles cargar. Una devolución viene en negativo y resta. Cada consumo elegido necesita su categoría.
          </p>

          <div className="import__source">
            <input ref={fileInput} type="file" accept=".pdf,application/pdf" hidden onChange={chooseFile} />
            <button type="button" className="ghost-button" disabled={reading} onClick={() => fileInput.current.click()}>
              <Upload size={16} /> {reading ? 'Leyendo…' : file ? 'Elegir otro archivo…' : 'Elegir archivo…'}
            </button>
            <label className="import__card">
              Tarjeta
              <select value={cardId} onChange={(event) => setCardId(event.target.value)}>
                {cards.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {file && (
            <>
              <p className="import__file">
                <strong>{file.name}</strong>
                {file.statement.closing && (
                  <>
                    {' '}
                    · cerró el {formatIsoDate(file.statement.closing)}
                    {file.statement.due && ` y vence el ${formatIsoDate(file.statement.due)}`}
                  </>
                )}
              </p>

              {similarRows.length > 0 && (
                <div className="import__similar" role="group" aria-label="Los parecidos a gastos ya cargados">
                  <span>
                    {similarRows.length === 1
                      ? 'Un consumo se parece a un gasto que ya cargaste.'
                      : `${similarRows.length} consumos se parecen a gastos que ya cargaste.`}{' '}
                    ¿Con cuál te quedás?
                  </span>
                  <button type="button" className="ghost-button" onClick={() => keepAll(true)}>
                    Con los del resumen
                  </button>
                  <button type="button" className="ghost-button" onClick={() => keepAll(false)}>
                    Con los que ya están
                  </button>
                </div>
              )}

              <div className="table-wrapper import__rows">
                <table className="import-table">
                  <thead>
                    <tr>
                      <th>
                        <input
                          type="checkbox"
                          aria-label="Elegir todos"
                          checked={allPicked}
                          onChange={(event) => pickAll(event.target.checked)}
                        />
                      </th>
                      <th>Fecha</th>
                      <th>Descripción</th>
                      <th>Categoría</th>
                      <th>Cuota</th>
                      <th className="num">Monto</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => {
                      const { expense, row: line } = row
                      const currency = expense.currency ?? 'ARS'
                      return (
                        <tr key={expense.id} className={row.picked ? undefined : 'import-table__row--off'}>
                          <td>
                            <input
                              type="checkbox"
                              aria-label={`Importar ${line.text}`}
                              checked={row.picked}
                              disabled={row.blocked}
                              onChange={(event) => change(expense.id, { picked: event.target.checked })}
                            />
                          </td>
                          <td>{formatIsoDate(expense.date)}</td>
                          <td>
                            <input
                              type="text"
                              aria-label={`Descripción de ${line.text}`}
                              value={row.description}
                              disabled={row.blocked}
                              onChange={(event) => change(expense.id, { description: event.target.value })}
                            />
                            <span className="import-table__note">
                              {line.text}
                              {line.tax && <em> · Impuesto</em>}
                              {(line.usd ?? line.pesos) < 0 && <em> · Devolución</em>}
                              {STATUS_NOTES[row.status] && (
                                <em>
                                  {' '}
                                  · {STATUS_NOTES[row.similarIn === 'movements' ? 'movements' : row.status]}
                                  {row.similarTo &&
                                    `: «${row.similarTo.description}» (${formatIn(row.similarTo.amount, row.similarTo.currency ?? 'ARS')}${
                                      row.similarIn === 'movements' ? ` · ${formatIsoDate(row.similarTo.date)}` : ''
                                    })`}
                                </em>
                              )}
                            </span>
                            {row.similar && row.picked && (
                              <select
                                className="import-table__keep"
                                aria-label={`Qué hacer con «${row.similarTo.description}»`}
                                value={row.replaces ? 'replace' : 'both'}
                                onChange={(event) => change(expense.id, { keepBoth: event.target.value === 'both' })}
                              >
                                <option value="replace">
                                  Borrar «{row.similarTo.description}»{row.similarIn === 'movements' ? ' del gestor' : ''} y quedarme con este
                                </option>
                                <option value="both">Conservar los dos</option>
                              </select>
                            )}
                            {row.similar && !row.picked && (
                              <span className="import-table__note">Te quedás con el que ya está</span>
                            )}
                          </td>
                          <td>
                            <select
                              aria-label={`Categoría de ${line.text}`}
                              className={row.picked && !row.categoryId ? 'is-missing' : undefined}
                              value={row.categoryId}
                              disabled={row.blocked}
                              onChange={(event) => change(expense.id, { categoryId: event.target.value })}
                            >
                              <option value="">Elegí una categoría</option>
                              {offered.map((category) => (
                                <option key={category.id} value={category.id}>
                                  {category.parentId ? `↳ ${category.name}` : category.name}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td>{line.installment ? `${line.installment.number}/${line.installment.count}` : '—'}</td>
                          <td
                            className="num"
                            title={line.installment ? `Total de la compra: ${formatIn(expense.amount, currency)}` : undefined}
                          >
                            {formatIn(line.usd ?? line.pesos, currency)}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              <p className="import__total">
                {picked.length} de {rows.length} consumos elegidos · {formatPesosAndDollars(sum('pesos'), sum('usd'))} en
                este resumen
              </p>
              {dates.length > 0 && (
                <p className="modal__hint">
                  Carga también en {card.name} las fechas que trae el resumen:{' '}
                  {dates
                    .map(({ closing, due }) => `cierre el ${formatIsoDate(closing)} y vencimiento el ${formatIsoDate(due)}`)
                    .join('; ')}
                  .
                </p>
              )}
              {skipped.length > 0 && (
                <p className="modal__hint">
                  No se importan:{' '}
                  {skipped.map((line) => `${line.text} (${formatPesosAndDollars(line.pesos ?? 0, line.usd ?? 0)})`).join(', ')}.
                </p>
              )}
              {learned.length > 0 && (
                <label className="import__remember">
                  <input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} />
                  Recordar {learned.length === 1 ? 'la descripción que cambié' : `las ${learned.length} descripciones que cambié`}{' '}
                  para el próximo resumen
                </label>
              )}
            </>
          )}

          {replacedCount > 0 && (
            <p className="modal__hint import__blocker">
              Se borra{replacedCount === 1 ? '' : 'n'} {replacedCount === 1 ? 'un gasto ya cargado' : `${replacedCount} gastos ya cargados`}{' '}
              ({replacedNote}): los reemplazan los del resumen.
            </p>
          )}
          {file && picked.length > 0 && blocker && <p className="modal__hint import__blocker">{blocker}: completala para importar.</p>}
          {error && <p className="modal__error">{error}</p>}

          <div className="modal__actions">
            <button type="button" className="ghost-button" onClick={onClose}>
              Cancelar
            </button>
            <button
              type="button"
              className="add-button"
              disabled={picked.length === 0 || Boolean(blocker) || saving}
              title={blocker || undefined}
              onClick={submit}
            >
              {saving
                ? 'Importando…'
                : `Importar ${picked.length} ${picked.length === 1 ? 'consumo' : 'consumos'}${
                    replacedCount > 0 ? ` y borrar ${replacedCount}` : ''
                  }`}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
