// The fields of a split: "you get `newShares` for every `oldShares`".
export default function SplitFields({ form, update }) {
  return (
    <div className="modal__row">
      <label>
        Recibís
        <input type="number" step="any" min="0" value={form.newShares} onChange={update('newShares')} required />
      </label>
      <label>
        Por cada
        <input type="number" step="any" min="0" value={form.oldShares} onChange={update('oldShares')} required />
      </label>
    </div>
  )
}
