import { photoBlob } from '../../lib/photos'

export interface ShareCardInput {
  title: string
  days: string | null
  lines: string[]
  photoIds: string[]
  footer: string
}

/** Draws our month as one tall picture (1080×1350, Instagram's portrait size) and returns it as a PNG. */
export async function drawShareCard(input: ShareCardInput): Promise<Blob> {
  const W = 1080
  const H = 1350
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!
  const bg = ctx.createLinearGradient(0, 0, W, H)
  bg.addColorStop(0, '#ffd6e0')
  bg.addColorStop(0.55, '#ffe9d6')
  bg.addColorStop(1, '#fff4e6')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)

  const font = (px: number, weight = 600) => `${weight} ${px}px -apple-system, "PingFang SC", "Helvetica Neue", sans-serif`
  ctx.textAlign = 'center'
  ctx.fillStyle = '#5a2a3a'
  ctx.font = font(64, 800)
  ctx.fillText(input.title, W / 2, 130)
  let y = 170
  if (input.days) {
    ctx.font = font(38, 600)
    ctx.fillStyle = '#b4466a'
    ctx.fillText(input.days, W / 2, 200)
    y = 240
  }

  // Up to 4 photos in a rounded 2×2 (or one wide) collage.
  const ids = input.photoIds.slice(0, 4)
  const images = (await Promise.all(ids.map((id) => photoBlob(id).then(createImageBitmap).catch(() => null)))).filter(Boolean) as ImageBitmap[]
  if (images.length) {
    const box = { x: 80, y, w: W - 160, h: 470 }
    const gap = 14
    const cells =
      images.length === 1
        ? [{ x: 0, y: 0, w: 1, h: 1 }]
        : images.length === 2
          ? [{ x: 0, y: 0, w: 0.5, h: 1 }, { x: 0.5, y: 0, w: 0.5, h: 1 }]
          : images.length === 3
            ? [{ x: 0, y: 0, w: 0.5, h: 1 }, { x: 0.5, y: 0, w: 0.5, h: 0.5 }, { x: 0.5, y: 0.5, w: 0.5, h: 0.5 }]
            : [{ x: 0, y: 0, w: 0.5, h: 0.5 }, { x: 0.5, y: 0, w: 0.5, h: 0.5 }, { x: 0, y: 0.5, w: 0.5, h: 0.5 }, { x: 0.5, y: 0.5, w: 0.5, h: 0.5 }]
    images.forEach((img, i) => {
      const c = cells[i]
      const x = box.x + c.x * box.w + (c.x ? gap / 2 : 0)
      const yy = box.y + c.y * box.h + (c.y ? gap / 2 : 0)
      const w = c.w * box.w - (c.w < 1 ? gap / 2 : 0)
      const h = c.h * box.h - (c.h < 1 ? gap / 2 : 0)
      ctx.save()
      ctx.beginPath()
      ctx.roundRect(x, yy, w, h, 28)
      ctx.clip()
      const scale = Math.max(w / img.width, h / img.height)
      ctx.drawImage(img, x + (w - img.width * scale) / 2, yy + (h - img.height * scale) / 2, img.width * scale, img.height * scale)
      ctx.restore()
    })
    y = box.y + box.h + 70
  } else {
    y += 40
  }

  // The highlights, one per line, wrapped and stopped before the footer.
  ctx.textAlign = 'left'
  ctx.fillStyle = '#4a2a35'
  const size = images.length ? 34 : 46
  ctx.font = font(size, 600)
  const maxW = W - 180
  const rows: (string | null)[] = []
  for (const line of input.lines) rows.push(...wrap(ctx, line, maxW), null)
  rows.pop()
  const step = size * 1.45
  const blockH = rows.reduce<number>((h, r) => h + (r === null ? 10 : step), 0)
  // Without photos, the highlights sit in the middle of the space that's left.
  if (!images.length) y = Math.max(y, y + (H - 130 - y - blockH) / 2)
  for (const row of rows) {
    if (row === null) {
      y += 10
      continue
    }
    if (y > H - 130) break
    ctx.fillText(row, 90, y)
    y += step
  }

  ctx.textAlign = 'center'
  ctx.fillStyle = '#b4466a'
  ctx.font = font(32, 700)
  ctx.fillText(input.footer, W / 2, H - 60)

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('draw'))), 'image/png'))
}

/** Splits text into lines that fit `maxW` (by words, or by characters for Chinese). */
function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const out: string[] = []
  let line = ''
  const tokens = /\s/.test(text) ? text.split(/(\s+)/) : [...text]
  for (const tok of tokens) {
    const next = line + tok
    if (ctx.measureText(next).width > maxW && line.trim()) {
      out.push(line.trim())
      line = tok.trimStart()
    } else line = next
  }
  if (line.trim()) out.push(line.trim())
  return out
}

/** Opens the share sheet with the picture (Save Image, Instagram…), or downloads it. */
export async function shareImage(blob: Blob, name: string) {
  const file = new File([blob], name, { type: 'image/png' })
  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file] })
  } else {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = name
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }
}
