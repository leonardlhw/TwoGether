import { ShareInChat } from '../../components/ShareInChat'
import { useCallback, useState, type FormEvent } from 'react'
import { Field } from '../../components/Field'
import { Segmented } from '../../components/Segmented'
import { Sheet } from '../../components/Sheet'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { timeAgo, todayISO, relativeDay } from '../../lib/dates'
import { useItems } from '../../lib/hooks'
import { appLocale, t } from '../../lib/i18n'
import { celebrate, CountUp, floatText } from '../../lib/motion'
import type { Item, Space } from '../../lib/types'
import { choreStatus, doneBy, lastWeekWinner, PRESETS, weekPoints, weekStart, type ChoreData, type ChoreDoneData, type ChoreSettingsData } from './choresLogic'
import { DAY_SHORT } from '../bucket/bucketDays'
import type { CareData } from '../body/careLogic'

/** Shared chores: whoever does one earns its points; at the end of the week, the loser treats the winner. */
export function ChoresScreen({ space }: { space: Space }) {
  const chores = useItems<ChoreData>('chore')
  const dones = useItems<ChoreDoneData>('chore_done')
  const settings = useItems<ChoreSettingsData>('chore_settings')
  const care = useItems<CareData>('care')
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
  const all = (chores.data ?? []).map((c) => ({ c, s: choreStatus(c, doneList, today, ids) }))
  const byTitle = (a: { c: Item<ChoreData> }, b: { c: Item<ChoreData> }) => a.c.data.title.localeCompare(b.c.data.title)
  const dueNow = all.filter((x) => x.s.due).sort(byTitle)
  const doneToday = all.filter((x) => !x.s.due && x.s.doneToday).sort(byTitle)
  const later = all.filter((x) => !x.s.due && !x.s.doneToday && x.c.data.every !== 'anytime').sort((a, b) => (a.s.next ?? '').localeCompare(b.s.next ?? ''))
  const anytime = all.filter((x) => !x.s.due && !x.s.doneToday && x.c.data.every === 'anytime').sort(byTitle)
  const todayTotal = dueNow.length + doneToday.length
  /** "Who did it?" for this chore (a sheet with big, clear choices). */
  const [picking, setPicking] = useState<Item<ChoreData> | null>(null)
  const closePicking = useCallback(() => setPicking(null), [])
  const [bonusOpen, setBonusOpen] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const partner = space.members.find((m) => m.id !== space.me)

  /** Ticked off by me, for whoever did it (me, my partner, or both of us). */
  async function did(c: Item<ChoreData>, by: string, from?: HTMLElement | null) {
    setPicking(null)
    const el = from ?? document.getElementById(`chore-${c.id}`)
    // Doing it when it was the other one's turn (or their job) earns +1 extra.
    const turn = choreStatus(c, doneList, today, ids).turn
    const extra = turn && by !== 'both' && turn !== by ? 1 : 0
    const points = c.data.points + extra
    const data: ChoreDoneData = { choreId: c.id, title: c.data.title, points, ...(extra ? { extra } : {}), ...(by !== space.me ? { by } : {}) }
    if (await run(() => api.addItem<ChoreDoneData>('chore_done', data))) {
      const forPartner = by !== space.me && by !== 'both'
      floatText(by === 'both' ? `+${points} ⭐ ×2` : `+${points} ⭐${extra ? ` (${t('+1 for taking their turn')})` : ''}${forPartner ? ` ${nameOf(by)} 💕` : ''}`, el)
      celebrate(forPartner ? [c.data.emoji, '💕', '⭐'] : [c.data.emoji, '✨'], el, forPartner ? 14 : 10)
      dones.reload()
    }
  }
  async function undo(d: Item<ChoreDoneData>) {
    if (await run(() => api.removeItem(d.id))) dones.reload()
  }

  // How many times each chore was done today (it can be done again, and each time counts).
  const timesToday = (id: string) => doneList.filter((d) => d.data.choreId === id && todayISO(new Date(d.createdAt)) === today).length
  const row = ({ c, s }: { c: Item<ChoreData>; s: ReturnType<typeof choreStatus> }) => (
    <li key={c.id} id={`chore-${c.id}`} className={s.due ? 'due' : s.doneToday ? 'done-today' : undefined}>
      <button className="chore-main" onClick={() => setEditing(c)}>
        <span className="chore-emoji" aria-hidden>
          {c.data.emoji}
        </span>
        <span className="chore-text">
          <span>
            {c.data.title} <span className="chore-points">+{c.data.points}</span>
            {s.timesNeeded > 1 ? (
              <span className="chore-times"> {s.timesToday}/{s.timesNeeded} {t('today')}</span>
            ) : (
              timesToday(c.id) > 1 && <span className="chore-times"> ×{timesToday(c.id)} {t('today')}</span>
            )}
          </span>
          <span className="muted small">
            {s.turn && <strong className={s.turn === space.me ? 'turn-tag mine' : 'turn-tag'}>{s.turn === space.me ? t('Your turn') : t('{name}’s turn', { name: nameOf(s.turn) })}</strong>}
            {scheduleLabel(c.data)}
            {s.last ? ` · ${doneLabel(s.last)}` : ''}
            {!s.due && s.next ? ` · ${t('next {day}', { day: dayShort(s.next, today) })}` : ''}
          </span>
          {c.data.note && <span className="small chore-note">📝 {c.data.note}</span>}
        </span>
      </button>
      {s.doneToday && s.last ? (
        <span className="chore-again">
          <button className="button small" onClick={() => undo(s.last!)} disabled={busy} aria-label={t('Undo')}>
            ↶
          </button>
          <button className="button small" onClick={(e) => (partner ? setPicking(c) : did(c, space.me, e.currentTarget))} disabled={busy} aria-label={t('Did it again')}>
            ＋1
          </button>
        </span>
      ) : (
        <button className="button primary small chore-done" onClick={(e) => (partner ? setPicking(c) : did(c, space.me, e.currentTarget))} disabled={busy}>
          ✓ {t('Done')}
        </button>
      )}
    </li>
  )

  function doneLabel(d: Item<ChoreDoneData>) {
    const by = doneBy(d)
    const who = by === 'both' ? t('Both of us') : nameOf(by)
    return d.owner !== by && by !== 'both' ? t('{name} (ticked by {other}) · {ago}', { name: who, other: nameOf(d.owner), ago: timeAgo(d.createdAt) }) : `${who} · ${timeAgo(d.createdAt)}`
  }


  const pickTurn = picking ? choreStatus(picking, doneList, today, ids).turn : null
  // "I'll do the chores today" from the 🌸 Period page.
  const takeover = (care.data ?? []).find((c) => c.data.action === 'chores' && c.data.date === today)
  return (
    <div className="stack">
      {takeover && partner && (
        <p className="period-note chores-takeover">
          🧹{' '}
          {takeover.owner === space.me
            ? t('You’re doing {name}’s chores today. Tick them as “I did it” for the points 💪', { name: partner.displayName })
            : t('{name} is doing your chores today. Rest up 💗', { name: partner.displayName })}
        </p>
      )}
      {picking && partner && (
        <Sheet title={t('Who did {chore}?', { chore: `${picking.data.emoji} ${picking.data.title}` })} onClose={closePicking}>
          <div className="who-options">
            {[
              { by: partner.id, emoji: '💕', label: t('{name} did it', { name: partner.displayName }), gets: t('+{n} ⭐ for {name}, with a thank-you', { n: picking.data.points, name: partner.displayName }) },
              { by: space.me, emoji: '🙋', label: t('I did it'), gets: t('+{n} ⭐ for me', { n: picking.data.points }) },
              { by: 'both', emoji: '🤝', label: t('We did it together'), gets: t('+{n} ⭐ each', { n: picking.data.points }) },
            ].map((o) => (
              <button key={o.by} className={pickTurn === o.by ? 'who-option turn' : 'who-option'} onClick={() => did(picking, o.by)} disabled={busy}>
                <span className="who-emoji" aria-hidden>
                  {o.emoji}
                </span>
                <span className="who-text">
                  <strong>{o.label}</strong>
                  <span className="muted small">{o.gets}</span>
                </span>
                {pickTurn === o.by && <span className="turn-tag">{o.by === space.me ? t('Your turn') : t('{name}’s turn', { name: nameOf(o.by) })}</span>}
              </button>
            ))}
          </div>
        </Sheet>
      )}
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
        <p className="small stake-line">{t('Loser of the week treats the winner: {stake}', { stake })}</p>
        <div className="row chore-score-actions">
          <button className="button small" onClick={() => setBonusOpen(true)}>
            ⭐ {t('Give points')}
          </button>
          <button className="button small" onClick={() => setHistoryOpen(true)} disabled={!doneList.length}>
            📒 {t('Points history')}
          </button>
        </div>
        {last.winner && (
          <p className="muted small">
            🥇 {t('Last week {name} won {a} to {b}.', { name: nameOf(last.winner), a: last.points[last.winner], b: Math.min(...ids.map((i) => last.points[i] ?? 0)) })}{' '}
            {last.winner === space.me ? t('Claim your prize!') : t('Time to pay up 😉')}
          </p>
        )}
      </section>

      {todayTotal > 0 && (
        <section className="card chore-today">
          <div className="chore-today-head">
            <strong>{doneToday.length === todayTotal ? `🎉 ${t('All done for today!')}` : t('Today: {a} of {b} done', { a: doneToday.length, b: todayTotal })}</strong>
          </div>
          <div className="progress">
            <span style={{ width: `${(doneToday.length / todayTotal) * 100}%` }} />
          </div>
        </section>
      )}

      <section className="card">
        <div className="card-head">
          <h2>🧽 {t('Chores')}</h2>
          <button className="button small" onClick={() => setEditing('new')}>
            + {t('Add')}
          </button>
        </div>
        {chores.data && all.length === 0 && (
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
        {dueNow.length > 0 && (
          <>
            <p className="chore-group">⏰ {t('To do now')}</p>
            <ul className="list chore-list">{dueNow.map(row)}</ul>
          </>
        )}
        {doneToday.length > 0 && (
          <>
            <p className="chore-group">✅ {t('Done today')}</p>
            <ul className="list chore-list">{doneToday.map(row)}</ul>
          </>
        )}
        {later.length > 0 && (
          <>
            <p className="chore-group">🗓️ {t('Coming up')}</p>
            <ul className="list chore-list">{later.map(row)}</ul>
          </>
        )}
        {anytime.length > 0 && (
          <>
            <p className="chore-group">✨ {t('Anytime')}</p>
            <ul className="list chore-list">{anytime.map(row)}</ul>
          </>
        )}
      </section>

      {bonusOpen && <BonusSheet space={space} onClose={() => setBonusOpen(false)} onSaved={dones.reload} />}
      {historyOpen && (
        <Sheet title={`📒 ${t('Points history')}`} onClose={() => setHistoryOpen(false)}>
          <PointsHistory dones={doneList} me={space.me} nameOf={nameOf} label={doneLabel} onUndo={undo} busy={busy} />
        </Sheet>
      )}
      {editing && <ChoreSheet item={editing === 'new' ? null : editing} space={space} onClose={close} onSaved={chores.reload} />}
      {stakeOpen && <StakeSheet item={stakeItem} current={stake} onClose={() => setStakeOpen(false)} onSaved={settings.reload} />}
    </div>
  )
}

/** "Daily", "Mon, Thu", "Every 3 days"… */
function scheduleLabel(c: ChoreData): string {
  if (c.every === 'daily') return (c.timesPerDay ?? 1) > 1 ? t('{n} times a day', { n: c.timesPerDay ?? 1 }) : t('Daily')
  if (c.every === 'weekly') return t('Weekly')
  if (c.every === 'days') return (c.days ?? []).slice().sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => t(DAY_SHORT[d])).join(', ') || t('Some days')
  if (c.every === 'interval') return t('Every {n} days', { n: c.interval ?? 2 })
  return t('Anytime')
}

/** "Tomorrow", "Fri", or "12 Dec". */
function dayShort(day: string, today: string): string {
  const d = new Date(`${day}T12:00:00`)
  const diff = Math.round((d.getTime() - new Date(`${today}T12:00:00`).getTime()) / 86_400_000)
  if (diff === 0) return t('today')
  if (diff === 1) return t('tomorrow')
  if (diff < 7) return d.toLocaleDateString(appLocale(), { weekday: 'short' })
  return d.toLocaleDateString(appLocale(), { day: 'numeric', month: 'short' })
}

function ChoreSheet({ item, space, onClose, onSaved }: { item: Item<ChoreData> | null; space: Space; onClose: () => void; onSaved: () => void }) {
  const [title, setTitle] = useState(item?.data.title ?? '')
  const [emoji, setEmoji] = useState(item?.data.emoji ?? '🧽')
  const [points, setPoints] = useState(String(item?.data.points ?? 2))
  const [every, setEvery] = useState<ChoreData['every']>(item?.data.every ?? 'weekly')
  const [days, setDays] = useState<number[]>(item?.data.days ?? [])
  const [interval, setInterval_] = useState(item?.data.interval ?? 3)
  const [timesPerDay, setTimesPerDay] = useState(item?.data.timesPerDay ?? 1)
  const [who, setWho] = useState(item?.data.who ?? 'both')
  const [note, setNote] = useState(item?.data.note ?? '')
  const { busy, error, run, setError } = useSubmit()
  const partner = space.members.find((m) => m.id !== space.me)

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!title.trim()) return setError(t('Give the chore a name.'))
    if (every === 'days' && !days.length) return setError(t('Pick at least one day.'))
    const data: ChoreData = {
      title: title.trim(),
      emoji: emoji.trim() || '🧽',
      points: Math.min(20, Math.max(1, Number(points) || 1)),
      every,
      ...(every === 'days' ? { days } : {}),
      ...(every === 'interval' ? { interval } : {}),
      ...(every === 'daily' && timesPerDay > 1 ? { timesPerDay } : {}),
      ...(who !== 'both' ? { who } : {}),
      ...(note.trim() ? { note: note.trim() } : {}),
    }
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
              { value: 'days', label: t('Days') },
              { value: 'interval', label: t('Every…') },
              { value: 'anytime', label: t('Anytime') },
            ]}
          />
          {every === 'days' && (
            <div className="weekday-row" role="group" aria-label={t('Days')}>
              {[1, 2, 3, 4, 5, 6, 0].map((d) => {
                const on = days.includes(d)
                return (
                  <button key={d} type="button" className={on ? 'chip selected' : 'chip'} aria-pressed={on} onClick={() => setDays(on ? days.filter((x) => x !== d) : [...days, d])}>
                    {t(DAY_SHORT[d])}
                  </button>
                )
              })}
            </div>
          )}
          {every === 'daily' && (
            <div className="chips" role="group" aria-label={t('Times a day')}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" className={timesPerDay === n ? 'chip selected' : 'chip'} aria-pressed={timesPerDay === n} onClick={() => setTimesPerDay(n)}>
                  {n === 1 ? t('Once a day') : t('{n} times a day', { n })}
                </button>
              ))}
            </div>
          )}
          {every === 'interval' && (
            <div className="chips">
              {[2, 3, 4, 5, 7, 10, 14].map((n) => (
                <button key={n} type="button" className={interval === n ? 'chip selected' : 'chip'} aria-pressed={interval === n} onClick={() => setInterval_(n)}>
                  {t('Every {n} days', { n })}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="field">
          <span className="field-label">{t('Whose job')}</span>
          <Segmented
            label={t('Whose job')}
            value={who}
            onChange={setWho}
            options={[
              { value: 'both', label: t('Anyone') },
              { value: space.me, label: t('Me') },
              ...(partner ? [{ value: partner.id, label: partner.displayName }, { value: 'turns', label: t('Take turns') }] : []),
            ]}
          />
        </div>
        <Field label={t('Note (optional)')} value={note} onChange={(e) => setNote(e.target.value)} maxLength={80} placeholder={t('Blue bin goes out on Tuesday night')} />
        {error && <p className="error">{error}</p>}
        <button className="button primary" disabled={busy}>
          {busy ? t('Saving…') : t('Save')}
        </button>
        {item && <ShareInChat share={{ kind: 'chore', id: item.id, emoji: item.data.emoji || '🧽', title: item.data.title, sub: `+${item.data.points}`, tab: 'chores' }} />}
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

/** Extra points by hand ("cleaned the car without being asked"), for me, my partner, or both. */
function BonusSheet({ space, onClose, onSaved }: { space: Space; onClose: () => void; onSaved: () => void }) {
  const partner = space.members.find((m) => m.id !== space.me)
  const [who, setWho] = useState(partner?.id ?? space.me)
  const [points, setPoints] = useState(2)
  const [reason, setReason] = useState('')
  const { busy, error, run } = useSubmit()

  async function save(e: FormEvent) {
    e.preventDefault()
    const data: ChoreDoneData = { choreId: 'bonus', title: reason.trim() || t('Bonus'), points, bonus: true, ...(who !== space.me ? { by: who } : {}) }
    if (await run(() => api.addItem<ChoreDoneData>('chore_done', data))) {
      celebrate(['⭐', '✨', '🎉'], null, 18)
      onSaved()
      onClose()
    }
  }

  return (
    <Sheet title={`⭐ ${t('Give points')}`} onClose={onClose}>
      <form className="form" onSubmit={save}>
        <div className="field">
          <span className="field-label">{t('For')}</span>
          <Segmented
            label={t('For')}
            value={who}
            onChange={setWho}
            options={[
              ...(partner ? [{ value: partner.id, label: partner.displayName }] : []),
              { value: space.me, label: t('Me') },
              ...(partner ? [{ value: 'both', label: t('Both of us') }] : []),
            ]}
          />
        </div>
        <div className="field">
          <span className="field-label">{t('Points')}</span>
          <div className="chips">
            {[1, 2, 3, 5, 10].map((n) => (
              <button key={n} type="button" className={points === n ? 'chip selected' : 'chip'} aria-pressed={points === n} onClick={() => setPoints(n)}>
                +{n}
              </button>
            ))}
          </div>
        </div>
        <Field label={t('What for? (optional)')} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={60} placeholder={t('Cleaned the car without being asked')} />
        {error && <p className="error">{error}</p>}
        <button className="button primary" disabled={busy}>
          {busy ? t('Saving…') : `⭐ ${t('Give +{n}', { n: points })}`}
        </button>
      </form>
    </Sheet>
  )
}

/** Every point ever earned, newest first, by day with the time; my own entries can be undone. */
function PointsHistory(props: {
  dones: Item<ChoreDoneData>[]
  me: string
  nameOf: (id: string) => string
  label: (d: Item<ChoreDoneData>) => string
  onUndo: (d: Item<ChoreDoneData>) => void
  busy: boolean
}) {
  const sorted = [...props.dones].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 300)
  const days = new Map<string, Item<ChoreDoneData>[]>()
  for (const d of sorted) {
    const day = todayISO(new Date(d.createdAt))
    days.set(day, [...(days.get(day) ?? []), d])
  }
  return (
    <div className="points-history">
      {[...days.entries()].map(([day, list]) => (
        <div key={day}>
          <p className="chore-group">{relativeDay(day) ?? new Date(`${day}T12:00:00`).toLocaleDateString(appLocale(), { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</p>
          <ul className="list chore-log">
            {list.map((d) => (
              <li key={d.id}>
                <span>
                  {d.data.bonus ? '⭐ ' : '🧽 '}
                  {d.data.title} <span className="chore-points">+{d.data.points}</span>
                </span>
                <span className="muted small">
                  {new Date(d.createdAt).toLocaleTimeString(appLocale(), { hour: 'numeric', minute: '2-digit' })} · {props.label(d).replace(/ · [^·]*$/, '')}
                </span>
                {d.owner === props.me && (
                  <button className="icon-button" onClick={() => props.onUndo(d)} aria-label={t('Undo')} disabled={props.busy}>
                    ↶
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  )
}
