/** The cards on Us that can be hidden or moved. Moments, a partner's bad mood and banners always show. */
export const US_SECTIONS: { id: string; emoji: string; label: string }[] = [
  { id: 'now', emoji: '✅', label: 'Going on now & do now' },
  { id: 'status', emoji: '🙊', label: 'Status' },
  { id: 'together', emoji: '❤️', label: 'Days together & love check-in' },
  { id: 'closer', emoji: '🌍', label: 'Getting closer' },
  { id: 'touch', emoji: '💗', label: 'Live touch' },
  { id: 'streaks', emoji: '🔥', label: 'Streaks & badges' },
  { id: 'question', emoji: '💬', label: 'Question of the day' },
  { id: 'today', emoji: '☀️', label: 'Today' },
  { id: 'mood', emoji: '😊', label: 'How we’re feeling' },
  { id: 'timeline', emoji: '🕒', label: 'Timeline' },
  { id: 'shortcuts', emoji: '🧩', label: 'Shortcuts' },
  { id: 'tonight', emoji: '🍽️', label: 'Tonight we eat' },
  { id: 'checkin', emoji: '🏠', label: 'Home safe check-in' },
  { id: 'upcoming', emoji: '🗓️', label: 'Coming up' },
  { id: 'recap', emoji: '📊', label: 'Weekly recap (Sun & Mon)' },
]

export interface UsLayout {
  order: string[]
  hidden: string[]
}

/** My saved order (new cards slot in where they belong by default), minus nothing. */
export function resolveLayout(saved: Partial<UsLayout> | null | undefined): UsLayout {
  const ids = US_SECTIONS.map((s) => s.id)
  const known = (saved?.order ?? []).filter((id) => ids.includes(id))
  const order = [...known]
  for (const [i, id] of ids.entries()) {
    if (order.includes(id)) continue
    // Put a card I've never placed right after the one before it in the default order.
    const before = ids.slice(0, i).reverse().find((x) => order.includes(x))
    order.splice(before ? order.indexOf(before) + 1 : 0, 0, id)
  }
  return { order, hidden: (saved?.hidden ?? []).filter((id) => ids.includes(id)) }
}

export function move(order: string[], id: string, by: -1 | 1): string[] {
  const i = order.indexOf(id)
  const j = i + by
  if (i < 0 || j < 0 || j >= order.length) return order
  const next = [...order]
  ;[next[i], next[j]] = [next[j], next[i]]
  return next
}
