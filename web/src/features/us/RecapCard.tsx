import { useState } from 'react'
import { CountUp } from '../../lib/motion'
import { formatDate } from '../../lib/dates'
import { useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import { DEFAULT_BUDGET, formatMoney, type BudgetData, type ExpenseData } from '../../lib/money'
import type { MoodData, MoodLevel, Space } from '../../lib/types'
import type { BodyGoalData, PoopData, WaterData } from '../body/bodyLogic'
import type { ChatData } from '../chat/ChatScreen'
import type { HabitData, SlipData } from '../habits/habitLogic'
import { moodFor } from './moods'
import { recapWeek, weekRecap } from './recapLogic'

const SEEN_KEY = 'twogether.recapSeen'

function seenWeek(): string | null {
  try {
    return localStorage.getItem(SEEN_KEY)
  } catch {
    return null
  }
}

/** Sunday and Monday: a look back at our week. Close it and it stays closed until next week. */
export function RecapCard({ space }: { space: Space }) {
  const week = recapWeek()
  const [hidden, setHidden] = useState(() => !week || seenWeek() === week.start)
  if (!week || hidden) return null
  return (
    <Recap
      space={space}
      week={week}
      onClose={() => {
        try {
          localStorage.setItem(SEEN_KEY, week.start)
        } catch {
          // it will just show again
        }
        setHidden(true)
      }}
    />
  )
}

function Recap({ space, week, onClose }: { space: Space; week: NonNullable<ReturnType<typeof recapWeek>>; onClose: () => void }) {
  const chat = useItems<ChatData>('chat', 500)
  const water = useItems<WaterData>('water')
  const goals = useItems<BodyGoalData>('body_goal')
  const poops = useItems<PoopData>('poop')
  const habits = useItems<HabitData>('habit')
  const slips = useItems<SlipData>('habit_slip')
  const expenses = useItems<ExpenseData>('expense')
  const moods = useItems<MoodData>('mood')
  const budgets = useItems<BudgetData>('budget')
  const loaded = [chat, water, goals, poops, habits, slips, expenses, moods].every((x) => x.data)
  if (!loaded) return null

  const people = [...space.members].sort((a) => (a.id === space.me ? -1 : 1))
  const r = weekRecap(
    {
      members: people.map((m) => m.id),
      chat: chat.data!,
      water: water.data!,
      goals: goals.data!,
      poops: poops.data!,
      habits: habits.data!,
      slips: slips.data!,
      expenses: expenses.data!,
      moods: moods.data!,
    },
    week.start,
    week.end,
  )
  const currency = budgets.data?.[0]?.data.currency || DEFAULT_BUDGET.currency
  const rows: { emoji: string; label: string; value: (id: string) => string }[] = [
    { emoji: '💬', label: t('Messages'), value: (id) => String(r.people[id].messages) },
    { emoji: '💧', label: t('Days water goal hit'), value: (id) => `${r.people[id].waterDays} / 7` },
    { emoji: '💩', label: t('Poops'), value: (id) => String(r.people[id].poops) },
    { emoji: '🪙', label: t('Coins in the jar'), value: (id) => String(r.people[id].coins) },
    {
      emoji: '😊',
      label: t('Average mood'),
      value: (id) => {
        const m = r.people[id].mood
        return m === null ? '–' : moodFor(Math.round(m) as MoodLevel).face
      },
    },
  ]

  return (
    <section className="card recap">
      <div className="card-head">
        <div>
          <p className="eyebrow">{week.thisWeek ? t('Our week so far') : t('Our last week')}</p>
          <h2>
            {formatDate(week.start, undefined, { relative: false })} – {formatDate(week.end, undefined, { relative: false })}
          </h2>
        </div>
        <button className="icon-button" onClick={onClose} aria-label={t('Close')}>
          ×
        </button>
      </div>
      <table className="recap-table">
        <thead>
          <tr>
            <th />
            {people.map((m) => (
              <th key={m.id}>{m.id === space.me ? t('Me') : m.displayName}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label}>
              <th scope="row">
                <span aria-hidden>{row.emoji}</span> {row.label}
              </th>
              {people.map((m) => (
                <td key={m.id}>{row.value(m.id)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="recap-total">
        <span>💸 {t('We spent together')}</span>
        <strong>
          <CountUp value={r.spent} format={(n) => formatMoney(Math.round(n), currency)} />
        </strong>
      </p>
      <p className="muted small">
        {r.messages === 1 ? t('1 message between us this week 💕') : r.messages > 0 ? t('{n} messages between us this week 💕', { n: r.messages }) : t('A quiet week. Say hi! 👋')}
      </p>
    </section>
  )
}
