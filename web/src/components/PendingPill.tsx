import { useState } from 'react'
import { flushPending, isBackground, usePending, type PendingOp } from '../lib/pending'
import { t } from '../lib/i18n'
import { Sheet } from './Sheet'

/** What a kind of item is called, for "what's waiting". */
const KIND_NAMES: Record<string, string> = {
  chat: 'Messages', todo: 'To-dos', expense: 'Spending', income: 'Income', meal_log: 'Meals', water: 'Water', poop: 'Poop',
  sleep: 'Sleep', mood: 'Moods', memory: 'Memories', shopping: 'Shopping list', moment: 'Moments', habit_slip: 'Bad habit jar',
  chore_done: 'Chores', love_tap: 'Love check-in', daily_check: 'Check-ins', goal: 'Goals', event: 'Timetable', bucket: 'Bucket list',
  wish: 'Wishlist', letter: 'Letters', trip: 'Trips', trip_plan: 'Trips', trip_pack: 'Trips', period: 'Cycle', answer: 'Question of the day',
}

/**
 * While some of my changes are still only on this phone: how many (tap to see what, and to try now).
 * Background saves (read receipts, "seen") go along quietly and aren't counted.
 */
export function PendingPill() {
  const pending = usePending()
  const [open, setOpen] = useState(false)
  const mine = pending.filter((o) => !isBackground(o))
  if (!mine.length) return null
  return (
    <>
      <button type="button" className="pending-pill" onClick={() => setOpen(true)}>
        ☁️ {mine.length === 1 ? t('1 change saves when you’re online') : t('{n} changes save when you’re online', { n: mine.length })}
      </button>
      {open && <PendingSheet ops={mine} onClose={() => setOpen(false)} />}
    </>
  )
}

function PendingSheet({ ops, onClose }: { ops: PendingOp[]; onClose: () => void }) {
  const [trying, setTrying] = useState(false)
  const groups = new Map<string, { added: number; changed: number; removed: number }>()
  for (const o of ops) {
    const name = KIND_NAMES[o.kind ?? ''] ?? 'Other'
    const g = groups.get(name) ?? { added: 0, changed: 0, removed: 0 }
    if (o.op === 'add') g.added++
    else if (o.op === 'update') g.changed++
    else g.removed++
    groups.set(name, g)
  }
  return (
    <Sheet title={`☁️ ${t('Waiting to save')}`} onClose={onClose}>
      <p className="muted small">{t('These were made while TwoGether couldn’t reach the server (no signal, or the server was waking up). They’re safe on this phone and save by themselves.')}</p>
      <ul className="list pending-list">
        {[...groups.entries()].map(([name, g]) => (
          <li key={name}>
            <strong>{t(name)}</strong>
            <span className="muted small">
              {[g.added && t('{n} new', { n: g.added }), g.changed && t('{n} changed', { n: g.changed }), g.removed && t('{n} deleted', { n: g.removed })].filter(Boolean).join(' · ')}
            </span>
          </li>
        ))}
      </ul>
      <button
        className="button primary"
        disabled={trying}
        onClick={async () => {
          setTrying(true)
          await flushPending()
          setTrying(false)
        }}
      >
        {trying ? t('Saving…') : t('Try now')}
      </button>
    </Sheet>
  )
}
