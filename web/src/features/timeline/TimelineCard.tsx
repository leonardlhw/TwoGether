import { useEffect, useRef, useState } from 'react'
import { Segmented } from '../../components/Segmented'
import { todayISO } from '../../lib/dates'
import { useItems } from '../../lib/hooks'
import { appLocale, t } from '../../lib/i18n'
import { DEFAULT_BUDGET, formatMoney, type BudgetData, type ExpenseData } from '../../lib/money'
import type { ISODate, Item, MoodData, Space } from '../../lib/types'
import { goalOf, type BodyGoalData, type PoopData, type WaterData } from '../body/bodyLogic'
import type { ChoreDoneData } from '../chores/choresLogic'
import type { MealLogData } from '../meals/mealLogic'
import type { MemoryData } from '../memories/MemoriesScreen'
import type { MomentData } from '../moments/momentsLogic'
import type { TodoData } from '../plan/todoLogic'
import type { Tab } from '../Shell'
import type { SleepData } from '../sleep/sleepLogic'
import type { StatusData } from '../status/statusLogic'
import { timeline, type TimelineEvent, type TimelineInput } from './timelineLogic'

const SHOWN = 6
const clock = (iso: string) => new Date(iso).toLocaleTimeString(appLocale(), { hour: 'numeric', minute: '2-digit' })

function addDays(day: ISODate, n: number) {
  const d = new Date(`${day}T12:00:00`)
  d.setDate(d.getDate() + n)
  return todayISO(d)
}

/** On Us: what my partner (or I, or both of us) did today and when, newest first, like a feed. */
export function TimelineCard({ space, goTo }: { space: Space; goTo: (tab: Tab) => void }) {
  const partner = space.members.find((m) => m.id !== space.me)
  const [who, setWho] = useState<'partner' | 'me' | 'both'>(partner ? 'partner' : 'me')
  const [day, setDay] = useState(todayISO())
  // Opened again on a new day (the app stayed open overnight): show the new today.
  const shownToday = useRef(todayISO())
  useEffect(() => {
    const onWake = () => {
      const now = todayISO()
      if (now !== shownToday.current) {
        setDay((d) => (d === shownToday.current ? now : d))
        shownToday.current = now
      }
    }
    document.addEventListener('visibilitychange', onWake)
    return () => document.removeEventListener('visibilitychange', onWake)
  }, [])
  const [all, setAll] = useState(false)
  const input = useTimelineInput()
  const today = todayISO()

  const members = who === 'both' ? space.members.map((m) => m.id) : who === 'me' ? [space.me] : partner ? [partner.id] : []
  const events = timeline(input, members, day).reverse()
  const shown = all ? events : events.slice(0, SHOWN)
  const nameOf = (id: string) => (id === space.me ? t('Me') : (space.members.find((m) => m.id === id)?.displayName ?? ''))
  const dayLabel = day === today ? t('Today') : day === addDays(today, -1) ? t('Yesterday') : new Date(`${day}T12:00:00`).toLocaleDateString(appLocale(), { weekday: 'short', day: 'numeric', month: 'short' })

  return (
    <section className="card timeline-card">
      <div className="card-head">
        <h2>🕒 {t('Timeline')}</h2>
        <div className="timeline-day">
          <button className="icon-button" onClick={() => setDay(addDays(day, -1))} aria-label={t('Previous day')}>
            ‹
          </button>
          <span className="small">{dayLabel}</span>
          <button className="icon-button" onClick={() => setDay(addDays(day, 1))} disabled={day >= today} aria-label={t('Next day')}>
            ›
          </button>
        </div>
      </div>
      {partner && (
        <Segmented
          label={t('Whose timeline')}
          value={who}
          onChange={(v) => {
            setWho(v)
            setAll(false)
          }}
          options={[
            { value: 'partner', label: partner.displayName },
            { value: 'me', label: t('Me') },
            { value: 'both', label: t('Both') },
          ]}
        />
      )}
      {events.length === 0 ? (
        <p className="muted small timeline-empty">
          {who === 'partner' && partner ? t('Nothing from {name} yet {when}.', { name: partner.displayName, when: day === today ? t('today') : '' }).replace(' .', '.') : t('Nothing logged yet.')}
        </p>
      ) : (
        <ol className={who === 'both' ? 'timeline both' : 'timeline'}>
          {day === today && (
            <li className="timeline-now" aria-hidden>
              <span className="timeline-time">{t('Now')}</span>
              <span className="timeline-dot now" />
            </li>
          )}
          {shown.map((e) => (
            <Row key={e.key} event={e} mine={e.who === space.me} who={who === 'both' ? nameOf(e.who) : null} onOpen={() => goTo(e.tab)} />
          ))}
        </ol>
      )}
      {events.length > SHOWN && (
        <button className="link-button timeline-more" onClick={() => setAll(!all)}>
          {all ? t('Show less') : t('Show all {n}', { n: events.length })}
        </button>
      )}
      <button className="link-button timeline-more" onClick={() => goTo('report')}>
        📊 {t('Full day report')} ›
      </button>
    </section>
  )
}

export function Row({ event, mine, who, onOpen }: { event: TimelineEvent; mine: boolean; who: string | null; onOpen: () => void }) {
  return (
    <li>
      <span className="timeline-time">{clock(event.at)}</span>
      <span className={mine ? 'timeline-dot mine' : 'timeline-dot'} aria-hidden>
        {event.emoji}
      </span>
      <button className="timeline-text" onClick={onOpen}>
        {who && <strong className={mine ? 'timeline-who mine' : 'timeline-who'}>{who}</strong>}
        <span>{event.text}</span>
      </button>
    </li>
  )
}

/** Everything the timeline reads, loaded once (cached and live like every list). */
export function useTimelineInput(): TimelineInput {
  const src = {
    meals: useItems<MealLogData>('meal_log'),
    poops: useItems<PoopData>('poop'),
    water: useItems<WaterData>('water'),
    sleeps: useItems<SleepData>('sleep'),
    moods: useItems<MoodData>('mood'),
    statuses: useItems<StatusData>('status'),
    moments: useItems<MomentData>('moment'),
    todos: useItems<TodoData>('todo'),
    choreDones: useItems<ChoreDoneData>('chore_done'),
    expenses: useItems<ExpenseData>('expense'),
    memories: useItems<MemoryData>('memory'),
    checkins: useItems<{ type: string }>('checkin'),
    loveTaps: useItems<{ day: ISODate }>('love_tap'),
  }
  const goals = useItems<BodyGoalData>('body_goal')
  const budgets = useItems<BudgetData>('budget')
  const currency = budgets.data?.[0]?.data.currency || DEFAULT_BUDGET.currency
  const data = Object.fromEntries(Object.entries(src).map(([k, v]) => [k, (v.data ?? []) as Item<unknown>[]]))
  return {
    ...(data as unknown as Omit<TimelineInput, 'waterGoal' | 'money'>),
    waterGoal: (m) => goalOf(goals.data, m).waterMl,
    money: (c) => formatMoney(c, currency),
  }
}
