import PesosTradeFields from './PesosTradeFields.jsx'
import UsdTradeFields from './UsdTradeFields.jsx'
import { formatQuantity, formatUSD } from '../../utils/format.js'
import { STABLECOIN } from '../../utils/portfolio.js'

// The fields of a buy or a sale: the currency it is entered in (a stock can be in pesos:
// `canUsePesos`, `inPesos`), its numbers (`usd` and `pesos` are the props of
// UsdTradeFields and PesosTradeFields) and how it settles: what a buy is paid with
// (`funding`) and, for crypto that can settle in USDT (`canUseUsdt`), what a sale is
// collected in (`proceeds`).
export default function TradeFields({
  form,
  update,
  choose,
  canUsePesos,
  inPesos,
  usd,
  pesos,
  funding,
  proceeds,
  canUseUsdt,
  cashBalance,
  usdtHeld,
}) {
  return (
    <>
      {canUsePesos && (
        <div className="field">
          Precio en
          <div className="segmented segmented--full" role="group" aria-label="Moneda de la orden">
            <button type="button" aria-pressed={!inPesos} onClick={choose('priceIn', 'usd')}>
              Dólares
            </button>
            <button type="button" aria-pressed={inPesos} onClick={choose('priceIn', 'ars')}>
              Pesos (Argentina)
            </button>
          </div>
        </div>
      )}

      {inPesos ? (
        <PesosTradeFields form={form} update={update} {...pesos} />
      ) : (
        <UsdTradeFields form={form} update={update} {...usd} />
      )}

      {form.type === 'buy' && (
        <div className="field">
          Pagar con
          <div className="segmented segmented--full" role="group" aria-label="Origen de la plata">
            <button type="button" aria-pressed={funding === 'cash'} onClick={choose('funding', 'cash')}>
              Efectivo USD ({formatUSD(cashBalance)})
            </button>
            {canUseUsdt && (
              <button type="button" aria-pressed={funding === 'usdt'} onClick={choose('funding', 'usdt')}>
                {STABLECOIN} ({formatQuantity(usdtHeld)})
              </button>
            )}
            <button type="button" aria-pressed={funding === 'external'} onClick={choose('funding', 'external')}>
              Plata nueva
            </button>
          </div>
        </div>
      )}

      {form.type === 'sell' && canUseUsdt && (
        <div className="field">
          Recibir en
          <div className="segmented segmented--full" role="group" aria-label="Destino de la plata">
            <button type="button" aria-pressed={proceeds === 'cash'} onClick={choose('proceeds', 'cash')}>
              Efectivo USD
            </button>
            <button type="button" aria-pressed={proceeds === 'usdt'} onClick={choose('proceeds', 'usdt')}>
              {STABLECOIN}
            </button>
          </div>
        </div>
      )}
    </>
  )
}
