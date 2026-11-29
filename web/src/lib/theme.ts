/**
 * How the app looks on this phone: light/dark mode, colour theme and background.
 * Saved per phone (each of you can pick your own) and applied as attributes on <html>,
 * which styles.css reads.
 */

/** 'night': light by day, dark from 10 pm to 7 am (switches by itself). */
export type Mode = 'system' | 'light' | 'dark' | 'night'

export function isNightTime(now = new Date()): boolean {
  const h = now.getHours()
  return h >= 22 || h < 7
}
export type Accent = 'coral' | 'ocean' | 'mint' | 'lavender' | 'sunset' | 'graphite'
export type Background = 'none' | 'gradient' | 'hearts' | 'dots' | 'stars' | 'image'

export interface Theme {
  mode: Mode
  accent: Accent
  background: Background
}

export const ACCENTS: { value: Accent; color: string; label: string }[] = [
  { value: 'coral', color: '#e8576b', label: 'Coral' },
  { value: 'ocean', color: '#2f7fd6', label: 'Ocean' },
  { value: 'mint', color: '#1b9470', label: 'Mint' },
  { value: 'lavender', color: '#7b5cd6', label: 'Lavender' },
  { value: 'sunset', color: '#e0702a', label: 'Sunset' },
  { value: 'graphite', color: '#3d3d45', label: 'Graphite' },
]

export const BACKGROUNDS: Background[] = ['none', 'gradient', 'hearts', 'dots', 'stars', 'image']

const THEME_KEY = 'twogether.theme'
const IMAGE_KEY = 'twogether.bgImage'
const DEFAULT: Theme = { mode: 'system', accent: 'coral', background: 'none' }

export function loadTheme(): Theme {
  try {
    return { ...DEFAULT, ...JSON.parse(localStorage.getItem(THEME_KEY) ?? '{}') }
  } catch {
    return DEFAULT
  }
}

export function loadBackgroundImage(): string | null {
  try {
    return localStorage.getItem(IMAGE_KEY)
  } catch {
    return null
  }
}

export function applyTheme(theme: Theme) {
  const root = document.documentElement
  root.dataset.mode = theme.mode === 'night' ? (isNightTime() ? 'dark' : 'light') : theme.mode
  root.dataset.accent = theme.accent
  const image = theme.background === 'image' ? loadBackgroundImage() : null
  root.dataset.bg = theme.background === 'image' && !image ? 'none' : theme.background
  if (image) root.style.setProperty('--bg-image', `url("${image}")`)
  else root.style.removeProperty('--bg-image')
  // The phone's status bar colour follows the theme's background.
  requestAnimationFrame(() => {
    const bg = getComputedStyle(root).getPropertyValue('--bg').trim()
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg || '#fff8f6')
  })
}

export function saveTheme(theme: Theme) {
  try {
    localStorage.setItem(THEME_KEY, JSON.stringify(theme))
  } catch {
    // still applied for now
  }
  applyTheme(theme)
}

/** Keeps a photo (already shrunk) as this phone's background. Throws if the phone's storage is full. */
export async function saveBackgroundImage(image: Blob) {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(image)
  })
  localStorage.setItem(IMAGE_KEY, dataUrl)
}
