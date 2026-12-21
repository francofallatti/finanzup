import { useRef, useState } from 'react'
import { X } from 'lucide-react'
import { useCloseOnEscape } from '../../hooks/useCloseOnEscape.js'
import LearnKeyword from '../categories/LearnKeyword.jsx'
import {
  activeCategories,
  canLearnKeyword,
  categoriesOfKind,
  categoryTree,
  findLearnError,
  suggestCategory,
  toKeyword,
} from '../../utils/categories.js'

const TYPES = [
  { key: 'expense', label: 'Gasto' },
  { key: 'income', label: 'Ingreso' },
]

// Adds a movement, or edits `editing`. `onSubmit` gets the whole movement and throws with
// the reason when it can't be saved; with a keyword to learn for its category, it gets it
// too (`{ learn: { categoryId, keyword } }`). A new one starts as `initialType`, dated `today`.
// `categories` are all of them: the form offers the ones of the movement's type.
// `accounts` are the ones it can leave or go into: a new movement starts with the one the
// last movement was saved with. Both the category and the account have to be chosen, and the
// movement is in the currency of its account. `repeating` says that `editing` was loaded by a
// rule that still repeats; `onSubmit` also gets `repeats`, whether it is to be loaded again
// every month from now on. `copying` is a movement to duplicate: the form starts with all of
// it, and saving adds a new one (not repeating) instead of changing it.
const ACCOUNT_KEY = 'movement-account'
const lastAccount = () => {
  try {
    return localStorage.getItem(ACCOUNT_KEY) ?? ''
  } catch {
    return ''
  }
}

export default function MovementModal({
  categories,
  accounts = [],
  initialType = 'expense',
  editing = null,
  copying = null,
  repeating = false,
  today,
  onSubmit,
  onClose,
}) {
  // What the form starts from: the movement being edited or the one being duplicated.
  const source = editing ?? copying
  const [form, setForm] = useState(() => ({
    type: source?.type ?? initialType,
    date: source?.date ?? today,
    description: source?.description ?? '',
    amount: source ? String(source.amount) : '',
    // A category that no longer exists counts as none: saving clears it from the movement.
    categoryId: categories.some((category) => category.id === source?.categoryId) ? source.categoryId : '',
    // The same goes for an account that is gone.
    accountId: [source ? source.accountId : lastAccount()].find((id) => accounts.some((account) => account.id === id)) ?? '',
    repeats: repeating,
  }))
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const pressedBackdrop = useRef(false)
  useCloseOnEscape(onClose)

  const update = (field) => (event) => setForm((prev) => ({ ...prev, [field]: event.target.value }))
  // The categories are of one kind: changing the type leaves the movement without one.
  // The category follows the description (the keywords of the categories of that type) until
  // one is chosen by hand; a movement being edited keeps the one it has.
  const [picked, setPicked] = useState(source !== null)
  // An archived category is not offered, unless the movement being edited is already in it.
  const offered = activeCategories(categories, source?.categoryId)
  const suggestFor = (description, type) => suggestCategory(description, categoriesOfKind(offered, type))
  const changeType = (type) => {
    if (form.type === type) return
    // The one chosen was of the other type: the description proposes again.
    setPicked(false)
    setByHand(false)
    setForm((prev) => ({ ...prev, type, categoryId: suggestFor(prev.description, type)?.category.id ?? '' }))
  }
  const changeDescription = (event) => {
    const description = event.target.value
    setForm((prev) => ({
      ...prev,
      description,
      ...(!picked && { categoryId: suggestFor(description, prev.type)?.category.id ?? '' }),
    }))
  }
  // Once the category is chosen by hand, the form offers to keep a word of the description
  // as a keyword of it: null until that box is checked, then the text to keep.
  const [byHand, setByHand] = useState(false)
  const [keyword, setKeyword] = useState(null)
  const changeCategory = (event) => {
    setPicked(true)
    setByHand(true)
    setForm((prev) => ({ ...prev, categoryId: event.target.value }))
  }
  const suggested = picked ? null : suggestFor(form.description, form.type)
  const isIncome = form.type === 'income'
  const ofType = categoriesOfKind(offered, form.type)
  const options = categoryTree(ofType)
  const category = ofType.find((candidate) => candidate.id === form.categoryId)
  const learns = byHand && canLearnKeyword(form.description, category, ofType)
  // The amount is in the currency of the account; until one is chosen, in the one it was saved in.
  const account = accounts.find((candidate) => candidate.id === form.accountId)
  const currency = account?.currency ?? source?.currency ?? 'ARS'

  const submit = async (event) => {
    event.preventDefault()
    const description = form.description.trim()
    const amount = Number(form.amount)
    if (!form.date || form.date > today) return setError('La fecha no puede ser futura.')
    if (!(amount > 0)) return setError('El monto debe ser mayor a 0.')
    if (!description) return setError(isIncome ? 'Contá de dónde vino la plata.' : 'Contá en qué fue el gasto.')
    if (!form.categoryId) return setError('Elegí una categoría.')
    if (!form.accountId) return setError('Elegí una cuenta.')
    const learn = learns && keyword !== null ? { categoryId: category.id, keyword: toKeyword(keyword) } : null
    const learnError = learn && findLearnError(learn.keyword, category, categories)
    if (learnError) return setError(learnError)

    setError('')
    setSaving(true)
    try {
      await onSubmit(
        {
          id: editing?.id ?? crypto.randomUUID(),
          date: form.date,
          type: form.type,
          // Cents at most.
          amount: Math.round(amount * 100) / 100,
          description,
          categoryId: form.categoryId,
          accountId: form.accountId,
          ...(currency === 'USD' && { currency }),
        },
        { repeats: form.repeats, ...(learn && { learn }) },
      )
      try {
        localStorage.setItem(ACCOUNT_KEY, form.accountId)
      } catch {
        // Without storage the next movement just starts without an account.
      }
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
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="movement-modal-title">
        <div className="modal__header">
          <h3 id="movement-modal-title">{editing ? 'Editar movimiento' : copying ? 'Duplicar movimiento' : 'Agregar movimiento'}</h3>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        <form className="modal__form" onSubmit={submit}>
          <div className="segmented segmented--full" role="group" aria-label="Tipo de movimiento">
            {TYPES.map((type) => (
              <button key={type.key} type="button" aria-pressed={form.type === type.key} onClick={() => changeType(type.key)}>
                {type.label}
              </button>
            ))}
          </div>

          <div className="modal__row">
            <label>
              Monto ({currency})
              <input type="number" step="any" min="0" value={form.amount} onChange={update('amount')} autoFocus />
            </label>
            <label>
              Fecha
              <input type="date" max={today} value={form.date} onChange={update('date')} required />
            </label>
          </div>

          <label>
            Descripción
            <input
              type="text"
              value={form.description}
              onChange={changeDescription}
              placeholder={isIncome ? 'Sueldo, un trabajo, una venta…' : 'Verdulería, alquiler, un café…'}
            />
          </label>

          <label>
            Categoría
            <select value={form.categoryId} onChange={changeCategory}>
              <option value="">Elegí una categoría</option>
              {options.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.parentId ? `↳ ${category.name}` : category.name}
                </option>
              ))}
            </select>
          </label>
          {suggested && <p className="modal__hint">Sugerida por «{suggested.keyword}», una palabra clave de la categoría.</p>}
          {learns && <LearnKeyword category={category} description={form.description} keyword={keyword} onChange={setKeyword} />}

          <label>
            {isIncome ? 'Entra a la cuenta' : 'Sale de la cuenta'}
            <select value={form.accountId} onChange={update('accountId')}>
              <option value="">Elegí una cuenta</option>
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name} ({account.currency})
                </option>
              ))}
            </select>
          </label>

          <label className="account-reserved">
            <input
              type="checkbox"
              checked={form.repeats}
              onChange={(event) => setForm((prev) => ({ ...prev, repeats: event.target.checked }))}
            />
            <span>Se repite todos los meses ({isIncome ? 'sueldo, una renta' : 'alquiler, expensas, una suscripción'})</span>
          </label>
          {form.repeats && form.date && (
            <p className="modal__hint">
              Se carga solo cada mes, el día {Number(form.date.slice(8))}, con estos datos. Si cambia el monto, editá el
              último: vale para ese y los que vienen, los anteriores no cambian.
            </p>
          )}
          {repeating && !form.repeats && <p className="modal__hint">Deja de cargarse desde ahora. Los que ya están quedan.</p>}

          {/* Nothing to choose from: it is made in its own screen first. */}
          {options.length === 0 && (
            <p className="modal__hint">
              No hay categorías de {isIncome ? 'ingresos' : 'gastos'}: creá una en <a href="/categories">Categorías</a>.
            </p>
          )}
          {accounts.length === 0 && (
            <p className="modal__hint">
              No hay cuentas: creá una en <a href="/accounts">Cuentas</a>.
            </p>
          )}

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
