/**
 * Stickers are sent as a short code in a chat message's `sticker` field:
 *   'e:🥰'           a big emoji
 *   'w:Miss you 🥺'  a word sticker (a cute pill)
 *   'p:<photoId>'    one of our own stickers made from a photo
 */

export interface StickerPack {
  id: string
  icon: string
  label: string
  stickers: string[]
}

export const PACKS: StickerPack[] = [
  { id: 'love', icon: '❤️', label: 'Love', stickers: ['❤️', '😘', '🥰', '😍', '💕', '💖', '💌', '🌹', '💋', '🫶', '💑', '💍'].map((e) => `e:${e}`) },
  {
    id: 'words',
    icon: '💬',
    label: 'Words',
    stickers: ['Love you 💕', 'Miss you 🥺', 'Good morning ☀️', 'Good night 🌙', 'On my way 🚗', 'Hungry 🍜', 'Sorry 🙏', 'Thank you 🌸', 'Proud of you ✨', 'Hug me 🤗'].map((w) => `w:${w}`),
  },
  { id: 'faces', icon: '😂', label: 'Faces', stickers: ['😂', '🤣', '😭', '🥺', '😡', '😴', '🤗', '😎', '🤔', '😳', '🙈', '🥳'].map((e) => `e:${e}`) },
  { id: 'couple', icon: '👫', label: 'Couple', stickers: ['👫', '🫂', '💏', '🍿', '🎬', '🛌', '☕', '🧋', '🎮', '✈️', '🏖️', '🎁'].map((e) => `e:${e}`) },
  { id: 'food', icon: '🍜', label: 'Food', stickers: ['🍕', '🍔', '🍣', '🍜', '🍰', '🍦', '🍩', '🥟', '🌮', '🍗', '🍓', '🥭'].map((e) => `e:${e}`) },
  { id: 'animals', icon: '🐶', label: 'Animals', stickers: ['🐶', '🐱', '🐼', '🐻', '🐰', '🦊', '🐨', '🐷', '🐧', '🐥', '🦄', '🐹'].map((e) => `e:${e}`) },
]

/** Word stickers are written in English and translated where shown. */
export const WORD_STICKERS = PACKS.find((p) => p.id === 'words')!.stickers.map((s) => s.slice(2))

const RECENT_KEY = 'twogether.recentStickers'

export function recentStickers(): string[] {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]')
  } catch {
    return []
  }
}

export function rememberSticker(code: string) {
  try {
    const next = [code, ...recentStickers().filter((c) => c !== code)].slice(0, 16)
    localStorage.setItem(RECENT_KEY, JSON.stringify(next))
  } catch {
    // not important
  }
}

export function forgetSticker(code: string) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(recentStickers().filter((c) => c !== code)))
  } catch {
    // not important
  }
}
