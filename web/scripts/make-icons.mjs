// Draws the app icons (a white heart on coral) as PNG files, with no extra dependencies.
import { deflateSync } from 'node:zlib'
import { writeFileSync } from 'node:fs'

const CORAL = [232, 87, 107]
const WHITE = [255, 255, 255]

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
const crc32 = (buf) => {
  let c = 0xffffffff
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
const chunk = (type, data) => {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}

// Classic implicit heart curve: inside when (x² + y² − 1)³ − x²y³ ≤ 0.
const inHeart = (x, y) => (x * x + y * y - 1) ** 3 - x * x * y ** 3 <= 0

function drawIcon(size, heartScale) {
  const rows = []
  const ss = 4 // 4×4 supersampling for smooth edges
  for (let py = 0; py < size; py++) {
    const row = Buffer.alloc(1 + size * 3) // filter byte 0, then RGB
    for (let px = 0; px < size; px++) {
      let hits = 0
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const u = ((px + (sx + 0.5) / ss) / size - 0.5) * 2 / heartScale
          const v = -((py + (sy + 0.5) / ss) / size - 0.5) * 2 / heartScale + 0.12
          if (inHeart(u * 1.25, v * 1.25)) hits++
        }
      }
      const t = hits / (ss * ss)
      for (let i = 0; i < 3; i++) row[1 + px * 3 + i] = Math.round(CORAL[i] * (1 - t) + WHITE[i] * t)
    }
    rows.push(row)
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 2 // colour type: RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(Buffer.concat(rows))),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

const out = new URL('../public/', import.meta.url)
writeFileSync(new URL('icon-192.png', out), drawIcon(192, 0.62))
writeFileSync(new URL('icon-512.png', out), drawIcon(512, 0.62))
writeFileSync(new URL('icon-512-maskable.png', out), drawIcon(512, 0.48)) // inside the maskable safe zone
writeFileSync(new URL('apple-touch-icon.png', out), drawIcon(180, 0.62))
console.log('Icons written to public/')
