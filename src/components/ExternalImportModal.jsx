import { Fragment, useMemo, useRef, useState } from 'react'
import { Upload, X } from 'lucide-react'
import { listed } from './backupTexts.js'
import { useCardDollars } from '../hooks/useCardDollars.js'
import { useCloseOnEscape } from '../hooks/useCloseOnEscape.js'
import { APP_NAME } from '../screens.js'
import { accountEntries, currentBalance } from '../utils/accounts.js'
import { accountPayments } from '../utils/cards.js'
import { categoryLabel, categoryTree, KIND_LABELS } from '../utils/categories.js'
import {
  IGNORE,
  NEW,
  buildImport,
  canCreateAccount,
  countByStatus,
  exportSpan,
  importDrafts,
  importNet,
  inRange,
  missingMapping,
  offeredAccounts,
  offeredCategories,
  readExport,
  suggestMapping,
} from '../utils/externalImport.js'
import { formatIn, formatIsoDate, formatMonth } from '../utils/format.js'
import { localDay } from '../utils/validation.js'
import { readXlsx } from '../utils/xlsx.js'

const readSheets = async (file) => readXlsx(new Uint8Array(await file.arrayBuffer()))

const STEPS = ['Categorías y tags', 'Cuentas', 'Revisar e importar']
const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`
const monthName = (month) => formatMonth(new Date(`${month}-15T12:00`))
const toCents = (amount) => Math.round(amount * 100)

// How an account is left: with the history on top of what it has, as it is today, or with
// an amount typed in.
const HISTORY = 'history'
const TODAY = 'today'
const CUSTOM = 'custom'

// Imports the history of another expense manager, from the settings: the file, the days of it
// to bring (all of them, to start with), and then three views. Which category of the app each category of the file is (every one has to have one),
// and each tag inside it (it can follow its category); which account each account is (or that
// it is left out); and what it will load: what each account is left with, to choose, and the
// expenses that look like one there already (of a card, or loaded by hand), unticked for the
// person to decide, saying which of them would leave their money in no account.
// `current` is what the app has: `{ categories, merchants, accounts, transfers, movements,
// repeating, cards, cardExpenses }`. `onImport` gets what `buildImport` gives and throws with
// the reason when it can't be saved. `readFile` reads the sheets of a file (the tests give
// their own).
export default function ExternalImportModal({ current, onImport, onClose, readFile = readSheets }) {
  const [file, setFile] = useState(null)
  const [mapping, setMapping] = useState(null)
  const [step, setStep] = useState(0)
  // The days to import, `YYYY-MM-DD`: an empty one doesn't limit.
  const [range, setRange] = useState({ from: '', to: '' })
  // The similar ones that were ticked, by id.
  const [picked, setPicked] = useState(() => new Set())
  // How each account is left, by its id: `{ mode, value }` (the ones not here, as `defaultMode`).
  const [balances, setBalances] = useState({})
  const [reading, setReading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  // What there was when the file was read: the import adds to it, and saving it changes
  // `current`, which would turn every draft into one already imported.
  const [base, setBase] = useState(current)
  const fileInput = useRef(null)
  const pressedBackdrop = useRef(false)
  const today = useMemo(() => localDay(), [])
  useCloseOnEscape(onClose)

  const chooseFile = async (event) => {
    const [chosen] = event.target.files
    event.target.value = ''
    if (!chosen) return
    setReading(true)
    try {
      const parsed = readExport(await readFile(chosen))
      setFile({ name: chosen.name, parsed })
      setMapping(suggestMapping(parsed, current))
      setBase(current)
      setRange({ from: '', to: '' })
      setPicked(new Set())
      setBalances({})
      setStep(0)
      setDone('')
      setError('')
    } catch (readError) {
      setError(readError.message)
    } finally {
      setReading(false)
    }
  }

  // The whole file, and the part of it inside the days chosen: the views show only that part.
  const whole = file?.parsed
  const span = useMemo(() => (whole ? exportSpan(whole) : null), [whole])
  const parsed = useMemo(() => (whole ? inRange(whole, range.from, range.to) : undefined), [whole, range])
  const ranged = Boolean(range.from || range.to)
  const empty = Boolean(parsed) && parsed.movements.length + parsed.transfers.length === 0
  const missing = useMemo(() => (parsed ? missingMapping(parsed, mapping) : null), [parsed, mapping])
  // Only worked out on the last view: it goes over every row against every expense of a card.
  const drafts = useMemo(
    () => (parsed && step === 2 ? importDrafts(parsed, mapping, base, today) : null),
    [parsed, mapping, base, today, step],
  )

  // What each account has today, as the accounts screen works it out.
  const { dollars } = useCardDollars(base.cards, base.cardExpenses)
  const entries = useMemo(() => {
    const currencyOf = new Map(base.accounts.map((account) => [account.id, account.currency]))
    return accountEntries(accountPayments(base.cards, base.cardExpenses, today, dollars), base.movements).filter(
      (entry) => currencyOf.get(entry.accountId) === (entry.movement?.currency ?? 'ARS'),
    )
  }, [base, today, dollars])

  // The accounts the import changes (not the ones tied to the portfolio, which have no balance
  // of their own): what each has today, what it would have with the history on top, and what
  // it is left with (`target`, null while the amount typed in is not one).
  const accountRows = useMemo(() => {
    if (!drafts) return []
    const net = importNet(drafts, picked)
    const row = (account, isNew) => {
      const now = isNew ? 0 : currentBalance(account, base.transfers, entries)
      const after = (toCents(now) + toCents(net.get(account.id) ?? 0)) / 100
      const { mode = isNew || now === 0 ? HISTORY : TODAY, value = '' } = balances[account.id] ?? {}
      const typed = value.trim() === '' ? NaN : Number(value.replace(',', '.'))
      const target = mode === HISTORY ? after : mode === TODAY ? now : Number.isFinite(typed) ? typed : null
      return { account, isNew, now, after, mode, value, target }
    }
    return [
      ...base.accounts.filter((account) => !account.portfolio && net.get(account.id)).map((account) => row(account, false)),
      ...drafts.created.accounts.filter((account) => net.has(account.id)).map((account) => row(account, true)),
    ]
  }, [drafts, picked, base, entries, balances])
  const badBalance = accountRows.some(({ target }) => target === null)

  const built = useMemo(() => {
    if (!drafts || badBalance) return null
    const adjust = Object.fromEntries(accountRows.map(({ account, after, target }) => [account.id, (toCents(target) - toCents(after)) / 100]))
    return buildImport(drafts, picked, adjust, base)
  }, [drafts, picked, accountRows, badBalance, base])

  const map = (part, key, value) => setMapping((prev) => ({ ...prev, [part]: { ...prev[part], [key]: value } }))
  const setBalance = (id, change) => setBalances((prev) => ({ ...prev, [id]: { ...prev[id], ...change } }))
  const togglePicked = (id) =>
    setPicked((prev) => {
      const next = new Set(prev)
      if (!next.delete(id)) next.add(id)
      return next
    })

  const submit = async () => {
    setSaving(true)
    try {
      await onImport(built)
      setDone(
        `Listo: se importaron ${plural(built.movements.length, 'movimiento', 'movimientos')} y ${plural(built.transfers.length, 'transferencia', 'transferencias')}. Lo que había quedó guardado en «Copias anteriores».`,
      )
      setError('')
    } catch (importError) {
      setError(importError.message)
    } finally {
      setSaving(false)
    }
  }

  const blocked = empty
    ? 'No hay nada en esas fechas'
    : step === 0 && missing?.categories.length
      ? `Falta elegir ${plural(missing.categories.length, 'categoría', 'categorías')}`
      : step === 1 && missing?.accounts.length
        ? `Falta elegir ${plural(missing.accounts.length, 'cuenta', 'cuentas')}`
        : ''

  const categoryOptions = (kind) =>
    categoryTree(offeredCategories(current.categories, kind)).map((category) => (
      <option key={category.id} value={category.id}>
        {category.parentId ? `↳ ${category.name}` : category.name}
      </option>
    ))

  const renderCategories = () => (
    <>
      <p className="modal__hint">
        Elegí a qué categoría de {APP_NAME} va cada categoría del archivo: todas tienen que tener una. Debajo de cada
        una están sus tags: los movimientos con ese tag pueden ir a otra categoría (por ejemplo, a una subcategoría) o
        seguir la de su categoría.
      </p>
      <div className="table-wrapper import__rows">
        <table className="import-table">
          <thead>
            <tr>
              <th>En el archivo</th>
              <th className="num">Movimientos</th>
              <th>En {APP_NAME}</th>
            </tr>
          </thead>
          <tbody>
            {['expense', 'income'].map((kind) => {
              const rows = parsed.categories.filter((category) => category.kind === kind)
              if (!rows.length) return null
              return (
                <Fragment key={kind}>
                  <tr className="import-table__group">
                    <th colSpan={3}>Categorías de {KIND_LABELS[kind].toLowerCase()}</th>
                  </tr>
                  {rows.map(({ key, name, count }) => (
                    <Fragment key={key}>
                      <tr>
                        <td>{name}</td>
                        <td className="num">{count}</td>
                        <td>
                          <select
                            aria-label={`Categoría para ${name} (${KIND_LABELS[kind].toLowerCase()})`}
                            className={mapping.categories[key] ? undefined : 'import-table__missing'}
                            value={mapping.categories[key]}
                            onChange={(event) => map('categories', key, event.target.value)}
                          >
                            <option value="">Elegir…</option>
                            <option value={NEW}>Crear «{name}»</option>
                            {categoryOptions(kind)}
                          </select>
                        </td>
                      </tr>
                      {parsed.tags
                        .filter((tag) => tag.kind === kind && tag.category === name)
                        .map((tag) => (
                          <tr key={tag.key} className="import-table__sub">
                            <td>
                              ↳ con el tag <strong>{tag.name}</strong>
                            </td>
                            <td className="num">{tag.count}</td>
                            <td>
                              <select
                                aria-label={`Categoría para el tag ${tag.name} en ${name}`}
                                value={mapping.tags[tag.key]}
                                onChange={(event) => map('tags', tag.key, event.target.value)}
                              >
                                <option value="">Seguir la categoría</option>
                                {categoryOptions(kind)}
                              </select>
                            </td>
                          </tr>
                        ))}
                    </Fragment>
                  ))}
                </Fragment>
              )
            })}
          </tbody>
        </table>
      </div>
    </>
  )

  const renderAccounts = () => (
    <>
      <p className="modal__hint">
        Elegí qué cuenta de {APP_NAME} es cada cuenta del archivo, en su misma moneda. Ignorar una deja afuera sus
        movimientos y sus transferencias; dos del archivo pueden ir a la misma cuenta, y lo que se pasaron entre
        ellas no se importa.
      </p>
      <div className="table-wrapper import__rows">
        <table className="import-table">
          <thead>
            <tr>
              <th>En el archivo</th>
              <th className="num">Movimientos y transferencias</th>
              <th>En {APP_NAME}</th>
            </tr>
          </thead>
          <tbody>
            {parsed.accounts.map((source) => (
              <tr key={source.name}>
                <td>
                  {source.name} <span className="muted">({source.currency})</span>
                </td>
                <td className="num">{source.count}</td>
                <td>
                  <select
                    aria-label={`Cuenta para ${source.name}`}
                    className={mapping.accounts[source.name] ? undefined : 'import-table__missing'}
                    value={mapping.accounts[source.name]}
                    onChange={(event) => map('accounts', source.name, event.target.value)}
                  >
                    <option value="">Elegir…</option>
                    {canCreateAccount(source) && <option value={NEW}>Crear «{source.name}»</option>}
                    <option value={IGNORE}>Ignorar: no importar lo de esta cuenta</option>
                    {offeredAccounts(current.accounts, source).map((account) => (
                      <option key={account.id} value={account.id}>
                        {account.name}
                        {account.portfolio ? ' · Portfolio' : ''}
                      </option>
                    ))}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="modal__hint">Con cuánto queda cada cuenta se elige en la vista que sigue.</p>
    </>
  )

  const renderReview = () => {
    const movements = countByStatus(drafts.movements)
    const transfers = countByStatus(drafts.transfers)
    const similar = drafts.movements.filter(({ status }) => status === 'similar')
    const categories = [...base.categories, ...drafts.created.categories]
    const accounts = [...base.accounts, ...drafts.created.accounts]
    const nameOf = (movement) =>
      [
        categories.find((category) => category.id === movement.categoryId),
        accounts.find((account) => account.id === movement.accountId),
      ]
        .map((item, index) => (item && index === 0 ? categoryLabel(item, categories) : item?.name))
        .filter(Boolean)
        .join(' · ')
    const left = [
      movements.imported && `${plural(movements.imported, 'movimiento ya estaba', 'movimientos ya estaban')} de una importación anterior`,
      movements.ignored && `${plural(movements.ignored, 'movimiento es', 'movimientos son')} de una cuenta ignorada`,
      movements.future && `${plural(movements.future, 'movimiento tiene', 'movimientos tienen')} fecha futura`,
      transfers.imported && `${plural(transfers.imported, 'transferencia ya estaba', 'transferencias ya estaban')}`,
      transfers.ignored && `${plural(transfers.ignored, 'transferencia toca', 'transferencias tocan')} una cuenta ignorada`,
      transfers.same && `${plural(transfers.same, 'transferencia queda', 'transferencias quedan')} dentro de una misma cuenta`,
      transfers.invalid && `${plural(transfers.invalid, 'transferencia no dice', 'transferencias no dicen')} cuánto llegó en la otra moneda`,
      transfers.future && `${plural(transfers.future, 'transferencia tiene', 'transferencias tienen')} fecha futura`,
      parsed.skipped && `${plural(parsed.skipped, 'fila no tiene', 'filas no tienen')} fecha, cuenta o monto`,
    ].filter(Boolean)
    const imported = {
      movements: (movements.new ?? 0) + similar.filter(({ movement }) => picked.has(movement.id)).length,
      transfers: transfers.new ?? 0,
    }
    const allPicked = similar.length > 0 && similar.every(({ movement }) => picked.has(movement.id))
    // The ones left out whose money would leave no account.
    const loose = similar.filter(({ movement, similarTo }) => !similarTo.covered && !picked.has(movement.id))
    const looseTotal = ['ARS', 'USD']
      .map((currency) => [currency, loose.filter(({ movement }) => (movement.currency ?? 'ARS') === currency).reduce((sum, { movement }) => sum + toCents(movement.amount), 0) / 100])
      .filter(([, total]) => total > 0)
      .map(([currency, total]) => formatIn(total, currency))

    return (
      <>
        <p className="import__total">
          Se importan <strong>{plural(imported.movements, 'movimiento', 'movimientos')}</strong> y{' '}
          <strong>{plural(imported.transfers, 'transferencia', 'transferencias')}</strong>.
        </p>
        {drafts.created.categories.length > 0 && (
          <p className="modal__hint">Categorías que se crean: {listed(drafts.created.categories.map(({ name }) => name))}.</p>
        )}
        {drafts.created.accounts.length > 0 && (
          <p className="modal__hint">Cuentas que se crean: {listed(drafts.created.accounts.map(({ name }) => name))}.</p>
        )}
        {left.length > 0 && <p className="modal__hint">No se importan: {left.join('; ')}.</p>}

        {accountRows.length > 0 && (
          <>
            <p className="modal__hint">
              Con cuánto queda cada cuenta. «Con la historia» suma lo importado a lo que la cuenta tiene hoy; «Como está
              hoy» deja el monto de hoy y la historia entra por detrás.
            </p>
            <div className="table-wrapper import__rows import__rows--short">
              <table className="import-table">
                <thead>
                  <tr>
                    <th>Cuenta</th>
                    <th className="num">Hoy tiene</th>
                    <th className="num">La importación suma</th>
                    <th>Queda en</th>
                  </tr>
                </thead>
                <tbody>
                  {accountRows.map(({ account, isNew, now, after, mode, value }) => {
                    const money = (amount) => formatIn(amount, account.currency)
                    return (
                      <tr key={account.id}>
                        <td>
                          {account.name}
                          {isNew && <span className="import-table__note">se crea</span>}
                        </td>
                        <td className="num">{isNew ? '—' : money(now)}</td>
                        <td className="num">{money((toCents(after) - toCents(now)) / 100)}</td>
                        <td>
                          <select
                            aria-label={`Con cuánto queda ${account.name}`}
                            value={mode}
                            onChange={(event) => setBalance(account.id, { mode: event.target.value })}
                          >
                            <option value={HISTORY}>Con la historia: {money(after)}</option>
                            {!isNew && <option value={TODAY}>Como está hoy: {money(now)}</option>}
                            <option value={CUSTOM}>Otro monto…</option>
                          </select>
                          {mode === CUSTOM && (
                            <input
                              type="text"
                              inputMode="decimal"
                              aria-label={`Monto con el que queda ${account.name}`}
                              className={`import-table__amount${Number.isFinite(Number(value.replace(',', '.'))) && value.trim() ? '' : ' import-table__missing'}`}
                              placeholder={`Monto en ${account.currency}`}
                              value={value}
                              onChange={(event) => setBalance(account.id, { value: event.target.value })}
                            />
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        {similar.length > 0 && (
          <>
            <p className="modal__hint">
              {plural(similar.length, 'gasto se parece', 'gastos se parecen')} a algo que ya está en {APP_NAME} (un gasto
              de una tarjeta por el mismo monto, cerca de su compra o del pago de su resumen, o un movimiento del
              mismo día). Vienen sin tildar: tildá los que igual querés importar.
            </p>
            {loose.length > 0 && (
              <p className="modal__error">
                {plural(loose.length, 'de los que quedan afuera no sale', 'de los que quedan afuera no salen')} de ninguna
                cuenta ({looseTotal.join(' y ')}): el resumen de su tarjeta ya venció y no tiene un pago hecho desde una
                cuenta, así que esa plata quedaría de más en la cuenta de la que salió.{' '}
                <button
                  type="button"
                  className="link-button"
                  onClick={() => setPicked((prev) => new Set([...prev, ...loose.map(({ movement }) => movement.id)]))}
                >
                  Tildar {loose.length === 1 ? 'ese' : `esos ${loose.length}`}
                </button>
              </p>
            )}
            <div className="table-wrapper import__rows import__rows--mid">
              <table className="import-table">
                <thead>
                  <tr>
                    <th>
                      <input
                        type="checkbox"
                        aria-label="Elegir todos los parecidos"
                        checked={allPicked}
                        onChange={() => setPicked(allPicked ? new Set() : new Set(similar.map(({ movement }) => movement.id)))}
                      />
                    </th>
                    <th>Fecha</th>
                    <th>Del archivo</th>
                    <th className="num">Monto</th>
                    <th>Se parece a</th>
                  </tr>
                </thead>
                <tbody>
                  {similar.map(({ movement, similarTo }) => (
                    <tr key={movement.id} className={picked.has(movement.id) ? undefined : 'import-table__row--off'}>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={`Importar ${movement.description} del ${formatIsoDate(movement.date)}`}
                          checked={picked.has(movement.id)}
                          onChange={() => togglePicked(movement.id)}
                        />
                      </td>
                      <td>{formatIsoDate(movement.date)}</td>
                      <td>
                        {movement.description}
                        <span className="import-table__note">{nameOf(movement)}</span>
                      </td>
                      <td className="num">{formatIn(movement.amount, movement.currency ?? 'ARS')}</td>
                      <td>
                        {similarTo.description}
                        <span className="import-table__note">
                          {formatIsoDate(similarTo.date)} · {formatIn(similarTo.amount, similarTo.currency)}
                          {similarTo.installment && ` · cuota ${similarTo.installment}`}
                          <em> · {similarTo.card ?? 'Gestor de gastos'}</em>
                        </span>
                        {!similarTo.covered && (
                          <span className="import-table__note import-table__note--warn">
                            Sin tildar no sale de ninguna cuenta: el resumen de {monthName(similarTo.month)} no tiene un
                            pago desde una cuenta
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </>
    )
  }

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        pressedBackdrop.current = event.target === event.currentTarget
      }}
      onClick={(event) => pressedBackdrop.current && event.target === event.currentTarget && onClose()}
    >
      <div className="modal modal--import" role="dialog" aria-modal="true" aria-labelledby="external-import-title">
        <div className="modal__header">
          <h3 id="external-import-title">
            Importar de otra app{parsed && !done && ` · ${step + 1} de ${STEPS.length}: ${STEPS[step]}`}
          </h3>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        <div className="import">
          {!done && (
            <div className="import__source">
              <input
                ref={fileInput}
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                hidden
                onChange={chooseFile}
              />
              <button type="button" className="ghost-button" disabled={reading || saving} onClick={() => fileInput.current.click()}>
                <Upload size={16} /> {reading ? 'Leyendo…' : file ? 'Elegir otro archivo…' : 'Elegir archivo…'}
              </button>
              {file ? (
                <span className="import__file">
                  <strong>{file.name}</strong> · {plural(parsed.movements.length, 'movimiento', 'movimientos')} y{' '}
                  {plural(parsed.transfers.length, 'transferencia', 'transferencias')}
                  {ranged && ` de ${whole.movements.length} y ${whole.transfers.length}`}
                </span>
              ) : (
                <span className="import__file muted">
                  El .xlsx que exporta «Gestor de gastos: Ingresos» (hojas Expenses, Income y Transfers). No sale de tu
                  compu.
                </span>
              )}
            </div>
          )}

          {parsed && !done && span && (
            <div className="import__range">
              <label>
                Desde
                <input
                  type="date"
                  min={span.first}
                  max={range.to || span.last}
                  value={range.from}
                  disabled={saving}
                  onChange={(event) => setRange((prev) => ({ ...prev, from: event.target.value }))}
                />
              </label>
              <label>
                Hasta
                <input
                  type="date"
                  min={range.from || span.first}
                  max={span.last}
                  value={range.to}
                  disabled={saving}
                  onChange={(event) => setRange((prev) => ({ ...prev, to: event.target.value }))}
                />
              </label>
              {ranged ? (
                <button type="button" className="link-button" disabled={saving} onClick={() => setRange({ from: '', to: '' })}>
                  Todas las fechas
                </button>
              ) : (
                <span className="muted">
                  El archivo va del {formatIsoDate(span.first)} al {formatIsoDate(span.last)}: sin fechas se importa todo.
                </span>
              )}
            </div>
          )}

          {parsed && !done && !empty && (step === 0 ? renderCategories() : step === 1 ? renderAccounts() : renderReview())}

          {empty && !done && <p className="modal__hint">El archivo no tiene movimientos ni transferencias entre esas fechas.</p>}
          {done && <p className="modal__hint backup__notice">{done}</p>}
          {error && <p className="modal__error">{error}</p>}

          <div className="modal__actions">
            <button type="button" className="ghost-button" onClick={onClose}>
              {done ? 'Cerrar' : 'Cancelar'}
            </button>
            {parsed && !done && step > 0 && (
              <button type="button" className="ghost-button" disabled={saving} onClick={() => setStep(step - 1)}>
                Atrás
              </button>
            )}
            {parsed && !done && (step < 2 || empty) && (
              <button type="button" className="add-button" disabled={Boolean(blocked)} title={blocked || undefined} onClick={() => setStep(step + 1)}>
                {blocked || 'Siguiente'}
              </button>
            )}
            {parsed && !done && !empty && step === 2 && (
              <button
                type="button"
                className="add-button"
                disabled={saving || !built || built.movements.length + built.transfers.length === 0}
                title={built ? undefined : 'Falta el monto con el que queda una cuenta'}
                onClick={submit}
              >
                {saving ? 'Importando…' : built ? `Importar ${plural(built.movements.length, 'movimiento', 'movimientos')}` : 'Falta un monto'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
