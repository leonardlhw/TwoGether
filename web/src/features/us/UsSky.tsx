import { useEffect, useState } from 'react'

export type DayPart = 'dawn' | 'day' | 'dusk' | 'night'

export function dayPart(hour: number): DayPart {
  if (hour >= 5 && hour < 7) return 'dawn'
  if (hour >= 7 && hour < 17) return 'day'
  if (hour >= 17 && hour < 19) return 'dusk'
  return 'night'
}

const STARS = Array.from({ length: 18 }, (_, i) => ({ left: (i * 53) % 100, top: (i * 37) % 70, delay: (i % 6) * 0.5, size: 1 + (i % 3) }))

/** Behind the top of Us: the sky right now. Sunrise pink, day blue, sunset orange, a starry night. */
export function UsSky({ partnerAsleep }: { partnerAsleep: boolean }) {
  const [hour, setHour] = useState(new Date().getHours())
  useEffect(() => {
    const id = setInterval(() => setHour(new Date().getHours()), 60_000)
    return () => clearInterval(id)
  }, [])
  const part = dayPart(hour)
  const starry = part === 'night' || partnerAsleep
  return (
    <div className={`us-sky ${part}${starry ? ' starry' : ''}`} aria-hidden>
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
  )
}
