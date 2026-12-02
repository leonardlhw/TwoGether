import type { CareAskData, CareData } from '../body/careLogic'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { todayISO } from '../../lib/dates'
import { useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import { celebrate } from '../../lib/motion'
import type { ISODate, Item, Space } from '../../lib/types'
import { goalOf, type BodyGoalData, type WaterData } from '../body/bodyLogic'
import type { BucketData } from '../bucket/BucketScreen'
import type { ChatData } from '../chat/ChatScreen'
import type { ChoreDoneData } from '../chores/choresLogic'
import type { SwipeData } from '../match/matchLogic'
import type { MealLogData } from '../meals/mealLogic'
import type { MemoryData } from '../memories/MemoriesScreen'
import type { TodoData } from '../plan/todoLogic'
import type { AnswerData } from '../question/questionLogic'
import type { Tab } from '../Shell'
import type { SleepData } from '../sleep/sleepLogic'
import { badges, level, nextTier, streak, streakDays, type Badge, type BadgeInput, badgeHow } from './badgeLogic'

const SEEN_KEY = 'twogether.badgesSeen'

/** Everything the badges are counted from (null while loading). */
function useBadgeInput(space: Space): BadgeInput | null {
  const src = {
    loveTaps: useItems<{ day: ISODate }>('love_tap'),
    water: useItems<WaterData>('water'),
    meals: useItems<MealLogData>('meal_log'),
    chat: useItems<ChatData>('chat'),
    answers: useItems<AnswerData>('answer'),
    swipes: useItems<SwipeData>('swipe'),
    memories: useItems<MemoryData>('memory'),
    bucket: useItems<BucketData>('bucket'),
    todos: useItems<TodoData>('todo'),
    choreDones: useItems<ChoreDoneData>('chore_done'),
    sleeps: useItems<SleepData>('sleep'),
    moments: useItems<{ photoId?: string | null }>('moment'),
    makeups: useItems<{ status: string }>('makeup'),
    trips: useItems<{ end: ISODate }>('trip'),
    letters: useItems<{ to: string }>('letter'),
    care: useItems<CareData>('care'),
    careAsks: useItems<CareAskData>('care_ask'),
  }
  const goals = useItems<BodyGoalData>('body_goal')
  if (!Object.values(src).every((s) => s.data)) return null
  return {
    me: space.me,
    partner: space.members.find((m) => m.id !== space.me)?.id,
    waterGoal: goalOf(goals.data, space.me).waterMl,
    ...(Object.fromEntries(Object.entries(src).map(([k, v]) => [k, v.data as Item<unknown>[]])) as unknown as Omit<BadgeInput, 'me' | 'partner' | 'waterGoal'>),
  }
}

const STREAKS: { id: keyof ReturnType<typeof streakDays>; emoji: string; label: string }[] = [
  { id: 'love', emoji: '❤️', label: 'Love check-in' },
  { id: 'chat', emoji: '💬', label: 'Chatting' },
  { id: 'question', emoji: '🗨️', label: 'Daily question' },
  { id: 'water', emoji: '💧', label: 'Water goal' },
  { id: 'meals', emoji: '🍽️', label: 'Meal diary' },
]

/** On Us: our running streaks, one tap from the trophy shelf. Also pops a badge we just earned. */
export function StreaksCard({ space, goTo }: { space: Space; goTo: (tab: Tab) => void }) {
  const input = useBadgeInput(space)
  const today = todayISO()
  if (!input) return null
  const days = streakDays(input)
  const runs = STREAKS.map((s) => ({ ...s, n: streak(days[s.id], today), today: days[s.id].has(today) })).filter((s) => s.n > 0)
  const earned = badges(input, today).reduce((a, b) => a + level(b), 0)
  return (
    <>
      <button className="card streaks-card" onClick={() => goTo('badges')}>
        <div className="streaks-row">
          {runs.length === 0 ? (
            <span className="muted small">{t('Start a streak today: love check-in, chat, water…')}</span>
          ) : (
            runs.map((r) => (
              <span key={r.id} className={r.today ? 'streak-chip lit' : 'streak-chip'} title={t(r.label)}>
                <span className="streak-flame" aria-hidden>
                  🔥
                </span>
                <strong>{r.n}</strong>
                <span aria-hidden>{r.emoji}</span>
              </span>
            ))
          )}
        </div>
        <span className="streaks-trophies">
          🏆 {earned} <span className="chevron">›</span>
        </span>
      </button>
      <BadgeUnlock input={input} />
    </>
  )
}

/** A badge (or a higher tier of one) just unlocked: show it off, once. */
function BadgeUnlock({ input }: { input: BadgeInput }) {
  const [show, setShow] = useState<Badge | null>(null)
  const list = badges(input)
  const signature = list.map((b) => `${b.id}:${level(b)}`).join(',')

  useEffect(() => {
    let seen: Record<string, number> = {}
    let first = false
    try {
      const raw = localStorage.getItem(SEEN_KEY)
      first = raw === null
      seen = JSON.parse(raw ?? '{}')
    } catch {
      return
    }
    const now = Object.fromEntries(list.map((b) => [b.id, level(b)]))
    // The first time, everything already earned counts as seen (no flood of pop-ups).
    const fresh = first ? undefined : list.find((b) => level(b) > (seen[b.id] ?? 0))
    try {
      localStorage.setItem(SEEN_KEY, JSON.stringify(now))
    } catch {
      // shows again next time
    }
    if (fresh) {
      setShow(fresh)
      celebrate([fresh.emoji, '🏆', '✨', '🎉'], null, 36)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature])

  if (!show) return null
  return createPortal(
    <div className="badge-pop" role="dialog" aria-modal="true" onClick={() => setShow(null)}>
      <div className="badge-pop-card">
        <p className="eyebrow">{t('New badge!')}</p>
        <BadgeMedal badge={show} big />
        <h2>{t(show.title)}</h2>
        <p className="muted">{t(badgeHow(show, show.tiers[level(show) - 1]), { n: show.tiers[level(show) - 1] })}</p>
        <button className="button primary" onClick={() => setShow(null)}>
          🏆 {t('Yay!')}
        </button>
      </div>
    </div>,
    document.body,
  )
}

function BadgeMedal({ badge, big }: { badge: Badge; big?: boolean }) {
  const lv = level(badge)
  return (
    <span className={`medal tier-${lv}${big ? ' big' : ''}`} aria-hidden>
      <span className="medal-emoji">{badge.emoji}</span>
      {lv > 0 && <span className="medal-stars">{'★'.repeat(lv)}</span>}
    </span>
  )
}

/** Our streaks and trophy shelf. */
export function BadgesScreen({ space }: { space: Space }) {
  const input = useBadgeInput(space)
  const today = todayISO()
  if (!input) return <section className="card skeleton-card" aria-busy="true" />
  const days = streakDays(input)
  const list = badges(input, today)
  return (
    <div className="stack">
      <section className="card">
        <h2>🔥 {t('Our streaks')}</h2>
        <ul className="streak-list">
          {STREAKS.map((s) => {
            const n = streak(days[s.id], today)
            const lit = days[s.id].has(today)
            return (
              <li key={s.id} className={n ? (lit ? 'lit' : 'warm') : ''}>
                <span className="streak-big-flame" aria-hidden>
                  {n ? '🔥' : '🪵'}
                </span>
                <div>
                  <strong>
                    {s.emoji} {t(s.label)}
                  </strong>
                  <span className="muted small">{n ? (lit ? t('Done today ✓') : t('Do it today to keep it going!')) : t('Start today')}</span>
                </div>
                <span className="streak-count">{n === 1 ? t('1 day') : t('{n} days', { n })}</span>
              </li>
            )
          })}
        </ul>
      </section>
      <section className="card">
        <h2>🏆 {t('Trophy shelf')}</h2>
        <div className="badge-grid">
          {list.map((b) => {
            const next = nextTier(b)
            const prev = b.tiers[level(b) - 1] ?? 0
            return (
              <div key={b.id} className={level(b) ? 'award earned' : 'award'}>
                <BadgeMedal badge={b} />
                <strong>{t(b.title)}</strong>
                <span className="muted small">{next ? t(badgeHow(b, next), { n: next }) : t('All levels done! 👑')}</span>
                {next && (
                  <span className="badge-progress" aria-label={`${b.value} / ${next}`}>
                    <span style={{ width: `${Math.min(100, ((b.value - prev) / (next - prev)) * 100)}%` }} />
                  </span>
                )}
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}
