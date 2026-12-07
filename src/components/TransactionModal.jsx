import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import AssetPicker from './AssetPicker.jsx'
import AmountField from './transaction/AmountField.jsx'
import IncomeFields from './transaction/IncomeFields.jsx'
import SplitFields from './transaction/SplitFields.jsx'
import TradeFields from './transaction/TradeFields.jsx'
import { useCloseOnEscape } from '../hooks/useCloseOnEscape.js'
import { toCatalogAsset } from '../services/assetCatalog.js'
import { fetchCclOn } from '../services/dolarApi.js'
import { fetchStockQuote, getFinnhubKey } from '../services/finnhubQuotes.js'
import { formatQuantity, formatUSD } from '../utils/format.js'
import { STABLECOIN, fromPesos, roundQuantity, toLocalUnits } from '../utils/portfolio.js'
import {
  ARS_TRADE,
  availableHint,
  derivedField,
  emptyForm,
  setTradeField,
  solveTrade,
  toForm,
  transactionHint,
} from '../utils/transactionForm.js'

const TYPES = [
  { key: 'buy', label: 'Compra' },
  { key: 'sell', label: 'Venta' },
  { key: 'deposit', label: 'Depósito' },
  { key: 'withdrawal', label: 'Retiro' },
  { key: 'income', label: 'Renta' },
  { key: 'split', label: 'Split' },
]

// The current local date and time, split the way the date and time inputs hold them.
const now = () => {
  const current = new Date()
  const pad = (number) => String(number).padStart(2, '0')
  return {
    date: `${current.getFullYear()}-${pad(current.getMonth() + 1)}-${pad(current.getDate())}`,
    time: `${pad(current.getHours())}:${pad(current.getMinutes())}`,
  }
}

// Adds a transaction, or edits `editing` (its type and asset stay fixed). The state of the
// form lives here; the fields of each kind of transaction are in components/transaction/
// and what doesn't need React (the tied fields of a trade, the help texts) in
// utils/transactionForm.js.
export default function TransactionModal({
  assets,
  holdings,
  cashBalance,
  initialAsset = null,
  initialType = 'buy',
  editing = null,
  onSubmit,
  onClose,
}) {
  const [asset, setAsset] = useState(initialAsset)
  // Income paid in another asset (staking BTC paid in NEXO): the one received.
  const [payoutAsset, setPayoutAsset] = useState(null)
  // Default to paying with cash only when there is some.
  const defaultFunding = cashBalance > 0 ? 'cash' : 'external'
  const [form, setForm] = useState(() =>
    editing
      ? toForm(editing)
      : emptyForm({
          type: initialType,
          ...now(),
          price: initialAsset ? String(initialAsset.price) : '',
          funding: defaultFunding,
        }),
  )
  const [error, setError] = useState('')
  const [loadingAsset, setLoadingAsset] = useState(false)
  const [saving, setSaving] = useState(false)
  const [cclStatus, setCclStatus] = useState('idle')
  useCloseOnEscape(onClose)
  // A click only closes the modal when it started on the backdrop: selecting text in a
  // field and releasing the mouse outside also ends as a click on the backdrop.
  const pressedBackdrop = useRef(false)

  const isTrade = form.type === 'buy' || form.type === 'sell'
  const isIncome = form.type === 'income'
  const isSplit = form.type === 'split'
  const hasAsset = isTrade || isIncome || isSplit
  const update = (field) => (event) => setForm((prev) => ({ ...prev, [field]: event.target.value }))
  const choose = (field, value) => () => setForm((prev) => ({ ...prev, [field]: value }))
  // Typing in one of the tied fields of a trade (quantity, price, total) works out the third.
  const setTrade = (fields) => (role, value) => setForm((prev) => setTradeField(prev, role, value, fields))

  // New assets come from a market search and need their catalog entry built
  // (name, category, current price) before they can be saved. `onPicked` gets
  // that entry, or null if it couldn't be loaded.
  const pickAsset = (onPicked) => async (option) => {
    setError('')
    if (!option.isNew) return onPicked(option)

    setLoadingAsset(true)
    try {
      onPicked(await toCatalogAsset(option, assets.map((item) => item.color)))
    } catch {
      onPicked(null)
      setError(`No se pudieron cargar los datos de ${option.symbol}. Probá de nuevo.`)
    } finally {
      setLoadingAsset(false)
    }
  }

  // A stock of the catalog that isn't held has no live quote (see `quotedAssets`): its
  // price is asked once, here. If it can't be, the last one known stays. One found in
  // the market search already comes with its price.
  const currentPrice = async (entry) => {
    const inCatalog = assets.some((item) => item.symbol === entry.symbol)
    const held = holdings.some((item) => item.symbol === entry.symbol)
    if (entry.type !== 'stock' || !inCatalog || held || !getFinnhubKey()) return entry.price
    setLoadingAsset(true)
    try {
      return (await fetchStockQuote(entry.symbol)).price
    } catch {
      return entry.price
    } finally {
      setLoadingAsset(false)
    }
  }

  const selectAsset = pickAsset(async (entry) => {
    setAsset(entry)
    if (!entry) return
    const price = await currentPrice(entry)
    setForm((prev) => {
      // A price already calculated from the quantity and the total paid beats the quote.
      if (derivedField(prev) === 'price' && prev.price) return prev
      return solveTrade({ ...prev, price: price ? String(price) : '' })
    })
  })
  const selectPayoutAsset = pickAsset(setPayoutAsset)

  // Crypto usually pays in kind (staking) and stocks in cash (dividends).
  const payout = form.payout ?? (asset?.type === 'crypto' ? 'asset' : 'cash')
  const paidInKind = isIncome && payout !== 'cash'
  // The asset the transaction is saved under: the one that grows. Only income paid in another asset differs.
  const received = paidInKind && payout === 'other' ? payoutAsset : asset

  const holding = holdings.find((item) => item.symbol === received?.symbol)
  const held = holding?.quantity ?? 0

  // A stock bought in Argentina (CEDEAR, or local share for its ADR) can be entered in
  // pesos, the way the broker shows it: it's saved in shares and dollars at the CCL
  // (fromPesos). Stocks with a known ratio start in pesos.
  const canUsePesos = isTrade && asset?.type === 'stock'
  const inPesos = canUsePesos && (form.priceIn ?? (asset.ratio ? 'ars' : 'usd')) === 'ars'
  const unitsLabel = asset?.localSymbol ? `Acciones ${asset.localSymbol}` : 'CEDEARs'
  const ratioText = form.ratio || (asset?.ratio ? String(asset.ratio) : '')
  const pesos = {
    units: Number(form.units),
    arsPrice: Number(form.arsPrice),
    arsFee: Number(form.arsFee || 0),
    ratio: Number(ratioText),
    ccl: Number(form.ccl),
  }
  const converted = inPesos ? fromPesos(pesos) : null
  // Selling every unit can land a hair off the shares held (8 decimals): it sells them all.
  const sellsAll = converted && form.type === 'sell' && Math.abs(converted.quantity - held) < 1e-6

  // Saved with 8 decimals at most, like every quantity.
  const quantity = inPesos ? (sellsAll ? held : converted.quantity) : roundQuantity(Number(form.quantity))
  const price = inPesos ? converted.price : Number(form.price)
  const fee = inPesos ? converted.fee : Number(form.fee || 0)
  const amount = Number(form.amount)
  const gross = quantity * price
  const split = { newShares: Number(form.newShares), oldShares: Number(form.oldShares) }

  // Crypto trades can settle in USDT instead of dollars (only once USDT is in the catalog).
  // Switching to an asset that can't falls back to the dollar options.
  const canUseUsdt =
    asset?.type === 'crypto' && asset.symbol !== STABLECOIN && assets.some((item) => item.symbol === STABLECOIN)
  const usdtHeld = holdings.find((holding) => holding.symbol === STABLECOIN)?.quantity ?? 0
  const proceeds = canUseUsdt ? form.proceeds : 'cash'
  const funding = canUseUsdt || form.funding !== 'usdt' ? form.funding : defaultFunding

  // The CCL of the order's day, to convert the pesos. It stays editable, in case the
  // broker's rate was another one.
  useEffect(() => {
    if (!inPesos) return
    let cancelled = false
    setCclStatus('loading')
    fetchCclOn(form.date)
      .then((rate) => {
        if (cancelled) return
        setForm((prev) => ({ ...prev, ccl: String(rate) }))
        setCclStatus('idle')
      })
      .catch(() => {
        if (!cancelled) setCclStatus('failed')
      })
    return () => {
      cancelled = true
    }
  }, [inPesos, form.date])

  const validate = () => {
    if (form.date > now().date) return 'La fecha no puede ser futura.'
    if (isTrade) {
      if (!asset) return 'Elegí un activo.'
      if (inPesos) {
        if (!(pesos.units > 0)) return 'La cantidad debe ser mayor a 0.'
        if (!(pesos.arsPrice > 0)) return 'El precio en pesos debe ser mayor a 0.'
        if (!(pesos.ratio > 0)) return `Falta el ratio: cuántos ${unitsLabel} hay por acción de ${asset.symbol}.`
        if (!(pesos.ccl > 0)) return 'Falta el dólar CCL de ese día.'
      }
      if (!(quantity > 0)) return 'La cantidad debe ser mayor a 0.'
      if (!(price > 0)) return 'El precio debe ser mayor a 0.'
      if (fee < 0) return 'La comisión no puede ser negativa.'
      if (form.type === 'sell' && quantity > held) return `No podés vender más de lo que tenés (${formatQuantity(held)} ${asset.symbol}).`
      return ''
    }

    if (isSplit) {
      if (!asset) return 'Elegí un activo.'
      if (asset.type !== 'stock') return 'Los splits son solo para acciones.'
      if (!(split.newShares > 0 && split.oldShares > 0)) return 'La proporción tiene que ser de números mayores a 0.'
      if (split.newShares === split.oldShares) return 'Con la misma cantidad de un lado y del otro no hay split.'
      if (!editing && held <= 0) return `No tenés ${asset.symbol}: un split solo cambia una tenencia.`
      return ''
    }

    if (isIncome && !asset) return 'Elegí un activo.'
    if (paidInKind && !received) return 'Elegí el activo que recibiste.'
    if (paidInKind) return quantity > 0 ? '' : 'La cantidad debe ser mayor a 0.'

    if (!(amount > 0)) return 'El monto debe ser mayor a 0.'
    if (form.type === 'withdrawal' && amount > cashBalance) {
      return `No podés retirar más que el efectivo disponible (${formatUSD(cashBalance)}).`
    }
    return ''
  }

  const buildTransaction = () => {
    // Without a time, it counts from the start of the day.
    const date = form.time ? `${form.date}T${form.time}` : form.date
    const base = { id: editing?.id ?? crypto.randomUUID(), date, type: form.type }
    if (isSplit) return { ...base, symbol: asset.symbol, ...split }
    if (isIncome && !paidInKind) return { ...base, symbol: asset.symbol, amount }
    if (isIncome) {
      // `source` remembers what generated it when it was paid in another asset.
      const source = received.symbol === asset.symbol ? {} : { source: asset.symbol }
      return { ...base, symbol: received.symbol, quantity, ...source }
    }
    if (!isTrade) return { ...base, amount }

    const trade = { ...base, symbol: asset.symbol, quantity, price, fee }
    return form.type === 'buy' ? { ...trade, funding } : { ...trade, proceeds }
  }

  const handleSubmit = async (event) => {
    event.preventDefault()

    const validationError = validate()
    if (validationError) return setError(validationError)

    setError('')
    setSaving(true)
    try {
      // A new stock entered in pesos remembers its ratio for the next time.
      const entry = inPesos && !received.ratio ? { ...received, ratio: pesos.ratio } : received
      await onSubmit(buildTransaction(), hasAsset ? entry : null)
    } catch (submitError) {
      setError(submitError.message)
      setSaving(false)
    }
  }

  // What the transaction does to the cash and to the holding, in words.
  const hint = transactionHint({
    type: form.type,
    gross,
    fee,
    funding,
    proceeds,
    cashBalance,
    usdtHeld,
    ccl: inPesos ? pesos.ccl : null,
    paidInKind,
    receivedSymbol: received?.symbol,
    split,
    symbol: asset?.symbol,
    holding,
    editing: Boolean(editing),
  })

  const typeLabel = TYPES.find((item) => item.key === form.type).label.toLowerCase()
  const title = editing ? `Editar ${typeLabel}${asset ? ` de ${asset.symbol}` : ''}` : 'Agregar transacción'

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        pressedBackdrop.current = event.target === event.currentTarget
      }}
      onClick={(event) => pressedBackdrop.current && event.target === event.currentTarget && onClose()}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <div className="modal__header">
          <h3 id="modal-title">{title}</h3>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        <form className="modal__form" onSubmit={handleSubmit}>
          {!editing && (
            <div className="segmented segmented--full" role="group" aria-label="Tipo de operación">
              {TYPES.map((item) => (
                <button key={item.key} type="button" aria-pressed={form.type === item.key} onClick={choose('type', item.key)}>
                  {item.label}
                </button>
              ))}
            </div>
          )}

          {hasAsset && !editing && (
            <div className="field">
              Activo
              <AssetPicker catalog={assets} selected={asset} onSelect={selectAsset} />
            </div>
          )}

          <div className="modal__row">
            <label>
              Fecha
              <input type="date" value={form.date} max={now().date} onChange={update('date')} required />
            </label>
            <label>
              Hora (opcional)
              <input type="time" value={form.time} onChange={update('time')} />
            </label>
          </div>

          {isSplit ? (
            <SplitFields form={form} update={update} />
          ) : isTrade ? (
            <TradeFields
              form={form}
              update={update}
              choose={choose}
              canUsePesos={canUsePesos}
              inPesos={inPesos}
              usd={{
                setTrade: setTrade(),
                // Closing a position sells all of it: no need to type the leftover decimals.
                sellAll: form.type === 'sell' ? held : 0,
              }}
              pesos={{
                setTrade: setTrade(ARS_TRADE),
                unitsLabel,
                ratioText,
                ccl: pesos.ccl,
                cclStatus,
                sellAll: form.type === 'sell' && pesos.ratio > 0 ? toLocalUnits(held, pesos.ratio) : 0,
                converted: { quantity, price },
                symbol: asset?.symbol,
              }}
              funding={funding}
              proceeds={proceeds}
              canUseUsdt={canUseUsdt}
              cashBalance={cashBalance}
              usdtHeld={usdtHeld}
            />
          ) : isIncome ? (
            <IncomeFields
              form={form}
              update={update}
              choose={choose}
              editing={editing}
              asset={asset}
              assets={assets}
              payout={payout}
              paidInKind={paidInKind}
              payoutAsset={payoutAsset}
              onSelectPayoutAsset={selectPayoutAsset}
            />
          ) : (
            <AmountField form={form} update={update} />
          )}

          {loadingAsset && <p className="modal__hint">Cargando datos del activo…</p>}
          {/* While editing a buy, the holding without it isn't useful information. */}
          {hasAsset && received && !loadingAsset && (!editing || form.type === 'sell') && (
            <p className="modal__hint">
              {availableHint({
                symbol: received.symbol,
                isNew: !assets.some((item) => item.symbol === received.symbol),
                held,
                local: inPesos ? { ratio: pesos.ratio, label: unitsLabel } : null,
              })}
            </p>
          )}
          {hint && <p className="modal__hint">{hint}</p>}
          {error && <p className="modal__error">{error}</p>}

          <div className="modal__actions">
            <button type="button" className="ghost-button" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="add-button" disabled={saving || loadingAsset}>
              {saving ? 'Guardando…' : 'Guardar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
