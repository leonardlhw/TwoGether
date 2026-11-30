import { useCallback, useState } from 'react'
import { celebrate, floatText } from '../../lib/motion'
import { CountUp } from '../../lib/motion'
import { Field } from '../../components/Field'
import { Segmented } from '../../components/Segmented'
import { Sheet } from '../../components/Sheet'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { timeAgo } from '../../lib/dates'
import { useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import type { Item, Space } from '../../lib/types'
import { HABIT_IDEAS, jarState, slipsByWeek, type HabitData, type SlipData } from './habitLogic'

/** Help each other break bad habits: slips fill a jar, a full jar means the punishment, a clean streak earns a reward. */
export function HabitsScreen({ space }: { space: Space }) {
  const habits = useItems<HabitData>('habit')
  const slips = useItems<SlipData>('habit_slip')
  const [editing, setEditing] = useState<Item<HabitData> | 'new' | null>(null)
  const close = useCallback(() => setEditing(null), [])
  const nameOf = (id: string) => (id === space.me ? t('Me') : (space.members.find((m) => m.id === id)?.displayName ?? ''))

  return (
    <div className="stack">
      <section className="card hero">
        <span className="hero-emoji" aria-hidden>🫙</span>
        <h2>{t('Bad habit jar')}</h2>
        <p className="muted">{t('Each slip drops a coin in the jar. A full jar means the punishment. Stay clean long enough and you earn the reward.')}</p>
        <button className="button primary" onClick={() => setEditing('new')}>
          + {t('New habit')}
        </button>
      </section>

      {habits.data && habits.data.length === 0 && (
        <section className="card empty-state">
          <span className="empty-emoji" aria-hidden>🌱</span>
          <p className="muted">{t('No habits yet. Pick one to work on together.')}</p>
        </section>
      )}

      {habits.data?.map((h) => (
        <HabitCard key={h.id} habit={h} slips={slips.data ?? []} whoName={nameOf(h.data.who)} space={space} onEdit={() => setEditing(h)} onChanged={() => { habits.reload(); slips.reload() }} />
      ))}

      {editing && <HabitSheet space={space} item={editing === 'new' ? null : editing} onClose={close} onSaved={habits.reload} />}
    </div>
  )
}

function HabitCard(props: { habit: Item<HabitData>; slips: Item<SlipData>[]; whoName: string; space: Space; onEdit: () => void; onChanged: () => void }) {
  const { habit, space } = props
  const h = habit.data
  const s = jarState(h, habit.id, props.slips)
  const { busy, error, run } = useSubmit()
  const [note, setNote] = useState('')
  const [slipping, setSlipping] = useState(false)
  const mine = h.who === space.me

  async function slip(el: Element) {
    if (await run(() => api.addItem<SlipData>('habit_slip', { habitId: habit.id, habitTitle: h.title, note: note.trim() }))) {
      if (s.coins + 1 >= h.limit) celebrate(['🫙', '😱', '🪙'], null, 20)
      else floatText('🪙 +1', el)
      setNote('')
      setSlipping(false)
      props.onChanged()
    }
  }
  const update = (patch: Partial<HabitData>) => run(() => api.updateItem(habit.id, { ...h, ...patch })).then(props.onChanged)

  return (
    <section className={s.over ? 'card habit over' : 'card habit'}>
      <div className="card-head">
        <h2>
          {h.emoji} {h.title}
        </h2>
        <button className="button small" onClick={props.onEdit}>{t('Edit')}</button>
      </div>
      <p className="muted small">{mine ? t('My habit') : t("{name}'s habit", { name: props.whoName })}</p>

      <div className="jar-row">
        <Jar coins={s.coins} limit={h.limit} />
        <div className="jar-info">
          <p className="jar-count">
            <strong>
              <CountUp value={s.coins} ms={600} />
            </strong>{' '}
            / {h.limit} {t('coins')}
          </p>
          {s.over ? (
            <p className="danger-text">⚠️ {t('Jar is full! Punishment: {p}', { p: h.punishment })}</p>
          ) : (
            <p className="muted small">{t('{n} more and it’s: {p}', { n: h.limit - s.coins, p: h.punishment })}</p>
          )}
          {s.lastSlip && <p className="muted small">{t('Last slip {ago}', { ago: timeAgo(s.lastSlip.createdAt) })}</p>}
        </div>
      </div>

      <div className="reward-track">
        <div className="reward-label">
          <span>🎁 {h.reward}</span>
          <span className="muted small">{t('{n} / {total} clean days', { n: Math.min(s.cleanDays, h.rewardDays), total: h.rewardDays })}</span>
        </div>
        <div className="progress"><span style={{ width: `${s.rewardProgress * 100}%` }} /></div>
      </div>

      <SlipChart weeks={slipsByWeek(habit.id, props.slips)} />

      {error && <p className="error">{error}</p>}
      <div className="row">
        {s.over && (
          <button className="button primary small" disabled={busy} onClick={(e) => {
            celebrate(['🧽', '✅', '✨'], e.currentTarget, 16)
            update({ resetAt: new Date().toISOString(), rewardFrom: new Date().toISOString() })
          }}>
            ✅ {t('Punishment done, empty the jar')}
          </button>
        )}
        {s.rewardReady && (
          <button className="button primary small" disabled={busy} onClick={() => {
            celebrate(['🎁', '🎉', '🥳', '✨'], null, 30)
            update({ rewardFrom: new Date().toISOString() })
          }}>
            🎉 {t('Claim reward')}
          </button>
        )}
        {!slipping && (
          <button className="button small" onClick={() => setSlipping(true)}>
            🪙 {mine ? t('I slipped') : t('{name} slipped', { name: props.whoName })}
          </button>
        )}
      </div>
      {slipping && (
        <div className="slip-form">
          <Field label={t('What happened? (optional)')} value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} />
          <div className="row">
            <button className="button primary small" disabled={busy} onClick={(e) => slip(e.currentTarget)}>{t('Drop a coin')}</button>
            <button className="button small" onClick={() => setSlipping(false)}>{t('Cancel')}</button>
          </div>
        </div>
      )}
    </section>
  )
}

/** A glass jar that fills with coins. */
function Jar({ coins, limit }: { coins: number; limit: number }) {
  const shown = Math.min(coins, limit)
  const fill = Math.min(1, coins / Math.max(1, limit))
  return (
    <div className={fill >= 1 ? 'jar full' : 'jar'} role="img" aria-label={t('{n} / {total} coins', { n: coins, total: limit })}>
      <div className="jar-lid" />
      <div className="jar-body">
        <div className="jar-fill" style={{ height: `${fill * 100}%` }} />
        <div className="jar-coins">
          {Array.from({ length: Math.min(shown, 12) }, (_, i) => (
            <span key={i} className="coin" style={{ animationDelay: `${i * 40}ms` }}>🪙</span>
          ))}
        </div>
      </div>
    </div>
  )
}

function HabitSheet(props: { space: Space; item: Item<HabitData> | null; onClose: () => void; onSaved: () => void }) {
  const now = new Date().toISOString()
  const [h, setH] = useState<HabitData>(
    props.item?.data ?? {
      title: '', emoji: '⏰', who: props.space.me, limit: 5, punishment: '', reward: '', rewardDays: 7, resetAt: now, rewardFrom: now,
    },
  )
  const { busy, error, run, setError } = useSubmit()

  async function save() {
    if (!h.title.trim() || !h.punishment.trim() || !h.reward.trim()) {
      setError(t('Please fill in the habit, punishment and reward.'))
      return
    }
    const data = { ...h, title: h.title.trim(), limit: Math.max(1, h.limit || 1), rewardDays: Math.max(1, h.rewardDays || 1) }
    if (await run(() => (props.item ? api.updateItem(props.item.id, data) : api.addItem('habit', data)))) {
      props.onSaved()
      props.onClose()
    }
  }

  async function remove() {
    if (props.item && confirm(t('Delete this habit?')) && (await run(() => api.removeItem(props.item!.id)))) {
      props.onSaved()
      props.onClose()
    }
  }

  return (
    <Sheet title={props.item ? t('Edit habit') : t('New habit')} onClose={props.onClose}>
      <div className="form">
        {!props.item && (
          <div className="field">
            <span className="field-label">{t('Ideas')}</span>
            <div className="chips">
              {HABIT_IDEAS.map((idea) => (
                <button key={idea.title} className="chip" onClick={() => setH({ ...h, emoji: idea.emoji, title: t(idea.title), punishment: t(idea.punishment), reward: t(idea.reward) })}>
                  {idea.emoji} {t(idea.title)}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="field">
          <span className="field-label">{t('Whose habit?')}</span>
          <Segmented
            label={t('Whose habit?')}
            value={h.who}
            options={props.space.members.map((m) => ({ value: m.id, label: m.id === props.space.me ? t('Me') : m.displayName }))}
            onChange={(who) => setH({ ...h, who })}
          />
        </div>
        <div className="row habit-title-row">
          <Field label={t('Emoji')} value={h.emoji} onChange={(e) => setH({ ...h, emoji: e.target.value })} maxLength={4} className="emoji-input" />
          <Field label={t('Bad habit')} value={h.title} onChange={(e) => setH({ ...h, title: e.target.value })} maxLength={40} placeholder={t('Procrastinating')} />
        </div>
        <Field label={t('Coins until punishment')} type="number" inputMode="numeric" min={1} max={50} value={h.limit || ''} onChange={(e) => setH({ ...h, limit: Number(e.target.value) })} />
        <Field label={t('Punishment')} value={h.punishment} onChange={(e) => setH({ ...h, punishment: e.target.value })} maxLength={80} />
        <Field label={t('Clean days for a reward')} type="number" inputMode="numeric" min={1} max={365} value={h.rewardDays || ''} onChange={(e) => setH({ ...h, rewardDays: Number(e.target.value) })} />
        <Field label={t('Reward')} value={h.reward} onChange={(e) => setH({ ...h, reward: e.target.value })} maxLength={80} />
        {error && <p className="error">{error}</p>}
        <button className="button primary" onClick={save} disabled={busy}>
          {busy ? t('Saving…') : t('Save')}
        </button>
        {props.item && (
          <button className="button danger" onClick={remove} disabled={busy}>
            {t('Delete')}
          </button>
        )}
      </div>
    </Sheet>
  )
}

/** Slips per week for the last 8 weeks: fewer bars = doing better. */
function SlipChart({ weeks }: { weeks: { start: string; count: number }[] }) {
  const total = weeks.reduce((n, w) => n + w.count, 0)
  if (!total) return null
  const max = Math.max(3, ...weeks.map((w) => w.count))
  const last = weeks[weeks.length - 1].count
  const before = weeks[weeks.length - 2]?.count ?? 0
  return (
    <div className="slip-chart">
      <p className="muted small">
        {t('Slips per week')} · {last < before ? `📉 ${t('better than last week')}` : last > before ? `📈 ${t('more than last week')}` : t('same as last week')}
      </p>
      <div className="slip-bars" role="img" aria-label={t('Slips per week, last 8 weeks: {list}', { list: weeks.map((w) => w.count).join(', ') })}>
        {weeks.map((w, i) => (
          <div key={w.start} className={i === weeks.length - 1 ? 'slip-week now' : 'slip-week'} title={`${w.start}: ${w.count}`}>
            <span className="slip-n">{w.count || ''}</span>
            <span className="slip-bar" style={{ height: `${(w.count / max) * 100}%` }} />
          </div>
        ))}
      </div>
    </div>
  )
}
