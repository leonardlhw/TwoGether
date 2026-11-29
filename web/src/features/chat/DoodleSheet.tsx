import { useEffect, useRef, useState } from 'react'
import { Sheet } from '../../components/Sheet'
import { api } from '../../lib/api'
import { t } from '../../lib/i18n'
import { shrinkImage } from '../../lib/photos'

const COLORS = ['#111111', '#ffffff', '#e8576b', '#f39c6b', '#f6c667', '#4fbf8a', '#3b82f6', '#a06cd5']
const SIZES = [4, 9, 18]
const SIZE = 900 // canvas pixels; shown scaled to the screen

type Stroke = { color: string; size: number; points: [number, number][] }

/** Draw with a finger (optionally on top of a photo) and send it as a picture, like a story doodle. */
export function DoodleSheet({ onClose, onSend }: { onClose: () => void; onSend: (photoId: string) => Promise<void> }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const [strokes, setStrokes] = useState<Stroke[]>([])
  const [color, setColor] = useState(COLORS[2])
  const [size, setSize] = useState(SIZES[1])
  const [background, setBackground] = useState<HTMLImageElement | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const drawing = useRef<Stroke | null>(null)

  // Redraw everything whenever the picture changes.
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx) return
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, SIZE, SIZE)
    if (background) {
      // cover the square, like a photo crop
      const scale = Math.max(SIZE / background.width, SIZE / background.height)
      const w = background.width * scale
      const h = background.height * scale
      ctx.drawImage(background, (SIZE - w) / 2, (SIZE - h) / 2, w, h)
    }
    for (const s of strokes) paint(ctx, s)
  }, [strokes, background])

  function paint(ctx: CanvasRenderingContext2D, s: Stroke) {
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
    s.points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
    ctx.stroke()
  }

  function point(e: React.PointerEvent<HTMLCanvasElement>): [number, number] {
    const rect = e.currentTarget.getBoundingClientRect()
    return [((e.clientX - rect.left) / rect.width) * SIZE, ((e.clientY - rect.top) / rect.height) * SIZE]
  }

  function down(e: React.PointerEvent<HTMLCanvasElement>) {
    e.currentTarget.setPointerCapture(e.pointerId)
    drawing.current = { color, size: size * (SIZE / 360), points: [point(e)] }
    paint(e.currentTarget.getContext('2d')!, drawing.current)
  }

  function move(e: React.PointerEvent<HTMLCanvasElement>) {
    const s = drawing.current
    if (!s) return
    s.points.push(point(e))
    const ctx = e.currentTarget.getContext('2d')!
    const n = s.points.length
    ctx.strokeStyle = s.color
    ctx.lineWidth = s.size
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(...s.points[n - 2])
    ctx.lineTo(...s.points[n - 1])
    ctx.stroke()
  }

  function up() {
    const s = drawing.current
    drawing.current = null
    if (s) setStrokes((all) => [...all, s])
  }

  async function pickPhoto(file: File) {
    const img = new Image()
    img.onload = () => setBackground(img)
    img.src = URL.createObjectURL(await shrinkImage(file, 1200))
  }

  async function send() {
    if (!canvas.current) return
    setBusy(true)
    setError(null)
    try {
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.current!.toBlob((b) => (b ? resolve(b) : reject(new Error('empty'))), 'image/jpeg', 0.88),
      )
      await onSend(await api.uploadPhoto(blob))
      onClose()
    } catch {
      setError(t('Something went wrong. Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet title={t('Doodle')} onClose={onClose}>
      <div className="doodle">
        <canvas
          ref={canvas}
          width={SIZE}
          height={SIZE}
          className="doodle-canvas"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
        />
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
          <button className="button small" onClick={() => setStrokes((all) => all.slice(0, -1))} disabled={!strokes.length}>
            ↶ {t('Undo')}
          </button>
          <button className="button small" onClick={() => { setStrokes([]); setBackground(null) }}>
            {t('Clear')}
          </button>
          <button className="button small" onClick={() => fileInput.current?.click()}>
            🖼 {t('Photo')}
          </button>
          <input ref={fileInput} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) pickPhoto(f) }} />
        </div>
        {error && <p className="error">{error}</p>}
        <button className="button primary" onClick={send} disabled={busy || (!strokes.length && !background)}>
          {busy ? t('Sending…') : t('Send doodle ✏️')}
        </button>
      </div>
    </Sheet>
  )
}
