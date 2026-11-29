import { useCallback, useState, type FormEvent } from 'react'
import { Field } from '../../components/Field'
import { Segmented } from '../../components/Segmented'
import { Sheet } from '../../components/Sheet'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { timeAgo, todayISO } from '../../lib/dates'
import { useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import { celebrate, CountUp, floatText } from '../../lib/motion'
import type { Item, Space } from '../../lib/types'
import { choreStatus, lastWeekWinner, PRESETS, weekPoints, weekStart, type ChoreData, type ChoreDoneData, type ChoreSettingsData } from './choresLogic'

/** Shared chores: whoever does one earns its points; at the end of the week, the loser treats the winner. */
export function ChoresScreen({ space }: { space: Space }) {
  const chores = useItems<ChoreData>('chore')
  const dones = useItems<ChoreDoneData>('chore_done')
  const settings = useItems<ChoreSettingsData>('chore_settings')
  const [editing, setEditing] = useState<Item<ChoreData> | 'new' | null>(null)
  const [stakeOpen, setStakeOpen] = useState(false)
  const close = useCallback(() => setEditing(null), [])
  const { busy, run } = useSubmit()
  const today = todayISO()
  const members = [...space.members].sort((a) => (a.id === space.me ? -1 : 1))
  const ids = members.map((m) => m.id)
  const doneList = dones.data ?? []
  const points = weekPoints(doneList, ids, weekStart(today))
  const last = lastWeekWinner(doneList, ids, today)
  const stakeItem = settings.data?.[0] ?? null
  const stake = stakeItem?.data.stake || t('Bubble tea 🧋')
  const nameOf = (id: string) => (id === space.me ? t('Me') : (space.members.find((m) => m.id === id)?.displayName ?? ''))
  const leader = ids.length > 1 && points[ids[0]] !== points[ids[1]] ? (points[ids[0]] > points[ids[1]] ? ids[0] : ids[1]) : null
  const list = [...(chores.data ?? [])]
    .map((c) => ({ c, s: choreStatus(c, doneList, today) }))
    .sort((a, b) => Number(b.s.due) - Number(a.s.due) || a.c.data.title.localeCompare(b.c.data.title))

  async function did(c: Item<ChoreData>, el: HTMLElement) {
    if (await run(() => api.addItem<ChoreDoneData>('chore_done', { choreId: c.id, title: c.data.title, points: c.data.points }))) {
      floatText(`+${c.data.points} ⭐`, el)
      celebrate([c.data.emoji, '✨'], el, 10)
      dones.reload()
    }
  }

  return (
    <div className="stack">
      <section className="card scoreboard">
        <div className="card-head">
          <h2>🏆 {t('This week')}</h2>
          <button className="button small" onClick={() => setStakeOpen(true)}>
            🎁 {t('Prize')}
          </button>
        </div>
        <div className="score-row">
          {members.map((m) => (
            <div key={m.id} className={leader === m.id ? 'score leading' : 'score'}>
              {leader === m.id && (
                <span className="crown" aria-label={t('Leading')}>
                  👑
                </span>
              )}
              <strong>
                <CountUp value={points[m.id] ?? 0} ms={700} />
              </strong>
              <span>{nameOf(m.id)}</span>
            </div>
          ))}
        </div>
        <p className="small stake-line">
          {t('Loser of the week treats the winner: {stake}', { stake })}
        </p>
        {last.winner && (
          <p className="muted small">
            🥇 {t('Last week {name} won {a} to {b}.', { name: nameOf(last.winner), a: last.points[last.winner], b: Math.min(...ids.map((i) => last.points[i] ?? 0)) })}{' '}
            {last.winner === space.me ? t('Claim your prize!') : t('Time to pay up 😉')}
          </p>
        )}
      </section>

      <section className="card">
        <div className="card-head">
          <h2>🧽 {t('Chores')}</h2>
          <button className="button small" onClick={() => setEditing('new')}>
            + {t('Add')}
          </button>
        </div>
        {chores.data && list.length === 0 && (
          <>
            <p className="muted small">{t('Add the chores you share. Tap one of these to start:')}</p>
            <div className="chips">
              {PRESETS.map((p) => (
                <button key={p.title} className="chip" disabled={busy} onClick={() => run(() => api.addItem<ChoreData>('chore', { ...p, title: t(p.title) })).then(chores.reload)}>
                  {p.emoji} {t(p.title)}
                </button>
              ))}
            </div>
          </>
        )}
        <ul className="list chore-list">
          {list.map(({ c, s }) => (
            <li key={c.id} className={s.due ? 'due' : undefined}>
              <button className="chore-main" onClick={() => setEditing(c)}>
                <span className="chore-emoji" aria-hidden>
                  {c.data.emoji}
                </span>
                <span className="chore-text">
                  <span>
                    {c.data.title} <span className="chore-points">+{c.data.points}</span>
                  </span>
                  <span className="muted small">
                    {s.due && <strong className="due-tag">{t('Due')}</strong>}
                    {s.last ? t('{name} · {ago}', { name: nameOf(s.last.owner), ago: timeAgo(s.last.createdAt) }) : t('Not done yet')}
                  </span>
                </span>
              </button>
              <button className="button primary small chore-done" onClick={(e) => did(c, e.currentTarget)} disabled={busy}>
                ✓ {t('Done')}
              </button>
            </li>
          ))}
        </ul>
      </section>

      {editing && <ChoreSheet item={editing === 'new' ? null : editing} onClose={close} onSaved={chores.reload} />}
      {stakeOpen && <StakeSheet item={stakeItem} current={stake} onClose={() => setStakeOpen(false)} onSaved={settings.reload} />}
    </div>
  )
}

function ChoreSheet({ item, onClose, onSaved }: { item: Item<ChoreData> | null; onClose: () => void; onSaved: () => void }) {
  const [title, setTitle] = useState(item?.data.title ?? '')
  const [emoji, setEmoji] = useState(item?.data.emoji ?? '🧽')
  const [points, setPoints] = useState(String(item?.data.points ?? 2))
  const [every, setEvery] = useState<ChoreData['every']>(item?.data.every ?? 'weekly')
  const { busy, error, run, setError } = useSubmit()

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!title.trim()) return setError(t('Give the chore a name.'))
    const data: ChoreData = { title: title.trim(), emoji: emoji.trim() || '🧽', points: Math.min(20, Math.max(1, Number(points) || 1)), every }
    if (await run(() => (item ? api.updateItem(item.id, data) : api.addItem('chore', data)))) {
      onSaved()
      onClose()
    }
  }

  async function remove() {
    if (item && window.confirm(t('Delete this chore? Points already earned stay.')) && (await run(() => api.removeItem(item.id)))) {
      onSaved()
      onClose()
    }
  }

  return (
    <Sheet title={item ? t('Edit chore') : t('Add a chore')} onClose={onClose}>
      <form className="form" onSubmit={save}>
        <div className="row habit-title-row">
          <Field label={t('Emoji')} value={emoji} onChange={(e) => setEmoji(e.target.value)} maxLength={4} className="emoji-input" />
          <Field label={t('Chore')} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={40} placeholder={t('Wash the dishes')} />
        </div>
        <Field label={t('Points')} type="number" inputMode="numeric" min={1} max={20} value={points} onChange={(e) => setPoints(e.target.value)} hint={t('Bigger jobs, more points.')} />
        <div className="field">
          <span className="field-label">{t('How often')}</span>
          <Segmented
            label={t('How often')}
            value={every}
            onChange={setEvery}
            options={[
              { value: 'daily', label: t('Daily') },
              { value: 'weekly', label: t('Weekly') },
              { value: 'anytime', label: t('Anytime') },
            ]}
          />
        </div>
        {error && <p className="error">{error}</p>}
        <button className="button primary" disabled={busy}>
          {busy ? t('Saving…') : t('Save')}
        </button>
        {item && (
          <button type="button" className="button danger" onClick={remove} disabled={busy}>
            {t('Delete')}
          </button>
        )}
      </form>
    </Sheet>
  )
}

function StakeSheet({ item, current, onClose, onSaved }: { item: Item<ChoreSettingsData> | null; current: string; onClose: () => void; onSaved: () => void }) {
  const [stake, setStake] = useState(current)
  const { busy, error, run } = useSubmit()
  async function save(e: FormEvent) {
    e.preventDefault()
    const data: ChoreSettingsData = { stake: stake.trim() }
    if (await run(() => (item ? api.updateItem(item.id, data) : api.addItem('chore_settings', data)))) {
      onSaved()
      onClose()
    }
  }
  return (
    <Sheet title={t('Weekly prize')} onClose={onClose}>
      <form className="form" onSubmit={save}>
        <Field label={t('The loser of the week treats the winner to…')} value={stake} onChange={(e) => setStake(e.target.value)} maxLength={60} />
        <div className="chips">
          {['Bubble tea 🧋', 'A massage 💆', 'Breakfast in bed 🥞', 'Movie of their choice 🎬', 'Dessert 🍰'].map((s) => (
            <button type="button" key={s} className="chip" onClick={() => setStake(t(s))}>
              {t(s)}
            </button>
          ))}
        </div>
        {error && <p className="error">{error}</p>}
        <button className="button primary" disabled={busy}>
          {t('Save')}
        </button>
      </form>
    </Sheet>
  )
}
