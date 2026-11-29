import { useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../../lib/api'
import { readCache } from '../../lib/cache'
import { formatDate, todayISO } from '../../lib/dates'
import { t } from '../../lib/i18n'
import type { Item } from '../../lib/types'
import { requestChatJump } from '../chat/ChatScreen'
import type { Tab } from '../Shell'

type Data = Record<string, unknown>

/** Where we look, what text counts, and where a result takes you. */
interface Source {
  kind: string
  latest?: number
  icon: string
  label: string
  tab: Tab
  text: (d: Data) => string[]
}

const s = (v: unknown) => (typeof v === 'string' ? v : '')

const SOURCES: Source[] = [
  { kind: 'chat', latest: 500, icon: '💬', label: 'Chat', tab: 'chat', text: (d) => [s(d.text)] },
  { kind: 'memory', icon: '📸', label: 'Memories', tab: 'memories', text: (d) => [s(d.title), s(d.place), s(d.note)] },
  { kind: 'letter', icon: '💌', label: 'Letters', tab: 'letters', text: (d) => [s(d.title), s(d.body)] },
  { kind: 'expense', icon: '💸', label: 'Spending', tab: 'money', text: (d) => [s(d.note), s(d.category)] },
  { kind: 'income', icon: '💰', label: 'Income', tab: 'money', text: (d) => [s(d.note), s(d.category)] },
  { kind: 'bill', icon: '🔁', label: 'Monthly bills', tab: 'money', text: (d) => [s(d.name)] },
  { kind: 'todo', icon: '✅', label: 'To-dos', tab: 'plan', text: (d) => [s(d.text)] },
  { kind: 'goal', icon: '🎯', label: 'Goals', tab: 'plan', text: (d) => [s(d.title)] },
  { kind: 'event', icon: '🗓️', label: 'Timetable', tab: 'plan', text: (d) => [s(d.title)] },
  { kind: 'meal_log', icon: '🍽️', label: 'Meal diary', tab: 'food', text: (d) => [s(d.text), s(d.place)] },
  { kind: 'place', icon: '🍜', label: 'Food', tab: 'food', text: (d) => [s(d.name), s(d.cuisine)] },
  { kind: 'wish', icon: '🎁', label: 'Wishlist', tab: 'wishes', text: (d) => [s(d.title), s(d.note)] },
  { kind: 'gift_idea', icon: '🤫', label: 'Gift ideas', tab: 'wishes', text: (d) => [s(d.title), s(d.note)] },
  { kind: 'shopping', icon: '🛒', label: 'Shopping list', tab: 'shopping', text: (d) => [s(d.text)] },
  { kind: 'bucket', icon: '🪣', label: 'Bucket list', tab: 'bucket', text: (d) => [s(d.title)] },
  { kind: 'moment', icon: '📸', label: 'Moments', tab: 'moments', text: (d) => [s(d.caption), s(d.text)] },
  { kind: 'pet', icon: '🐾', label: 'Pets', tab: 'pets', text: (d) => [s(d.name), s(d.species)] },
  { kind: 'habit', icon: '🫙', label: 'Bad habit jar', tab: 'habits', text: (d) => [s(d.title), s(d.punishment), s(d.reward)] },
  { kind: 'chore', icon: '🧽', label: 'Chores', tab: 'chores', text: (d) => [s(d.title)] },
  { kind: 'makeup_msg', icon: '💋', label: 'Kiss & make up', tab: 'makeup', text: (d) => [s(d.text)] },
]
export const SEARCH_LABELS = SOURCES.map((x) => x.label)

const PER_GROUP = 5

/** One box that searches everything we've written, and takes you there. */
export function SearchScreen({ goTo }: { goTo: (tab: Tab) => void }) {
  const [query, setQuery] = useState('')
  const [data, setData] = useState<Record<string, Item<Data>[]>>(() =>
    // Start from what's saved on this phone, so results appear as you type, even offline.
    Object.fromEntries(SOURCES.map((x) => [x.kind, readCache<Item<Data>[]>(`items.${x.kind}.${x.latest ?? 'all'}`) ?? []])),
  )
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    input.current?.focus()
    let cancelled = false
    for (const src of SOURCES) {
      api.listItems<Data>(src.kind, src.latest).then(
        (items) => !cancelled && setData((d) => ({ ...d, [src.kind]: items })),
        () => {},
      )
    }
    return () => {
      cancelled = true
    }
  }, [])

  const q = query.trim().toLowerCase()
  const groups = useMemo(() => {
    if (q.length < 1) return []
    return SOURCES.map((src) => {
      const hits = (data[src.kind] ?? [])
        .map((item) => ({ item, text: src.text(item.data).filter(Boolean).find((x) => x.toLowerCase().includes(q)) }))
        .filter((h): h is { item: Item<Data>; text: string } => !!h.text)
        .sort((a, b) => b.item.createdAt.localeCompare(a.item.createdAt))
      return { src, hits }
    }).filter((g) => g.hits.length > 0)
  }, [q, data])
  const total = groups.reduce((n, g) => n + g.hits.length, 0)

  function go(src: Source, item: Item<Data>) {
    if (src.kind === 'chat') requestChatJump(item.id)
    goTo(src.tab)
  }

  return (
    <div className="stack search">
      <div className="search-box">
        <span aria-hidden>🔍</span>
        <input
          ref={input}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('Search chats, memories, money…')}
          aria-label={t('Search')}
          enterKeyHint="search"
          type="search"
        />
        {query && (
          <button className="icon-button" onClick={() => setQuery('')} aria-label={t('Clear')}>
            ×
          </button>
        )}
      </div>

      {q && <p className="muted small search-count">{total ? t('{n} results', { n: total }) : t('Nothing found for “{q}”', { q: query.trim() })}</p>}
      {!q && <p className="muted small search-count">{t('Find an old message, a memory, a place we ate, a receipt…')}</p>}

      {groups.map(({ src, hits }) => (
        <section key={src.kind} className="card search-group">
          <h2>
            {src.icon} {t(src.label)} <span className="muted small">{hits.length}</span>
          </h2>
          <ul className="list">
            {(open[src.kind] ? hits : hits.slice(0, PER_GROUP)).map(({ item, text }) => (
              <li key={item.id}>
                <button className="money-row" onClick={() => go(src, item)}>
                  <div>
                    <p className="search-hit">
                      <Highlight text={text} q={q} />
                    </p>
                    <p className="muted small">{formatDate(todayISO(new Date(item.createdAt)))}</p>
                  </div>
                  <span className="chevron" aria-hidden>
                    ›
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {hits.length > PER_GROUP && !open[src.kind] && (
            <button className="button small" onClick={() => setOpen((o) => ({ ...o, [src.kind]: true }))}>
              {t('Show all {n}', { n: hits.length })}
            </button>
          )}
        </section>
      ))}
    </div>
  )
}

/** The matching words in bold, with a little of the text around them. */
function Highlight({ text, q }: { text: string; q: string }) {
  const i = text.toLowerCase().indexOf(q)
  if (i < 0) return <>{text}</>
  const start = Math.max(0, i - 40)
  const before = (start > 0 ? '…' : '') + text.slice(start, i)
  const after = text.slice(i + q.length, i + q.length + 80) + (i + q.length + 80 < text.length ? '…' : '')
  return (
    <>
      {before}
      <mark>{text.slice(i, i + q.length)}</mark>
      {after}
    </>
  )
}
