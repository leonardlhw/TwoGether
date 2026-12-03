import { ShareInChat } from '../../components/ShareInChat'
import { shareDay } from '../../lib/shareChat'
import { useState } from 'react'
import { Field } from '../../components/Field'
import { Sheet } from '../../components/Sheet'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { formatDate, todayISO } from '../../lib/dates'
import { useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import { celebrate } from '../../lib/motion'
import type { Item, ISODate, Space } from '../../lib/types'
import { SLOTS, type Slot } from '../meals/mealLogic'
import { dayFor, groupOf, upcomingPlans, WHENS, type FoodPlanData, type PlanGroup, type When } from './foodPlanLogic'

/** What a plan form edits (the day is worked out from "when" when it's saved). */
export interface PlanDraft {
  what: string
  where: string
  when: When
  picked: ISODate | ''
  slot: Slot | null
}

export const emptyPlan = (what = ''): PlanDraft => ({ what, where: '', when: 'later', picked: '', slot: null })

/** The what / where / when / which-meal fields, used here and in "Can I?". */
export function PlanFields({ draft, onChange }: { draft: PlanDraft; onChange: (d: PlanDraft) => void }) {
  const set = (patch: Partial<PlanDraft>) => onChange({ ...draft, ...patch })
  return (
    <>
      <Field label={t('What')} value={draft.what} onChange={(e) => set({ what: e.target.value })} maxLength={60} placeholder={t('Nasi lemak')} />
      <Field label={t('Where (optional)')} value={draft.where} onChange={(e) => set({ where: e.target.value })} maxLength={60} placeholder={t('Village Park')} />
      <div className="field">
        <span className="field-label">{t('When')}</span>
        <div className="chips">
          {WHENS.map((w) => (
            <button key={w.id} type="button" className={draft.when === w.id ? 'chip selected' : 'chip'} aria-pressed={draft.when === w.id} onClick={() => set({ when: w.id })}>
              {w.emoji} {t(w.label)}
            </button>
          ))}
        </div>
        {draft.when === 'date' && <Field label={t('Day')} type="date" value={draft.picked} min={todayISO()} onChange={(e) => set({ picked: e.target.value })} />}
      </div>
      <div className="field">
        <span className="field-label">{t('Which meal')}</span>
        <div className="chips">
          {SLOTS.map((s) => (
            <button key={s.id} type="button" className={draft.slot === s.id ? 'chip selected' : 'chip'} aria-pressed={draft.slot === s.id} onClick={() => set({ slot: draft.slot === s.id ? null : s.id })}>
              {s.emoji} {t(s.label)}
            </button>
          ))}
        </div>
      </div>
    </>
  )
}

/** A plan as it's stored, from a draft. */
export function planData(d: PlanDraft, today = todayISO()): FoodPlanData {
  return { what: d.what.trim() || d.where.trim(), where: d.what.trim() ? d.where.trim() : '', when: d.when, day: dayFor(d.when, d.picked, today), slot: d.slot, done: false }
}

/** One line: "🍲 Nasi lemak · Village Park · Tomorrow, dinner". */
export function planLine(p: Pick<FoodPlanData, 'what' | 'where' | 'when' | 'slot'> & { day?: ISODate | '' }, today = todayISO()): string {
  const slot = SLOTS.find((s) => s.id === p.slot)
  const when = p.day !== undefined && p.day !== '' && p.when === 'date' ? formatDate(p.day, today) : t(WHENS.find((w) => w.id === p.when)?.label ?? '')
  return [p.what, p.where && `📍 ${p.where}`, [when, slot && t(slot.label).toLowerCase()].filter(Boolean).join(', ')].filter(Boolean).join(' · ')
}

const GROUP_LABEL: Record<PlanGroup, string> = {
  missed: 'Missed',
  today: 'Today',
  tomorrow: 'Tomorrow',
  soon: 'Coming up',
  someday: 'Someday',
}

/** Our "Plan to eat" list: what and where we want to eat next, soonest first. */
export function PlansCard({ space, prefill, onPrefillUsed }: { space: Space; prefill?: PlanDraft | null; onPrefillUsed?: () => void }) {
  const plans = useItems<FoodPlanData>('food_plan')
  const [editing, setEditing] = useState<Item<FoodPlanData> | 'new' | null>(null)
  const [showDone, setShowDone] = useState(false)
  const { busy, run } = useSubmit()
  const today = todayISO()
  const list = upcomingPlans(plans.data ?? [], today)
  const done = (plans.data ?? []).filter((p) => p.data.done).slice(-10).reverse()
  const nameOf = (id: string) => (id === space.me ? t('Me') : (space.members.find((m) => m.id === id)?.displayName ?? ''))
  const open = editing ?? (prefill ? 'new' : null)

  async function ate(p: Item<FoodPlanData>, el: Element) {
    if (await run(() => api.updateItem<FoodPlanData>(p.id, { ...p.data, done: true }))) {
      celebrate(['😋', '🍽️', '✨'], el, 14)
      plans.reload()
    }
  }

  let lastGroup: PlanGroup | null = null
  return (
    <section className="card plan-eat">
      <div className="row space-between">
        <h2>🗓️ {t('Plan to eat')}</h2>
        <button className="button small primary" onClick={() => setEditing('new')}>
          ＋ {t('Add')}
        </button>
      </div>
      {list.length === 0 ? (
        <p className="muted">{t('Nothing planned yet. Add a place or a craving for next time.')}</p>
      ) : (
        <ul className="list plan-list">
          {list.map((p) => {
            const g = groupOf(p.data, today)
            const head = g !== lastGroup ? g : null
            lastGroup = g
            const slot = SLOTS.find((s) => s.id === p.data.slot)
            return (
              <li key={p.id} className={g === 'missed' ? 'missed' : undefined}>
                {head && <p className="plan-group">{t(GROUP_LABEL[head])}</p>}
                <div className="plan-row">
                  <button className="plan-main" onClick={() => setEditing(p)}>
                    <span className="plan-emoji" aria-hidden>
                      {slot?.emoji ?? '🍽️'}
                    </span>
                    <span>
                      <strong>{p.data.what}</strong>
                      <span className="muted small">
                        {[p.data.where && `📍 ${p.data.where}`, g === 'soon' || g === 'missed' ? formatDate(p.data.day as ISODate, today) : '', slot && t(slot.label), p.data.fromAsk ? `🙋 ${t('from Can I?')}` : '', nameOf(p.owner)]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </span>
                  </button>
                  <button className="button small" onClick={(e) => ate(p, e.currentTarget)} disabled={busy} aria-label={t('We ate it')}>
                    😋 {t('Ate it')}
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {done.length > 0 && (
        <button className="link-button" onClick={() => setShowDone((s) => !s)}>
          {showDone ? t('Hide eaten') : t('Eaten ({n})', { n: done.length })}
        </button>
      )}
      {showDone && (
        <ul className="list plan-list done">
          {done.map((p) => (
            <li key={p.id}>
              <span className="muted">✓ {planLine(p.data, today)}</span>
            </li>
          ))}
        </ul>
      )}
      {open && (
        <PlanSheet
          item={open === 'new' ? null : open}
          initial={open === 'new' ? (prefill ?? undefined) : undefined}
          onClose={() => {
            setEditing(null)
            onPrefillUsed?.()
          }}
          onSaved={plans.reload}
        />
      )}
    </section>
  )
}

function PlanSheet({ item, initial, onClose, onSaved }: { item: Item<FoodPlanData> | null; initial?: PlanDraft; onClose: () => void; onSaved: () => void }) {
  const d = item?.data
  const [draft, setDraft] = useState<PlanDraft>(d ? { what: d.what, where: d.where, when: d.when, picked: d.when === 'date' ? d.day : '', slot: d.slot } : (initial ?? emptyPlan()))
  const { busy, error, run, setError } = useSubmit()

  async function save() {
    if (!draft.what.trim() && !draft.where.trim()) return setError(t('What would you like to eat?'))
    if (draft.when === 'date' && !draft.picked) return setError(t('Pick a day.'))
    const data = { ...planData(draft), fromAsk: d?.fromAsk }
    if (await run(() => (item ? api.updateItem<FoodPlanData>(item.id, data) : api.addItem<FoodPlanData>('food_plan', data)))) {
      onSaved()
      onClose()
    }
  }
  async function remove() {
    if (item && window.confirm(t('Remove this plan?')) && (await run(() => api.removeItem(item.id)))) {
      onSaved()
      onClose()
    }
  }

  return (
    <Sheet title={item ? `✏️ ${t('Edit plan')}` : `🗓️ ${t('Plan to eat')}`} onClose={onClose}>
      <div className="form">
        <PlanFields draft={draft} onChange={setDraft} />
        {error && <p className="error">{error}</p>}
        <div className="form-actions">
          <button className="button primary" onClick={save} disabled={busy}>
            {t('Save')}
          </button>
        </div>
        {item && <ShareInChat share={{ kind: 'food_plan', id: item.id, emoji: '🍲', title: item.data.what, sub: [item.data.where, shareDay(item.data.day || null)].filter(Boolean).join(' · ') || undefined, tab: 'food' }} />}
        {item && (
          <button className="link-button danger-text" onClick={remove} disabled={busy}>
            {t('Remove this plan')}
          </button>
        )}
      </div>
    </Sheet>
  )
}
