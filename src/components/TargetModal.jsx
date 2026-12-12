import { useMemo, useRef, useState } from 'react'
import { X } from 'lucide-react'
import ConfirmButton from './ConfirmButton.jsx'
import { KIND_LABELS, TARGET_TYPES, targetPart } from './targetParts.js'
import { useCloseOnEscape } from '../hooks/useCloseOnEscape.js'
import { TARGET_KINDS, sumValues } from '../utils/portfolio.js'

const toPercent = (text) => {
  const value = Number(text)
  return Number.isFinite(value) && value > 0 ? value : 0
}

// What is held today as percents with one decimal that add up to exactly 100: the biggest
// part takes what the rounding leaves.
function currentShares(values) {
  const total = [...values.values()].reduce((sum, value) => sum + value, 0)
  if (!total) return new Map()
  const tenths = [...values].map(([key, value]) => [key, Math.round((value / total) * 1000)])
  const biggest = tenths.reduce((top, entry) => (entry[1] > top[1] ? entry : top))
  biggest[1] += 1000 - tenths.reduce((sum, [, share]) => sum + share, 0)
  return new Map(tenths.map(([key, share]) => [key, share / 10]))
}

// Sets, changes or removes the target allocation. `assets` are the holdings with their
// value, `catalog` gives their colors and `targets` is the saved one. `onSave` gets the new
// list (empty removes it) and throws with the reason when it can't be saved.
export default function TargetModal({ assets, catalog, targets, onSave, onClose }) {
  const [kind, setKind] = useState(targets[0]?.kind ?? 'type')
  // What was typed for each part, by kind: changing the kind keeps both.
  const [typed, setTyped] = useState(() => ({
    type: {},
    asset: {},
    ...(targets.length && { [targets[0].kind]: Object.fromEntries(targets.map(({ key, percent }) => [key, String(percent)])) }),
  }))
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const pressedBackdrop = useRef(false)
  useCloseOnEscape(onClose)

  // What each part is worth today, by kind.
  const held = useMemo(() => {
    const byKind = { type: new Map(TARGET_TYPES.map(({ key }) => [key, 0])), asset: new Map() }
    for (const asset of [...assets].sort((a, b) => b.value - a.value)) {
      byKind.type.set(asset.type, (byKind.type.get(asset.type) ?? 0) + asset.value)
      byKind.asset.set(asset.symbol, asset.value)
    }
    return byKind
  }, [assets])
  const total = sumValues(assets)
  // The parts to fill in: what is held, and what has a target without being held.
  const keys = [...new Set([...held[kind].keys(), ...Object.keys(typed[kind])])]
  const sum = Math.round(keys.reduce((all, key) => all + toPercent(typed[kind][key]), 0) * 100) / 100
  const complete = Math.abs(sum - 100) < 0.01

  const type = (key) => (event) => setTyped((prev) => ({ ...prev, [kind]: { ...prev[kind], [key]: event.target.value } }))
  const useCurrent = () =>
    setTyped((prev) => ({
      ...prev,
      [kind]: Object.fromEntries([...currentShares(held[kind])].map(([key, share]) => [key, String(share)])),
    }))

  const save = async (next) => {
    setSaving(true)
    try {
      await onSave(next)
    } catch (saveError) {
      setError(saveError.message)
      setSaving(false)
    }
  }
  const submit = (event) => {
    event.preventDefault()
    save(
      keys
        .map((key) => ({ kind, key, percent: toPercent(typed[kind][key]) }))
        .filter((target) => target.percent > 0),
    )
  }

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        pressedBackdrop.current = event.target === event.currentTarget
      }}
      onClick={(event) => pressedBackdrop.current && event.target === event.currentTarget && onClose()}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="target-title">
        <div className="modal__header">
          <h3 id="target-title">Asignación objetivo</h3>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        <form className="modal__form" onSubmit={submit}>
          <div className="segmented" role="group" aria-label="Cómo se reparte">
            {TARGET_KINDS.map((option) => (
              <button key={option} type="button" aria-pressed={kind === option} onClick={() => setKind(option)}>
                {KIND_LABELS[option]}
              </button>
            ))}
          </div>
          <p className="modal__hint">
            {kind === 'type'
              ? 'Cuánto del portfolio querés en acciones, en cripto y en efectivo.'
              : 'Cuánto del portfolio querés en cada activo. Lo que dejes vacío queda fuera del objetivo.'}
          </p>

          <ul className="target-form">
            {keys.map((key) => {
              const { label, color } = targetPart(kind, key, catalog)
              const share = total ? ((held[kind].get(key) ?? 0) / total) * 100 : 0
              return (
                <li key={key}>
                  <span className="budget-group__dot" style={{ background: color }} />
                  <span className="target-form__name">{label}</span>
                  <span className="muted">hoy {share.toFixed(1)}%</span>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    max="100"
                    value={typed[kind][key] ?? ''}
                    onChange={type(key)}
                    placeholder="0"
                    aria-label={`Objetivo de ${label}, en %`}
                  />
                  <span className="muted">%</span>
                </li>
              )
            })}
          </ul>

          <div className="target-form__sum">
            <span className={complete ? 'up' : 'down'}>
              Suma {sum}%{!complete && (sum < 100 ? `: faltan ${Math.round((100 - sum) * 100) / 100}` : `: sobran ${Math.round((sum - 100) * 100) / 100}`)}
            </span>
            {total > 0 && (
              <button type="button" className="connection__action" onClick={useCurrent}>
                Usar la de hoy
              </button>
            )}
          </div>
          {error && <p className="modal__error">{error}</p>}

          <div className="modal__actions">
            {targets.length > 0 && (
              <ConfirmButton className="ghost-button" confirmLabel="¿Quitar el objetivo?" disabled={saving} onConfirm={() => save([])}>
                Quitar
              </ConfirmButton>
            )}
            <button type="button" className="ghost-button" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="add-button" disabled={saving || !complete}>
              {saving ? 'Guardando…' : 'Guardar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
