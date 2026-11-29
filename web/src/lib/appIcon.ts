/**
 * The home screen icon. iPhone reads it when TwoGether is added to the Home Screen, so a new
 * choice shows after removing the app and adding it again (nothing else is lost). It also
 * changes the browser tab icon straight away.
 */
export interface IconStyle {
  id: string
  label: string
  colors: [string, string]
  emoji: string
}

export const ICONS: IconStyle[] = [
  { id: 'default', label: 'Classic', colors: ['#e8576b', '#f39c6b'], emoji: '' },
  { id: 'hearts', label: 'Sweetheart', colors: ['#ff8fb1', '#e8578f'], emoji: '💕' },
  { id: 'kiss', label: 'Kiss', colors: ['#ffd1dc', '#ff6b8b'], emoji: '💋' },
  { id: 'paw', label: 'Pet lovers', colors: ['#f6c667', '#e0702a'], emoji: '🐾' },
  { id: 'night', label: 'Starry night', colors: ['#1d2140', '#6a3dd6'], emoji: '🌙' },
  { id: 'blossom', label: 'Blossom', colors: ['#fde4ec', '#f7a6c4'], emoji: '🌸' },
  { id: 'ocean', label: 'Ocean', colors: ['#7fd3e8', '#2f7fd6'], emoji: '🐳' },
  { id: 'mint', label: 'Mint', colors: ['#a3e4c5', '#1b9470'], emoji: '🍀' },
]

const KEY = 'twogether.appIcon'

export interface IconChoice {
  id: string
  /** For id 'photo': a small square picture (data URL) and where it's stored on the server. */
  photo?: string
  photoId?: string | null
}

export function loadIcon(): IconChoice {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null') ?? { id: 'default' }
  } catch {
    return { id: 'default' }
  }
}

export function saveIcon(choice: IconChoice) {
  try {
    localStorage.setItem(KEY, JSON.stringify(choice))
  } catch {
    // too big or storage off: it still applies until the app reloads
  }
  applyIcon(choice)
}

/** Draws an icon style as a square PNG (iPhone rounds the corners itself). */
export function drawIcon(style: IconStyle, size = 180): string {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const g = canvas.getContext('2d')!
  const grad = g.createLinearGradient(0, 0, size, size)
  grad.addColorStop(0, style.colors[0])
  grad.addColorStop(1, style.colors[1])
  g.fillStyle = grad
  g.fillRect(0, 0, size, size)
  // a soft glow
  const glow = g.createRadialGradient(size * 0.3, size * 0.25, 0, size * 0.3, size * 0.25, size * 0.7)
  glow.addColorStop(0, 'rgba(255,255,255,0.35)')
  glow.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = glow
  g.fillRect(0, 0, size, size)
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  if (style.emoji) {
    g.font = `${Math.round(size * 0.5)}px "Apple Color Emoji", "Segoe UI Emoji", sans-serif`
    g.fillText(style.emoji, size / 2, size * 0.54)
  } else {
    // two overlapping hearts, like the classic icon
    g.fillStyle = '#fff'
    g.font = `bold ${Math.round(size * 0.46)}px system-ui, sans-serif`
    g.fillText('♥', size * 0.42, size * 0.5)
    g.globalAlpha = 0.75
    g.fillText('♥', size * 0.6, size * 0.56)
    g.globalAlpha = 1
  }
  return canvas.toDataURL('image/png')
}

function setLink(rel: string, href: string) {
  let link = document.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`)
  if (!link) {
    link = document.createElement('link')
    link.rel = rel
    document.head.appendChild(link)
  }
  link.removeAttribute('type')
  link.href = href
}

export function applyIcon(choice: IconChoice = loadIcon()) {
  if (choice.id === 'default') {
    setLink('apple-touch-icon', '/apple-touch-icon.png')
    setLink('icon', '/icon.svg')
    return
  }
  const href = choice.id === 'photo' && choice.photo ? choice.photo : drawIcon(ICONS.find((i) => i.id === choice.id) ?? ICONS[0])
  setLink('apple-touch-icon', href)
  setLink('icon', href)
}

/** Brings this phone's icon in line with the choice saved on my account (e.g. in Safari before adding to the Home Screen). */
export async function syncIconFromAccount(saved: { id: string; photoId?: string | null } | undefined, loadPhoto: (id: string) => Promise<Blob>) {
  if (!saved) return
  const local = loadIcon()
  if (local.id === saved.id && (saved.id !== 'photo' || local.photoId === saved.photoId)) return
  if (saved.id === 'photo' && saved.photoId) {
    try {
      const blob = await loadPhoto(saved.photoId)
      const photo = await new Promise<string>((resolve, reject) => {
        const r = new FileReader()
        r.onload = () => resolve(String(r.result))
        r.onerror = reject
        r.readAsDataURL(blob)
      })
      saveIcon({ id: 'photo', photo, photoId: saved.photoId })
    } catch {
      // keep the current icon
    }
    return
  }
  saveIcon({ id: saved.id })
}
