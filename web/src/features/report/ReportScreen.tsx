import { useEffect, useState } from 'react'
import { Segmented } from '../../components/Segmented'
import { timeAgo, todayISO } from '../../lib/dates'
import { useItems, usePresence } from '../../lib/hooks'
import { getLang, t } from '../../lib/i18n'
import type { LocationData } from '../../lib/location'
import type { EventData } from '../../lib/freeTime'
import { DEFAULT_BUDGET, formatMoney, type BudgetData } from '../../lib/money'
import type { ISODate, Space } from '../../lib/types'
import type { Tab } from '../Shell'
import { effectiveStatus, statusText, type StatusData, type StatusScheduleData } from '../status/statusLogic'
import { Row, useTimelineInput } from '../timeline/TimelineCard'
import { daySummary, durationText, justNow, MOOD_FACE, timeline, type TimelineInput } from '../timeline/timelineLogic'

const clock = (iso: string) => new Date(iso).toLocaleTimeString(getLang() === 'zh' ? 'zh-CN' : [], { hour: 'numeric', minute: '2-digit' })

function addDays(day: ISODate, n: number) {
  const d = new Date(`${day}T12:00:00`)
  d.setDate(d.getDate() + n)
  return todayISO(d)
}

/**
 * The report: what one of us is doing now, what they did just now, and each day before, in one
 * place, so the other can keep up (built from what we already log; nothing extra is tracked).
 */
export function ReportScreen({ space, goTo }: { space: Space; goTo: (tab: Tab) => void }) {
  const partner = space.members.find((m) => m.id !== space.me) ?? null
  const [who, setWho] = useState(partner?.id ?? space.me)
  const input = useTimelineInput()
  // Keep "now" and "x min ago" fresh while the page is open.
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(id)
  }, [])
  const person = space.members.find((m) => m.id === who)!
  const name = who === space.me ? t('Me') : person.displayName

  return (
    <>
      {partner && (
        <Segmented
          label={t('Whose report')}
          value={who}
          onChange={setWho}
          options={[
            { value: partner.id, label: partner.displayName },
            { value: space.me, label: t('Me') },
          ]}
        />
      )}
      <NowCard space={space} member={who} name={name} input={input} now={now} />
      <JustNow input={input} member={who} now={now} mine={who === space.me} goTo={goTo} />
      <Days input={input} member={who} mine={who === space.me} goTo={goTo} />
      <p className="muted small report-note">{t('Made from what each of you logs in TwoGether (meals, water, sleep, status, chores, spending…). Nothing else is tracked.')}</p>
    </>
  )
}

function NowCard({ space, member, name, input, now }: { space: Space; member: string; name: string; input: TimelineInput; now: number }) {
  const mine = member === space.me
  const statuses = useItems<StatusData>('status')
  const schedules = useItems<StatusScheduleData>('status_schedule')
  const events = useItems<EventData & { status?: Pick<StatusData, 'emoji' | 'text' | 'textZh'> | null }>('event')
  const locations = useItems<LocationData>('location')
  const { online, lastActive } = usePresence(mine ? undefined : member)
  const status = effectiveStatus(statuses.data, schedules.data, events.data, member, now)
  const asleep = input.sleeps
    .filter((s) => s.owner === member && !s.data.end && now - new Date(s.data.start).getTime() < 16 * 3_600_000)
    .sort((a, b) => b.data.start.localeCompare(a.data.start))[0]
  const spot = (locations.data ?? []).find((l) => l.owner === member)
  const today = todayISO(new Date(now))
  const mood = input.moods.filter((m) => m.owner === member && todayISO(new Date(m.createdAt)) === today).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
  // The latest other thing (status and mood have their own lines above).
  const last = justNow(input, member, now, 24).find((e) => !e.key.startsWith('status-') && !e.key.startsWith('mood-'))

  const lines: { emoji: string; text: string; sub?: string; on?: boolean }[] = []
  if (asleep) lines.push({ emoji: '🌙', text: t('Asleep'), sub: t('since {time}', { time: clock(asleep.data.start) }) })
  else if (status?.data.text) {
    lines.push({
      emoji: status.data.emoji || '🙊',
      text: statusText(status.data, getLang()),
      sub: status.data.until ? t('until {time}', { time: clock(status.data.until) }) : undefined,
    })
  } else lines.push({ emoji: '🙌', text: t('Free') })
  if (!mine) {
    lines.push(online ? { emoji: '🟢', text: t('Using TwoGether right now'), on: true } : { emoji: '🕒', text: lastActive ? t('active {when}', { when: timeAgo(lastActive) }) : t('Not seen yet') })
  }
  if (spot) lines.push({ emoji: '📍', text: spot.data.place || t('Somewhere without a name'), sub: timeAgo(spot.data.at) })
  if (mood) lines.push({ emoji: MOOD_FACE[Math.min(5, Math.max(1, mood.data.level))], text: mood.data.note || t('Mood today'), sub: timeAgo(mood.createdAt) })
  if (last) lines.push({ emoji: last.emoji, text: t('Last: {what}', { what: last.text }), sub: timeAgo(last.at) })

  return (
    <section className="card report-now">
      <h2>{t('{name} right now', { name })}</h2>
      <ul className="report-lines">
        {lines.map((l, i) => (
          <li key={i} className={l.on ? 'on' : undefined}>
            <span className="report-emoji" aria-hidden>
              {l.emoji}
            </span>
            <span className="report-text">{l.text}</span>
            {l.sub && <span className="muted small">{l.sub}</span>}
          </li>
        ))}
      </ul>
    </section>
  )
}

function JustNow({ input, member, now, mine, goTo }: { input: TimelineInput; member: string; now: number; mine: boolean; goTo: (tab: Tab) => void }) {
  const list = justNow(input, member, now, 3)
  return (
    <section className="card">
      <h2>⏱️ {t('Just now')}</h2>
      <p className="muted small">{t('The last 3 hours')}</p>
      {list.length === 0 ? (
        <p className="muted small">{t('Nothing in the last 3 hours.')}</p>
      ) : (
        <ol className="timeline report-recent">
          {list.map((e) => (
            <li key={e.key}>
              <span className="timeline-time">{timeAgo(e.at)}</span>
              <span className={mine ? 'timeline-dot mine' : 'timeline-dot'} aria-hidden>
                {e.emoji}
              </span>
              <button className="timeline-text" onClick={() => goTo(e.tab)}>
                <span>{e.text}</span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

function Days({ input, member, mine, goTo }: { input: TimelineInput; member: string; mine: boolean; goTo: (tab: Tab) => void }) {
  const today = todayISO()
  const [day, setDay] = useState(today)
  const [end, setEnd] = useState(today)
  const budgets = useItems<BudgetData>('budget')
  const currency = budgets.data?.[0]?.data.currency || DEFAULT_BUDGET.currency
  const week = Array.from({ length: 7 }, (_, i) => addDays(end, i - 6))
  const counts = week.map((d) => timeline(input, [member], d).length)
  const most = Math.max(1, ...counts)
  const sum = daySummary(input, member, day)
  const events = timeline(input, [member], day).reverse()
  const locale = getLang() === 'zh' ? 'zh-CN' : []

  const chips = [
    sum.meals > 0 && `🍽️ ${sum.meals === 1 ? t('1 meal') : t('{n} meals', { n: sum.meals })}`,
    sum.waterMl > 0 && `💧 ${(sum.waterMl / 1000).toFixed(1)} L`,
    sum.sleptMin > 0 && `😴 ${durationText(sum.sleptMin)}`,
    sum.chores > 0 && `🧽 ${sum.chores === 1 ? t('1 chore (+{p})', { p: sum.points }) : t('{n} chores (+{p})', { n: sum.chores, p: sum.points })}`,
    sum.spent > 0 && `💸 ${formatMoney(sum.spent, currency)}`,
    sum.mood > 0 && `${MOOD_FACE[Math.round(sum.mood)]} ${t('Mood')}`,
  ].filter(Boolean) as string[]

  return (
    <section className="card report-days">
      <div className="card-head">
        <h2>📅 {t('By day')}</h2>
        <div className="timeline-day">
          <button className="icon-button" onClick={() => { setEnd(addDays(end, -7)); setDay(addDays(end, -7)) }} aria-label={t('Previous week')}>
            ‹
          </button>
          <button className="icon-button" onClick={() => { const e = addDays(end, 7) > today ? today : addDays(end, 7); setEnd(e); setDay(e) }} disabled={end >= today} aria-label={t('Next week')}>
            ›
          </button>
        </div>
      </div>
      <div className="week-strip" role="tablist">
        {week.map((d, i) => {
          const date = new Date(`${d}T12:00:00`)
          return (
            <button key={d} role="tab" aria-selected={d === day} className={d === day ? 'week-day selected' : 'week-day'} onClick={() => setDay(d)} disabled={d > today}>
              <span className="small">{d === today ? t('Today') : date.toLocaleDateString(locale, { weekday: 'short' })}</span>
              <strong>{date.getDate()}</strong>
              <span className="week-bar" aria-hidden>
                <span style={{ height: `${(counts[i] / most) * 100}%` }} />
              </span>
            </button>
          )
        })}
      </div>
      <p className="report-day-title">
        <strong>{day === today ? t('Today') : day === addDays(today, -1) ? t('Yesterday') : new Date(`${day}T12:00:00`).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'short' })}</strong>
        <span className="muted small"> · {sum.things === 1 ? t('1 thing') : t('{n} things', { n: sum.things })}</span>
      </p>
      {chips.length > 0 && (
        <div className="chips report-chips">
          {chips.map((c) => (
            <span className="chip" key={c}>
              {c}
            </span>
          ))}
        </div>
      )}
      {events.length === 0 ? (
        <p className="muted small">{t('Nothing logged this day.')}</p>
      ) : (
        <ol className="timeline">
          {events.map((e) => (
            <Row key={e.key} event={e} mine={mine} who={null} onOpen={() => goTo(e.tab)} />
          ))}
        </ol>
      )}
    </section>
  )
}
