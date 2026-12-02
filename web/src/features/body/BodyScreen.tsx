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
import { PeriodCard } from './PeriodCard'
import { WaterBottle } from './WaterBottle'
import type { Item, Member, Space } from '../../lib/types'
import {
  fillWaterMessage, forgottenPoop, formatDuration, goalOf, poopAt, WATER_MESSAGES, poopSeconds, poopsOn, runningPoop, waterOn, waterStreak, week,
  POOP_FEELS, POOP_TYPES, quickWaterMl, SIP_ML, type BodyGoalData, type PoopData, type WaterData,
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
  /** The visit being corrected, or 'new' for one I forgot to time. */
  const [fixing, setFixing] = useState<Item<PoopData> | 'new' | null>(null)
  const closeFix = useCallback(() => setFixing(null), [])
  const closeGoal = useCallback(() => setEditingGoal(false), [])
  /** The visit I just finished: asks how it was. */
  const [justDone, setJustDone] = useState<string | null>(null)
  const { busy, error, run } = useSubmit()
  const today = todayISO()
  const all = { water: water.data ?? [], poops: [...(poops.data ?? [])].reverse() }
  const anyRunning = space.members.some((m) => runningPoop(all.poops, m.id))
  const now = useNow(anyRunning)
  const goal = goalOf(goals.data, space.me)
  const running = runningPoop(all.poops, space.me, now)
  const forgotten = running ? null : forgottenPoop(all.poops, space.me, now)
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
      setJustDone(running.id)
      poops.reload()
    }
  }
  const cancelPoop = () => running && run(() => api.removeItem(running.id)).then(poops.reload)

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
          {waterStreak(all.water, space.me, goal.waterMl, today) >= 2 && (
            <span className="water-streak"> · 🔥 {t('{n} days in a row', { n: waterStreak(all.water, space.me, goal.waterMl, today) })}</span>
          )}
        </p>
        <WaterBottle ml={waterOn(all.water, space.me, today)} goal={goal.waterMl} />
        <div className="water-buttons three">
          <button className="water-button sip" onClick={(e) => drink(SIP_ML, e.currentTarget)} disabled={busy}>
            <span aria-hidden>💧</span>
            {t('Sip')} +{SIP_ML} ml
          </button>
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
        <QuickWaterPick goals={goals.data} me={space.me} onSaved={goals.reload} />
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
        {justDone && !running && <PoopHowWasIt item={all.poops.find((p) => p.id === justDone) ?? null} onDone={() => { setJustDone(null); poops.reload() }} />}
        {forgotten && (
          <button className="poop-forgotten" onClick={() => setFixing(forgotten)}>
            <span aria-hidden>⏱️</span>
            <span>
              <strong>{t('A timer from {time} is still running', { time: `${new Date(forgotten.data.startAt).toLocaleDateString([], { day: 'numeric', month: 'short' })} ${clock(forgotten.data.startAt)}` })}</strong>
              <span className="small">{t('Forgot to stop it? Tap to fix how long it took.')}</span>
            </span>
          </button>
        )}
        {myPoopsToday.length > 0 && (
          <ul className="list poop-list">
            {myPoopsToday.map((p) => (
              <li key={p.id}>
                <button className="poop-row" onClick={() => setFixing(p)} aria-label={t('Edit')}>
                  <span>
                    <span className="poop-row-time">
                      {clock(p.data.startAt)} {POOP_TYPES.find((x) => x.value === p.data.type)?.emoji ?? ''}
                      {POOP_FEELS.find((x) => x.value === p.data.feel)?.emoji ?? ''}
                    </span>
                    <span className="muted small">{t('{time} long', { time: formatDuration(poopSeconds(p.data)) })}{p.data.late ? ` · ${t('added later')}` : ''}</span>
                  </span>
                  <span className="muted small">✏️</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {!running && (
          <button className="link-button poop-add-late" onClick={() => setFixing('new')}>
            ＋ {t('Forgot to time one? Add it')}
          </button>
        )}
        {error && <p className="error">{error}</p>}
      </section>

      <WeekCard water={all.water} poops={all.poops} people={people} goals={goals.data} me={space.me} />

      <PeriodCard space={space} />

      {fixing && <PoopSheet item={fixing === 'new' ? null : fixing} onClose={closeFix} onSaved={poops.reload} />}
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

  const savePick = (data: Partial<PrefsData>) =>
    prefs.data ? run(() => savePrefs(mine, { tz: mine?.data.tz ?? '', ...mine?.data, ...data })).then(prefs.reload) : Promise.resolve()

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

const pad = (n: number) => String(n).padStart(2, '0')
const hhmm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`

/** Fix a visit (or a timer I forgot to stop), or add one I forgot to time. */
function PoopSheet(props: { item: Item<PoopData> | null; onClose: () => void; onSaved: () => void }) {
  const start = props.item ? new Date(props.item.data.startAt) : new Date(Date.now() - 10 * 60_000)
  const open = props.item && !props.item.data.endAt
  const [day, setDay] = useState(todayISO(start))
  const [time, setTime] = useState(hhmm(start))
  const [minutes, setMinutes] = useState(() => (props.item?.data.endAt ? Math.max(1, Math.round(poopSeconds(props.item.data) / 60)) : 5))
  const [type, setType] = useState(props.item?.data.type)
  const [feel, setFeel] = useState(props.item?.data.feel)
  const { busy, error, run } = useSubmit()
  const when = new Date(`${day}T${time || '00:00'}:00`)
  const future = when.getTime() > Date.now()

  async function save(e: FormEvent) {
    e.preventDefault()
    if (future || !time) return
    const data: PoopData = { ...poopAt(day, time, minutes || 1), ...(type ? { type } : {}), ...(feel ? { feel } : {}) }
    if (await run(() => (props.item ? api.updateItem<PoopData>(props.item.id, data) : api.addItem<PoopData>('poop', data)))) {
      props.onSaved()
      props.onClose()
    }
  }

  async function remove() {
    if (props.item && confirm(t('Delete this visit?')) && (await run(() => api.removeItem(props.item!.id)))) {
      props.onSaved()
      props.onClose()
    }
  }

  return (
    <Sheet title={props.item ? `💩 ${open ? t('Fix the timer') : t('Edit visit')}` : `💩 ${t('Add a visit')}`} onClose={props.onClose}>
      <form className="form" onSubmit={save}>
        {open && <p className="muted small">{t('This timer was never stopped. Set when you started and how long it took.')}</p>}
        <div className="due-fields">
          <Field label={`📅 ${t('Date')}`} type="date" value={day} max={todayISO()} onChange={(e) => setDay(e.target.value)} required />
          <Field label={`🕒 ${t('Started at')}`} type="time" value={time} onChange={(e) => setTime(e.target.value)} required />
        </div>
        <Field
          label={t('How long (minutes)')}
          type="number"
          inputMode="numeric"
          min={1}
          max={120}
          value={minutes || ''}
          onChange={(e) => setMinutes(Math.min(120, Number(e.target.value)))}
        />
        <div className="chips" role="group" aria-label={t('How long (minutes)')}>
          {[2, 5, 10, 15, 20].map((m) => (
            <button type="button" key={m} className={minutes === m ? 'chip selected' : 'chip'} onClick={() => setMinutes(m)}>
              {t('{n} min', { n: m })}
            </button>
          ))}
        </div>
        <PoopChips type={type} feel={feel} onType={setType} onFeel={setFeel} />
        {future && <p className="error">{t('That time hasn’t happened yet.')}</p>}
        {error && <p className="error">{error}</p>}
        <button className="button primary" disabled={busy || future || !time}>
          {busy ? t('Saving…') : t('Save')}
        </button>
        {props.item && (
          <button type="button" className="button danger-text" onClick={remove} disabled={busy}>
            🗑 {t('Delete this visit')}
          </button>
        )}
      </form>
    </Sheet>
  )
}

/** What the + on Us adds when I tap water: a sip, a glass, a bottle, or my own amount. */
function QuickWaterPick({ goals, me, onSaved }: { goals: Item<BodyGoalData>[] | null; me: string; onSaved: () => void }) {
  const item = goals?.find((g) => g.owner === me) ?? null
  const goal = goalOf(goals, me)
  const current = quickWaterMl(goal)
  const options = [...new Set([SIP_ML, goal.glassMl, 500])].sort((a, b) => a - b)
  const [custom, setCustom] = useState(false)
  const [amount, setAmount] = useState('')
  const { busy, error, run } = useSubmit()
  async function pick(ml: number) {
    if (!goals) return // not loaded yet: don't replace my saved targets
    const data: BodyGoalData = { ...goal, ...item?.data, quickMl: ml }
    if (await run(() => (item ? api.updateItem(item.id, data) : api.addItem('body_goal', data)))) {
      setCustom(false)
      onSaved()
    }
  }
  const icon = (ml: number) => (ml <= 100 ? '💧' : ml < 500 ? '🥛' : '🍶')
  return (
    <div className="quick-water">
      <span className="field-label">⚡ {t('+ on Us adds')}</span>
      <div className="chips">
        {options.map((ml) => (
          <button key={ml} type="button" className={current === ml && !custom ? 'chip selected' : 'chip'} onClick={() => pick(ml)} disabled={busy}>
            {icon(ml)} {ml} ml
          </button>
        ))}
        {!options.includes(current) && !custom && (
          <button type="button" className="chip selected" onClick={() => setCustom(true)}>
            {icon(current)} {current} ml
          </button>
        )}
        <button type="button" className={custom ? 'chip selected' : 'chip'} onClick={() => setCustom(true)}>
          ✏️ {t('Custom…')}
        </button>
      </div>
      {custom && (
        <form
          className="inline-form quick-water-custom"
          onSubmit={(e) => {
            e.preventDefault()
            const ml = Math.round(Number(amount))
            if (ml >= 10 && ml <= 3000) pick(ml)
          }}
        >
          <input className="input" type="number" inputMode="numeric" min={10} max={3000} step={10} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="300" aria-label={t('Amount (ml)')} autoFocus />
          <button className="button small primary" disabled={busy || !amount}>
            {t('Save')}
          </button>
        </form>
      )}
      {error && <p className="error">{error}</p>}
    </div>
  )
}

function GoalSheet(props: { item: Item<BodyGoalData> | null; onClose: () => void; onSaved: () => void }) {
  const [g, setG] = useState<BodyGoalData>(goalOf(props.item ? [props.item] : [], props.item?.owner ?? ''))
  const { busy, error, run } = useSubmit()

  async function save() {
    const data: BodyGoalData = { ...props.item?.data, ...(g.quickMl ? { quickMl: g.quickMl } : {}), waterMl: Math.max(250, g.waterMl || 2000), glassMl: Math.max(50, g.glassMl || 250), poops: Math.max(0, g.poops || 0) }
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

/** What it was like: type and how it felt (both optional; tap again to clear). */
function PoopChips(props: { type?: PoopData['type']; feel?: PoopData['feel']; onType: (v: PoopData['type']) => void; onFeel: (v: PoopData['feel']) => void }) {
  return (
    <div className="poop-chips">
      <div className="chips" role="group" aria-label={t('Type')}>
        {POOP_TYPES.map((x) => (
          <button type="button" key={x.value} className={props.type === x.value ? 'chip selected' : 'chip'} aria-pressed={props.type === x.value} onClick={() => props.onType(props.type === x.value ? undefined : x.value)}>
            {x.emoji} {t(x.label)}
          </button>
        ))}
      </div>
      <div className="chips" role="group" aria-label={t('How it felt')}>
        {POOP_FEELS.map((x) => (
          <button type="button" key={x.value} className={props.feel === x.value ? 'chip selected' : 'chip'} aria-pressed={props.feel === x.value} onClick={() => props.onFeel(props.feel === x.value ? undefined : x.value)}>
            {x.emoji} {t(x.label)}
          </button>
        ))}
      </div>
    </div>
  )
}

/** Right after Done: "How was it?" Saved as soon as both are picked, or with Save; Skip to leave it. */
function PoopHowWasIt({ item, onDone }: { item: Item<PoopData> | null; onDone: () => void }) {
  const [type, setType] = useState<PoopData['type']>()
  const [feel, setFeel] = useState<PoopData['feel']>()
  const { busy, run } = useSubmit()
  if (!item) return null
  const save = async (nextType = type, nextFeel = feel) => {
    if (await run(() => api.updateItem<PoopData>(item.id, { ...item.data, ...(nextType ? { type: nextType } : {}), ...(nextFeel ? { feel: nextFeel } : {}) }))) onDone()
  }
  return (
    <div className="poop-how">
      <p className="small">
        <strong>{t('How was it?')}</strong> <span className="muted">{t('(optional)')}</span>
      </p>
      <PoopChips
        type={type}
        feel={feel}
        onType={(v) => {
          setType(v)
          if (v && feel) void save(v, feel)
        }}
        onFeel={(v) => {
          setFeel(v)
          if (v && type) void save(type, v)
        }}
      />
      <div className="row">
        {(type || feel) && (
          <button className="button small primary" onClick={() => void save()} disabled={busy}>
            {t('Save')}
          </button>
        )}
        <button className="button small" onClick={onDone} disabled={busy}>
          {t('Skip')}
        </button>
      </div>
    </div>
  )
}
