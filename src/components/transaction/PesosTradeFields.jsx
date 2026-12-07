import { formatARS, formatQuantity, formatUSD } from '../../utils/format.js'
import { ARS_TRADE, derivedField } from '../../utils/transactionForm.js'

// A buy or a sale of a stock entered in pesos, the way the Argentine broker shows it: units
// (CEDEARs or local shares, `unitsLabel`), price and total in pesos (tied, like in dollars:
// `setTrade(role, value)`), the fee, the ratio and the CCL of the day. `sellAll` is how many
// units "Vender todo" fills in (0: no button). `converted` is what it comes to in shares and
// dollars (`{ quantity, price }`), shown once it can be worked out.
export default function PesosTradeFields({
  form,
  update,
  setTrade,
  unitsLabel,
  ratioText,
  ccl,
  cclStatus,
  sellAll,
  converted,
  symbol,
}) {
  const derived = derivedField(form, ARS_TRADE)
  const note = (role) => (derived === role ? ' · calculado' : '')
  const typed = (role) => (event) => setTrade(role, event.target.value)

  return (
    <>
      <div className="modal__row">
        <div className="field">
          <span className="field__label">
            {unitsLabel}
            {note('quantity')}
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
            aria-label={unitsLabel}
            value={form.units}
            onChange={typed('quantity')}
            required
          />
        </div>
        <label>
          Precio unitario (ARS){note('price')}
          <input type="number" step="any" min="0" value={form.arsPrice} onChange={typed('price')} required />
        </label>
      </div>

      <div className="modal__row">
        <label>
          Total (ARS){note('total')}
          <input type="number" step="any" min="0" value={form.arsTotal} onChange={typed('total')} />
        </label>
        <label>
          Comisión (ARS, opcional)
          <input type="number" step="any" min="0" value={form.arsFee} onChange={update('arsFee')} />
        </label>
      </div>

      <div className="modal__row">
        <label>
          Ratio (por acción)
          <input type="number" step="any" min="0" value={ratioText} onChange={update('ratio')} required />
        </label>
        <label>
          Dólar CCL
          <input
            type="number"
            step="any"
            min="0"
            value={form.ccl}
            placeholder={cclStatus === 'loading' ? 'Cargando…' : ''}
            onChange={update('ccl')}
            required
          />
        </label>
      </div>

      {cclStatus === 'failed' && <p className="modal__hint">No se pudo traer el dólar CCL de ese día: cargalo a mano.</p>}
      {converted.quantity > 0 && converted.price > 0 && (
        <p className="modal__hint">
          Son {formatQuantity(converted.quantity)} {symbol} a {formatUSD(converted.price)} por acción (dólar CCL{' '}
          {formatARS(ccl)}).
        </p>
      )}
      <p className="modal__hint">
        El precio es el de cada unidad, no lo que pagaste: eso va en el total, y el precio se calcula.
      </p>
    </>
  )
}
