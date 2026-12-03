import { ShareInChat } from '../../components/ShareInChat'
import { useCallback, useState, type FormEvent } from 'react'
import { celebrate, floatText } from '../../lib/motion'
import { CountUp } from '../../lib/motion'
import { Field } from '../../components/Field'
import { Segmented } from '../../components/Segmented'
import { Sheet } from '../../components/Sheet'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { daysLeftLabel, formatDate, timeAgo, todayISO } from '../../lib/dates'
import { useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import { DEFAULT_BUDGET, formatMoney, type BudgetData } from '../../lib/money'
import type { Item, Space } from '../../lib/types'
import { EMOJIS, IDEAS, isDone, pace, percent, withHistory, type GoalData, type GoalIdea, type GoalKind } from './goalLogic'

export function Goals({ space }: { space: Space }) {
  const goals = useItems<GoalData>('goal')
  const budgets = useItems<BudgetData>('budget')
  const currency = budgets.data?.[0]?.data.currency || DEFAULT_BUDGET.currency
  const [editing, setEditing] = useState<Item<GoalData> | GoalIdea | 'blank' | null>(null)
  const [showDone, setShowDone] = useState(false)
  const close = useCallback(() => setEditing(null), [])
  const list = goals.data ?? []
  const active = list.filter((g) => !isDone(g.data))
  const done = list.filter((g) => isDone(g.data))

  return (
    <>
      {active.map((g) => (
        <GoalCard key={g.id} goal={g} space={space} currency={currency} onEdit={() => setEditing(g)} onChange={goals.reload} />
      ))}

      {list.length === 0 && goals.data && (
        <section className="card empty-state">
          <p className="empty-emoji" aria-hidden>
            🎯
          </p>
          <p>{t('Set a goal together. Pick an idea below or make your own.')}</p>
        </section>
      )}

      <section className="card">
        <div className="card-head">
          <h2>{t('New goal')}</h2>
          <button className="button small primary" onClick={() => setEditing('blank')}>
            {t('+ Custom')}
          </button>
        </div>
        <div className="ideas">
          {IDEAS.map((idea) => (
            <button key={idea.title} className="idea" onClick={() => setEditing(idea)}>
              <span aria-hidden>{idea.emoji}</span>
              {t(idea.title)}
            </button>
          ))}
        </div>
      </section>

      {done.length > 0 && (
        <section className="card">
          <button className="row-button" onClick={() => setShowDone((v) => !v)}>
            <div>
              <h2>
                {t('Completed')} 🎉 ({done.length})
              </h2>
            </div>
            <span className="chevron" aria-hidden>
              {showDone ? '▾' : '▸'}
            </span>
          </button>
          {showDone && (
            <ul className="list">
              {done.map((g) => (
                <li key={g.id}>
                  <button className="row-button" onClick={() => setEditing(g)}>
                    <span className="history-face" aria-hidden>
                      {g.data.emoji ?? '🎯'}
                    </span>
                    <div>
                      <p>{g.data.title}</p>
                      <p className="muted small">{amount(g.data, g.data.target, currency)}</p>
                    </div>
                    <span className="tag good">✓</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {editing && (
        <Sheet title={editing !== 'blank' && 'id' in editing ? t('Edit goal') : t('New goal')} onClose={close}>
          <GoalForm
            space={space}
            currency={currency}
            goal={editing !== 'blank' && 'id' in editing ? editing : undefined}
            idea={editing !== 'blank' && !('id' in editing) ? editing : undefined}
            onDone={() => {
              setEditing(null)
              goals.reload()
            }}
          />
        </Sheet>
      )}
    </>
  )
}

/** "7 / 20 weeks" or "RM 1,200.00 / RM 3,000.00". */
function amount(g: GoalData, value: number, currency: string) {
  return g.kind === 'money' ? formatMoney(Math.round(value * 100), currency) : `${value} ${g.unit}`.trim()
}

function whoLabel(space: Space, who: string | undefined) {
  if (!who || who === 'both') return t('Both of us')
  if (who === space.me) return t('Me')
  return space.members.find((m) => m.id === who)?.displayName ?? '?'
}

function GoalCard(props: { goal: Item<GoalData>; space: Space; currency: string; onEdit: () => void; onChange: () => void }) {
  const { goal, space, currency } = props
  const g = goal.data
  const [add, setAdd] = useState('')
  const { busy, error, run } = useSubmit()
  const p = pace(g, todayISO())
  const pct = percent(g)

  async function step(by: number, el?: Element | null) {
    const current = Math.max(0, Math.round((g.current + by) * 100) / 100)
    const next = Math.min(current, g.target)
    if (await run(() => api.updateItem<GoalData>(goal.id, { ...g, current: next, lastBy: space.me, history: withHistory(g, next, todayISO()) }))) {
      setAdd('')
      if (g.current < g.target && current >= g.target) celebrate(['🎉', '🏆', '✨', '🥳'], null, 30)
      else if (by > 0) floatText(`+${by}`, el)
      props.onChange()
    }
  }

  return (
    <article className="card goal">
      <div className="goal-top">
        <span className="goal-emoji" aria-hidden>
          {g.emoji ?? '🎯'}
        </span>
        <div className="goal-heading">
          <h2>{g.title}</h2>
          <p className="muted small">
            {whoLabel(space, g.who)}
            {g.deadline && ` · ${t('by {date}', { date: formatDate(g.deadline) })}`}
          </p>
        </div>
        <button className="icon-button" onClick={props.onEdit} aria-label={t('Edit goal')}>
          ✏️
        </button>
      </div>

      <div className="bar big" aria-hidden>
        <span style={{ width: `${pct}%` }} />
      </div>
      <div className="goal-row">
        <p>
          <strong>{amount(g, g.current, currency)}</strong> <span className="muted">/ {amount(g, g.target, currency)}</span>
        </p>
        <strong className="goal-pct">
          <CountUp value={pct} format={(n) => `${Math.round(n)}%`} />
        </strong>
      </div>

      <GoalChart goal={g} currency={currency} />

      {p && (
        <p className={p.daysLeft < 0 ? 'small warn-text' : 'muted small'}>
          {p.daysLeft < 0
            ? t('The deadline has passed. Pick a new date, or keep going!')
            : t('{when} · about {amount} a week to finish on time', {
                when: daysLeftLabel(p.daysLeft),
                amount: g.kind === 'money' ? formatMoney(Math.ceil(p.perWeek) * 100, currency) : `${Math.ceil(p.perWeek * 10) / 10} ${g.unit}`.trim(),
              })}
        </p>
      )}

      {g.kind === 'money' ? (
        <form
          className="goal-add"
          onSubmit={(e) => {
            e.preventDefault()
            const n = Number(add.replace(',', '.'))
            if (n) step(n)
          }}
        >
          <input value={add} onChange={(e) => setAdd(e.target.value)} inputMode="decimal" placeholder={t('Amount')} aria-label={t('Amount to add')} />
          <button className="button primary small" disabled={busy || !Number(add.replace(',', '.'))}>
            {t('+ Add')}
          </button>
          {[50, 100].map((n) => (
            <button key={n} type="button" className="chip" onClick={(e) => step(n, e.currentTarget)} disabled={busy}>
              +{n}
            </button>
          ))}
        </form>
      ) : (
        <div className="row">
          <button className="button small" onClick={() => step(-1)} disabled={busy || g.current === 0} aria-label={t('One less')}>
            −
          </button>
          <button className="button primary small" onClick={(e) => step(1, e.currentTarget)} disabled={busy} aria-label={t('One more')}>
            +1
          </button>
          {g.target - g.current >= 5 && (
            <button className="button small" onClick={(e) => step(5, e.currentTarget)} disabled={busy}>
              +5
            </button>
          )}
        </div>
      )}

      {g.lastBy && (
        <p className="muted small">{t('Last updated by {name} · {when}', { name: whoLabel(space, g.lastBy), when: timeAgo(goal.updatedAt) })}</p>
      )}
      {error && <p className="error">{error}</p>}
    </article>
  )
}

function GoalForm(props: { space: Space; currency: string; goal?: Item<GoalData>; idea?: GoalIdea; onDone: () => void }) {
  const { space, goal, idea } = props
  const start = goal?.data
  const [emoji, setEmoji] = useState(start?.emoji ?? idea?.emoji ?? '🎯')
  const [title, setTitle] = useState(start?.title ?? (idea ? t(idea.title) : ''))
  const [kind, setKind] = useState<GoalKind>(start?.kind ?? idea?.kind ?? 'count')
  const [target, setTarget] = useState(String(start?.target ?? idea?.target ?? ''))
  const [unit, setUnit] = useState(start?.unit ?? (idea?.unit ? t(idea.unit) : ''))
  const [current, setCurrent] = useState(String(start?.current ?? 0))
  const [deadline, setDeadline] = useState(start?.deadline ?? '')
  const [who, setWho] = useState(start?.who ?? 'both')
  const { busy, error, run, setError } = useSubmit()
  const partner = space.members.find((m) => m.id !== space.me)

  async function save(e: FormEvent) {
    e.preventDefault()
    const targetN = Number(target.replace(',', '.'))
    const currentN = Number(current.replace(',', '.')) || 0
    if (!(targetN > 0)) {
      setError(t('The target must be more than zero.'))
      return
    }
    const data: GoalData = {
      ...start,
      title: title.trim(),
      emoji,
      kind,
      target: targetN,
      current: Math.min(Math.max(currentN, 0), targetN),
      unit: kind === 'money' ? '' : unit.trim(),
      deadline: deadline || null,
      who,
      lastBy: start?.lastBy,
    }
    if (await run(() => (goal ? api.updateItem(goal.id, data) : api.addItem('goal', data)))) props.onDone()
  }

  async function remove() {
    if (goal && window.confirm(t('Delete the goal "{name}"?', { name: goal.data.title }))) {
      if (await run(() => api.removeItem(goal.id))) props.onDone()
    }
  }

  return (
    <form className="form" onSubmit={save}>
      <div className="field">
        <span className="field-label">{t('Icon')}</span>
        <div className="emoji-pick" role="radiogroup" aria-label={t('Icon')}>
          {EMOJIS.map((e) => (
            <button key={e} type="button" role="radio" aria-checked={emoji === e} onClick={() => setEmoji(e)}>
              {e}
            </button>
          ))}
        </div>
      </div>
      <Field label={t('Goal')} value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={60} placeholder={t('Cook at home together')} />
      <div className="field">
        <span className="field-label">{t('Kind')}</span>
        <Segmented
          label={t('Kind')}
          value={kind}
          onChange={setKind}
          options={[
            { value: 'count', label: t('🔢 Count') },
            { value: 'money', label: t('💰 Savings') },
          ]}
        />
      </div>
      <div className="two-col">
        <Field
          label={kind === 'money' ? t('Target ({currency})', { currency: props.currency }) : t('Target')}
          value={target}
          onChange={(e) => setTarget(e.target.value)}
          inputMode="decimal"
          required
          placeholder={kind === 'money' ? '3000' : '10'}
        />
        {kind === 'count' ? (
          <Field label={t('Unit (optional)')} value={unit} onChange={(e) => setUnit(e.target.value)} maxLength={20} placeholder={t('times')} />
        ) : (
          <Field label={t('Saved so far')} value={current} onChange={(e) => setCurrent(e.target.value)} inputMode="decimal" />
        )}
      </div>
      {kind === 'count' && goal && <Field label={t('Done so far')} value={current} onChange={(e) => setCurrent(e.target.value)} inputMode="numeric" />}
      <Field label={t('Deadline (optional)')} type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} hint={t("We'll show how much to do each week to make it.")} />
      <div className="field">
        <span className="field-label">{t('Whose goal')}</span>
        <Segmented
          label={t('Whose goal')}
          value={who}
          onChange={setWho}
          options={[
            { value: 'both', label: t('Both of us') },
            { value: space.me, label: t('Me') },
            ...(partner ? [{ value: partner.id, label: partner.displayName }] : []),
          ]}
        />
      </div>
      {error && <p className="error">{error}</p>}
      <button className="button primary" disabled={busy}>
        {busy ? t('Saving…') : goal ? t('Save') : t('Add goal')}
      </button>
      {goal && <ShareInChat share={{ kind: 'goal', id: goal.id, emoji: goal.data.emoji || '🎯', title: goal.data.title, sub: `${goal.data.current} / ${goal.data.target} ${goal.data.unit}`.trim(), tab: 'plan' }} />}
      {goal && (
        <button type="button" className="button danger" onClick={remove} disabled={busy}>
          {t('Delete')}
        </button>
      )}
    </form>
  )
}

/** How the goal grew: one line from start to now, against the target (dashed). Shown after two changes. */
function GoalChart({ goal, currency }: { goal: GoalData; currency: string }) {
  const points = (goal.history ?? []).filter((h) => h.day)
  const [hover, setHover] = useState<number | null>(null)
  if (points.length < 2 || goal.target <= 0) return null
  const W = 300
  const H = 70
  const pad = 4
  const first = new Date(`${points[0].day}T12:00:00`).getTime()
  const last = new Date(`${points[points.length - 1].day}T12:00:00`).getTime()
  const span = Math.max(1, last - first)
  const x = (day: string) => pad + ((new Date(`${day}T12:00:00`).getTime() - first) / span) * (W - pad * 2)
  const y = (v: number) => H - pad - (Math.min(v, goal.target) / goal.target) * (H - pad * 2)
  const line = points.map((p) => `${x(p.day).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ')
  const shown = hover === null ? points[points.length - 1] : points[hover]
  return (
    <div className="goal-chart">
      <p className="muted small goal-chart-readout">
        {formatDate(shown.day)} · <strong>{amount(goal, shown.value, currency)}</strong>
      </p>
      <div className="goal-chart-plot">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={t('Progress from {from} to {to}', { from: amount(goal, points[0].value, currency), to: amount(goal, points[points.length - 1].value, currency) })}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          const px = ((e.clientX - r.left) / r.width) * W
          let best = 0
          points.forEach((p, i) => Math.abs(x(p.day) - px) < Math.abs(x(points[best].day) - px) && (best = i))
          setHover(best)
        }}
        onPointerLeave={() => setHover(null)}
      >
        <line x1={pad} x2={W - pad} y1={y(goal.target)} y2={y(goal.target)} className="goal-chart-target" />
        <polyline points={line} className="goal-chart-line" />
      </svg>
      <span className="goal-chart-dot" style={{ left: `${(x(shown.day) / W) * 100}%`, top: `${(y(shown.value) / H) * 100}%` }} aria-hidden />
      </div>
    </div>
  )
}
