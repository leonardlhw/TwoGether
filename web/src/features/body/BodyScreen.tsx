import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { celebrate, floatText } from '../../lib/motion'
import { CountUp } from '../../lib/motion'
import { Field } from '../../components/Field'
import { Sheet } from '../../components/Sheet'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { todayISO } from '../../lib/dates'
import { useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import { myPrefs, savePrefs, type PrefsData } from '../../lib/prefs'
import { playSound } from '../../lib/sound'
import { WaterBottle } from './WaterBottle'
import type { Item, Member, Space } from '../../lib/types'
import {
  fillWaterMessage, formatDuration, goalOf, WATER_MESSAGES, poopSeconds, poopsOn, runningPoop, waterOn, week,
  type BodyGoalData, type PoopData, type WaterData,
} from './bodyLogic'

/** Ticks every second while `on`, so running timers count up. */
function useNow(on: boolean): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    if (!on) return
    const id = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [on])
  return on ? now : new Date()
}

const clock = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

/** Daily targets for both of us: drinking water and pooping (with a timer). */
export function BodyScreen({ space }: { space: Space }) {
  const water = useItems<WaterData>('water')
  const poops = useItems<PoopData>('poop')
  const goals = useItems<BodyGoalData>('body_goal')
  const [editingGoal, setEditingGoal] = useState(false)
  const closeGoal = useCallback(() => setEditingGoal(false), [])
  const { busy, error, run } = useSubmit()
  const today = todayISO()
  const all = { water: water.data ?? [], poops: [...(poops.data ?? [])].reverse() }
  const anyRunning = space.members.some((m) => runningPoop(all.poops, m.id))
  const now = useNow(anyRunning)
  const goal = goalOf(goals.data, space.me)
  const running = runningPoop(all.poops, space.me, now)
  const myWaterToday = all.water.filter((w) => w.owner === space.me && todayISO(new Date(w.createdAt)) === today)
  const myPoopsToday = poopsOn(all.poops, space.me, today)
  const partner = space.members.find((m) => m.id !== space.me)
  // Me first, then my partner.
  const people = [...space.members].sort((a) => (a.id === space.me ? -1 : 1))

  const drink = async (ml: number, el: Element) => {
    const before = waterOn(all.water, space.me, today)
    floatText(`+${ml} ml 💧`, el)
    if (await run(() => api.addItem<WaterData>('water', { ml }))) {
      if (before < goal.waterMl && before + ml >= goal.waterMl) celebrate(['💧', '🎉', '✨', '🥤'], null, 26)
      water.reload()
    }
  }
  const undoDrink = () => {
    const last = myWaterToday.at(-1)
    if (last) run(() => api.removeItem(last.id)).then(water.reload)
  }
  const startPoop = () => run(() => api.addItem<PoopData>('poop', { startAt: new Date().toISOString(), endAt: null })).then(poops.reload)
  const endPoop = async (el: Element) => {
    if (!running) return
    if (await run(() => api.updateItem<PoopData>(running.id, { ...running.data, endAt: new Date().toISOString() }))) {
      celebrate(['💩', '✨', '🧻'], el, 12)
      poops.reload()
    }
  }
  const cancelPoop = () => running && run(() => api.removeItem(running.id)).then(poops.reload)
  const removePoop = (p: Item<PoopData>) => confirm(t('Delete this visit?')) && run(() => api.removeItem(p.id)).then(poops.reload)

  return (
    <div className="stack">
      <section className="card">
        <div className="card-head">
          <h2>{t('Today')}</h2>
          <button className="button small" onClick={() => setEditingGoal(true)}>🎯 {t('My targets')}</button>
        </div>
        <div className="body-people">
          {people.map((m) => (
            <PersonToday key={m.id} member={m} me={m.id === space.me} water={all.water} poops={all.poops} goals={goals.data} today={today} now={now} />
          ))}
        </div>
      </section>

      <section className="card">
        <h2>💧 {t('Drink water')}</h2>
        <p className="muted small">
          {t('{n} / {total} ml today', { n: waterOn(all.water, space.me, today), total: goal.waterMl })}
        </p>
        <WaterBottle ml={waterOn(all.water, space.me, today)} goal={goal.waterMl} />
        <div className="water-buttons">
          <button className="water-button" onClick={(e) => drink(goal.glassMl, e.currentTarget)} disabled={busy}>
            <span aria-hidden>🥛</span>+{goal.glassMl} ml
          </button>
          <button className="water-button" onClick={(e) => drink(goal.glassMl * 2, e.currentTarget)} disabled={busy}>
            <span aria-hidden>🍶</span>+{goal.glassMl * 2} ml
          </button>
        </div>
        {myWaterToday.length > 0 && (
          <button className="button small" onClick={undoDrink} disabled={busy}>↶ {t('Undo last drink')}</button>
        )}
        {partner && <RemindPartner me={space.me} partner={partner} ml={waterOn(all.water, partner.id, today)} goalMl={goalOf(goals.data, partner.id).waterMl} />}
      </section>

      <section className={running ? 'card poop-card running' : 'card poop-card'}>
        <h2>💩 {t('Poop timer')}</h2>
        {running ? (
          <>
            <p className="poop-clock" aria-live="polite">{formatDuration(poopSeconds(running.data, now))}</p>
            <p className="muted small">{t('Started at {time}', { time: clock(running.data.startAt) })}</p>
            <button className="button primary big" onClick={(e) => endPoop(e.currentTarget)} disabled={busy}>✅ {t('Done')}</button>
            <button className="button small" onClick={cancelPoop} disabled={busy}>{t('Cancel')}</button>
          </>
        ) : (
          <>
            <p className="muted small">{t('Tap start when you sit down, done when you finish.')}</p>
            <button className="button primary big" onClick={startPoop} disabled={busy}>▶︎ {t('Start')}</button>
          </>
        )}
        {myPoopsToday.length > 0 && (
          <ul className="list poop-list">
            {myPoopsToday.map((p) => (
              <li key={p.id}>
                <div>
                  <p>{clock(p.data.startAt)}</p>
                  <p className="muted small">{t('{time} long', { time: formatDuration(poopSeconds(p.data)) })}</p>
                </div>
                <button className="icon-button" onClick={() => removePoop(p)} aria-label={t('Delete')}>×</button>
              </li>
            ))}
          </ul>
        )}
        {error && <p className="error">{error}</p>}
      </section>

      <WeekCard water={all.water} poops={all.poops} people={people} goals={goals.data} me={space.me} />

      {editingGoal && <GoalSheet item={goals.data?.find((g) => g.owner === space.me) ?? null} onClose={closeGoal} onSaved={goals.reload} />}
    </div>
  )
}

const REMIND_KEY = 'twogether.waterRemindAt'
const REMIND_GAP = 10 * 60_000

/** Nudge my partner to drink: a message in our chat (one I pick or write), which also pings their phone. */
function RemindPartner({ me, partner, ml, goalMl }: { me: string; partner: Member; ml: number; goalMl: number }) {
  const [sentAt, setSentAt] = useState<number>(() => {
    try {
      return Number(localStorage.getItem(REMIND_KEY)) || 0
    } catch {
      return 0
    }
  })
  const [now, setNow] = useState(Date.now())
  const [choosing, setChoosing] = useState(false)
  const prefs = useItems<PrefsData>('prefs')
  const mine = myPrefs(prefs.data, me)
  const { busy, error, run } = useSubmit()
  const first = partner.displayName
  const waiting = now - sentAt < REMIND_GAP
  const reached = ml >= goalMl
  const values = { name: first, a: (ml / 1000).toFixed(1), b: (goalMl / 1000).toFixed(1) }
  const custom = mine?.data.waterCustom ?? []
  const pick = mine?.data.waterMsg ?? 'd0'
  const textOf = (choice: string) => {
    const i = /^d\d+$/.test(choice) ? Number(choice.slice(1)) : -1
    return i >= 0 && i < WATER_MESSAGES.length ? t(WATER_MESSAGES[i], values) : fillWaterMessage(choice, values)
  }
  const message = textOf(custom.includes(pick) || /^d\d+$/.test(pick) ? pick : 'd0')

  useEffect(() => {
    if (!waiting) return
    const id = setInterval(() => setNow(Date.now()), 15_000)
    return () => clearInterval(id)
  }, [waiting])

  async function remind(el: Element) {
    if (await run(() => api.addItem('chat', { text: message, reminder: 'water' }))) {
      const at = Date.now()
      setSentAt(at)
      setNow(at)
      try {
        localStorage.setItem(REMIND_KEY, String(at))
      } catch {
        // the button just won't wait
      }
      celebrate(['💧', '🔔', '💕'], el, 12)
      playSound('send')
    }
  }

  const savePick = (data: Partial<PrefsData>) => run(() => savePrefs(mine, { tz: mine?.data.tz ?? '', ...mine?.data, ...data })).then(prefs.reload)

  return (
    <div className="water-remind">
      <p className="muted small">
        {reached
          ? t('{name} has hit today’s target ({a} L) 🎉', { name: first, a: values.a })
          : t('{name} is at {a} / {b} L today', values)}
      </p>
      <button type="button" className="water-msg-preview" onClick={() => setChoosing(true)} aria-label={t('Change the reminder message')}>
        <span>“{message}”</span>
        <span className="water-msg-edit">✏️ {t('Change')}</span>
      </button>
      <button className="button" onClick={(e) => remind(e.currentTarget)} disabled={busy || waiting}>
        {waiting ? `✓ ${t('Reminder sent')}` : `🔔 ${t('Remind {name} to drink', { name: first })}`}
      </button>
      {waiting && <p className="muted small">{t('Sent to your chat and their phone. You can remind again in a few minutes.')}</p>}
      {error && <p className="error">{error}</p>}
      {choosing && (
        <WaterMessageSheet
          name={first}
          pick={pick}
          custom={custom}
          preview={textOf}
          onPick={(choice) => savePick({ waterMsg: choice }).then(() => setChoosing(false))}
          onAdd={(text) => savePick({ waterCustom: [text, ...custom.filter((c) => c !== text)].slice(0, 8), waterMsg: text })}
          onRemove={(text) => savePick({ waterCustom: custom.filter((c) => c !== text), ...(pick === text ? { waterMsg: 'd0' } : {}) })}
          onClose={() => setChoosing(false)}
        />
      )}
    </div>
  )
}

/** Pick the reminder message: one of the ready-made ones, or write my own (kept for next time). */
function WaterMessageSheet(props: {
  name: string
  pick: string
  custom: string[]
  preview: (choice: string) => string
  onPick: (choice: string) => void
  onAdd: (text: string) => Promise<unknown>
  onRemove: (text: string) => void
  onClose: () => void
}) {
  const [draft, setDraft] = useState('')
  const options = [...WATER_MESSAGES.map((_, i) => `d${i}`), ...props.custom]
  const selected = options.includes(props.pick) ? props.pick : 'd0'

  async function add(e: FormEvent) {
    e.preventDefault()
    const text = draft.trim()
    if (!text) return
    await props.onAdd(text)
    setDraft('')
  }

  return (
    <Sheet title={`💧 ${t('Reminder message')}`} onClose={props.onClose}>
      <div className="form">
        <ul className="water-msg-list" role="radiogroup" aria-label={t('Reminder message')}>
          {options.map((choice) => {
            const mineToo = !/^d\d+$/.test(choice)
            return (
              <li key={choice}>
                <button type="button" role="radio" aria-checked={selected === choice} className={selected === choice ? 'water-msg selected' : 'water-msg'} onClick={() => props.onPick(choice)}>
                  <span className="water-msg-dot" aria-hidden />
                  <span>{props.preview(choice)}</span>
                </button>
                {mineToo && (
                  <button type="button" className="icon-button" onClick={() => props.onRemove(choice)} aria-label={t('Delete')}>
                    ×
                  </button>
                )}
              </li>
            )
          })}
        </ul>
        <form className="form" onSubmit={add}>
          <Field
            label={t('Write my own')}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={160}
            placeholder={t('Drink up, {name}! 💧', { name: props.name })}
            hint={t('Tip: {name} becomes their name, {a} / {b} their litres today / target.')}
          />
          <button className="button" disabled={!draft.trim()}>
            {t('Save and use it')}
          </button>
        </form>
      </div>
    </Sheet>
  )
}

function PersonToday(props: { member: Member; me: boolean; water: Item<WaterData>[]; poops: Item<PoopData>[]; goals: Item<BodyGoalData>[] | null; today: string; now: Date }) {
  const goal = goalOf(props.goals, props.member.id)
  const ml = waterOn(props.water, props.member.id, props.today)
  const count = poopsOn(props.poops, props.member.id, props.today).length
  const running = runningPoop(props.poops, props.member.id, props.now)
  const pct = Math.min(1, ml / goal.waterMl)
  const reached = pct >= 1

  return (
    <div className="body-person">
      <div className="water-ring" style={{ '--p': pct } as React.CSSProperties} role="img" aria-label={t('{n} / {total} ml', { n: ml, total: goal.waterMl })}>
        <span>{reached ? '🎉' : <CountUp value={pct * 100} format={(n) => `${Math.round(n)}%`} />}</span>
      </div>
      <strong>{props.me ? t('Me') : props.member.displayName}</strong>
      <span className="muted small">💧 {(ml / 1000).toFixed(1)} / {(goal.waterMl / 1000).toFixed(1)} L</span>
      <span className={count >= goal.poops ? 'small accent' : 'muted small'}>
        💩 {count} / {goal.poops} {count >= goal.poops ? '✓' : ''}
      </span>
      {running && <span className="poop-live">🚽 {t('In the toilet')} {formatDuration(poopSeconds(running.data, props.now))}</span>}
    </div>
  )
}

function WeekCard(props: { water: Item<WaterData>[]; poops: Item<PoopData>[]; people: Member[]; goals: Item<BodyGoalData>[] | null; me: string }) {
  const [who, setWho] = useState(props.me)
  const goal = goalOf(props.goals, who)
  const days = week(props.water, props.poops, who)
  const max = Math.max(goal.waterMl, ...days.map((d) => d.water))
  const dayName = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString([], { weekday: 'narrow' })

  return (
    <section className="card">
      <div className="card-head">
        <h2>{t('Last 7 days')}</h2>
        {props.people.length > 1 && (
          <div className="chips">
            {props.people.map((m) => (
              <button key={m.id} className={who === m.id ? 'chip selected' : 'chip'} onClick={() => setWho(m.id)}>
                {m.id === props.me ? t('Me') : m.displayName}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="week-bars" role="img" aria-label={t('Water and poops for the last 7 days')}>
        <div className="week-goal" style={{ bottom: `calc(20px + ${goal.waterMl / max} * (100% - 38px))` }} />
        {days.map((d) => (
          <div key={d.day} className="week-day" title={`${d.water} ml · ${d.poops} 💩`}>
            <span className="week-poops">{d.poops > 0 ? (d.poops > 2 ? `💩${d.poops}` : '💩'.repeat(d.poops)) : ''}</span>
            <div className="week-track">
              <div className={d.water >= goal.waterMl ? 'week-bar reached' : 'week-bar'} style={{ height: `${(d.water / max) * 100}%` }} />
            </div>
            <span className="muted small">{dayName(d.day)}</span>
          </div>
        ))}
      </div>
      <p className="muted small">{t('Bars show water; the line is the daily target.')}</p>
    </section>
  )
}

function GoalSheet(props: { item: Item<BodyGoalData> | null; onClose: () => void; onSaved: () => void }) {
  const [g, setG] = useState<BodyGoalData>(goalOf(props.item ? [props.item] : [], props.item?.owner ?? ''))
  const { busy, error, run } = useSubmit()

  async function save() {
    const data = { waterMl: Math.max(250, g.waterMl || 2000), glassMl: Math.max(50, g.glassMl || 250), poops: Math.max(0, g.poops || 0) }
    if (await run(() => (props.item ? api.updateItem(props.item.id, data) : api.addItem('body_goal', data)))) {
      props.onSaved()
      props.onClose()
    }
  }

  return (
    <Sheet title={t('My targets')} onClose={props.onClose}>
      <div className="form">
        <Field label={t('Water per day (ml)')} type="number" inputMode="numeric" min={250} step={250} value={g.waterMl || ''} onChange={(e) => setG({ ...g, waterMl: Number(e.target.value) })} hint={t('About 2000 ml (8 glasses) is a common target.')} />
        <Field label={t('My glass (ml)')} type="number" inputMode="numeric" min={50} step={50} value={g.glassMl || ''} onChange={(e) => setG({ ...g, glassMl: Number(e.target.value) })} />
        <Field label={t('Poops per day')} type="number" inputMode="numeric" min={0} max={5} value={g.poops} onChange={(e) => setG({ ...g, poops: Number(e.target.value) })} />
        {error && <p className="error">{error}</p>}
        <button className="button primary" onClick={save} disabled={busy}>{busy ? t('Saving…') : t('Save')}</button>
      </div>
    </Sheet>
  )
}
