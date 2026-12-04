import { useEffect, useState } from 'react'
import { showToast } from '../../lib/toast'
import { api } from '../../lib/api'
import { todayISO } from '../../lib/dates'
import { openMyMood } from './moodEvents'
import { useItems } from '../../lib/hooks'
import { appLocale, t } from '../../lib/i18n'
import { celebrate, floatText, haptic } from '../../lib/motion'
import { playSound } from '../../lib/sound'
import { cycleInfo, type PeriodData } from '../body/periodLogic'
import { careOf, cycleSettingsOf, needOf, pmsSoon, type CareAskData, type CareData, type CycleSettingsData } from '../body/careLogic'
import { waitingForMe, type AskData } from '../asks/askLogic'
import type { Item, MoodData, Space } from '../../lib/types'
import { forgottenPoop, formatDuration, poopSeconds, runningPoop, type PoopData } from '../body/bodyLogic'
import { FAR_KM, WINDOWS, windowNow, type DailyCheckData } from '../closer/closerLogic'
import { openTalk, followUpDue, type MakeupData } from '../makeup/makeupLogic'
import type { AnswerData } from '../question/questionLogic'
import type { Tab } from '../Shell'
import { asleepNow, formatHours, type SleepData } from '../sleep/sleepLogic'
import type { LoveTapData } from './loveLogic'
import { mustDos, type MustDoId } from './nowLogic'

const clock = (iso: string) => new Date(iso).toLocaleTimeString(appLocale(), { hour: 'numeric', minute: '2-digit' })

/** Ticks every second while something is running, every minute otherwise. */
function useTick(fast: boolean): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), fast ? 1000 : 60_000)
    return () => clearInterval(id)
  }, [fast])
  return now
}

/**
 * Top of Us: what's going on right now (a poop timer, someone asleep, an open make-up talk)
 * so a timer is never left running by mistake, and today's must-dos (love check-in, getting
 * closer, mood, question of the day), each one tap away.
 */
export function NowCard({ space, goTo }: { space: Space; goTo: (tab: Tab) => void }) {
  const poops = useItems<PoopData>('poop')
  const sleeps = useItems<SleepData>('sleep')
  const talks = useItems<MakeupData>('makeup')
  const taps = useItems<LoveTapData>('love_tap')
  const checks = useItems<DailyCheckData>('daily_check')
  const moods = useItems<MoodData>('mood', 60)
  const answers = useItems<AnswerData>('answer')
  const periods = useItems<PeriodData>('period')
  const careAsks = useItems<CareAskData>('care_ask')
  const cycleSettings = useItems<CycleSettingsData>('cycle_settings')
  const care = useItems<CareData>('care')
  const asks = useItems<AskData>('ask')
  const asksForMe = waitingForMe(asks.data, space.me).length
  const [busy, setBusy] = useState<string | null>(null)
  const partner = space.members.find((m) => m.id !== space.me)
  const people = [...space.members].sort((a) => (a.id === space.me ? -1 : 1))
  const poopList = [...(poops.data ?? [])].reverse()
  const sleepList = [...(sleeps.data ?? [])].reverse()
  const anyPoop = people.some((m) => runningPoop(poopList, m.id))
  const now = useTick(anyPoop)
  const today = todayISO(now)
  const closer = windowNow(now)
  const win = WINDOWS.find((w) => w.id === closer.slot)!

  // What's going on now.
  type Live = { key: string; icon: string; text: string; time?: string; action?: { label: string; run: (el: HTMLElement) => void }; tab?: Tab; warn?: boolean }
  const live: Live[] = []
  for (const m of people) {
    const mine = m.id === space.me
    const p = runningPoop(poopList, m.id, now)
    if (p) {
      live.push({
        key: `poop-${m.id}`,
        icon: '🚽',
        text: mine ? t('My poop timer is running') : t('{name} is in the toilet', { name: m.displayName }),
        time: formatDuration(poopSeconds(p.data, now)),
        action: mine ? { label: `✅ ${t('Done')}`, run: (el) => endPoop(p, el) } : undefined,
        tab: 'body',
      })
    } else if (mine) {
      const f = forgottenPoop(poopList, m.id, now)
      if (f) live.push({ key: 'poop-forgot', icon: '⏱️', text: t('Poop timer left running since {time}', { time: clock(f.data.startAt) }), action: { label: t('Fix'), run: () => goTo('body') }, warn: true })
    }
    const s = asleepNow(sleepList, m.id, now.getTime())
    if (s) {
      live.push({
        key: `sleep-${m.id}`,
        icon: '😴',
        text: mine ? t('I’m asleep (since {time})', { time: clock(s.data.start) }) : t('{name} is asleep (since {time})', { name: m.displayName, time: clock(s.data.start) }),
        time: formatHours((now.getTime() - new Date(s.data.start).getTime()) / 3_600_000),
        action: mine ? { label: `☀️ ${t('Good morning')}`, run: (el) => wakeUp(s, el) } : undefined,
        tab: 'sleep',
      })
    }
  }
  // A partner's period (only if they share it): a gentle reminder to be extra sweet.
  if (partner) {
    const cycle = cycleInfo(periods.data ?? [], partner.id, today)
    if (cycle.dayOfPeriod) live.push({ key: 'period', icon: '🌸', text: t('{name}: day {n} of their period. Be extra gentle 💗', { name: partner.displayName, n: cycle.dayOfPeriod }), tab: 'period' })
    else if (pmsSoon(cycle.daysUntilNext, false, cycleSettingsOf(cycleSettings.data, partner.id).pmsDays) && cycle.last)
      live.push({ key: 'period-soon', icon: '🛒', text: t('{name}’s period may start in {n} days. Stock up?', { name: partner.displayName, n: cycle.daysUntilNext ?? 0 }), tab: 'period' })
    // What she asked for today and isn't done yet.
    for (const a of (careAsks.data ?? []).filter((x) => x.owner === partner.id && x.data.date === today && x.data.answer !== 'done')) {
      const n = needOf(a.data.need)
      const next = a.data.answer === 'coming' ? 'done' : 'coming'
      // First in the list: what she needs right now matters most.
      live.unshift({
        key: `care-ask-${a.id}`,
        icon: n?.emoji ?? '💗',
        text: t('{name} needs: {what}', { name: partner.displayName, what: t(n?.label ?? '') }),
        tab: 'period',
        warn: true, // stands out until it's done
        // Answer right here: "on my way", then "done".
        action: {
          label: next === 'coming' ? `🏃 ${t('On my way')}` : `💗 ${t('Done')}`,
          run: () => void api.updateItem<CareAskData>(a.id, { ...a.data, answer: next }).then(careAsks.reload),
        },
      })
    }
    // Care I got today that I haven't thanked yet.
    for (const c of (care.data ?? []).filter((x) => x.data.to === space.me && x.data.date === today && !x.data.thanks)) {
      const action = careOf(c.data.action)
      live.push({
        key: `care-${c.id}`,
        icon: action?.emoji ?? '💗',
        text: t(action?.sent ?? '', { name: partner.displayName }),
        tab: 'period',
        action: { label: `💗 ${t('Thank you')}`, run: () => void api.updateItem<CareData>(c.id, { ...c.data, thanks: true }).then(care.reload) },
      })
    }
    // My own request today: show that it's on the way (and let me thank them once it's done).
    for (const a of (careAsks.data ?? []).filter((x) => x.owner === space.me && x.data.date === today && x.data.answer && !x.data.thanks)) {
      const n = needOf(a.data.need)
      live.push({
        key: `my-ask-${a.id}`,
        icon: a.data.answer === 'done' ? '💗' : '🏃',
        text:
          a.data.answer === 'done'
            ? t('{name} brought your {what}', { name: partner.displayName, what: t(n?.label ?? '').toLowerCase() })
            : t('{name} is on the way with your {what}', { name: partner.displayName, what: t(n?.label ?? '').toLowerCase() }),
        tab: 'period',
        action: { label: `💗 ${t('Thank you')}`, run: () => void api.updateItem<CareAskData>(a.id, { ...a.data, thanks: true }).then(careAsks.reload) },
      })
    }
  }
  const talk = openTalk(talks.data)
  if (talk) live.push({ key: 'talk', icon: '🕊️', text: t('Make-up talk open: {topic}', { topic: talk.data.topic }), tab: 'makeup' })
  else if (followUpDue(talks.data, space.me, now.getTime())) live.push({ key: 'talk-followup', icon: '🕊️', text: t('A day after making up: are we okay now?'), tab: 'makeup' })

  // Today's must-dos.
  const todo = mustDos({
    me: space.me,
    hasPartner: !!partner,
    today,
    closer,
    taps: taps.data ?? [],
    checks: checks.data ?? [],
    moods: moods.data ?? [],
    answers: answers.data ?? [],
  })
  const left = todo.filter((x) => !x.done).length + asksForMe
  const loaded = !!(taps.data && moods.data)

  async function act(id: string, work: () => Promise<unknown>, after: () => void) {
    if (busy) return
    setBusy(id)
    try {
      await work()
      after()
    } catch {
      showToast(t('Couldn’t save. Please try again.'))
    } finally {
      setBusy(null)
    }
  }

  function endPoop(p: Item<PoopData>, el: HTMLElement) {
    void act('poop', () => api.updateItem<PoopData>(p.id, { ...p.data, endAt: new Date().toISOString() }), () => {
      celebrate(['💩', '✨', '🧻'], el, 12)
      poops.reload()
    })
  }

  function wakeUp(s: Item<SleepData>, el: HTMLElement) {
    void act('sleep', () => api.updateItem<SleepData>(s.id, { ...s.data, end: new Date().toISOString() }), () => {
      celebrate(['☀️', '🌤️', '✨'], el, 16)
      sleeps.reload()
    })
  }

  function doIt(id: MustDoId, el: HTMLElement) {
    haptic(20)
    if (id === 'love') {
      void act('love', () => api.addItem<LoveTapData>('love_tap', { day: today }), () => {
        celebrate(['❤️', '💕', '💖', '🥰'], el, 17)
        playSound('love')
        taps.reload()
      })
    } else if (id === 'closer') {
      void act('closer', () => api.addItem<DailyCheckData>('daily_check', closer), () => {
        floatText(`−${Math.round(FAR_KM / (WINDOWS.length * space.members.length)).toLocaleString()} km 💨`, el)
        celebrate([win.emoji, '💕'], el, 10)
        checks.reload()
      })
    } else if (id === 'mood') {
      // My mood is set from my note bubble on the moments row: open that form straight away.
      openMyMood()
    } else {
      // The question is answered in its own card.
      const target = document.querySelector('.question-card')
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'center' })
      else goTo('questions')
    }
  }

  const label: Record<MustDoId, string> = {
    love: t('Daily love check-in'),
    closer: t('{when} check-in (getting closer)', { when: t(win.label) }),
    mood: t('How I’m feeling today'),
    question: t('Answer the question of the day'),
  }
  const icon: Record<MustDoId, string> = { love: '❤️', closer: win.emoji, mood: '😊', question: '💬' }

  return (
    <section className="card now-card">
      {live.length > 0 && (
        <>
          <div className="card-head">
            <h2>
              <span className="now-dot" aria-hidden /> {t('Going on now')}
            </h2>
          </div>
          <ul className="now-live">
            {live.map((l) => (
              <li key={l.key} className={l.warn ? 'warn' : ''}>
                <button className="now-live-main" onClick={() => l.tab && goTo(l.tab)} disabled={!l.tab}>
                  <span className="now-icon" aria-hidden>
                    {l.icon}
                  </span>
                  <span className="now-text">{l.text}</span>
                  {l.time && <span className="now-time">{l.time}</span>}
                </button>
                {l.action && (
                  <button className="button small primary" onClick={(e) => l.action!.run(e.currentTarget)} disabled={!!busy}>
                    {l.action.label}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </>
      )}

      <div className="card-head">
        <h2>✅ {t('Do now')}</h2>
        {loaded && <span className={left ? 'now-left' : 'now-left all'}>{left ? t('{n} left', { n: left }) : t('All done 💞')}</span>}
      </div>
      <ul className="now-todo">
        {asksForMe > 0 && (
          <li>
            <button className="now-todo-row ask-row" onClick={() => goTo('asks')}>
              <span className="now-check" aria-hidden />
              <span className="now-icon" aria-hidden>
                📩
              </span>
              <span className="now-text">{asksForMe === 1 ? t('1 request is waiting for your answer') : t('{n} requests are waiting for your answer', { n: asksForMe })}</span>
              <span className="now-go">{t('Answer')}</span>
            </button>
          </li>
        )}
        {todo.map((x) => (
          <li key={x.id}>
            <button className={x.done ? 'now-todo-row done' : 'now-todo-row'} onClick={(e) => !x.done && doIt(x.id, e.currentTarget)} disabled={x.done || busy === x.id} aria-pressed={x.done}>
              <span className="now-check" aria-hidden>
                {x.done ? '✓' : ''}
              </span>
              <span className="now-icon" aria-hidden>
                {icon[x.id]}
              </span>
              <span className="now-text">{label[x.id]}</span>
              {!x.done && <span className="now-go">{x.id === 'love' || x.id === 'closer' ? t('Tap') : '›'}</span>}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
