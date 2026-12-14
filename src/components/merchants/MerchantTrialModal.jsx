import { useRef, useState } from 'react'
import { X } from 'lucide-react'
import { useCloseOnEscape } from '../../hooks/useCloseOnEscape.js'
import { matchMerchant } from '../../utils/merchants.js'

// Tries a text of a statement on the names of the shops (`merchants`): says under which
// description it would be saved, and by which of its texts. It saves nothing.
export default function MerchantTrialModal({ merchants, onClose }) {
  const [text, setText] = useState('')
  const pressedBackdrop = useRef(false)
  useCloseOnEscape(onClose)
  const match = text.trim() ? matchMerchant(text, merchants) : null

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        pressedBackdrop.current = event.target === event.currentTarget
      }}
      onClick={(event) => pressedBackdrop.current && event.target === event.currentTarget && onClose()}
    >
      <div className="modal modal--small" role="dialog" aria-modal="true" aria-labelledby="merchant-trial-title">
        <div className="modal__header">
          <h3 id="merchant-trial-title">Probar una descripción</h3>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        <div className="modal__form">
          <label>
            Texto del resumen
            <input
              type="text"
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="PAYU*AR*UBER"
              autoFocus
            />
          </label>
          <p className={`modal__hint settings__status${text.trim() ? ` is-${match ? 'fresh' : 'stale'}` : ''}`} role="status">
            {!text.trim()
              ? 'Pegá un texto como viene en el resumen.'
              : match
                ? `Se guarda como ${match.merchant.name}, por «${match.pattern}».`
                : 'Ninguna lo toma: se guarda como viene.'}
          </p>
        </div>
      </div>
    </div>
  )
}
