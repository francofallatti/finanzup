import { useEffect, useRef, useState } from 'react'
import { ArrowUpDown, Info, Pencil, Plus, Search, Trash2, X } from 'lucide-react'
import { useCloseOnEscape } from '../hooks/useCloseOnEscape.js'
import { CHANGELOG_DAYS, entriesByDay } from '../utils/changelog.js'
import { normalizeText } from '../utils/categories.js'
import { formatLongDay } from '../utils/format.js'

// What each kind of entry looks like, and the tabs that pick them.
const ACTIONS = {
  add: { icon: Plus, className: 'up' },
  edit: { icon: Pencil },
  delete: { icon: Trash2, className: 'down' },
  order: { icon: ArrowUpDown },
  other: { icon: Info },
}
const TABS = [
  { key: 'all', label: 'Todo' },
  { key: 'add', label: 'Agregados' },
  { key: 'edit', label: 'Editados' },
  { key: 'delete', label: 'Borrados' },
]

// How a saved item reads in "Ver cómo estaba": its fields, one per line.
const fields = (item) =>
  Object.entries(item)
    .map(([key, value]) => `${key}: ${typeof value === 'object' ? JSON.stringify(value) : value}`)
    .join('\n')

// The history of changes of the last 30 days, from the settings: what was added, edited or
// deleted, the newest first, grouped by day. Only to look at: a deleted or edited item shows
// how it was, to load it again by hand. `load` resolves to the entries (newest first).
export default function ChangelogModal({ load, onClose }) {
  const [entries, setEntries] = useState(null)
  const [error, setError] = useState('')
  const [tab, setTab] = useState('all')
  const [query, setQuery] = useState('')
  const pressedBackdrop = useRef(false)
  useCloseOnEscape(onClose)

  useEffect(() => {
    let live = true
    load()
      .then((list) => live && setEntries(list))
      .catch((loadError) => live && setError(loadError.message))
    return () => {
      live = false
    }
  }, [load])

  const words = normalizeText(query)
  const shown = (entries ?? []).filter(
    (entry) => (tab === 'all' || entry.action === tab) && (!words || normalizeText(entry.text).includes(words)),
  )

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        pressedBackdrop.current = event.target === event.currentTarget
      }}
      onClick={(event) => pressedBackdrop.current && event.target === event.currentTarget && onClose()}
    >
      <div className="modal modal--changelog" role="dialog" aria-modal="true" aria-labelledby="changelog-title">
        <div className="modal__header">
          <h3 id="changelog-title">Historial de cambios</h3>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        <div className="backup">
          <p className="modal__hint">
            Todo lo que se agregó, editó o borró en los últimos {CHANGELOG_DAYS} días, lo más nuevo arriba. Es solo para
            mirar: desde acá no se deshace nada, pero lo borrado y lo editado muestran cómo estaban.
          </p>
          <div className="changelog__filters">
            <div className="segmented" role="group" aria-label="Qué cambios ver">
              {TABS.map((item) => (
                <button key={item.key} type="button" aria-pressed={tab === item.key} onClick={() => setTab(item.key)}>
                  {item.label}
                </button>
              ))}
            </div>
            <label className="changelog__search">
              <Search size={14} aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Buscar"
                aria-label="Buscar en el historial"
              />
            </label>
          </div>
          {error && <p className="modal__error">{error}</p>}
          {!entries && !error && <p className="modal__hint">Cargando…</p>}
          {entries?.length === 0 && <p className="modal__hint">Todavía no hay cambios anotados.</p>}
          {entries?.length > 0 && shown.length === 0 && <p className="modal__hint">Ningún cambio coincide.</p>}
          {shown.length > 0 && (
            <div className="changelog">
              {entriesByDay(shown).map(({ day, entries: ofDay }) => (
                <section key={day} className="changelog__day">
                  <h4>{formatLongDay(day)}</h4>
                  <ul>
                    {ofDay.map((entry, index) => {
                      const { icon: Icon, className } = ACTIONS[entry.action] ?? ACTIONS.other
                      const was = entry.action === 'delete' ? entry.item : entry.before
                      return (
                        <li key={`${entry.at}-${index}`} className="changelog__entry">
                          <Icon size={14} className={className} aria-hidden="true" />
                          <span className="changelog__time muted">{entry.at.slice(11, 16)}</span>
                          <div className="changelog__text">
                            <span>{entry.text}</span>
                            {was && (
                              <details>
                                <summary>Ver cómo estaba</summary>
                                <pre>{fields(was)}</pre>
                              </details>
                            )}
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
