import { derivedField } from '../../utils/transactionForm.js'

// A buy or a sale in dollars: quantity, price and total are tied (the two typed last stay
// and the third is calculated, `setTrade(role, value)`), plus the fee. `sellAll` is how much
// "Vender todo" fills in (0: no button).
export default function UsdTradeFields({ form, update, setTrade, sellAll }) {
  const derived = derivedField(form)
  const note = (role) => (derived === role ? ' · calculado' : '')
  const typed = (role) => (event) => setTrade(role, event.target.value)

  return (
    <>
      <div className="modal__row">
        <div className="field">
          <span className="field__label">
            Cantidad{note('quantity')}
            {/* Closing a position sells all of it: no need to type the leftover decimals. */}
            {sellAll > 0 && (
              <button type="button" className="field__action" onClick={() => setTrade('quantity', String(sellAll))}>
                Vender todo
              </button>
            )}
          </span>
          <input
            type="number"
            step="any"
            min="0"
            aria-label="Cantidad"
            value={form.quantity}
            onChange={typed('quantity')}
            required
          />
        </div>
        <label>
          Precio unitario (USD){note('price')}
          <input type="number" step="any" min="0" value={form.price} onChange={typed('price')} required />
        </label>
      </div>

      <div className="modal__row">
        <label>
          Total (USD){note('total')}
          <input type="number" step="any" min="0" value={form.total} onChange={typed('total')} />
        </label>
        <label>
          Comisión (USD, opcional)
          <input type="number" step="any" min="0" value={form.fee} onChange={update('fee')} />
        </label>
      </div>

      <p className="modal__hint">
        Cantidad, precio y total van atados: completá dos y el otro se calcula. El total no incluye la comisión.
      </p>
    </>
  )
}
