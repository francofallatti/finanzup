import AssetPicker from '../AssetPicker.jsx'
import AmountField from './AmountField.jsx'

// The fields of an income: how it was paid (`payout`: cash, the asset itself or another
// one, `payoutAsset`) and how much. Like type and asset, how it was paid stays fixed while
// `editing`.
export default function IncomeFields({
  form,
  update,
  choose,
  editing,
  asset,
  assets,
  payout,
  paidInKind,
  payoutAsset,
  onSelectPayoutAsset,
}) {
  return (
    <>
      {!editing && (
        <div className="field">
          Recibir en
          <div className="segmented segmented--full" role="group" aria-label="Forma de cobro">
            <button type="button" aria-pressed={payout === 'cash'} onClick={choose('payout', 'cash')}>
              Efectivo USD
            </button>
            <button type="button" aria-pressed={payout === 'asset'} onClick={choose('payout', 'asset')}>
              {asset?.symbol ?? 'El activo'}
            </button>
            <button type="button" aria-pressed={payout === 'other'} onClick={choose('payout', 'other')}>
              Otro activo
            </button>
          </div>
        </div>
      )}

      {!editing && payout === 'other' && (
        <div className="field">
          Activo recibido
          <AssetPicker catalog={assets} selected={payoutAsset} onSelect={onSelectPayoutAsset} />
        </div>
      )}

      {paidInKind ? (
        <label>
          Cantidad recibida
          <input type="number" step="any" min="0" value={form.quantity} onChange={update('quantity')} required />
        </label>
      ) : (
        <AmountField form={form} update={update} />
      )}
    </>
  )
}
