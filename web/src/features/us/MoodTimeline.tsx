import { useEffect, useState } from 'react'
import { appLocale, t } from '../../lib/i18n'
import type { Item, MoodData, Space } from '../../lib/types'
import { MOODS, moodFor } from './moods'
import { stepCorners, todaysMoodLines, type MoodPoint } from './moodTimelineLogic'

const W = 340
const H = 176
const LEFT = 30
const RIGHT = 10
const TOP = 22
const BOTTOM = 24

function clock(minute: number) {
  const d = new Date()
  d.setHours(Math.floor(minute / 60), minute % 60, 0, 0)
  return d.toLocaleTimeString(appLocale(), { hour: 'numeric', minute: '2-digit' })
}

/**
 * Today's moods as a timeline: hours across, mood up the side. Each person's line holds their
 * mood until their next check-in, and runs on to "now". Tap a point to read it.
 */
export function MoodTimeline({ moods, space }: { moods: Item<MoodData>[] | null; space: Space }) {
  const [now, setNow] = useState(() => new Date())
  const [picked, setPicked] = useState<string | null>(null)
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(timer)
  }, [])

  const members = [space.me, ...space.members.filter((m) => m.id !== space.me).map((m) => m.id)]
  const { lines, from, to, now: nowMin } = todaysMoodLines(moods ?? [], members, now)
  const all = lines.flatMap((l) => l.points)
  const plotW = W - LEFT - RIGHT
  const plotH = H - TOP - BOTTOM
  const x = (minute: number) => LEFT + ((minute - from) / (to - from)) * plotW
  const y = (level: number) => TOP + ((5 - level) / 4) * plotH
  const step = to - from <= 9 * 60 ? 120 : 180
  const ticks = Array.from({ length: 13 }, (_, i) => Math.ceil(from / step) * step + i * step).filter((m) => m <= to)
  const selected: MoodPoint | undefined =
    all.find((p) => p.item.id === picked) ?? [...all].sort((a, b) => b.minute - a.minute)[0]
  const name = (id: string) => (id === space.me ? t('Me') : (space.members.find((m) => m.id === id)?.displayName ?? '?'))

  return (
    <div className="mood-timeline">
      <div className="legend">
        {lines.map((l, i) => (
          <span key={l.member}>
            <i className={i === 0 ? 'mt-key me' : 'mt-key partner'} aria-hidden />
            {name(l.member)}
          </span>
        ))}
      </div>

      {selected ? (
        <p className="mt-readout" aria-live="polite">
          <span className="mt-face" aria-hidden>
            {moodFor(selected.level).face}
          </span>
          <span>
            <strong>{name(selected.item.owner)}</strong> · {t(moodFor(selected.level).label)} · {clock(selected.minute)}
            {selected.item.data.note && <span className="muted"> · {selected.item.data.note}</span>}
          </span>
        </p>
      ) : (
        <p className="mt-readout muted">{t('No check-ins yet today.')}</p>
      )}

      <svg viewBox={`0 0 ${W} ${H}`} className="mt-svg" role="img" aria-label={t("Today's moods for both of us, by time of day")}>
        {MOODS.map((m) => (
          <g key={m.level}>
            <line x1={LEFT} x2={W - RIGHT} y1={y(m.level)} y2={y(m.level)} className={m.level === 1 ? 'mt-axis' : 'mt-grid'} />
            <text x={LEFT - 6} y={y(m.level) + 5} textAnchor="end" className="mt-face-tick">
              {m.face}
            </text>
          </g>
        ))}
        {ticks.map((m) => (
          <text key={m} x={x(m)} y={H - 6} textAnchor="middle" className="mt-tick">
            {String(m / 60).padStart(2, '0')}:00
          </text>
        ))}

        {nowMin >= from && (
          <g>
            <line x1={x(nowMin)} x2={x(nowMin)} y1={TOP - 8} y2={TOP + plotH} className="mt-now" />
            <text x={x(nowMin)} y={10} textAnchor={nowMin > to - 30 ? 'end' : 'middle'} className="mt-tick mt-now-label">
              {t('now')}
            </text>
          </g>
        )}

        {lines.map((l, i) => {
          const corners = stepCorners(l.points, nowMin)
          if (corners.length === 0) return null
          const d = corners.map(([m, lv], j) => `${j === 0 ? 'M' : 'L'}${x(m).toFixed(1)} ${y(lv).toFixed(1)}`).join(' ')
          return <path key={l.member} d={d} className={i === 0 ? 'mt-line me' : 'mt-line partner'} />
        })}

        {lines.map((l, i) =>
          l.points.map((p) => {
            const cx = x(p.minute)
            const cy = y(p.level)
            const active = selected?.item.id === p.item.id
            return (
              <g key={p.item.id} className={i === 0 ? 'mt-point me' : 'mt-point partner'} onClick={() => setPicked(p.item.id)}>
                {i === 0 ? (
                  <circle cx={cx} cy={cy} r={active ? 6.5 : 5} />
                ) : (
                  <rect x={cx - (active ? 6 : 4.5)} y={cy - (active ? 6 : 4.5)} width={active ? 12 : 9} height={active ? 12 : 9} transform={`rotate(45 ${cx} ${cy})`} />
                )}
                <circle cx={cx} cy={cy} r={16} className="mt-hit" />
              </g>
            )
          }),
        )}

        {all.length === 0 && (
          <text x={LEFT + plotW / 2} y={TOP + plotH / 2} textAnchor="middle" className="mt-tick">
            {t('Check in to start today’s line')}
          </text>
        )}
      </svg>
    </div>
  )
}
