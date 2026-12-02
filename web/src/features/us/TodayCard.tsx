import { todayISO } from '../../lib/dates'
import { eventsOn, type EventData } from '../../lib/freeTime'
import { useItems } from '../../lib/hooks'
import { getLang, t } from '../../lib/i18n'
import { DEFAULT_BUDGET, formatMoney, nextBillDate, type BillData, type BudgetData } from '../../lib/money'
import type { Space } from '../../lib/types'
import { goalOf, waterOn, type BodyGoalData, type WaterData } from '../body/bodyLogic'
import { choreStatus, type ChoreData, type ChoreDoneData } from '../chores/choresLogic'
import { dueLabel, type TodoData } from '../plan/todoLogic'
import type { Tab } from '../Shell'
import { SLOTS, slotForTime, type MealLogData } from '../meals/mealLogic'
import { tripPhase, type TripData } from '../trips/tripLogic'
import type { FoodPlanData } from '../food/foodPlanLogic'

function addDays(day: string, n: number) {
  const d = new Date(`${day}T12:00:00`)
  d.setDate(d.getDate() + n)
  return todayISO(d)
}

/** One look at today: to-dos due, the timetable, bills, chores and water. Tap a line to go there. */
export function TodayCard({ space, goTo }: { space: Space; goTo: (tab: Tab) => void }) {
  const today = todayISO()
  const tomorrow = addDays(today, 1)
  const todos = useItems<TodoData>('todo')
  const events = useItems<EventData>('event')
  const bills = useItems<BillData>('bill')
  const chores = useItems<ChoreData>('chore')
  const dones = useItems<ChoreDoneData>('chore_done')
  const water = useItems<WaterData>('water')
  const goals = useItems<BodyGoalData>('body_goal')
  const trips = useItems<TripData>('trip')
  const budgets = useItems<BudgetData>('budget')
  const meals = useItems<MealLogData>('meal_log')
  const plans = useItems<FoodPlanData>('food_plan')
  const currency = budgets.data?.[0]?.data.currency || DEFAULT_BUDGET.currency

  const dueTodos = (todos.data ?? []).filter((x) => !x.data.done && x.data.dueDate && x.data.dueDate <= today)
  const todayEvents = eventsOn(events.data ?? [], today)
    .filter((e) => e.data.who === 'both' || e.data.who === space.me)
    .sort((a, b) => a.data.start.localeCompare(b.data.start))
  const dueBills = (bills.data ?? []).filter((b) => b.data.active && [today, tomorrow].includes(nextBillDate(b.data.day, b.data.from, today)))
  const choresDue = (chores.data ?? []).filter((c) => choreStatus(c, dones.data ?? [], today).due)
  const ml = waterOn(water.data ?? [], space.me, today)
  const goal = goalOf(goals.data, space.me).waterMl

  const rows: { icon: string; text: string; tab: Tab; alert?: boolean; before?: () => void }[] = []
  for (const trip of trips.data ?? []) {
    const p = tripPhase(trip.data, today)
    if (p.phase === 'now') rows.push({ icon: trip.data.emoji, text: t('{name} · day {d} of {n}', { name: trip.data.name, d: p.dayOf, n: p.days }), tab: 'trips' })
    else if (p.phase === 'upcoming' && p.inDays <= 30) rows.push({ icon: trip.data.emoji, text: t('{name} in {n} days', { name: trip.data.name, n: p.inDays }), tab: 'trips' })
  }
  if (dueTodos.length) {
    const first = dueTodos[0]
    const label = dueLabel(first.data, today)
    rows.push({
      icon: '✅',
      text: dueTodos.length === 1 ? `${first.data.text}${label ? ` · ${label.text}` : ''}` : t('{n} to-dos due · {first}', { n: dueTodos.length, first: first.data.text }),
      tab: 'plan',
      alert: dueTodos.some((x) => dueLabel(x.data, today)?.overdue),
    })
  }
  if (todayEvents.length) {
    rows.push({ icon: '🗓️', text: todayEvents.slice(0, 3).map((e) => `${e.data.start} ${e.data.title}`).join(' · '), tab: 'plan' })
  }
  for (const b of dueBills) {
    rows.push({ icon: '🔁', text: t('{name} {when} · {amount}', { name: b.data.name, when: nextBillDate(b.data.day, b.data.from, today) === today ? t('today') : t('tomorrow'), amount: formatMoney(b.data.amount, currency) }), tab: 'money' })
  }
  if (choresDue.length) {
    rows.push({ icon: '🧽', text: t('{n} chores due: {list}', { n: choresDue.length, list: choresDue.slice(0, 2).map((c) => c.data.title).join(', ') }), tab: 'chores' })
  }
  // Plan to eat: what we planned for today, in meal order ("🍲 Dinner: Nasi lemak · 📍 Village Park").
  const openPlans = () => {
    try {
      localStorage.setItem('twogether.foodView', 'plan')
    } catch {
      // opens the diary instead
    }
  }
  const order = (s: string | null) => (s ? SLOTS.findIndex((x) => x.id === s) : SLOTS.length)
  for (const p of (plans.data ?? []).filter((x) => !x.data.done && x.data.day === today).sort((a, b) => order(a.data.slot) - order(b.data.slot))) {
    const slot = SLOTS.find((x) => x.id === p.data.slot)
    const what = [p.data.what, p.data.where && `📍 ${p.data.where}`].filter(Boolean).join(' · ')
    rows.push({ icon: slot?.emoji ?? '🗓️', text: slot ? t('{meal}: {what}', { meal: t(slot.label), what }) : t('Plan to eat: {what}', { what }), tab: 'food', before: openPlans })
  }
  const ateToday = (meals.data ?? []).filter((m) => m.data.date === today)
  if (ateToday.length) {
    const names = SLOTS.filter((sl) => ateToday.some((m) => m.data.slot === sl.id)).map((sl) => t(sl.label))
    rows.push({ icon: '🍽️', text: t('Ate today: {list}', { list: names.join(', ') }), tab: 'food' })
  } else {
    const now = SLOTS.find((sl) => sl.id === slotForTime())!
    rows.push({ icon: now.emoji, text: t('What did you have for {meal}?', { meal: t(now.label).toLowerCase() }), tab: 'food' })
  }
  rows.push({ icon: '💧', text: t('{a} / {b} L water', { a: (ml / 1000).toFixed(1), b: (goal / 1000).toFixed(1) }), tab: 'body' })

  const day = new Date().toLocaleDateString(getLang() === 'zh' ? 'zh-CN' : 'en', { weekday: 'long', day: 'numeric', month: 'long' })
  return (
    <section className="card today-card">
      <div className="card-head">
        <h2>☀️ {t('Today')}</h2>
        <span className="muted small">{day}</span>
      </div>
      <ul className="today-list">
        {rows.map((r, i) => (
          <li key={i}>
            <button className={r.alert ? 'today-row alert' : 'today-row'} onClick={() => {
                r.before?.()
                goTo(r.tab)
              }}>
              <span className="today-icon" aria-hidden>
                {r.icon}
              </span>
              <span className="today-text">{r.text}</span>
              <span className="chevron" aria-hidden>
                ›
              </span>
            </button>
          </li>
        ))}
      </ul>
      {rows.length === 2 && <p className="muted small">{t('Nothing else planned today. Enjoy it 🌿')}</p>}
    </section>
  )
}
