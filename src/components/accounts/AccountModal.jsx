import { useRef, useState } from 'react'
import { X } from 'lucide-react'
import ColorPicker from '../ColorPicker.jsx'
import CategoryIcon from '../categories/CategoryIcon.jsx'
import IconField from '../categories/IconField.jsx'
import IconPickerModal from '../categories/IconPickerModal.jsx'
import { useCloseOnEscape } from '../../hooks/useCloseOnEscape.js'
import { DEFAULT_ACCOUNT_ICON, transfersNet } from '../../utils/accounts.js'
import { ICON_GROUPS } from '../../utils/categories.js'
import { pickColor } from '../../utils/colors.js'

// The icons at hand in the form: the ones about money. The rest are in "Más".
const ACCOUNT_ICONS = ICON_GROUPS[0].icons.slice(0, 11)

// Adds an account, or edits `editing`: its name, the currency it is in, how much it has, its
// icon and color, and whether it is money set aside. `accounts` are all of them (a name can't
// repeat) and `transfers` the ones between them: the balance it shows and asks for is what the
// account has, and what it saves is that without what its transfers moved. `onSubmit` gets
// the whole account and throws with the reason when it can't be saved.
export default function AccountModal({ editing = null, accounts, transfers, onSubmit, onClose }) {
  // What the transfers of the account add to the balance loaded by hand.
  const moved = editing ? transfersNet(transfers, editing.id) : 0
  // Their amounts are in its currency, so it stays.
  const hasTransfers =
    editing !== null && transfers.some((transfer) => transfer.fromId === editing.id || transfer.toId === editing.id)
  const [form, setForm] = useState(() => ({
    name: editing?.name ?? '',
    currency: editing?.currency ?? 'ARS',
    balance: editing ? String(Math.round((editing.balance + moved) * 100) / 100) : '',
    icon: editing?.icon ?? DEFAULT_ACCOUNT_ICON,
    color: editing?.color ?? pickColor(`account-${accounts.length}`, accounts.map((account) => account.color)),
    reserved: editing?.reserved ?? false,
  }))
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [pickingIcon, setPickingIcon] = useState(false)
  const pressedBackdrop = useRef(false)
  // While the whole list of icons is open it takes the form's place; Escape only goes back to the form.
  useCloseOnEscape(pickingIcon ? () => setPickingIcon(false) : onClose)

  const update = (field) => (event) => setForm((prev) => ({ ...prev, [field]: event.target.value }))

  const submit = async (event) => {
    event.preventDefault()
    const name = form.name.trim()
    const balance = form.balance.trim() === '' ? 0 : Number(form.balance)
    if (!name) return setError('Ponele un nombre a la cuenta.')
    if (accounts.some((account) => account.id !== editing?.id && account.name.trim().toLowerCase() === name.toLowerCase())) {
      return setError('Ya hay una cuenta con ese nombre.')
    }
    if (!Number.isFinite(balance) || balance < 0) return setError('El saldo tiene que ser un número, 0 o más.')

    setError('')
    setSaving(true)
    try {
      await onSubmit({
        id: editing?.id ?? crypto.randomUUID(),
        name,
        color: form.color,
        icon: form.icon,
        currency: form.currency,
        // Cents at most.
        balance: Math.round((balance - moved) * 100) / 100,
        ...(form.reserved && { reserved: true }),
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

          <div className="modal__row">
            <label>
              Moneda
              <select
                value={form.currency}
                onChange={update('currency')}
                disabled={hasTransfers}
                title={hasTransfers ? 'No se puede cambiar: la cuenta tiene transferencias en esta moneda' : undefined}
              >
                <option value="ARS">Pesos</option>
                <option value="USD">Dólares</option>
              </select>
            </label>
            <label>
              Saldo ({form.currency})
              <input type="number" step="any" min="0" placeholder="0" value={form.balance} onChange={update('balance')} />
            </label>
          </div>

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
