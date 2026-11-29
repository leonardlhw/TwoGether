import { useEffect, useState } from 'react'
import { t } from '../../lib/i18n'
import { Constellation } from './Constellation'
import { zodiacOf } from './zodiac'

export type DayPart = 'dawn' | 'day' | 'dusk' | 'night'

export function dayPart(hour: number): DayPart {
  if (hour >= 5 && hour < 7) return 'dawn'
  if (hour >= 7 && hour < 17) return 'day'
  if (hour >= 17 && hour < 19) return 'dusk'
  return 'night'
}

const STARS = Array.from({ length: 18 }, (_, i) => ({ left: (i * 53) % 100, top: (i * 37) % 70, delay: (i % 6) * 0.5, size: 1 + (i % 3) }))

/** Behind the top of Us: the sky right now. Sunrise pink, day blue, sunset orange, a starry night. */
export function UsSky({ partnerAsleep, people = [] }: { partnerAsleep: boolean; people?: { name: string; birthday: string | null }[] }) {
  const [hour, setHour] = useState(new Date().getHours())
  useEffect(() => {
    const id = setInterval(() => setHour(new Date().getHours()), 60_000)
    return () => clearInterval(id)
  }, [])
  const part = dayPart(hour)
  const starry = part === 'night' || partnerAsleep
  // At night, our star signs glow in the sky above everything else.
  const signs = part === 'night' ? people.map((p) => ({ ...p, sign: zodiacOf(p.birthday) })).filter((p) => p.sign) : []
  return (
    <>
    {signs.length > 0 && (
      <div className="sky-band" aria-label={signs.map((p) => `${p.name}: ${t(p.sign!.name)}`).join(', ')}>
        {signs.map((p, i) => (
          <div key={p.name} className="sky-sign">
            <Constellation sign={p.sign!} delay={i * 0.6} />
            <span className="sky-sign-label">
              <span aria-hidden>{p.sign!.symbol}</span> {t(p.sign!.name)}
              <small>{p.name}</small>
            </span>
          </div>
        ))}
      </div>
    )}
    <div className={`us-sky ${part}${starry ? ' starry' : ''}${signs.length ? ' tall' : ''}`} aria-hidden>
      <span className="sky-orb">{part === 'night' ? '🌙' : part === 'day' ? '☀️' : part === 'dawn' ? '🌅' : '🌇'}</span>
      {part === 'day' && (
        <>
          <span className="sky-cloud c1">☁️</span>
          <span className="sky-cloud c2">☁️</span>
        </>
      )}
      {starry &&
        STARS.map((s, i) => <span key={i} className="sky-star" style={{ left: `${s.left}%`, top: `${s.top}%`, animationDelay: `${s.delay}s`, width: s.size, height: s.size }} />)}
    </div>
    </>
  )
}
