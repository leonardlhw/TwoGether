import { useState } from 'react'
import { createPortal } from 'react-dom'
import { describe } from '../../components/InAppBanner'
import { Sheet } from '../../components/Sheet'
import { todayISO } from '../../lib/dates'
import { useItems } from '../../lib/hooks'
import { appLocale, t } from '../../lib/i18n'
import { myPrefs, savePrefs, type PrefsData } from '../../lib/prefs'
import type { Item, Space } from '../../lib/types'
import { requestChatJump } from '../chat/ChatScreen'
import type { Tab } from '../Shell'
import { inboxItems, unreadCount, type InboxSource } from './inboxLogic'

type Any = Record<string, unknown>

/** Everything my partner did lately, from the 🔔 list. */
function useInbox(space: Space) {
  const feeds = {
    chat: useItems<Any>('chat', 100),
    nudge: useItems<Any>('nudge', 30),
    love_tap: useItems<Any>('love_tap', 30),
    chore_done: useItems<Any>('chore_done', 30),
    checkin: useItems<Any>('checkin', 30),
    moment: useItems<Any>('moment', 30),
    makeup: useItems<Any>('makeup', 10),
    meal_log: useItems<Any>('meal_log', 50),
    memory: useItems<Any>('memory', 20),
    status: useItems<Any>('status', 20),
    todo: useItems<Any>('todo', 50),
    expense: useItems<Any>('expense', 50),
    poop: useItems<Any>('poop', 30),
    answer: useItems<Any>('answer', 20),
    sleep: useItems<Any>('sleep', 20),
    letter: useItems<Any>('letter'),
  }
  const sources = Object.entries(feeds).map(([kind, f]) => ({ kind, items: (f.data ?? []) as Item<Any>[] }))
  return inboxItems(sources, space.me)
}

/** The 🔔 in the top bar: a red count of what's new from my partner, and the list behind it. */
export function NotificationBell({ space, goTo }: { space: Space; goTo: (tab: Tab) => void }) {
  const list = useInbox(space)
  const prefs = useItems<PrefsData>('prefs')
  const mine = myPrefs(prefs.data, space.me)
  const seenAt = mine?.data.inboxSeenAt ?? null
  const [open, setOpen] = useState<string | null | false>(false) // false = closed; else the "seen" mark when opened
  const partner = space.members.find((m) => m.id !== space.me)
  const name = partner?.displayName ?? ''
  const count = unreadCount(
    list.filter((x) => describe(x.kind, x.item, name)),
    seenAt,
  )

  function show() {
    setOpen(seenAt)
    // Opening the list marks everything read (on every device: it's kept with my settings).
    const now = new Date().toISOString()
    if (!prefs.data) return // not loaded yet: don't replace my saved settings with a fresh copy
    savePrefs(mine, { tz: Intl.DateTimeFormat().resolvedOptions().timeZone, ...mine?.data, inboxSeenAt: now })
      .then(prefs.reload)
      .catch(() => {})
  }

  return (
    <>
      <button className="icon-button bell-button" onClick={show} aria-label={count ? t('Notifications ({n} new)', { n: count }) : t('Notifications')}>
        <span className={count ? 'bell-icon ring' : 'bell-icon'} aria-hidden>
          🔔
        </span>
        {count > 0 && <span className="badge corner bell-badge">{count > 9 ? '9+' : count}</span>}
      </button>
      {/* On the page itself: the top bar's blur would otherwise trap the sheet inside the bar. */}
      {open !== false && createPortal(<InboxSheet list={list} name={name} seenAt={open} onClose={() => setOpen(false)} goTo={goTo} />, document.querySelector('.app') ?? document.body)}
    </>
  )
}

function InboxSheet({ list, name, seenAt, onClose, goTo }: { list: InboxSource[]; name: string; seenAt: string | null; onClose: () => void; goTo: (tab: Tab) => void }) {
  const today = todayISO()
  const yesterday = todayISO(new Date(Date.now() - 86_400_000))
  const rows = list
    .map((x) => ({ x, look: describe(x.kind, x.item, name) }))
    .filter((r): r is { x: InboxSource; look: NonNullable<ReturnType<typeof describe>> } => !!r.look)
  let lastGroup = ''

  return (
    <Sheet title={`🔔 ${t('Notifications')}`} onClose={onClose}>
      {rows.length === 0 ? (
        <div className="empty-state inbox-empty">
          <span className="empty-emoji" aria-hidden>
            🔕
          </span>
          <p className="muted">{t('Nothing new from {name} this week.', { name })}</p>
        </div>
      ) : (
        <ul className="inbox-list">
          {rows.map(({ x, look }) => {
            const day = todayISO(new Date(x.at))
            const group = day === today ? t('Today') : day === yesterday ? t('Yesterday') : new Date(x.at).toLocaleDateString(appLocale(), { weekday: 'long', day: 'numeric', month: 'short' })
            const header = group !== lastGroup ? group : null
            lastGroup = group
            const fresh = !seenAt || x.at > seenAt
            return (
              <li key={`${x.kind}-${x.item.id}`}>
                {header && <p className="inbox-day">{header}</p>}
                <button
                  className={fresh ? 'inbox-row new' : 'inbox-row'}
                  onClick={() => {
                    if (look.chatId) requestChatJump(look.chatId)
                    onClose()
                    goTo(look.tab)
                  }}
                >
                  <span className="inbox-icon" aria-hidden>
                    {look.icon}
                  </span>
                  <span className="inbox-text">
                    <strong>{look.title}</strong>
                    <span>{look.body}</span>
                  </span>
                  <span className="inbox-time">{new Date(x.at).toLocaleTimeString(appLocale(), { hour: 'numeric', minute: '2-digit' })}</span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </Sheet>
  )
}
