import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { useCloseOnEscape } from '../../hooks/useCloseOnEscape.js'
import { fetchCclOn } from '../../services/dolarApi.js'
import { currentBalance } from '../../utils/accounts.js'
import { formatARS, formatUSD } from '../../utils/format.js'
import { localDay } from '../../utils/validation.js'

const money = (value, currency) => (currency === 'USD' ? `US${formatUSD(value)}` : formatARS(value))
const round = (value) => Math.round(value * 100) / 100
const currentBalanceOrZero = (...args) => currentBalance(...args) ?? 0

// What a transfer with a side in the portfolio loads there (transferTransactions in
// utils/accounts.js), by the part it leaves and the part it goes into.
const describeSide = (leaves, enters, usd) => {
  const dollars = usd > 0 ? `US${formatUSD(usd)}` : 'esos dólares'
  if (leaves === 'stock' && enters === 'crypto') return `una compra de USDT por ${dollars}, pagada con el efectivo`
  if (leaves === 'crypto' && enters === 'stock') return `una venta de USDT por ${dollars}, que pasa al efectivo`
  if (enters === 'crypto') return `una compra de USDT por ${dollars}`
  if (enters === 'stock') return `un depósito de ${dollars} en el efectivo`
  if (leaves === 'crypto') return `una venta de USDT por ${dollars} y su retiro`
  return `un retiro de ${dollars} del efectivo`
}

// Moves money from one account to another, or edits `editing`. `accounts` are all of them and
// `transfers` the ones saved and `entries` what else went through them, to know what the account
// it leaves has (`linked`: what the ones tied to the portfolio are worth). Between accounts in
// different currencies it also asks what arrived (pesos that bought dollars); `rate` (pesos
// per dollar, or null) only suggests it, and `rateName` says which dollar it is. `onSubmit` gets the whole transfer and throws with
// the reason when it can't be saved. A new one starts leaving `fromId`, or the first account.
// With a side tied to the portfolio, the transfer also loads the deposit, the withdrawal or the
// USDT there: the form says which, and between two accounts in pesos asks how many dollars it
// is in the portfolio (`usd`), suggested at the CCL of its day.
export default function TransferModal({
  editing = null,
  fromId,
  accounts,
  transfers,
  entries,
  linked,
  rate,
  rateName = 'oficial',
  onSubmit,
  onClose,
}) {
  const startsFrom = editing?.fromId ?? fromId ?? accounts[0].id
  const [form, setForm] = useState(() => ({
    fromId: startsFrom,
    toId: editing?.toId ?? accounts.find((account) => account.id !== startsFrom).id,
    amount: editing ? String(editing.amount) : '',
    received: editing?.received === undefined ? '' : String(editing.received),
    usd: editing?.usd === undefined ? '' : String(editing.usd),
    date: editing?.date ?? localDay(),
  }))
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const pressedBackdrop = useRef(false)
  useCloseOnEscape(onClose)

  const from = accounts.find((account) => account.id === form.fromId)
  const to = accounts.find((account) => account.id === form.toId)
  const exchanges = from.currency !== to.currency
  // What the account it leaves has, without this transfer when it is being edited (0 for one
  // tied to the portfolio in pesos while its dollar has no rate).
  const available = currentBalanceOrZero(
    from,
    transfers.filter((transfer) => transfer.id !== editing?.id),
    entries,
    linked,
  )
  const amount = Number(form.amount)
  const received = Number(form.received)
  // What the amount is in the other currency at today's dollar, as a guide.
  const suggested =
    exchanges && rate && amount > 0 ? round(from.currency === 'ARS' ? amount / rate : amount * rate) : null
  // The pesos each dollar ended up costing.
  const paidRate =
    exchanges && amount > 0 && received > 0 ? (from.currency === 'ARS' ? amount / received : received / amount) : null

  // The side in the portfolio, which is in dollars: between two accounts in pesos the form
  // asks how many they are.
  const tied = Boolean(from.portfolio || to.portfolio) && from.portfolio !== to.portfolio
  const asksUsd = tied && from.currency === 'ARS' && to.currency === 'ARS'
  const usd = Number(form.usd)
  const portfolioUsd = from.currency === 'USD' ? amount : to.currency === 'USD' ? received : usd
  // The CCL of the day of the transfer, the dollar the portfolio counts its pesos at: a guide.
  const [ccl, setCcl] = useState(null)
  useEffect(() => {
    if (!asksUsd || !form.date) return undefined
    let current = true
    setCcl(null)
    fetchCclOn(form.date).then(
      (value) => current && setCcl(value),
      () => {},
    )
    return () => {
      current = false
    }
  }, [asksUsd, form.date])
  const suggestedUsd = asksUsd && ccl && amount > 0 ? round(amount / ccl) : null

  const update = (field) => (event) => setForm((prev) => ({ ...prev, [field]: event.target.value }))
  // Choosing the account on the other side swaps the two, so they are never the same one.
  const choose = (field, other) => (event) =>
    setForm((prev) => ({
      ...prev,
      [field]: event.target.value,
      [other]: event.target.value === prev[other] ? prev[field] : prev[other],
    }))

  const submit = async (event) => {
    event.preventDefault()
    if (!(amount > 0)) return setError('Poné cuánto se transfiere.')
    if (amount > available) return setError(`No alcanza: ${from.name} tiene ${money(available, from.currency)}.`)
    if (exchanges && !(received > 0)) return setError(`Poné cuánto llegó a ${to.name}.`)
    if (asksUsd && !(usd > 0)) return setError('Poné cuántos dólares son en el portfolio.')
    if (!form.date || form.date > localDay()) return setError('La fecha no puede ser futura.')

    setError('')
    setSaving(true)
    try {
      await onSubmit({
        id: editing?.id ?? crypto.randomUUID(),
        date: form.date,
        fromId: form.fromId,
        toId: form.toId,
        // Cents at most.
        amount: round(amount),
        ...(exchanges && { received: round(received) }),
        ...(asksUsd && { usd: round(usd) }),
      })
    } catch (saveError) {
      setError(saveError.message)
      setSaving(false)
    }
  }

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        pressedBackdrop.current = event.target === event.currentTarget
      }}
      onClick={(event) => pressedBackdrop.current && event.target === event.currentTarget && onClose()}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="transfer-modal-title">
        <div className="modal__header">
          <h3 id="transfer-modal-title">{editing ? 'Editar transferencia' : 'Transferir entre cuentas'}</h3>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        <form className="modal__form" onSubmit={submit}>
          <div className="modal__row">
            <label>
              Desde
              <select value={form.fromId} onChange={choose('fromId', 'toId')}>
                {accounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Hacia
              <select value={form.toId} onChange={choose('toId', 'fromId')}>
                {accounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="modal__row">
            <label>
              {exchanges ? `Sale (${from.currency})` : `Monto (${from.currency})`}
              <input
                type="number"
                step="any"
                min="0"
                placeholder="0"
                value={form.amount}
                onChange={update('amount')}
                autoFocus
              />
            </label>
            {exchanges && (
              <label>
                Llega ({to.currency})
                <input
                  type="number"
                  step="any"
                  min="0"
                  placeholder={suggested === null ? '0' : String(suggested)}
                  value={form.received}
                  onChange={update('received')}
                />
              </label>
            )}
          </div>
          <p className="modal__hint">
            {from.name} tiene {money(available, from.currency)}.
            {paidRate !== null && ` Queda a ${formatARS(paidRate)} por dólar.`}
            {paidRate === null && suggested !== null && ` Al dólar ${rateName} serían ${money(suggested, to.currency)}.`}
          </p>
          {asksUsd && (
            <label>
              {to.portfolio ? 'Dólares que entran al portfolio (USD)' : 'Dólares que salen del portfolio (USD)'}
              <input
                type="number"
                step="any"
                min="0"
                placeholder={suggestedUsd === null ? '0' : String(suggestedUsd)}
                value={form.usd}
                onChange={update('usd')}
              />
            </label>
          )}
          {tied && (
            <p className="modal__hint">
              {asksUsd && suggestedUsd !== null && !(usd > 0) && `Al CCL de ese día serían US${formatUSD(suggestedUsd)}. `}
              En el <a href="/portfolio">portfolio</a> se carga {describeSide(from.portfolio, to.portfolio, portfolioUsd)}. Se cambia o
              se borra desde esta transferencia.
            </p>
          )}

          <label>
            Fecha
            <input type="date" max={localDay()} value={form.date} onChange={update('date')} />
          </label>

          {error && <p className="modal__error">{error}</p>}

          <div className="modal__actions">
            <button type="button" className="ghost-button" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="add-button" disabled={saving}>
              {saving ? 'Guardando…' : 'Guardar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
