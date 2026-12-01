import { useRef, useState, type ReactNode } from 'react'

/** How far (px) a message must be dragged to count as "reply". */
const TRIGGER = 56
const MAX = 80

/**
 * Drag a message to reply to it, like WhatsApp: my partner's to the right, mine (on the right edge)
 * to the left. Up-and-down drags are left to the
 * page so the chat still scrolls; a tap still reaches the message (to open its menu).
 */
export function SwipeToReply({ onReply, mine = false, children }: { onReply: () => void; mine?: boolean; children: ReactNode }) {
  const dir = mine ? -1 : 1
  const [dx, setDx] = useState(0)
  const [settling, setSettling] = useState(false)
  const start = useRef<{ x: number; y: number; id: number } | null>(null)
  const mode = useRef<'idle' | 'swipe' | 'scroll'>('idle')
  const swiped = useRef(false)
  const armed = useRef(false)

  function down(e: React.PointerEvent<HTMLDivElement>) {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    start.current = { x: e.clientX, y: e.clientY, id: e.pointerId }
    mode.current = 'idle'
    swiped.current = false
    armed.current = false
    setSettling(false)
  }

  function move(e: React.PointerEvent<HTMLDivElement>) {
    const s = start.current
    if (!s || s.id !== e.pointerId || mode.current === 'scroll') return
    const x = (e.clientX - s.x) * dir
    const y = e.clientY - s.y
    if (mode.current === 'idle') {
      if (Math.abs(y) > 10 && Math.abs(y) > Math.abs(x)) {
        mode.current = 'scroll' // let the page scroll
        return
      }
      if (x > 10 && x > Math.abs(y) * 1.5) {
        mode.current = 'swipe'
        try {
          e.currentTarget.setPointerCapture(e.pointerId)
        } catch {
          // keeps working without capture
        }
      } else {
        return
      }
    }
    // Follows the finger, slowing down past the trigger point like a rubber band.
    const pull = Math.max(0, x)
    const shown = pull <= TRIGGER ? pull : Math.min(MAX, TRIGGER + (pull - TRIGGER) * 0.35)
    if (!armed.current && pull >= TRIGGER) {
      armed.current = true
      navigator.vibrate?.(15)
    } else if (armed.current && pull < TRIGGER) {
      armed.current = false
    }
    setDx(shown)
  }

  function up() {
    if (mode.current === 'swipe') {
      swiped.current = true
      if (armed.current) onReply()
    }
    start.current = null
    mode.current = 'idle'
    armed.current = false
    setSettling(true)
    setDx(0)
  }

  return (
    <div
      className={mine ? 'swipe-reply mine' : 'swipe-reply'}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      // A swipe should not also count as a tap on the message.
      onClickCapture={(e) => {
        if (swiped.current) {
          e.stopPropagation()
          e.preventDefault()
          swiped.current = false
        }
      }}
    >
      <span
        className={dx >= TRIGGER ? 'swipe-reply-icon ready' : 'swipe-reply-icon'}
        style={{ opacity: Math.min(1, dx / TRIGGER), transform: `scale(${0.6 + 0.4 * Math.min(1, dx / TRIGGER)})` }}
        aria-hidden
      >
        ↩︎
      </span>
      <div className={settling ? 'swipe-reply-body settling' : 'swipe-reply-body'} style={dx ? { transform: `translateX(${dx * dir}px)` } : undefined}>
        {children}
      </div>
    </div>
  )
}
