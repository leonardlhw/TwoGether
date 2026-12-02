import { useState } from 'react'
import { Field } from '../../components/Field'
import { Sheet } from '../../components/Sheet'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { addDays, formatDate, todayISO } from '../../lib/dates'
import { useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import type { Item, Space } from '../../lib/types'
import { cycleInfo, type PeriodData } from './periodLogic'

/**
 * Period tracking: tap when it starts and ends; the next one is predicted from past cycles.
 * Shared by default so my partner gets a gentle heads-up (each log can be kept private instead).
 * Shown to me unless my gender is set to male; my partner sees theirs if they share it.
 */
/** The 🌸 Period page (opened from the shortcut on Us). */
export function PeriodScreen({ space }: { space: Space }) {
  return (
    <div className="stack">
      <PeriodCard space={space} />
    </div>
  )
}

export function PeriodCard({ space }: { space: Space }) {
  const periods = useItems<PeriodData>('period')
  const [adding, setAdding] = useState(false)
  const { busy, error, run } = useSubmit()
  const today = todayISO()
  const me = space.members.find((m) => m.id === space.me)
  const partner = space.members.find((m) => m.id !== space.me)
  const list = periods.data ?? []
  const mine = cycleInfo(list, space.me, today)
  const theirs = partner ? cycleInfo(list, partner.id, today) : null
  const showMine = me?.gender !== 'male' || !!mine.last
  const showTheirs = !!theirs?.last

  if (!showMine && !showTheirs) return null

  async function started() {
    if (await run(() => api.addItem<PeriodData>('period', { start: today, end: null }))) periods.reload()
  }
  async function ended() {
    if (mine.last && (await run(() => api.updateItem<PeriodData>(mine.last!.id, { ...mine.last!.data, end: today }, mine.last!.visibility)))) periods.reload()
  }
  async function togglePrivate() {
    const last = mine.last
    if (last && (await run(() => api.updateItem(last.id, last.data, last.visibility === 'private' ? 'shared' : 'private')))) periods.reload()
  }

  return (
    <section className="card period-card">
      <h2>🌸 {t('Cycle')}</h2>
      {showMine && (
        <div className="period-me">
          {mine.dayOfPeriod ? (
            <>
              <p className="period-big">{t('Day {n} of my period', { n: mine.dayOfPeriod })}</p>
              <button className="button primary" onClick={ended} disabled={busy}>
                {t('It ended today')}
              </button>
            </>
          ) : (
            <>
              <p className="period-big">
                {mine.next
                  ? mine.daysUntilNext === 0
                    ? t('Might start today')
                    : t('Next in about {n} days', { n: mine.daysUntilNext ?? 0 })
                  : t('Tap when your period starts')}
              </p>
              {mine.next && <p className="muted small">{t('Around {date} · {cycle}-day cycle', { date: formatDate(mine.next, today), cycle: mine.cycle })}</p>}
              <button className="button primary" onClick={started} disabled={busy}>
                🩸 {t('My period started today')}
              </button>
            </>
          )}
          <div className="row period-links">
            <button className="link-button" onClick={() => setAdding(true)}>
              ＋ {t('Add an earlier one')}
            </button>
            {mine.last && partner && (
              <button className="link-button" onClick={togglePrivate} disabled={busy}>
                {mine.last.visibility === 'private' ? `🔒 ${t('Hidden from {name}', { name: partner.displayName })}` : `💗 ${t('{name} can see it', { name: partner.displayName })}`}
              </button>
            )}
          </div>
        </div>
      )}
      {showTheirs && partner && theirs && (
        <p className="period-partner">
          {theirs.dayOfPeriod
            ? t('{name}: day {n} of their period. Be extra gentle 💗', { name: partner.displayName, n: theirs.dayOfPeriod })
            : theirs.daysUntilNext !== null && theirs.daysUntilNext <= 3
              ? t('{name}’s period may start in {n} days. Extra hugs ready 💗', { name: partner.displayName, n: theirs.daysUntilNext })
              : t('{name}: next period in about {n} days', { name: partner.displayName, n: theirs.daysUntilNext ?? 0 })}
        </p>
      )}
      {error && <p className="error">{error}</p>}
      {adding && <AddPeriodSheet list={list.filter((p) => p.owner === space.me)} onClose={() => setAdding(false)} onSaved={periods.reload} />}
    </section>
  )
}

function AddPeriodSheet({ list, onClose, onSaved }: { list: Item<PeriodData>[]; onClose: () => void; onSaved: () => void }) {
  const today = todayISO()
  const [start, setStart] = useState(addDays(today, -28))
  const [end, setEnd] = useState(addDays(today, -24))
  const { busy, error, run, setError } = useSubmit()

  async function save() {
    if (end && end < start) return setError(t('The end can’t be before the start.'))
    if (await run(() => api.addItem<PeriodData>('period', { start, end: end || null }))) {
      onSaved()
      onClose()
    }
  }
  async function remove(p: Item<PeriodData>) {
    if (window.confirm(t('Delete this period?')) && (await run(() => api.removeItem(p.id)))) onSaved()
  }

  return (
    <Sheet title={`🌸 ${t('Add an earlier one')}`} onClose={onClose}>
      <div className="form">
        <div className="due-fields">
          <Field label={t('Started')} type="date" value={start} max={today} onChange={(e) => setStart(e.target.value)} />
          <Field label={t('Ended')} type="date" value={end} max={today} onChange={(e) => setEnd(e.target.value)} />
        </div>
        <p className="field-hint">{t('A few past periods make the prediction better.')}</p>
        {error && <p className="error">{error}</p>}
        <button className="button primary" onClick={save} disabled={busy}>
          {t('Save')}
        </button>
        {list.length > 0 && (
          <ul className="list period-list">
            {[...list].reverse().slice(0, 8).map((p) => (
              <li key={p.id}>
                <span>
                  {formatDate(p.data.start)}
                  {p.data.end ? ` – ${formatDate(p.data.end)}` : ''}
                </span>
                <button className="icon-button" onClick={() => remove(p)} aria-label={t('Delete')}>
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Sheet>
  )
}
