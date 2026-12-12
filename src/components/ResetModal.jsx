import { useRef, useState } from 'react'
import { Download, X } from 'lucide-react'
import ConfirmButton from './ConfirmButton.jsx'
import { BACKUP_TEXTS, backupCounts, listed } from './backupTexts.js'
import { useCloseOnEscape } from '../hooks/useCloseOnEscape.js'
import { SCREENS } from '../screens.js'
import { BACKUP_KINDS } from '../utils/backup.js'

const screenLabel = (kind) => SCREENS.find((screen) => screen.path === BACKUP_TEXTS[kind].path).label

// Starts over, from the settings screen: the screens that are ticked go back to how a new
// app has them. `current` is what there is now, each backup by its kind; `backedUp`, whether
// all of it is in the last backup downloaded, and `onDownload` downloads the one of the
// whole app. `onReset` gets the kinds and throws with the reason when it can't be done.
export default function ResetModal({ current, backedUp, onDownload, onReset, onClose }) {
  const [chosen, setChosen] = useState([])
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [working, setWorking] = useState(false)
  const pressedBackdrop = useRef(false)
  useCloseOnEscape(onClose)

  const all = chosen.length === BACKUP_KINDS.length
  const toggle = (kind) => {
    setNotice('')
    setChosen((prev) => (prev.includes(kind) ? prev.filter((other) => other !== kind) : [...prev, kind]))
  }

  const reset = async () => {
    setWorking(true)
    // In the order of the list, whatever the order they were ticked in.
    const kinds = BACKUP_KINDS.filter((kind) => chosen.includes(kind))
    try {
      await onReset(kinds)
      setNotice(`Listo: se vació ${listed(kinds.map(screenLabel))}. Lo que había quedó en la carpeta backups/.`)
      setChosen([])
      setError('')
    } catch (resetError) {
      setError(resetError.message)
    } finally {
      setWorking(false)
    }
  }

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        pressedBackdrop.current = event.target === event.currentTarget
      }}
      onClick={(event) => pressedBackdrop.current && event.target === event.currentTarget && onClose()}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="reset-title">
        <div className="modal__header">
          <h3 id="reset-title">Empezar de cero</h3>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        <div className="backup">
          <section className="backup__section">
            <p className="modal__hint">
              Lo que elijas queda como en una app recién instalada: sin datos, el catálogo solo con USDT y las
              categorías de arranque. La key de Finnhub no se toca.
            </p>
            <ul className="budget-categories budget-categories--whole">
              <li>
                <label>
                  <input
                    type="checkbox"
                    checked={all}
                    onChange={() => {
                      setNotice('')
                      setChosen(all ? [] : BACKUP_KINDS)
                    }}
                  />
                  <strong>Toda la app</strong>
                </label>
              </li>
              {BACKUP_KINDS.map((kind) => (
                <li key={kind}>
                  <label>
                    <input type="checkbox" checked={chosen.includes(kind)} onChange={() => toggle(kind)} />
                    {screenLabel(kind)}
                    <span className="muted">{backupCounts(kind, current[kind])}</span>
                  </label>
                </li>
              ))}
            </ul>
            <p className="modal__hint">
              Vaciar las cuentas o las categorías deja sin ellas a los movimientos y a los gastos que las nombran.
            </p>
          </section>

          <section className="backup__section">
            {backedUp ? (
              <p className="modal__hint backup__notice">Todo lo que hay está en el último backup que descargaste.</p>
            ) : (
              <>
                <p className="modal__error">Hay cambios que no están en ningún backup descargado.</p>
                <button type="button" className="ghost-button backup__button" onClick={onDownload}>
                  <Download size={16} /> Descargar el backup completo
                </button>
              </>
            )}
            <p className="modal__hint">
              Antes de vaciar se guarda una copia en la carpeta backups/, al lado de los datos, como hace una
              restauración. Todavía no se vuelve a ella desde la app: para eso sirve el backup descargado.
            </p>
            <ConfirmButton
              className="danger-button backup__button"
              confirmLabel={`Confirmar: vaciar ${all ? 'toda la app' : listed(BACKUP_KINDS.filter((kind) => chosen.includes(kind)).map(screenLabel))}`}
              disabled={chosen.length === 0 || working}
              onConfirm={reset}
            >
              {working ? 'Vaciando…' : 'Vaciar lo elegido'}
            </ConfirmButton>
          </section>

          {notice && <p className="modal__hint backup__notice">{notice}</p>}
          {error && <p className="modal__error">{error}</p>}
        </div>
      </div>
    </div>
  )
}
