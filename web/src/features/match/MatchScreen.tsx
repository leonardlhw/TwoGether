import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { api } from '../../lib/api'
import { useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import { celebrate, haptic } from '../../lib/motion'
import type { Item, Space } from '../../lib/types'
import { DATE_IDEAS, type BucketData } from '../bucket/BucketScreen'
import type { PlaceData } from '../food/FoodScreen'
import type { TodoData } from '../plan/todoLogic'
import { deck, ideasFor, matches, partnerLiked, type Card, type SwipeData } from './matchLogic'

const FLY = 110 // px to drag before it counts as a swipe

/** Tinder for dates: we each swipe through ideas; when we both like one, it's a match. */
export function MatchScreen({ space }: { space: Space }) {
  const partner = space.members.find((m) => m.id !== space.me)
  const swipes = useItems<SwipeData>('swipe')
  const bucket = useItems<BucketData>('bucket')
  const places = useItems<PlaceData>('place')
  const [gone, setGone] = useState<{ key: string; like: boolean } | null>(null)
  const [matched, setMatched] = useState<Card | null>(null)
  const [planned, setPlanned] = useState<string[]>([])
  const all = swipes.data ?? []

  const cards: Card[] = [
    ...(bucket.data ?? []).filter((b) => !b.data.done).map((b) => ({ key: `bucket:${b.id}`, title: b.data.title, emoji: b.data.emoji, from: 'bucket' as const })),
    ...[...DATE_IDEAS, ...ideasFor(new Date().getMonth() + 1)].map((i) => ({ key: `idea:${i.title}`, title: i.title, emoji: i.emoji, from: 'idea' as const, translate: true })),
    ...(places.data ?? []).map((p) => ({ key: `place:${p.id}`, title: p.data.name, emoji: '🍜', from: 'place' as const })),
  ]
  const left = deck(cards, all, space.me).filter((c) => c.key !== gone?.key)
  const ours = matches(all, space.me, partner?.id)
  const label = (c: { title: string; translate?: boolean }) => (c.translate ? t(c.title) : c.title)

  async function swipe(card: Card, like: boolean) {
    haptic(like ? 25 : 10)
    setGone({ key: card.key, like })
    const isMatch = like && partnerLiked(all, card.key, partner?.id)
    try {
      await api.addItem<SwipeData>('swipe', { key: card.key, title: label(card), emoji: card.emoji, like })
    } catch {
      setGone(null)
      return
    }
    if (isMatch) {
      setMatched(card)
      celebrate([card.emoji, '💞', '🎉', '✨'], null, 40)
    }
    swipes.reload()
    setTimeout(() => setGone(null), 350)
  }

  // My passes, so I can give them a second chance once the deck is empty.
  const passed = all.filter((x) => x.owner === space.me && !x.data.like)
  const [again, setAgain] = useState(false)
  async function swipeAgain() {
    setAgain(true)
    try {
      for (const x of passed) await api.removeItem(x.id)
      swipes.reload()
    } finally {
      setAgain(false)
    }
  }

  async function plan(m: Item<SwipeData>) {
    await api.addItem<TodoData>('todo', { text: `${m.data.emoji} ${m.data.title}`, done: false, assignee: 'both', dueDate: null, dueTime: null })
    setPlanned((p) => [...p, m.id])
  }

  return (
    <div className="stack">
      <section className="card match-intro">
        <p className="muted small">{t('Swipe right on what you’d love to do, left to pass. When {name} likes it too, it’s a match 💞', { name: partner?.displayName ?? '' })}</p>
      </section>

      <div className="match-deck">
        {left.length === 0 ? (
          <div className="card match-empty">
            <span aria-hidden>🎉</span>
            <p>{t('You’ve swiped everything! Add more to the bucket list or food places.')}</p>
            {passed.length > 0 && (
              <button className="button small" onClick={swipeAgain} disabled={again}>
                🔁 {t('Look at the {n} I passed again', { n: passed.length })}
              </button>
            )}
          </div>
        ) : (
          left
            .slice(0, 3)
            .reverse()
            .map((c, i, arr) => <SwipeCard key={c.key} card={c} title={label(c)} depth={arr.length - 1 - i} onSwipe={(like) => swipe(c, like)} />)
        )}
      </div>
      {left.length > 0 && (
        <div className="match-buttons">
          <button className="match-btn no" onClick={() => swipe(left[0], false)} aria-label={t('Pass')}>
            ✕
          </button>
          <span className="muted small">{t('{n} left', { n: left.length })}</span>
          <button className="match-btn yes" onClick={() => swipe(left[0], true)} aria-label={t('Like')}>
            ♥
          </button>
        </div>
      )}

      <section className="card">
        <h2>💞 {t('Our matches')}</h2>
        {ours.length === 0 ? (
          <p className="muted small">{t('No matches yet. Keep swiping!')}</p>
        ) : (
          <ul className="list match-list">
            {ours.map((m) => (
              <li key={m.id}>
                <span className="bucket-emoji" aria-hidden>
                  {m.data.emoji}
                </span>
                <div>
                  <p>{m.data.title}</p>
                </div>
                <button className="button small" onClick={() => plan(m)} disabled={planned.includes(m.id)}>
                  {planned.includes(m.id) ? t('Added ✓') : `📅 ${t('Plan it')}`}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {matched &&
        createPortal(
          <div className="match-pop" role="dialog" aria-modal="true" onClick={() => setMatched(null)}>
            <div className="match-pop-card">
              <p className="match-pop-title">{t('It’s a match!')}</p>
              <div className="match-pop-hearts" aria-hidden>
                <span>💗</span>
                <span className="match-pop-emoji">{matched.emoji}</span>
                <span>💗</span>
              </div>
              <p className="match-pop-what">{label(matched)}</p>
              <p className="muted">{t('You both want to do this 💞')}</p>
              <button className="button primary" onClick={() => setMatched(null)}>
                {t('Yay!')}
              </button>
            </div>
          </div>,
          document.body,
        )}
    </div>
  )
}

function SwipeCard({ card, title, depth, onSwipe }: { card: Card; title: string; depth: number; onSwipe: (like: boolean) => void }) {
  const [dx, setDx] = useState(0)
  const [dy, setDy] = useState(0)
  const [flying, setFlying] = useState<0 | 1 | -1>(0)
  const start = useRef<{ x: number; y: number } | null>(null)
  const top = depth === 0

  function release() {
    if (!start.current) return
    start.current = null
    if (Math.abs(dx) > FLY) {
      const like = dx > 0
      setFlying(like ? 1 : -1)
      setTimeout(() => onSwipe(like), 220)
    } else {
      setDx(0)
      setDy(0)
    }
  }

  const style = flying
    ? { transform: `translate(${flying * 600}px, ${dy - 40}px) rotate(${flying * 30}deg)`, transition: 'transform 0.3s ease-in' }
    : top
      ? { transform: `translate(${dx}px, ${dy}px) rotate(${dx / 14}deg)`, transition: start.current ? 'none' : 'transform 0.3s cubic-bezier(0.3, 1.5, 0.5, 1)' }
      : { transform: `translateY(${depth * 12}px) scale(${1 - depth * 0.05})` }
  const tilt = Math.max(-1, Math.min(1, dx / FLY))

  return (
    <div
      className={top ? 'swipe-card top' : 'swipe-card'}
      style={style}
      onPointerDown={(e) => {
        if (!top) return
        start.current = { x: e.clientX, y: e.clientY }
        try {
          e.currentTarget.setPointerCapture(e.pointerId)
        } catch {
          // fine
        }
      }}
      onPointerMove={(e) => {
        if (!start.current) return
        setDx(e.clientX - start.current.x)
        setDy((e.clientY - start.current.y) * 0.4)
      }}
      onPointerUp={release}
      onPointerCancel={release}
    >
      <span className="swipe-stamp like" style={{ opacity: Math.max(0, tilt) }}>
        {t('LOVE IT')}
      </span>
      <span className="swipe-stamp nope" style={{ opacity: Math.max(0, -tilt) }}>
        {t('PASS')}
      </span>
      <span className="swipe-emoji" aria-hidden>
        {card.emoji}
      </span>
      <p className="swipe-title">{title}</p>
      <p className="muted small">{card.from === 'bucket' ? `🪣 ${t('From our bucket list')}` : card.from === 'place' ? `🍜 ${t('From our food places')}` : `💡 ${t('Date idea')}`}</p>
    </div>
  )
}
