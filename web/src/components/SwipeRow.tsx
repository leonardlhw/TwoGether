import { useRef, useState, type ReactNode } from 'react'

const TRIGGER = 80

/**
 * A list row you can swipe: right for one action (tick off), left for another (delete). Shows the
 * action underneath as you drag; up-and-down drags still scroll the list.
 */
export function SwipeRow(props: {
  children: ReactNode
  onRight?: () => void
  onLeft?: () => void
  right?: { icon: string; label: string }
  left?: { icon: string; label: string }
  className?: string
}) {
  const [dx, setDx] = useState(0)
  const [gone, setGone] = useState<0 | 1 | -1>(0)
  const start = useRef<{ x: number; y: number; id: number } | null>(null)
  const mode = useRef<'idle' | 'swipe' | 'scroll'>('idle')
  const armed = useRef(false)
  const moved = useRef(false)

  function down(e: React.PointerEvent<HTMLDivElement>) {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    start.current = { x: e.clientX, y: e.clientY, id: e.pointerId }
    mode.current = 'idle'
    armed.current = false
    moved.current = false
  }

  function move(e: React.PointerEvent<HTMLDivElement>) {
    const s = start.current
    if (!s || s.id !== e.pointerId || mode.current === 'scroll') return
    const x = e.clientX - s.x
    const y = e.clientY - s.y
    if (mode.current === 'idle') {
      if (Math.abs(y) > 10 && Math.abs(y) > Math.abs(x)) {
        mode.current = 'scroll'
        return
      }
      if (Math.abs(x) > 12 && Math.abs(x) > Math.abs(y) * 1.5 && ((x > 0 && props.onRight) || (x < 0 && props.onLeft))) {
        mode.current = 'swipe'
        moved.current = true
        try {
          e.currentTarget.setPointerCapture(e.pointerId)
        } catch {
          // fine without capture
        }
      } else return
    }
    const allowed = x > 0 ? (props.onRight ? x : 0) : props.onLeft ? x : 0
    const pull = Math.abs(allowed) <= TRIGGER ? allowed : Math.sign(allowed) * (TRIGGER + (Math.abs(allowed) - TRIGGER) * 0.4)
    const nowArmed = Math.abs(allowed) >= TRIGGER
    if (nowArmed !== armed.current) {
      armed.current = nowArmed
      if (nowArmed) navigator.vibrate?.(15)
    }
    setDx(pull)
  }

  function up() {
    const wasSwipe = mode.current === 'swipe'
    start.current = null
    mode.current = 'idle'
    if (wasSwipe && armed.current) {
      const dir = dx > 0 ? 1 : -1
      setGone(dir)
      setTimeout(() => {
        if (dir > 0) props.onRight?.()
        else props.onLeft?.()
        setGone(0)
        setDx(0)
      }, 220)
    } else setDx(0)
    armed.current = false
  }

  const showing = gone ? gone : Math.sign(dx)
  return (
    <div className={`swipe-row${props.className ? ` ${props.className}` : ''}`}>
      {showing > 0 && props.right && (
        <span className={Math.abs(dx) >= TRIGGER || gone ? 'swipe-under right armed' : 'swipe-under right'} aria-hidden>
          {props.right.icon} {props.right.label}
        </span>
      )}
      {showing < 0 && props.left && (
        <span className={Math.abs(dx) >= TRIGGER || gone ? 'swipe-under left armed' : 'swipe-under left'} aria-hidden>
          {props.left.label} {props.left.icon}
        </span>
      )}
      <div
        className="swipe-row-body"
        style={{ transform: gone ? `translateX(${gone * 110}%)` : `translateX(${dx}px)`, transition: start.current && !gone ? 'none' : 'transform 0.25s ease' }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onClickCapture={(e) => {
          if (moved.current) {
            e.stopPropagation()
            e.preventDefault()
            moved.current = false
          }
        }}
      >
        {props.children}
      </div>
    </div>
  )
}
