import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { todayISO } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { celebrate } from '../../lib/motion'
import type { Space } from '../../lib/types'
import { milestonesToday, nextMilestone, type Milestone } from './milestoneLogic'

const SEEN_KEY = 'twogether.milestonesSeen'

function seen(): string[] {
  try {
    return JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]')
  } catch {
    return []
  }
}

/** On a special day (100 days, anniversary, a birthday…) the app opens with a celebration, once. */
export function MilestoneCelebration({ space }: { space: Space }) {
  const today = todayISO()
  const all = milestonesToday(
    today,
    space.startDate,
    space.members.map((m) => ({ name: m.displayName, date: m.birthday, me: m.id === space.me })),
  )
  const [showing, setShowing] = useState<Milestone | null>(() => all.find((m) => !seen().includes(m.key)) ?? null)

  useEffect(() => {
    if (!showing) return
    const fire = () => celebrate([showing.emoji, '🎉', '💕', '✨', '🥳'], null, 40)
    fire()
    const again = setTimeout(fire, 900)
    return () => clearTimeout(again)
  }, [showing])

  if (!showing) return null
  const done = () => {
    try {
      localStorage.setItem(SEEN_KEY, JSON.stringify([...seen(), showing.key].slice(-50)))
    } catch {
      // shows again next time
    }
    setShowing(all.find((m) => m.key !== showing.key && !seen().includes(m.key)) ?? null)
  }

  return createPortal(
    <div className="milestone" role="dialog" aria-modal="true" onClick={done}>
      <div className="milestone-card" onClick={(e) => e.stopPropagation()}>
        <span className="milestone-emoji" aria-hidden>
          {showing.emoji}
        </span>
        <h2>{t(showing.title, showing.values)}</h2>
        <p className="muted">{t('Here’s to many more, together 💕')}</p>
        <button className="button primary big" onClick={done}>
          💕 {t('Yay!')}
        </button>
      </div>
    </div>,
    document.body,
  )
}

/** "Next: 1,100 days in 81 days" under the days-together count. */
export function NextMilestone({ startDate }: { startDate: string }) {
  const next = nextMilestone(todayISO(), startDate)
  if (!next) return null
  return (
    <p className="next-milestone small">
      🎯 {next.inDays === 1 ? t('Tomorrow: {n} days!', { n: next.days.toLocaleString() }) : t('Next: {n} days in {d} days', { n: next.days.toLocaleString(), d: next.inDays })}
    </p>
  )
}
