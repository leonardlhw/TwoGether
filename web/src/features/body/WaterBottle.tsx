import { useEffect, useRef, useState } from 'react'
import { t } from '../../lib/i18n'

/** A bottle that fills with gently moving water as I drink; it splashes when I reach my goal. */
export function WaterBottle({ ml, goal }: { ml: number; goal: number }) {
  const pct = Math.min(1, goal ? ml / goal : 0)
  const [splash, setSplash] = useState(false)
  const before = useRef(ml)
  useEffect(() => {
    if (before.current < goal && ml >= goal) {
      setSplash(true)
      const id = setTimeout(() => setSplash(false), 1200)
      before.current = ml
      return () => clearTimeout(id)
    }
    before.current = ml
  }, [ml, goal])
  // The water's top edge, in the bottle's 100-unit-high body (from y=30 to y=130).
  const top = 130 - pct * 100
  return (
    <div className={splash ? 'water-bottle splash' : 'water-bottle'} role="img" aria-label={t('{n} / {total} ml today', { n: ml, total: goal })}>
      <svg viewBox="0 0 80 140" width="80" height="140" aria-hidden>
        <defs>
          <clipPath id="bottle-inside">
            <path d="M28 8 h24 v10 c0 6 14 10 14 24 v80 a8 8 0 0 1 -8 8 h-36 a8 8 0 0 1 -8 -8 v-80 c0 -14 14 -18 14 -24 z" />
          </clipPath>
        </defs>
        <g clipPath="url(#bottle-inside)">
          <rect x="0" y="0" width="80" height="140" className="bottle-empty" />
          <g className="bottle-water" style={{ transform: `translateY(${top}px)` }}>
            <path className="bottle-wave back" d="M-80 6 q20 -8 40 0 t40 0 t40 0 t40 0 t40 0 v150 h-200 z" />
            <path className="bottle-wave" d="M-80 6 q20 8 40 0 t40 0 t40 0 t40 0 t40 0 v150 h-200 z" />
          </g>
        </g>
        <path className="bottle-glass" d="M28 8 h24 v10 c0 6 14 10 14 24 v80 a8 8 0 0 1 -8 8 h-36 a8 8 0 0 1 -8 -8 v-80 c0 -14 14 -18 14 -24 z" />
        <rect x="26" y="2" width="28" height="8" rx="3" className="bottle-cap" />
      </svg>
      <span className="bottle-label">
        <strong>{(ml / 1000).toFixed(1)}</strong> / {(goal / 1000).toFixed(1)} L
      </span>
      {splash && (
        <span className="bottle-splash" aria-hidden>
          💦
        </span>
      )}
    </div>
  )
}
