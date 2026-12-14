import { useRef, useState } from 'react'
import CardFace from './CardFace.jsx'

// How far a card has to be dragged to pass to the next one, and how much it leans on the way.
const SWIPE_DISTANCE = 72
const SWIPE_LEAN = 9
// How many degrees the card on top tilts toward the mouse.
const TILT = 7
// The cards that show behind the one on top.
const VISIBLE_BEHIND = 2

// The cards as a deck: `activeId` on top (or the first) and the next ones showing their edge
// behind it, each a bit smaller and darker. Dragging the top card sideways, or the arrow
// keys on it, passes to the next or the previous one (`onStep(1)` or `onStep(-1)`), and the
// deck reorders itself with an animation. With the mouse over it, the top card lifts, tilts
// toward the pointer and a glare follows it. `spread` opens the deck up: all the cards count.
export default function CardDeck({ cards, activeId, spread = false, onStep }) {
  const [drag, setDrag] = useState(null)
  const dragStart = useRef(null)
  const count = cards.length
  const active = Math.max(0, cards.findIndex((card) => card.id === activeId))
  const canStep = count > 1

  const resetTilt = (element) => {
    for (const name of ['--tilt-x', '--tilt-y', '--glare-x', '--glare-y']) element.style.removeProperty(name)
  }

  const onPointerDown = (event) => {
    if (!canStep || event.button > 0) return
    dragStart.current = event.clientX
    // So the drag goes on when the pointer leaves the card. A pointer that is already gone
    // cannot be captured: the drag still works while it stays over the card.
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // Nothing to do.
    }
    resetTilt(event.currentTarget)
    setDrag(0)
  }

  const onPointerMove = (event) => {
    if (dragStart.current !== null) {
      setDrag(event.clientX - dragStart.current)
      return
    }
    if (event.pointerType !== 'mouse') return
    const box = event.currentTarget.getBoundingClientRect()
    if (!box.width || !box.height) return
    const x = (event.clientX - box.left) / box.width
    const y = (event.clientY - box.top) / box.height
    const { style } = event.currentTarget
    style.setProperty('--tilt-x', `${((0.5 - y) * 2 * TILT).toFixed(2)}deg`)
    style.setProperty('--tilt-y', `${((x - 0.5) * 2 * TILT).toFixed(2)}deg`)
    style.setProperty('--glare-x', `${(x * 100).toFixed(1)}%`)
    style.setProperty('--glare-y', `${(y * 100).toFixed(1)}%`)
  }

  const endDrag = (step) => {
    if (dragStart.current === null) return
    dragStart.current = null
    const distance = drag ?? 0
    setDrag(null)
    if (step && Math.abs(distance) > SWIPE_DISTANCE) onStep(distance < 0 ? 1 : -1)
  }

  const onKeyDown = (event) => {
    if (!canStep) return
    if (event.key === 'ArrowRight') onStep(1)
    if (event.key === 'ArrowLeft') onStep(-1)
  }

  return (
    <div
      className={`card-deck${spread ? ' card-deck--spread' : ''}`}
      style={{ '--deck-behind': Math.min(count - 1, VISIBLE_BEHIND) }}
    >
      {cards.map((card, index) => {
        const depth = (index - active + count) % count
        const front = depth === 0
        const dragging = front && drag !== null
        return (
          <div
            key={card.id}
            className={`card-deck__card${front ? ' is-front' : ''}${dragging ? ' is-dragging' : ''}${
              depth > VISIBLE_BEHIND ? ' is-hidden' : ''
            }`}
            style={{
              '--depth': depth,
              zIndex: count - depth,
              ...(dragging && {
                transform: `translateX(${drag}px) rotate(${(Math.max(-240, Math.min(240, drag)) / 240) * SWIPE_LEAN}deg)`,
              }),
            }}
            aria-hidden={front ? undefined : true}
            {...(front && {
              tabIndex: canStep ? 0 : undefined,
              role: 'group',
              'aria-roledescription': 'tarjeta',
              'aria-label': canStep ? `${card.name}: deslizá o usá las flechas para cambiar de tarjeta` : card.name,
              onPointerDown,
              onPointerMove,
              onPointerUp: () => endDrag(true),
              onPointerCancel: () => endDrag(false),
              onPointerLeave: (event) => resetTilt(event.currentTarget),
              onKeyDown,
            })}
          >
            <CardFace card={card} />
          </div>
        )
      })}
    </div>
  )
}
