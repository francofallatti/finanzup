import { useRef, useState } from 'react'
import { X } from 'lucide-react'
import ColorPicker from '../ColorPicker.jsx'
import CategoryIcon from '../categories/CategoryIcon.jsx'
import IconField from '../categories/IconField.jsx'
import IconPickerModal from '../categories/IconPickerModal.jsx'
import { useCloseOnEscape } from '../../hooks/useCloseOnEscape.js'
import { DEFAULT_ACCOUNT_ICON, PORTFOLIO_DOLLARS, PORTFOLIO_LINKS } from '../../utils/accounts.js'
import { ICON_GROUPS } from '../../utils/categories.js'
import { pickColor } from '../../utils/colors.js'
import { formatARS, formatUSD } from '../../utils/format.js'

// The icons at hand in the form: the ones about money. The rest are in "Más".
const ACCOUNT_ICONS = ICON_GROUPS[0].icons.slice(0, 11)

// Adds an account, or edits `editing`: its name, the currency it is in, how much it has, its
// icon and color, whether it is money set aside, and how much it is meant to get to (`goal`,
// optional, in its currency). `accounts` are all of them (a name can't
// repeat). `moved` is what the movements of the account (its transfers, the payments made
// from it, its income and expenses) add to the balance loaded by hand: the balance it shows and asks for is what the
// account has, and what it saves is that without `moved`. With `inUse` (it has movements,
// whose amounts are in its currency) the currency stays. Instead of a balance loaded by
// hand, the account can take it from a part of the portfolio ("De dónde sale el saldo"):
// `linked` is what each part is worth now, in dollars, with today's rates (`linked.rates`).
// In pesos it also asks at which dollar it counts. Each part goes in one account only, and
// the balance it had by hand is kept for when it is untied.
// `onSubmit` gets the whole account and throws with the reason when it can't be saved.
export default function AccountModal({ editing = null, accounts, moved = 0, inUse = false, linked = {}, onSubmit, onClose }) {
  const [form, setForm] = useState(() => ({
    name: editing?.name ?? '',
    currency: editing?.currency ?? 'ARS',
    balance: editing ? String(Math.round((editing.balance + moved) * 100) / 100) : '',
    icon: editing?.icon ?? DEFAULT_ACCOUNT_ICON,
    color: editing?.color ?? pickColor(`account-${accounts.length}`, accounts.map((account) => account.color)),
    reserved: editing?.reserved ?? false,
    goal: editing?.goal ? String(editing.goal) : '',
    portfolio: editing?.portfolio ?? '',
    dollar: editing?.dollar ?? PORTFOLIO_DOLLARS[0].key,
  }))
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [pickingIcon, setPickingIcon] = useState(false)
  const pressedBackdrop = useRef(false)
  // While the whole list of icons is open it takes the form's place; Escape only goes back to the form.
  useCloseOnEscape(pickingIcon ? () => setPickingIcon(false) : onClose)

  const update = (field) => (event) => setForm((prev) => ({ ...prev, [field]: event.target.value }))
  // The account each part of the portfolio is already in, if it is another one.
  const holderOf = (key) => accounts.find((account) => account.id !== editing?.id && account.portfolio === key)
  // What the part of the portfolio it is tied to is worth, in the currency of the account:
  // null in pesos while its dollar has no rate.
  const inPesos = form.currency === 'ARS'
  const dollarRate = linked.rates?.[form.dollar]
  const linkedUsd = linked[form.portfolio] ?? 0
  const linkedValue = inPesos ? (dollarRate ? formatARS(linkedUsd * dollarRate) : '—') : `US${formatUSD(linkedUsd)}`

  const submit = async (event) => {
    event.preventDefault()
    const name = form.name.trim()
    const balance = form.balance.trim() === '' ? 0 : Number(form.balance)
    if (!name) return setError('Ponele un nombre a la cuenta.')
    if (accounts.some((account) => account.id !== editing?.id && account.name.trim().toLowerCase() === name.toLowerCase())) {
      return setError('Ya hay una cuenta con ese nombre.')
    }
    if (!form.portfolio && (!Number.isFinite(balance) || balance < 0)) {
      return setError('El saldo tiene que ser un número, 0 o más.')
    }

    const goal = form.goal.trim() === '' ? null : Number(form.goal)
    if (goal !== null && !(Number.isFinite(goal) && goal > 0)) {
      return setError('El objetivo tiene que ser un número mayor a 0, o quedar vacío.')
    }

    setError('')
    setSaving(true)
    try {
      await onSubmit({
        id: editing?.id ?? crypto.randomUUID(),
        name,
        color: form.color,
        icon: form.icon,
        currency: form.currency,
        // Cents at most. Tied to the portfolio, it keeps the one it had by hand.
        balance: form.portfolio ? (editing?.balance ?? 0) : Math.round((balance - moved) * 100) / 100,
        ...(form.reserved && { reserved: true }),
        ...(goal !== null && { goal: Math.round(goal * 100) / 100 }),
        ...(form.portfolio && { portfolio: form.portfolio }),
        ...(form.portfolio && inPesos && { dollar: form.dollar }),
      })
    } catch (saveError) {
      setError(saveError.message)
      setSaving(false)
    }
  }

  if (pickingIcon) {
    return (
      <IconPickerModal
        selected={form.icon}
        onSelect={(icon) => {
          setForm((prev) => ({ ...prev, icon }))
          setPickingIcon(false)
        }}
        onClose={() => setPickingIcon(false)}
      />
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
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="account-modal-title">
        <div className="modal__header">
          <h3 id="account-modal-title">{editing ? 'Editar cuenta' : 'Agregar cuenta'}</h3>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        <form className="modal__form" onSubmit={submit}>
          <label>
            Nombre
            <input
              type="text"
              value={form.name}
              onChange={update('name')}
              placeholder="Banco, dólares, cripto, fondo de emergencia…"
              autoFocus
            />
          </label>

          <label>
            De dónde sale el saldo
            <select value={form.portfolio} onChange={update('portfolio')}>
              <option value="">Lo cargo a mano</option>
              {PORTFOLIO_LINKS.map(({ key, label }) => {
                const holder = holderOf(key)
                return (
                  <option key={key} value={key} disabled={Boolean(holder)}>
                    Del portfolio: {label.toLowerCase()}
                    {holder && ` (ya está en ${holder.name})`}
                  </option>
                )
              })}
            </select>
          </label>

          <div className="modal__row">
            <label>
              Moneda
              <select
                value={form.currency}
                onChange={update('currency')}
                disabled={inUse}
                title={inUse ? 'No se puede cambiar: la cuenta tiene movimientos en esta moneda' : undefined}
              >
                <option value="ARS">Pesos</option>
                <option value="USD">Dólares</option>
              </select>
            </label>
            <label>
              Saldo ({form.currency})
              {form.portfolio ? (
                <input type="text" value={linkedValue} disabled />
              ) : (
                <input type="number" step="any" min="0" placeholder="0" value={form.balance} onChange={update('balance')} />
              )}
            </label>
          </div>
          {form.portfolio && inPesos && (
            <label>
              A qué dólar se pasa a pesos
              <select value={form.dollar} onChange={update('dollar')}>
                {PORTFOLIO_DOLLARS.map(({ key, label }) => (
                  <option key={key} value={key}>
                    {label}
                    {key === 'ccl' && ' (el del portfolio)'}
                    {linked.rates?.[key] ? ` · ${formatARS(linked.rates[key])}` : ''}
                  </option>
                ))}
              </select>
            </label>
          )}
          {form.portfolio && (
            <p className="modal__hint">
              El saldo es lo que vale hoy esa parte del portfolio{inPesos && ', al dólar elegido de hoy,'} y se actualiza
              solo con las cotizaciones.
              {inPesos && !dollarRate && ' Todavía no hay cotización de ese dólar.'}
            </p>
          )}

          <IconField
            value={form.icon}
            icons={ACCOUNT_ICONS}
            onChange={(icon) => setForm((prev) => ({ ...prev, icon }))}
            onMore={() => setPickingIcon(true)}
          />

          <div className="field">
            Color
            <ColorPicker inline value={form.color} onChange={(color) => setForm((prev) => ({ ...prev, color }))} />
          </div>

          <div className="category-preview">
            <CategoryIcon icon={form.icon} color={form.color} />
            <span>{form.name.trim() || 'Vista previa'}</span>
          </div>

          <label className="account-reserved">
            <input
              type="checkbox"
              checked={form.reserved}
              onChange={(event) => setForm((prev) => ({ ...prev, reserved: event.target.checked }))}
            />
            <span>Es plata reservada, que no pienso tocar</span>
          </label>
          <p className="modal__hint">
            Una cuenta reservada (un fondo de emergencia, un ahorro) suma en el total, pero no en lo disponible.
          </p>

          <label>
            Objetivo ({form.currency}, opcional)
            <input
              type="number"
              step="any"
              min="0"
              placeholder="Sin objetivo"
              value={form.goal}
              onChange={update('goal')}
            />
          </label>
          <p className="modal__hint">
            A cuánto querés llegar en esta cuenta. Su tarjeta muestra una barra con lo que ya tiene y cuánto falta.
          </p>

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
