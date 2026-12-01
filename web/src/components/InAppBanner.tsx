import { useEffect, useRef, useState } from 'react'
import { useItems } from '../lib/hooks'
import { myPrefs, type PrefsData } from '../lib/prefs'
import { SLOTS } from '../features/meals/mealLogic'
import { getLang, t } from '../lib/i18n'
import { playSound } from '../lib/sound'
import type { Item, Space } from '../lib/types'
import { preview, requestChatJump, type ChatData } from '../features/chat/ChatScreen'
import type { Tab } from '../features/Shell'
import { isForMe } from '../features/inbox/inboxLogic'
import { markBanner } from '../lib/bannerClock'

interface Banner {
  key: string
  icon: string
  title: string
  body: string
  tab: Tab
  chatId?: string
  count: number
}

const SHOW_MS = 4200

/** What each kind of item looks like as a banner (null: no banner for it). */
export function describe(kind: string, item: Item<Record<string, unknown>>, name: string): Omit<Banner, 'key' | 'count'> | null {
  const d = item.data
  const s = (v: unknown) => (typeof v === 'string' ? v : '')
  switch (kind) {
    case 'chat':
      if (d.moment) return null // the moment banner covers it
      // A to-do or water reminder: its own banner, which opens that screen (not the chat).
      if (d.reminder === 'todo') return { icon: '⏰', title: t('Reminder from {name}', { name }), body: s(d.text), tab: 'plan' }
      if (d.reminder === 'water') return { icon: '💧', title: t('Reminder from {name}', { name }), body: s(d.text), tab: 'body' }
      return { icon: d.bot ? '🤖' : '💬', title: d.bot ? 'TwoGether AI' : name, body: preview(d as ChatData), tab: 'chat', chatId: item.id }
    case 'nudge':
      return { icon: '💌', title: name, body: s(d.text), tab: 'us' }
    case 'love_tap':
      return { icon: '❤️', title: name, body: t('sent you love today'), tab: 'us' }
    case 'chore_done':
      return { icon: '🧽', title: name, body: t('did {chore} (+{n})', { chore: s(d.title), n: Number(d.points) || 1 }), tab: 'chores' }
    case 'checkin':
      return { icon: d.type === 'home' ? '🏠' : d.type === 'leaving' ? '🚗' : '📍', title: name, body: d.type === 'home' ? t('is home safe') : d.type === 'leaving' ? t('is on the way') : d.type === 'arrived' ? t('has arrived') : t('shared their location'), tab: 'us' }
    case 'moment':
      return { icon: '📸', title: name, body: t('shared a moment'), tab: 'us' }
    case 'makeup':
      return { icon: '🚨', title: name, body: t('wants to talk things through'), tab: 'makeup' }
    // Everyday news (can be turned off in Settings → Notifications)
    case 'meal_log': {
      const slot = SLOTS.find((x) => x.id === d.slot) ?? SLOTS[4]
      return { icon: slot.emoji, title: name, body: `${t(slot.label)}: ${s(d.text)}`, tab: 'food' }
    }
    case 'memory':
      return d.recap ? null : { icon: '📸', title: name, body: t('added a memory: {title}', { title: s(d.title) }), tab: 'memories' }
    case 'status':
      return s(d.text) ? { icon: s(d.emoji) || '🙊', title: name, body: getLang() === 'zh' ? s(d.textZh) || s(d.text) : s(d.text), tab: 'us' } : { icon: '🙌', title: name, body: t('is free now'), tab: 'us' }
    case 'todo':
      return { icon: '📝', title: name, body: d.assignee === 'both' ? t('added a to-do for us: {text}', { text: s(d.text) }) : t('added a to-do for you: {text}', { text: s(d.text) }), tab: 'plan' }
    case 'expense':
      return d.split === 'personal' ? null : { icon: '💸', title: name, body: t('added spending: {note}', { note: s(d.note) || s(d.category) }), tab: 'money' }
    case 'poop':
      return d.endAt ? { icon: '💩', title: name, body: t('just pooped'), tab: 'body' } : null
    // In the 🔔 list only (no banner):
    case 'answer':
      return { icon: '🗨️', title: name, body: t('answered today’s question'), tab: 'questions' }
    case 'sleep':
      return { icon: '🌙', title: name, body: t('is going to sleep'), tab: 'sleep' }
    case 'letter_opened':
      return { icon: '💌', title: name, body: t('opened your letter “{title}”', { title: s(d.title) }), tab: 'letters' }
    default:
      return null
  }
}

const KINDS = ['chat', 'nudge', 'love_tap', 'chore_done', 'checkin', 'moment', 'makeup', 'meal_log', 'memory', 'status', 'todo', 'expense', 'poop']
const ACTIVITY = ['meal_log', 'memory', 'status', 'todo', 'expense', 'poop']

/**
 * When my partner does something while I'm elsewhere in the app, a banner slides down from the
 * top (like Instagram). Tap it to go there, swipe it up to dismiss; it hides by itself.
 */
export function InAppBanner({ space, tab, goTo }: { space: Space; tab: Tab; goTo: (tab: Tab) => void }) {
  const feeds = {
    chat: useItems<Record<string, unknown>>('chat', 5),
    nudge: useItems<Record<string, unknown>>('nudge', 5),
    love_tap: useItems<Record<string, unknown>>('love_tap', 5),
    chore_done: useItems<Record<string, unknown>>('chore_done', 5),
    checkin: useItems<Record<string, unknown>>('checkin', 5),
    moment: useItems<Record<string, unknown>>('moment', 5),
    makeup: useItems<Record<string, unknown>>('makeup', 5),
    meal_log: useItems<Record<string, unknown>>('meal_log', 5),
    memory: useItems<Record<string, unknown>>('memory', 5),
    status: useItems<Record<string, unknown>>('status', 5),
    todo: useItems<Record<string, unknown>>('todo', 5),
    expense: useItems<Record<string, unknown>>('expense', 5),
    poop: useItems<Record<string, unknown>>('poop', 5),
  }
  const prefs = useItems<PrefsData>('prefs')
  const activityOn = myPrefs(prefs.data, space.me)?.data.partnerActivity !== false
  const seen = useRef<Set<string> | null>(null)
  const [banner, setBanner] = useState<Banner | null>(null)
  const [drag, setDrag] = useState(0)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const startY = useRef<number | null>(null)
  const partnerName = space.members.find((m) => m.id !== space.me)?.displayName ?? ''

  // Everything already there when the app opens counts as seen; only new things get a banner.
  const loaded = KINDS.every((k) => feeds[k as keyof typeof feeds].data)
  const signature = KINDS.map((k) => feeds[k as keyof typeof feeds].data?.[0]?.id ?? '').join('|')
  useEffect(() => {
    if (!loaded) return
    const all = KINDS.flatMap((k) => (feeds[k as keyof typeof feeds].data ?? []).map((item) => ({ kind: k, item })))
    if (!seen.current) {
      seen.current = new Set(all.map((x) => x.item.id))
      return
    }
    const fresh = all.filter((x) => !seen.current!.has(x.item.id))
    fresh.forEach((x) => seen.current!.add(x.item.id))
    const mine = (x: { item: Item<Record<string, unknown>> }) => x.item.owner === space.me && !x.item.data.bot
    const news = fresh.filter((x) => !mine(x) && isForMe(x.kind, x.item, space.me) && (activityOn || !ACTIVITY.includes(x.kind)))
    if (!news.length || document.visibilityState !== 'visible') return
    const latest = news[news.length - 1]
    if (latest.kind === 'chat' && tab === 'chat' && !latest.item.data.reminder) return // already looking at it
    const look = describe(latest.kind, latest.item, partnerName)
    if (!look) return
    markBanner()
    setBanner((b) => ({
      ...look,
      key: latest.item.id,
      count: b && b.tab === 'chat' && look.tab === 'chat' ? b.count + news.length : news.length,
    }))
    playSound('receive')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, signature])

  useEffect(() => {
    if (!banner) return
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setBanner(null), SHOW_MS)
    return () => clearTimeout(timer.current)
  }, [banner])

  // Opening the chat clears a message banner.
  useEffect(() => {
    if (tab === 'chat' && banner?.tab === 'chat') setBanner(null)
  }, [tab, banner?.tab])

  if (!banner) return null
  const open = () => {
    if (banner.chatId) requestChatJump(banner.chatId)
    setBanner(null)
    goTo(banner.tab)
  }

  return (
    <div
      className="in-app-banner"
      role="status"
      style={drag ? { transform: `translate(-50%, ${-drag}px)`, opacity: Math.max(0, 1 - drag / 80) } : undefined}
      onPointerDown={(e) => {
        startY.current = e.clientY
        clearTimeout(timer.current)
      }}
      onPointerMove={(e) => startY.current !== null && setDrag(Math.max(0, startY.current - e.clientY))}
      onPointerUp={() => {
        const d = drag
        startY.current = null
        setDrag(0)
        if (d > 30) setBanner(null) // swiped up
        else if (d < 6) open()
        else timer.current = setTimeout(() => setBanner(null), SHOW_MS)
      }}
      onPointerCancel={() => {
        startY.current = null
        setDrag(0)
      }}
    >
      <span className="iab-icon" aria-hidden>
        {banner.icon}
      </span>
      <span className="iab-text">
        <strong>
          {banner.title}
          {banner.count > 1 && <span className="iab-count"> · {t('{n} new', { n: banner.count })}</span>}
        </strong>
        <span>{banner.body}</span>
      </span>
      <span className="iab-time">{t('now')}</span>
    </div>
  )
}
