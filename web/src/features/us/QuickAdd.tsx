import { useCallback, useState, type FormEvent } from 'react'
import { Field } from '../../components/Field'
import { Sheet } from '../../components/Sheet'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import { setIntent } from '../../lib/intent'
import { celebrate, floatText } from '../../lib/motion'
import type { NudgeData, Space } from '../../lib/types'
import { formatDuration, goalOf, poopSeconds, quickWaterMl, runningPoop, type BodyGoalData, type PoopData, type WaterData } from '../body/bodyLogic'
import { asleepNow, type SleepData } from '../sleep/sleepLogic'
import { myPrefs, savePrefs, type PrefsData } from '../../lib/prefs'
import { showToast } from '../../lib/toast'
import { MomentComposer } from '../moments/MomentComposer'
import type { ShoppingData } from '../shopping/ShoppingScreen'
import type { Tab } from '../Shell'

/** Send my partner a gentle "thinking of you", no words needed. */
export async function sendThinkingOfYou(space: Space, el?: Element | null) {
  const partner = space.members.find((m) => m.id !== space.me)
  if (!partner) return false
  await api.addItem<NudgeData>('nudge', { text: `💭 ${t('Thinking of you')}`, to: partner.id, thinking: true })
  celebrate(['💭', '💕'], el, 12)
  return true
}

/** Every quick action the + can show, in the default order (each of us picks and orders our own). */
export const QUICK_ACTIONS: { id: string; icon: string; label: string }[] = [
  { id: 'expense', icon: '💸', label: 'Expense' },
  { id: 'ask', icon: '🙋', label: 'Can I?' },
  { id: 'todo', icon: '✅', label: 'To-do' },
  { id: 'meal', icon: '🍽️', label: 'Meal' },
  { id: 'water', icon: '💧', label: 'Water' },
  { id: 'moment', icon: '📸', label: 'Moment' },
  { id: 'shopping', icon: '🛒', label: 'To buy' },
  { id: 'thinking', icon: '💭', label: 'Thinking of you' },
  { id: 'sleep', icon: '🌙', label: 'Going to bed / Good morning' },
  { id: 'poop', icon: '🚽', label: 'Poop timer' },
]
export const QUICK_ACTION_LABELS = QUICK_ACTIONS.map((a) => a.label)
const DEFAULT_QUICK = QUICK_ACTIONS.map((a) => a.id)

/** The floating + on Us: the things we log most, one tap away (my own choice and order). */
export function QuickAdd({ space, goTo }: { space: Space; goTo: (tab: Tab) => void }) {
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<'menu' | 'shopping' | 'moment' | 'customise'>('menu')
  const prefs = useItems<PrefsData>('prefs')
  const myPref = myPrefs(prefs.data, space.me)
  // My own list; actions added to the app after I customised it are shown too (I can hide them again).
  const known = myPref?.data.quickAddKnown ?? ['expense', 'todo', 'meal', 'water', 'moment', 'shopping', 'thinking', 'sleep', 'poop']
  const chosen = myPref?.data.quickAdd
    ? [...myPref.data.quickAdd.filter((id) => DEFAULT_QUICK.includes(id)), ...DEFAULT_QUICK.filter((id) => !known.includes(id) && !myPref.data.quickAdd!.includes(id))]
    : DEFAULT_QUICK
  const sleeps = useItems<SleepData>('sleep')
  const poops = useItems<PoopData>('poop')
  const asleep = asleepNow([...(sleeps.data ?? [])].reverse(), space.me)
  const pooping = runningPoop([...(poops.data ?? [])].reverse(), space.me)
  const [item, setItem] = useState('')
  const goals = useItems<BodyGoalData>('body_goal')
  const { busy, error, run, setError } = useSubmit()
  /** Closing on purpose (after a quick add): no more taps until the sheet is gone. */
  const [closingSoon, setClosingSoon] = useState(false)
  const close = useCallback(() => {
    setOpen(false)
    setMode('menu')
    setClosingSoon(false)
    setError(null)
  }, [setError])
  const glass = quickWaterMl(goalOf(goals.data, space.me))

  async function water(el: Element) {
    if (await run(() => api.addItem<WaterData>('water', { ml: glass }))) {
      floatText(`+${glass} ml 💧`, el)
      setClosingSoon(true)
      setTimeout(close, 500)
    }
  }

  async function thinking(el: Element) {
    if (await run(() => sendThinkingOfYou(space, el))) {
      setClosingSoon(true)
      setTimeout(close, 600)
    }
  }

  async function addShopping(e: FormEvent) {
    e.preventDefault()
    if (!item.trim()) return
    if (await run(() => api.addItem<ShoppingData>('shopping', { text: item.trim(), done: false }))) {
      setItem('')
      celebrate(['🛒'], null, 6)
      close()
    }
  }

  /** Bed or morning: one button that knows which it is. */
  async function sleepToggle(el: Element) {
    const ok = asleep
      ? await run(() => api.updateItem<SleepData>(asleep.id, { ...asleep.data, end: new Date().toISOString() }))
      : await run(() => api.addItem<SleepData>('sleep', { start: new Date().toISOString(), end: null }))
    if (ok) {
      celebrate(asleep ? ['☀️', '🌤️', '✨'] : ['🌙', '💤', '⭐'], el, 14)
      sleeps.reload()
      setClosingSoon(true)
      setTimeout(close, 700)
    }
  }

  /** Start the poop timer, or stop it if it's running. */
  async function poopToggle(el: Element) {
    if (pooping) {
      if (await run(() => api.updateItem<PoopData>(pooping.id, { ...pooping.data, endAt: new Date().toISOString() }))) {
        celebrate(['💩', '✨', '🧻'], el, 12)
        poops.reload()
        setClosingSoon(true)
        setTimeout(close, 700)
      }
    } else if (await run(() => api.addItem<PoopData>('poop', { startAt: new Date().toISOString(), endAt: null }))) {
      poops.reload()
      showToast(t('🚽 Timer started. Tap + again when you’re done.'), 3500)
      close()
    }
  }

  const all: Record<string, { icon: string; label: string; go: (el: HTMLElement) => void }> = {
    expense: { icon: '💸', label: t('Expense'), go: () => { setIntent('add-expense'); close(); goTo('money') } },
    ask: { icon: '🙋', label: t('Can I?'), go: () => { setIntent('add-ask'); close(); goTo('asks') } },
    todo: { icon: '✅', label: t('To-do'), go: () => { setIntent('add-todo'); close(); goTo('plan') } },
    meal: { icon: '🍽️', label: t('Meal'), go: () => { setIntent('add-meal'); close(); goTo('food') } },
    water: { icon: glass <= 100 ? '💧' : glass < 500 ? '🥛' : '🍶', label: glass <= 100 ? `${t('Sip')} +${glass} ml` : `+${glass} ml`, go: (el) => water(el) },
    moment: { icon: '📸', label: t('Moment'), go: () => setMode('moment') },
    shopping: { icon: '🛒', label: t('To buy'), go: () => setMode('shopping') },
    thinking: { icon: '💭', label: t('Thinking of you'), go: (el) => thinking(el) },
    sleep: asleep
      ? { icon: '☀️', label: t('Good morning'), go: (el) => sleepToggle(el) }
      : { icon: '🌙', label: t('Going to bed'), go: (el) => sleepToggle(el) },
    poop: pooping
      ? { icon: '🧻', label: t('Done · {time}', { time: formatDuration(poopSeconds(pooping.data)) }), go: (el) => poopToggle(el) }
      : { icon: '🚽', label: t('Poop timer'), go: (el) => poopToggle(el) },
  }
  const actions = chosen.map((id) => ({ id, ...all[id] }))

  return (
    <>
      <button className={open ? 'quick-add open' : 'quick-add'} onClick={() => setOpen(true)} aria-label={t('Quick add')}>
        +
      </button>
      {open && mode === 'menu' && (
        <Sheet title={t('Quick add')} onClose={close}>
          <div className="quick-grid">
            {actions.map((a) => (
              <button key={a.id} className={a.id === 'poop' && pooping ? 'quick-action running' : 'quick-action'} onClick={(e) => a.go(e.currentTarget)} disabled={busy || closingSoon}>
                <span aria-hidden>{a.icon}</span>
                {a.label}
              </button>
            ))}
            <button className="quick-action customise" onClick={() => setMode('customise')} disabled={!prefs.data}>
              <span aria-hidden>✏️</span>
              {t('Customise')}
            </button>
          </div>
          {error && <p className="error">{error}</p>}
        </Sheet>
      )}
      {open && mode === 'shopping' && (
        <Sheet title={`🛒 ${t('Add to the shopping list')}`} onClose={close}>
          <form className="form" onSubmit={addShopping}>
            <Field label={t('What do we need?')} value={item} onChange={(e) => setItem(e.target.value)} maxLength={80} autoFocus placeholder={t('Milk')} />
            {error && <p className="error">{error}</p>}
            <button className="button primary" disabled={busy || !item.trim()}>
              {t('Add')}
            </button>
          </form>
        </Sheet>
      )}
      {open && mode === 'moment' && <MomentComposer onClose={close} onPosted={() => {}} />}
      {open && mode === 'customise' && (
        <CustomiseQuick
          chosen={chosen}
          onBack={() => setMode('menu')}
          onSave={(list) =>
            savePrefs(myPref, { tz: Intl.DateTimeFormat().resolvedOptions().timeZone, ...myPref?.data, quickAdd: list, quickAddKnown: DEFAULT_QUICK })
              .then(() => {
                prefs.reload()
                setMode('menu')
              })
              .catch(() => showToast(t('Couldn’t save. Please try again.')))
          }
        />
      )}
    </>
  )
}

/** Pick which quick actions the + shows, and their order (up / down). */
function CustomiseQuick({ chosen, onBack, onSave }: { chosen: string[]; onBack: () => void; onSave: (list: string[]) => void }) {
  // Shown ones first (in my order), then the hidden ones.
  const [order, setOrder] = useState(() => [...chosen, ...DEFAULT_QUICK.filter((id) => !chosen.includes(id))])
  const [on, setOn] = useState<Set<string>>(() => new Set(chosen))
  const move = (i: number, by: number) =>
    setOrder((list) => {
      const next = [...list]
      const j = i + by
      if (j < 0 || j >= next.length) return list
      ;[next[i], next[j]] = [next[j], next[i]]
      return next
    })
  return (
    <Sheet title={`✏️ ${t('Customise quick add')}`} onClose={onBack}>
      <p className="muted small">{t('Tick what you want in your +, and move them into your order. Only for you.')}</p>
      <ul className="list quick-customise">
        {order.map((id, i) => {
          const a = QUICK_ACTIONS.find((x) => x.id === id)!
          return (
            <li key={id} className={on.has(id) ? undefined : 'off'}>
              <label className="check">
                <input
                  type="checkbox"
                  checked={on.has(id)}
                  onChange={(e) =>
                    setOn((s) => {
                      const n = new Set(s)
                      if (e.target.checked) n.add(id)
                      else n.delete(id)
                      return n
                    })
                  }
                />
                <span aria-hidden>{a.icon}</span> {t(a.label)}
              </label>
              <span className="quick-move">
                <button type="button" className="icon-button" onClick={() => move(i, -1)} disabled={i === 0} aria-label={t('Move up')}>
                  ↑
                </button>
                <button type="button" className="icon-button" onClick={() => move(i, 1)} disabled={i === order.length - 1} aria-label={t('Move down')}>
                  ↓
                </button>
              </span>
            </li>
          )
        })}
      </ul>
      <div className="form-actions">
        <button className="button primary" onClick={() => onSave(order.filter((id) => on.has(id)))} disabled={on.size === 0}>
          {t('Save')}
        </button>
        <button className="button" onClick={() => onSave(DEFAULT_QUICK)}>
          {t('Reset')}
        </button>
      </div>
    </Sheet>
  )
}
