import type { Item } from '../../lib/types'

/** My cartoon figure (one per person, shared). */
export interface AvatarData {
  skin: string
  hair: string
  hairColor: string
  eyes: string
  mouth: string
  extra: string
  outfit: string
}

export const SKINS = ['#ffe0c7', '#f6c9a5', '#e8b48a', '#c98e62', '#9c6644', '#6b4330']
export const HAIRS = ['short', 'long', 'bob', 'bun', 'ponytail', 'spiky', 'curly', 'bald'] as const
export const HAIR_COLORS = ['#2b1d16', '#5a3825', '#a0662f', '#e0b15c', '#c0392b', '#8e8e8e', '#e88aa8', '#5b6ee1']
export const EYES = ['round', 'big', 'dot', 'happy', 'wink', 'sleepy'] as const
export const MOUTHS = ['smile', 'grin', 'open', 'flat', 'tongue'] as const
export const EXTRAS = ['none', 'blush', 'glasses', 'beard', 'bow', 'cap', 'earrings'] as const
export const OUTFITS = ['#e8576b', '#f39c6b', '#f6c667', '#4fbf8a', '#3b82f6', '#a06cd5', '#2d2d2d', '#ffffff']

export const LABELS: Record<string, string> = {
  short: 'Short', long: 'Long', bob: 'Bob', bun: 'Bun', ponytail: 'Ponytail', spiky: 'Spiky', curly: 'Curly', bald: 'Bald',
  round: 'Sparkly', dot: 'Dots', happy: 'Happy', big: 'Big', wink: 'Wink', sleepy: 'Sleepy',
  smile: 'Smile', grin: 'Grin', open: 'Open', flat: 'Calm', tongue: 'Cheeky',
  none: 'None', blush: 'Blush', glasses: 'Glasses', beard: 'Beard', bow: 'Bow', cap: 'Cap', earrings: 'Earrings',
}

export const DEFAULT_AVATARS: AvatarData[] = [
  { skin: SKINS[1], hair: 'short', hairColor: HAIR_COLORS[0], eyes: 'round', mouth: 'smile', extra: 'none', outfit: OUTFITS[4] },
  { skin: SKINS[0], hair: 'long', hairColor: HAIR_COLORS[1], eyes: 'big', mouth: 'smile', extra: 'blush', outfit: OUTFITS[0] },
]

/** Someone's avatar, or a friendly default until they make one (a boy or girl to match their gender, if set). */
export function avatarOf(items: Item<AvatarData>[] | null | undefined, member: string, fallback = 0, gender?: string | null): AvatarData {
  const mine = (items ?? []).filter((a) => a.owner === member).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]
  if (mine) return mine.data
  if (gender === 'male') return DEFAULT_AVATARS[0]
  if (gender === 'female') return DEFAULT_AVATARS[1]
  return DEFAULT_AVATARS[fallback % DEFAULT_AVATARS.length]
}

/** A person emoji to match their gender in Settings: 👨, 👩, or 🧑 if not set. */
export function personEmoji(gender?: string | null) {
  return gender === 'male' ? '👨' : gender === 'female' ? '👩' : '🧑'
}

export function hasAvatar(items: Item<AvatarData>[] | null | undefined, member: string) {
  return (items ?? []).some((a) => a.owner === member)
}

/** Things our two avatars can do together. */
export const ACTIONS: { id: string; emoji: string; label: string; sent: string }[] = [
  { id: 'hug', emoji: '🤗', label: 'Hug', sent: 'sent you a hug' },
  { id: 'kiss', emoji: '😘', label: 'Kiss', sent: 'sent you a kiss' },
  { id: 'highfive', emoji: '🙌', label: 'High five', sent: 'gave you a high five' },
  { id: 'holdhands', emoji: '🤝', label: 'Hold hands', sent: 'is holding your hand' },
  { id: 'dance', emoji: '💃', label: 'Dance', sent: 'is dancing with you' },
  { id: 'cuddle', emoji: '😴', label: 'Cuddle', sent: 'wants to cuddle' },
  { id: 'pat', emoji: '🫳', label: 'Head pat', sent: 'patted your head' },
  { id: 'wave', emoji: '👋', label: 'Wave', sent: 'waved at you' },
  { id: 'poke', emoji: '👉', label: 'Poke', sent: 'poked you' },
  { id: 'love', emoji: '💕', label: 'Love you', sent: 'says I love you' },
]

export function actionOf(id: string) {
  return ACTIONS.find((a) => a.id === id) ?? ACTIONS[0]
}
