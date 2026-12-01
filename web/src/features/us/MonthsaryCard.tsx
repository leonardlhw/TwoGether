import { useEffect, useRef, useState } from 'react'
import { formatLongDate } from '../../lib/dates'
import { useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import { celebrate } from '../../lib/motion'
import type { ISODate, Space } from '../../lib/types'
import { avatarOf, type AvatarData } from '../avatar/avatarLogic'
import { AvatarScene } from '../avatar/AvatarScene'
import { monthsTogetherOn } from './milestoneLogic'

/** The two of us take turns being sweet: a hug, a kiss, holding hands, a cuddle… */
const LOVE_ACTS = ['hug', 'kiss', 'holdhands', 'cuddle', 'dance']
const HEARTS = ['💖', '💕', '✨', '💗', '🎉', '💞', '🌸', '💘', '✨', '💓']
const SEEN_KEY = 'twogether.monthsaryCheered'

/** "6 months", "1 year", "1 year 1 month", "2 years 3 months". */
export function togetherLength(years: number, months: number): string {
  const y = years === 0 ? '' : years === 1 ? t('1 year') : t('{n} years', { n: years })
  const m = months === 0 ? '' : months === 1 ? t('1 month') : t('{n} months', { n: months })
  return [y, m].filter(Boolean).join(' ')
}

/**
 * Every month on the date we got together: a happy card on Us with our avatars being lovey,
 * "6 months together!", "1 year 1 month together!". Only on that exact date; gone the next day.
 */
export function MonthsaryCard({ space, today }: { space: Space; today: ISODate }) {
  const m = monthsTogetherOn(space.startDate, today)
  const avatars = useItems<AvatarData>('avatar')
  const [play, setPlay] = useState(0)
  const card = useRef<HTMLElement>(null)
  const on = !!m

  // A new sweet moment every few seconds while the card is on screen.
  useEffect(() => {
    if (!on) return
    const id = window.setInterval(() => setPlay((p) => p + 1), 4500)
    return () => window.clearInterval(id)
  }, [on])

  // Confetti the first time we see it today.
  useEffect(() => {
    if (!on) return
    try {
      if (localStorage.getItem(SEEN_KEY) === today) return
      localStorage.setItem(SEEN_KEY, today)
    } catch {
      return
    }
    const id = window.setTimeout(() => card.current && celebrate(['💖', '🎉', '💕', '✨'], card.current, 24), 600)
    return () => window.clearTimeout(id)
  }, [on, today])

  const partner = space.members.find((x) => x.id !== space.me)
  if (!m || !partner || !space.startDate) return null
  const face = (id: string) => avatarOf(avatars.data, id, Math.max(0, space.members.findIndex((x) => x.id === id)), space.members.find((x) => x.id === id)?.gender)
  const length = togetherLength(m.years, m.months)
  const yearly = m.months === 0

  return (
    <section ref={card} className="card monthsary" aria-label={t('{time} together!', { time: length })}>
      <div className="monthsary-hearts" aria-hidden>
        {HEARTS.map((h, i) => (
          <span key={i} style={{ left: `${6 + i * 9.5}%`, animationDelay: `${(i * 0.7) % 4}s` }}>
            {h}
          </span>
        ))}
      </div>
      <p className="monthsary-eyebrow">{yearly ? `💞 ${t('Happy anniversary!')}` : `🎉 ${t('Happy month-versary!')}`}</p>
      <h2 className="monthsary-title">{t('{time} together!', { time: length })}</h2>
      <button
        className="monthsary-stage"
        onClick={(e) => {
          setPlay((p) => p + 1)
          celebrate(['💖', '💕', '😘'], e.currentTarget, 12)
        }}
        aria-label={t('Play again')}
      >
        <AvatarScene left={face(space.me)} right={face(partner.id)} action={LOVE_ACTS[play % LOVE_ACTS.length]} play={play} />
      </button>
      <p className="monthsary-note">
        {m.total === 1
          ? t('1 month of us since {date} 💕', { date: formatLongDate(space.startDate) })
          : t('{n} months of us since {date} 💕', { n: m.total, date: formatLongDate(space.startDate) })}
      </p>
      <p className="muted small">{t('Tap us for more love · only today')}</p>
    </section>
  )
}
