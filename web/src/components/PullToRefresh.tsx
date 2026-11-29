import { scrollTop } from '../lib/scroll'
import { useEffect, useRef, useState } from 'react'
import { t } from '../lib/i18n'
import { refreshAll } from '../lib/live'
import { haptic } from '../lib/motion'

const TRIGGER = 70
const MAX = 110

/**
 * Pull the page down from the very top to reload everything, like other iPhone apps.
 * Only the little indicator moves, so nothing fixed on the screen (message box, sheets) is disturbed.
 */
export function PullToRefresh() {
  const [pull, setPull] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const start = useRef<{ y: number; x: number } | null>(null)
  const pulling = useRef(false)
  const armed = useRef(false)
  const busy = useRef(false)

  useEffect(() => {
    const blocked = (target: EventTarget | null) =>
      document.body.style.overflow === 'hidden' || // a sheet is open
      (target instanceof Element && !!target.closest('.sheet-backdrop, .floating-pet, .composer-wrap, input, textarea, canvas'))

    function down(e: TouchEvent) {
      if (busy.current || e.touches.length !== 1 || scrollTop() > 0 || blocked(e.target)) return
      start.current = { y: e.touches[0].clientY, x: e.touches[0].clientX }
      pulling.current = false
      armed.current = false
    }
    function move(e: TouchEvent) {
      const s = start.current
      if (!s) return
      const dy = e.touches[0].clientY - s.y
      const dx = e.touches[0].clientX - s.x
      if (!pulling.current) {
        if (dy > 8 && dy > Math.abs(dx) * 1.5 && scrollTop() <= 0) pulling.current = true
        else if (Math.abs(dx) > 8 || dy < -4) {
          start.current = null
          return
        } else return
      }
      e.preventDefault() // our pull, not the page bounce
      const shown = Math.min(MAX, dy * 0.55)
      if (!armed.current && shown >= TRIGGER) {
        armed.current = true
        haptic(10)
      } else if (armed.current && shown < TRIGGER) armed.current = false
      setPull(Math.max(0, shown))
    }
    function up() {
      if (!start.current) return
      start.current = null
      if (pulling.current && armed.current) {
        busy.current = true
        setRefreshing(true)
        setPull(TRIGGER)
        refreshAll()
        setTimeout(() => {
          busy.current = false
          setRefreshing(false)
          setPull(0)
        }, 900)
      } else setPull(0)
      pulling.current = false
    }

    document.addEventListener('touchstart', down, { passive: true })
    document.addEventListener('touchmove', move, { passive: false })
    document.addEventListener('touchend', up)
    document.addEventListener('touchcancel', up)
    return () => {
      document.removeEventListener('touchstart', down)
      document.removeEventListener('touchmove', move)
      document.removeEventListener('touchend', up)
      document.removeEventListener('touchcancel', up)
    }
  }, [])

  const ready = pull >= TRIGGER
  return (
    <div
      className={['ptr', pull > 0 || refreshing ? 'on' : '', refreshing ? 'spinning' : '', pull === 0 ? 'settle' : ''].filter(Boolean).join(' ')}
      style={{ ['--pull' as string]: `${pull}px`, ['--turn' as string]: `${Math.min(1, pull / TRIGGER) * 270}deg` }}
      role="status"
      aria-live="polite"
    >
      <span className="ptr-ball" aria-hidden>
        {refreshing ? '' : ready ? '↻' : '↓'}
      </span>
      <span className="sr-only">{refreshing ? t('Refreshing…') : ''}</span>
    </div>
  )
}
