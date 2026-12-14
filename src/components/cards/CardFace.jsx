import { cardNetwork } from '../../utils/cards.js'
import { readableOn } from '../../utils/colors.js'
import { formatARS } from '../../utils/format.js'

// Only the last four digits are ever kept; a card without them shows none.
export const maskedNumber = (card) => (card.last4 ? `•••• ${card.last4}` : '••••')

const NETWORK_NAMES = { visa: 'Visa', mastercard: 'Mastercard', amex: 'American Express' }

// The mark of the card's network, drawn here: no image files.
function NetworkMark({ network }) {
  if (!network) return null
  const name = NETWORK_NAMES[network]
  if (network === 'mastercard') {
    return (
      <svg className="card-face__network" viewBox="0 0 40 24" role="img" aria-label={name}>
        <circle cx="13" cy="12" r="11" fill="#eb001b" />
        <circle cx="27" cy="12" r="11" fill="#f79e1b" />
        <path d="M20 3.5a11 11 0 0 1 0 17 11 11 0 0 1 0-17z" fill="#ff5f00" />
      </svg>
    )
  }
  return (
    <span className={`card-face__network card-face__network--${network}`} role="img" aria-label={name}>
      {network === 'visa' ? 'VISA' : 'AMEX'}
    </span>
  )
}

// The chip and the waves of a contactless card.
function Chip() {
  return (
    <span className="card-face__chip-row" aria-hidden="true">
      <svg className="card-face__chip" viewBox="0 0 40 30">
        <defs>
          <linearGradient id="card-chip" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#f3e2b3" />
            <stop offset="0.4" stopColor="#c8a55b" />
            <stop offset="0.65" stopColor="#f1e3b9" />
            <stop offset="1" stopColor="#ad873f" />
          </linearGradient>
        </defs>
        <rect width="40" height="30" rx="6" fill="url(#card-chip)" />
        <path
          d="M0 10h13M0 20h13M27 10h13M27 20h13M13 0v30M27 0v30M13 15h14"
          fill="none"
          stroke="rgba(70, 48, 12, 0.45)"
          strokeWidth="1.2"
        />
      </svg>
      <svg className="card-face__waves" viewBox="0 0 22 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
        <path d="M4 9a6 6 0 0 1 0 6M9 6a11 11 0 0 1 0 12M14 3a16 16 0 0 1 0 18" />
      </svg>
    </span>
  )
}

// The card itself, in its color: the chip, the mark of its network, its name, its last
// digits and its limit. The text goes dark or light by how dark the color is, and a dark
// card shines more. The two empty spans are the sheen and the glare that follows the mouse.
export default function CardFace({ card }) {
  const ink = readableOn(card.color)
  const dark = ink !== '#111111'
  return (
    <div
      className={`card-face${dark ? ' card-face--dark' : ''}`}
      style={{ '--card-color': card.color, '--card-ink': ink }}
    >
      <span className="card-face__sheen" aria-hidden="true" />
      <span className="card-face__glare" aria-hidden="true" />
      <div className="card-face__row">
        <span>Tarjeta de crédito</span>
        <NetworkMark network={cardNetwork(card)} />
      </div>
      <Chip />
      <strong className="card-face__name">{card.name}</strong>
      <div className="card-face__row">
        <span className="card-face__number">{maskedNumber(card)}</span>
        <span>Límite {formatARS(card.limit)}</span>
      </div>
    </div>
  )
}
