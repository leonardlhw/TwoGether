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
import { goalOf, type BodyGoalData, type WaterData } from '../body/bodyLogic'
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

/** The floating + on Us: the things we log most, one tap away. */
export function QuickAdd({ space, goTo }: { space: Space; goTo: (tab: Tab) => void }) {
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<'menu' | 'shopping' | 'moment'>('menu')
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
  const glass = goalOf(goals.data, space.me).glassMl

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

  const actions: { icon: string; label: string; go: (el: HTMLElement) => void }[] = [
    { icon: '💸', label: t('Expense'), go: () => { setIntent('add-expense'); close(); goTo('money') } },
    { icon: '✅', label: t('To-do'), go: () => { setIntent('add-todo'); close(); goTo('plan') } },
    { icon: '🍽️', label: t('Meal'), go: () => { setIntent('add-meal'); close(); goTo('food') } },
    { icon: '💧', label: `+${glass} ml`, go: (el) => water(el) },
    { icon: '📸', label: t('Moment'), go: () => setMode('moment') },
    { icon: '🛒', label: t('To buy'), go: () => setMode('shopping') },
    { icon: '💭', label: t('Thinking of you'), go: (el) => thinking(el) },
  ]

  return (
    <>
      <button className={open ? 'quick-add open' : 'quick-add'} onClick={() => setOpen(true)} aria-label={t('Quick add')}>
        +
      </button>
      {open && mode === 'menu' && (
        <Sheet title={t('Quick add')} onClose={close}>
          <div className="quick-grid">
            {actions.map((a) => (
              <button key={a.label} className="quick-action" onClick={(e) => a.go(e.currentTarget)} disabled={busy || closingSoon}>
                <span aria-hidden>{a.icon}</span>
                {a.label}
              </button>
            ))}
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
    </>
  )
}
