// The one field of a deposit, a withdrawal or an income paid in cash: dollars.
export default function AmountField({ form, update }) {
  return (
    <label>
      Monto (USD)
      <input type="number" step="any" min="0" value={form.amount} onChange={update('amount')} required />
    </label>
  )
}
