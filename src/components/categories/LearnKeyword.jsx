import { toKeyword } from '../../utils/categories.js'

// What a form offers after its category was chosen by hand: to keep a word of the
// `description` as a keyword of that `category`, so the next one like it is filed on its
// own. `keyword` is null until the box is checked; then it is the text to keep, which starts
// as the whole description and is meant to be cut down to what repeats.
export default function LearnKeyword({ category, description, keyword, onChange }) {
  return (
    <>
      <label className="account-reserved">
        <input
          type="checkbox"
          checked={keyword !== null}
          onChange={(event) => onChange(event.target.checked ? toKeyword(description) : null)}
        />
        <span>Recordar para la próxima: proponer categoría {category.name}</span>
      </label>
      {keyword !== null && (
        <>
          <label>
            Palabra clave
            <input type="text" value={keyword} onChange={(event) => onChange(event.target.value)} autoComplete="off" />
          </label>
          <p className="modal__hint">
            Dejá solo lo que se repite («YPF», no «YPF Ruta 8»): cuando una descripción la tenga, se propone{' '}
            {category.name}.
          </p>
        </>
      )}
    </>
  )
}
