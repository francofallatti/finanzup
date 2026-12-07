// What the transaction form (components/TransactionModal.jsx) works out without React: the
// fields of a trade that are tied together, the form a saved transaction is edited in, and
// the help texts under the fields.
import { formatARS, formatQuantity, formatUSD } from './format.js'
import { STABLECOIN, deriveTradeField, roundQuantity, splitRatio, toLocalUnits } from './portfolio.js'

// A trade has three tied fields (total = quantity × price), its roles. The two typed last
// (oldest first) stay, and the third is calculated: quantity and price give the total, and
// typing what was paid gives the price (or the quantity).
const TRADE_ROLES = ['quantity', 'price', 'total']
export const TRADE_INPUTS = ['quantity', 'price']
// The form fields holding each role, and the one remembering the roles typed last: one
// set for a trade in dollars and one for a trade in pesos (units, pesos each, pesos paid).
export const USD_TRADE = { quantity: 'quantity', price: 'price', total: 'total', inputs: 'tradeInputs' }
export const ARS_TRADE = { quantity: 'units', price: 'arsPrice', total: 'arsTotal', inputs: 'pesosInputs' }

// A trade entered in pesos: units, price and fee in pesos, the ratio (empty: the asset's)
// and the CCL of the day.
const EMPTY_PESOS = { units: '', arsPrice: '', arsTotal: '', pesosInputs: TRADE_INPUTS, arsFee: '', ratio: '', ccl: '' }

// The role that is calculated from the other two.
export const derivedField = (form, fields = USD_TRADE) => TRADE_ROLES.find((role) => !form[fields.inputs].includes(role))

// Fills in the calculated field; it stays empty until the other two are valid.
export const solveTrade = (form, fields = USD_TRADE) => {
  const role = derivedField(form, fields)
  const value = deriveTradeField(role, {
    quantity: Number(form[fields.quantity]),
    price: Number(form[fields.price]),
    total: Number(form[fields.total]),
  })
  return { ...form, [fields[role]]: value === null ? '' : String(value) }
}

// The form after typing `value` in the field of `role`: it becomes one of the two typed last.
export const setTradeField = (form, role, value, fields = USD_TRADE) =>
  solveTrade(
    {
      ...form,
      [fields[role]]: value,
      [fields.inputs]: [...form[fields.inputs].filter((item) => item !== role), role].slice(-2),
    },
    fields,
  )

// The form of a new transaction of `type`, dated `date` and `time`, with the `price` of
// the asset it starts on ('' without one) and paying with `funding`.
export const emptyForm = ({ type, date, time, price = '', funding }) => ({
  type,
  date,
  time,
  quantity: '',
  price,
  total: '',
  tradeInputs: TRADE_INPUTS,
  fee: '',
  amount: '',
  funding,
  proceeds: 'cash',
  // Income: null until chosen, so it follows the asset (crypto pays in kind, stocks in cash).
  payout: null,
  // Split: "you get `newShares` for every `oldShares`".
  newShares: '',
  oldShares: '1',
  // Trades: null until chosen, so it follows the asset (pesos when it has a ratio).
  priceIn: null,
  ...EMPTY_PESOS,
})

// The form to edit a saved transaction. Inputs hold strings, so numbers go back to text.
// A saved date is 'YYYY-MM-DD', plus 'THH:mm' when it has a time of day.
export const toForm = (transaction) =>
  solveTrade({
    type: transaction.type,
    date: transaction.date.slice(0, 10),
    time: transaction.date.slice(11, 16),
    quantity: String(transaction.quantity ?? ''),
    price: String(transaction.price ?? ''),
    fee: transaction.fee ? String(transaction.fee) : '',
    amount: String(transaction.amount ?? ''),
    funding: transaction.funding ?? 'external',
    proceeds: transaction.proceeds ?? 'cash',
    payout: transaction.amount ? 'cash' : 'asset',
    newShares: String(transaction.newShares ?? ''),
    oldShares: String(transaction.oldShares ?? '1'),
    // Saved trades are in dollars, so they're edited in dollars.
    priceIn: 'usd',
    total: '',
    tradeInputs: TRADE_INPUTS,
    ...EMPTY_PESOS,
  })

// What the transaction being entered does to the cash and to the holding, in words, or ''
// while there is nothing to say yet.
// `type` is the transaction's; `gross` (quantity × price) and `fee` are in dollars.
// `funding` and `proceeds` are how a buy is paid and a sale collected. `ccl` is the CCL of
// an order entered in pesos (null otherwise): cash is kept in dollars, so it is also shown
// in pesos, to compare with what the broker charged. Income: `paidInKind` and the symbol
// received (`receivedSymbol`). Split: `split` (`{ newShares, oldShares }`), the `symbol` and
// its `holding`; while `editing`, that holding is the one without the split, so only the
// ratio is shown.
export function transactionHint({
  type,
  gross = 0,
  fee = 0,
  funding,
  proceeds,
  cashBalance = 0,
  usdtHeld = 0,
  ccl = null,
  paidInKind = false,
  receivedSymbol,
  split,
  symbol,
  holding,
  editing = false,
}) {
  const withPesos = (usd) => (ccl > 0 ? `${formatUSD(usd)} (≈ ${formatARS(usd * ccl)})` : formatUSD(usd))

  if (type === 'sell') {
    if (gross <= 0) return ''
    return proceeds === 'usdt'
      ? `Recibís ${formatQuantity(gross - fee)} ${STABLECOIN}; tu efectivo no cambia.`
      : `Se acreditan ${formatUSD(gross - fee)} en tu efectivo USD.`
  }
  if (type === 'buy') {
    if (funding === 'external') return 'Cuenta como plata nueva que entra al portfolio.'
    if (gross <= 0) return ''
    if (funding === 'usdt') {
      return `Se descuentan ${formatQuantity(gross + fee)} ${STABLECOIN} (${formatQuantity(usdtHeld)} disponibles); tu efectivo no cambia.`
    }
    const short = gross + fee - cashBalance
    const missing = short > 0.005 ? ` No alcanza: faltan ${withPesos(short)}.` : ''
    return `Se descuentan ${withPesos(gross + fee)} de tu efectivo (${withPesos(cashBalance)} disponible).${missing}`
  }
  if (type === 'income') {
    return paidInKind
      ? `Recompensas o intereses en cripto: suman ${receivedSymbol ?? 'unidades del activo'} con costo 0 (baja el PPC) y todo su valor cuenta como ganancia.`
      : 'Dividendos o intereses: suman a tu efectivo y no cuentan como plata nueva, son ganancia.'
  }
  if (type === 'split') {
    const ratio = splitRatio(split)
    if (!(ratio > 0) || ratio === 1) return 'Cambia la cantidad y el PPC en la misma proporción. No mueve plata.'
    if (!holding || editing) {
      return `La cantidad se multiplica por ${formatQuantity(ratio)} y el PPC se divide por lo mismo. No mueve plata.`
    }
    const after = `${formatQuantity(roundQuantity(holding.quantity * ratio))} ${symbol}`
    const avgCosts = `${formatUSD(holding.avgCost)} a ${formatUSD(holding.avgCost / ratio)}`
    return `Pasás de ${formatQuantity(holding.quantity)} a ${after}, y el PPC de ${avgCosts}. No mueve plata.`
  }
  if (type === 'deposit') return 'Suma a tu efectivo y cuenta como plata nueva que entra al portfolio.'
  return `Resta de tu efectivo (${formatUSD(cashBalance)} disponible).`
}

// How much of `symbol` there is to use, or that it is new to the catalog (`isNew`). For an
// order in pesos, `local` (`{ ratio, label }`) adds it in Argentine units ("100 CEDEARs").
export function availableHint({ symbol, isNew = false, held = 0, local = null }) {
  if (isNew) return `${symbol} es nuevo: se va a agregar a tu catálogo de activos.`
  const units = local?.ratio > 0 ? ` (${formatQuantity(toLocalUnits(held, local.ratio))} ${local.label})` : ''
  return `Tenés ${formatQuantity(held)} ${symbol} disponibles${units}.`
}
