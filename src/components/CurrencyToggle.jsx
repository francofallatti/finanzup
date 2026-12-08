import { formatARS, formatDateTime } from '../utils/format.js'

// Picks the display currency: dollars, or pesos at a dollar of `rates` (null until they
// load): the CCL one, unless `kind` and its `name` say another ('official', "oficial").
// Amounts in pesos wait in dollars until the rate arrives.
export default function CurrencyToggle({ currency, rates, failed, onChange, kind = 'ccl', name = 'CCL' }) {
  const rateLabel = () => {
    if (rates?.[kind]) return `Dólar ${name} ${formatARS(rates[kind])}`
    return failed || rates ? `No se pudo cargar el dólar ${name}` : `Cargando dólar ${name}…`
  }

  return (
    <div className="currency-toggle">
      <div className="segmented" role="group" aria-label="Moneda">
        <button type="button" aria-pressed={currency === 'USD'} onClick={() => onChange('USD')}>
          USD
        </button>
        <button type="button" aria-pressed={currency === 'ARS'} onClick={() => onChange('ARS')}>
          ARS
        </button>
      </div>
      {currency === 'ARS' && (
        <span title={rates ? `Venta, actualizado el ${formatDateTime(rates.updatedAt)}` : undefined}>{rateLabel()}</span>
      )}
    </div>
  )
}
