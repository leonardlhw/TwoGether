import { useEffect, useRef, useState } from 'react'
import { api } from '../../lib/api'
import { usePresence } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import { onRelay, sendRelay } from '../../lib/live'
import { celebrate } from '../../lib/motion'
import type { Space } from '../../lib/types'
import type { Tab } from '../Shell'

const COLORS = ['#111111', '#e8576b', '#f39c6b', '#f6c667', '#4fbf8a', '#3b82f6', '#a06cd5', '#ffffff']
const SIZES = [4, 9, 18]
const SIZE = 900 // canvas pixels, shown scaled to the screen
const FLUSH_MS = 50

interface Stroke {
  id: string
  who: string
  color: string
  size: number
  points: [number, number][]
}

/** Kept while the app is open, so leaving the screen and coming back keeps the drawing. */
let board: Stroke[] = []

function paint(ctx: CanvasRenderingContext2D, s: Stroke, from = 0) {
  ctx.strokeStyle = s.color
  ctx.fillStyle = s.color
  ctx.lineWidth = s.size
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  if (s.points.length === 1) {
    ctx.beginPath()
    ctx.arc(s.points[0][0], s.points[0][1], s.size / 2, 0, Math.PI * 2)
    ctx.fill()
    return
  }
  ctx.beginPath()
  const start = Math.max(0, from - 1)
  s.points.slice(start).forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
  ctx.stroke()
}

/** One canvas, both of us drawing on it at the same time, live. Send it to chat to keep it. */
export function DrawTogether({ space, goTo }: { space: Space; goTo: (tab: Tab) => void }) {
  const partner = space.members.find((m) => m.id !== space.me)
  const { online } = usePresence(partner?.id)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [color, setColor] = useState(COLORS[1])
  const [size, setSize] = useState(SIZES[1])
  const [count, setCount] = useState(board.length)
  const [pen, setPen] = useState<{ x: number; y: number; at: number } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const drawing = useRef<Stroke | null>(null)
  const pending = useRef<{ stroke: Stroke; from: number } | null>(null)
  const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined)

  const redraw = () => {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx) return
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, SIZE, SIZE)
    board.forEach((s) => paint(ctx, s))
    setCount(board.length)
  }

  useEffect(() => {
    redraw()
    // Say hello: if my partner is already drawing, they send me what's on the board.
    sendRelay({ kind: 'draw-hello' })
    const stop = onRelay((from, data) => {
      if (from !== partner?.id) return
      const ctx = canvas.current?.getContext('2d')
      if (data.kind === 'draw') {
        const id = String(data.id)
        let s = board.find((x) => x.id === id)
        const pts = (data.pts as [number, number][]) ?? []
        if (!s) {
          s = { id, who: from, color: String(data.color), size: Number(data.size), points: [] }
          board.push(s)
        }
        const before = s.points.length
        s.points.push(...pts)
        if (ctx) paint(ctx, s, before)
        const last = pts[pts.length - 1]
        if (last) setPen({ x: last[0] / SIZE, y: last[1] / SIZE, at: Date.now() })
        setCount(board.length)
      } else if (data.kind === 'draw-undo') {
        board = board.filter((x) => x.id !== data.id)
        redraw()
      } else if (data.kind === 'draw-clear') {
        board = []
        redraw()
      } else if (data.kind === 'draw-hello' && board.length) {
        // Catch them up (the last strokes that fit in one message).
        const recent: Stroke[] = []
        let chars = 0
        for (const s of [...board].reverse()) {
          chars += JSON.stringify(s).length
          if (chars > 14_000) break
          recent.unshift(s)
        }
        sendRelay({ kind: 'draw-state', strokes: recent })
      } else if (data.kind === 'draw-state' && !board.length) {
        board = (data.strokes as Stroke[]) ?? []
        redraw()
      }
    })
    return () => {
      stop()
      clearInterval(timer.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partner?.id])

  // The partner's pen dot fades a moment after they stop.
  useEffect(() => {
    if (!pen) return
    const id = setTimeout(() => setPen(null), 1200)
    return () => clearTimeout(id)
  }, [pen])

  function point(e: React.PointerEvent<HTMLCanvasElement>): [number, number] {
    const rect = e.currentTarget.getBoundingClientRect()
    return [Math.round(((e.clientX - rect.left) / rect.width) * SIZE), Math.round(((e.clientY - rect.top) / rect.height) * SIZE)]
  }

  function flush() {
    const p = pending.current
    if (!p || p.stroke.points.length <= p.from) return
    const pts = p.stroke.points.slice(p.from)
    sendRelay({ kind: 'draw', id: p.stroke.id, color: p.stroke.color, size: p.stroke.size, pts })
    p.from = p.stroke.points.length
  }

  function down(e: React.PointerEvent<HTMLCanvasElement>) {
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // fine without capture
    }
    const s: Stroke = { id: `${space.me.slice(0, 4)}-${Date.now()}`, who: space.me, color, size: size * (SIZE / 360), points: [point(e)] }
    drawing.current = s
    board.push(s)
    pending.current = { stroke: s, from: 0 }
    paint(e.currentTarget.getContext('2d')!, s)
    clearInterval(timer.current)
    timer.current = setInterval(flush, FLUSH_MS)
  }

  function move(e: React.PointerEvent<HTMLCanvasElement>) {
    const s = drawing.current
    if (!s) return
    s.points.push(point(e))
    paint(e.currentTarget.getContext('2d')!, s, s.points.length - 1)
  }

  function up() {
    if (!drawing.current) return
    drawing.current = null
    flush()
    clearInterval(timer.current)
    setCount(board.length)
  }

  function undo() {
    const mine = [...board].reverse().find((s) => s.who === space.me)
    if (!mine) return
    board = board.filter((s) => s !== mine)
    sendRelay({ kind: 'draw-undo', id: mine.id })
    redraw()
  }

  function clear() {
    if (!window.confirm(t('Clear the drawing for both of you?'))) return
    board = []
    sendRelay({ kind: 'draw-clear' })
    redraw()
  }

  async function send(el: Element) {
    if (!canvas.current) return
    setBusy(true)
    setError(null)
    try {
      const blob = await new Promise<Blob>((resolve, reject) => canvas.current!.toBlob((b) => (b ? resolve(b) : reject(new Error('empty'))), 'image/jpeg', 0.88))
      const photoId = await api.uploadPhoto(blob)
      await api.addItem('chat', { photoId, doodle: true })
      celebrate(['🎨', '💕', '✨'], el, 14)
      setTimeout(() => goTo('chat'), 600)
    } catch {
      setError(t('Something went wrong. Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="stack">
      <section className="card draw-head">
        <span className={online ? 'draw-presence on' : 'draw-presence'}>
          {online ? t('{name} is here, draw together!', { name: partner?.displayName ?? '' }) : t('{name} isn’t here yet. Ask them to open Draw together.', { name: partner?.displayName ?? '' })}
        </span>
      </section>
      <div className="draw-board">
        <canvas ref={canvas} width={SIZE} height={SIZE} className="doodle-canvas" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
        {pen && (
          <span className="draw-pen" style={{ left: `${pen.x * 100}%`, top: `${pen.y * 100}%` }} aria-hidden>
            <span>{partner?.displayName}</span>
          </span>
        )}
      </div>
      <section className="card draw-tools">
        <div className="doodle-colors" role="radiogroup" aria-label={t('Colour')}>
          {COLORS.map((c) => (
            <button key={c} role="radio" aria-checked={c === color} aria-label={c} style={{ background: c }} onClick={() => setColor(c)} />
          ))}
        </div>
        <div className="doodle-tools">
          {SIZES.map((s) => (
            <button key={s} className={s === size ? 'doodle-size on' : 'doodle-size'} onClick={() => setSize(s)} aria-label={t('Brush size')}>
              <span style={{ width: s + 4, height: s + 4, background: color }} />
            </button>
          ))}
          <button className="button small" onClick={undo} disabled={!board.some((s) => s.who === space.me)}>
            ↶ {t('Undo')}
          </button>
          <button className="button small" onClick={clear} disabled={!count}>
            🧽 {t('Clear')}
          </button>
        </div>
        <button className="button primary" onClick={(e) => send(e.currentTarget)} disabled={busy || !count}>
          {busy ? t('Sending…') : `💬 ${t('Send to chat')}`}
        </button>
        {error && <p className="error">{error}</p>}
        <p className="muted small">{t('Live while you’re both here. Send it to chat to keep it.')}</p>
      </section>
    </div>
  )
}
