import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { t } from '../lib/i18n'
import { reducedMotion } from '../lib/motion'

const CLOSE_MS = 220
/** Drag the top of the sheet down this far (or flick it) to close it. */
const DRAG_TO_CLOSE = 90

/**
 * A bottom sheet, like iOS: slides up over a dimmed screen. Drag it down by the top, tap
 * outside, press Escape, or use the close button to dismiss it. The page behind it does not scroll.
 */
export function Sheet({ title, onClose, children, dirty: changed }: { title: string; onClose: () => void; children: ReactNode; /** Unsaved changes (when the sheet knows better than "something was typed"). */ dirty?: boolean }) {
  const [closing, setClosing] = useState(false)
  const [drag, setDrag] = useState(0)
  const start = useRef<{ y: number; at: number } | null>(null)
  /** Has something been typed or picked in here? Then a stray tap outside mustn't throw it away. */
  const dirty = useRef(false)
  const told = useRef(changed)
  told.current = changed

  // Slide away first, then really close. (Saving closes through the form itself, without asking.)
  const close = useCallback(() => {
    if ((told.current ?? dirty.current) && !window.confirm(t('Discard your changes?'))) {
      setDrag(0)
      return
    }
    if (reducedMotion()) return onClose()
    setClosing(true)
    setTimeout(onClose, CLOSE_MS)
  }, [onClose])

  // With the keyboard up (iPhone), sit in the part of the screen you can still see, so the box
  // you're typing in isn't hidden under the keyboard.
  const [visible, setVisible] = useState<{ top: number; height: number } | null>(null)
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const update = () => {
      const covered = window.innerHeight - vv.height - vv.offsetTop
      setVisible(covered > 80 ? { top: vv.offsetTop, height: vv.height } : null)
      if (covered > 80) {
        const el = document.activeElement as HTMLElement | null
        if (el?.closest('.sheet')) requestAnimationFrame(() => el.scrollIntoView({ block: 'nearest' }))
      }
    }
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    update()
    return () => {
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
    }
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    document.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
    }
  }, [close])

  function down(e: React.PointerEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest('button')) return
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // keeps working without capture
    }
    start.current = { y: e.clientY, at: performance.now() }
  }
  function move(e: React.PointerEvent<HTMLDivElement>) {
    if (start.current) setDrag(Math.max(0, e.clientY - start.current.y))
  }
  function up(e: React.PointerEvent<HTMLDivElement>) {
    const s = start.current
    start.current = null
    if (!s) return
    const dy = e.clientY - s.y
    const flick = dy > 30 && dy / (performance.now() - s.at) > 0.6
    if (dy > DRAG_TO_CLOSE || flick) close()
    else setDrag(0)
  }

  // Drawn at the top of the page, so a card it sits in (clipped, or under a later card) can't cover it.
  return createPortal(
    <div
      className={closing ? 'sheet-backdrop closing' : 'sheet-backdrop'}
      onClick={close}
      style={{ ...(drag ? { opacity: Math.max(0.35, 1 - drag / 400) } : null), ...(visible ? { top: visible.top, bottom: 'auto', height: visible.height } : null) }}
    >
      <div
        className={[closing ? 'sheet closing' : 'sheet', drag ? 'dragging' : ''].filter(Boolean).join(' ')}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        // Typing in a box, or choosing a file, counts as a change worth keeping.
        onInput={() => (dirty.current = true)}
        onChange={() => (dirty.current = true)}
        style={drag && !closing ? { transform: `translateY(${drag}px)` } : undefined}
      >
        <div className="sheet-drag" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <div className="sheet-grip" aria-hidden />
          <div className="sheet-head">
            <h2>{title}</h2>
            <button className="icon-button" onClick={close} aria-label={t('Close sheet')}>
              ×
            </button>
          </div>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  )
}
