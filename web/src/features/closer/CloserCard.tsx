import { useEffect, useRef, useState } from 'react'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { todayISO } from '../../lib/dates'
import { useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import { celebrate, floatText, haptic } from '../../lib/motion'
import type { Space } from '../../lib/types'
import { Avatar } from '../avatar/Avatar'
import { avatarOf, type AvatarData } from '../avatar/avatarLogic'
import { checkedIn, distanceKm, FAR_KM, personProgress, progress, togetherStreak, windowNow, WINDOWS, type DailyCheckData } from './closerLogic'

const SIZE = 240 // stage, px
const EARTH = 150
const ORBIT = 98 // where our avatars stand, from the earth's centre

/**
 * Morning, afternoon and night we each check in. Every check-in brings our avatars closer
 * around the earth; when all six are done, we meet. Starts over each day.
 */
export function CloserCard({ space }: { space: Space }) {
  const checks = useItems<DailyCheckData>('daily_check')
  const avatars = useItems<AvatarData>('avatar')
  const partner = space.members.find((m) => m.id !== space.me)
  const me = space.members.find((m) => m.id === space.me)
  const [now, setNow] = useState(new Date())
  const { busy, error, run } = useSubmit()
  const button = useRef<HTMLButtonElement>(null)
  const list = checks.data ?? []
  const { slot, day } = windowNow(now)
  const members = space.members.map((m) => m.id)
  const p = progress(list, members, day)
  const km = distanceKm(p)
  const together = p >= 1
  const streak = togetherStreak(list, members, todayISO(now))
  const mineDone = checkedIn(list, space.me, day, slot)
  const win = WINDOWS.find((w) => w.id === slot)!

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(id)
  }, [])

  // We just met: celebrate once.
  const wasTogether = useRef(together)
  useEffect(() => {
    if (together && !wasTogether.current) celebrate(['💞', '🌍', '✨', '💕', '🥰'], null, 50)
    wasTogether.current = together
  }, [together])

  async function checkIn() {
    if (mineDone || !partner) return
    haptic(25)
    if (await run(() => api.addItem<DailyCheckData>('daily_check', { day, slot }))) {
      const step = FAR_KM / (WINDOWS.length * members.length)
      floatText(`−${Math.round(step).toLocaleString()} km 💨`, button.current)
      celebrate([win.emoji, '💕'], button.current, 10)
      checks.reload()
    }
  }

  if (!partner || !me) return null
  // Angle from the top of the earth: far apart (90°) to side by side (12°). Each of us walks our
  // own half: only the one who checked in moves.
  const angleOf = (who: string) => 12 + 78 * (1 - personProgress(list, who, day))
  const meAngle = angleOf(me.id)
  const themAngle = angleOf(partner.id)
  const at = (deg: number) => {
    const r = (deg * Math.PI) / 180
    return { left: SIZE / 2 + ORBIT * Math.sin(r), top: SIZE / 2 - ORBIT * Math.cos(r) }
  }
  const mePos = at(-meAngle)
  const themPos = at(themAngle)
  // The dashed path still to travel, along the orbit between us.
  const arc = (() => {
    const a = (-meAngle * Math.PI) / 180
    const b = (themAngle * Math.PI) / 180
    const c = SIZE / 2
    const x1 = c + ORBIT * Math.sin(a)
    const y1 = c - ORBIT * Math.cos(a)
    const x2 = c + ORBIT * Math.sin(b)
    const y2 = c - ORBIT * Math.cos(b)
    return `M${x1} ${y1} A${ORBIT} ${ORBIT} 0 0 1 ${x2} ${y2}`
  })()

  return (
    <section className={together ? 'card closer-card together' : 'card closer-card'}>
      <div className="card-head">
        <h2>🌍 {t('Getting closer')}</h2>
        {streak > 0 && <span className="closer-streak">💞 {streak === 1 ? t('1 day together') : t('{n} days together', { n: streak })}</span>}
      </div>

      <div className="closer-stage" style={{ width: SIZE, height: SIZE }}>
        <div className="earth" style={{ width: EARTH, height: EARTH }} aria-hidden />
        <svg className="closer-arc" width={SIZE} height={SIZE} aria-hidden>
          {!together && <path d={arc} />}
        </svg>
        <span className="closer-person me" style={{ left: mePos.left, top: mePos.top }}>
          <Avatar data={avatarOf(avatars.data, me.id, 0, me.gender)} full={false} />
        </span>
        <span className="closer-person them" style={{ left: themPos.left, top: themPos.top }}>
          <Avatar data={avatarOf(avatars.data, partner.id, 1, partner.gender)} full={false} />
        </span>
        {together && (
          <span className="closer-heart" aria-hidden>
            💞
          </span>
        )}
        <span className="closer-distance">{together ? t('Together 💞') : t('{km} km apart', { km: km.toLocaleString() })}</span>
      </div>

      <ul className="closer-windows">
        {WINDOWS.map((w) => {
          const current = w.id === slot
          const iDid = checkedIn(list, space.me, day, w.id)
          const theyDid = checkedIn(list, partner.id, day, w.id)
          return (
            <li key={w.id} className={current ? 'now' : ''}>
              <span className="closer-w-emoji" aria-hidden>
                {w.emoji}
              </span>
              <span className="closer-w-label">{t(w.label)}</span>
              <span className="closer-w-checks">
                <span className={iDid ? 'tick on' : 'tick'} title={t('Me')}>
                  {iDid ? '✓' : '·'}
                </span>
                <span className={theyDid ? 'tick on them' : 'tick'} title={partner.displayName}>
                  {theyDid ? '✓' : '·'}
                </span>
              </span>
            </li>
          )
        })}
      </ul>
      <p className="closer-legend muted small">
        <span className="tick on">✓</span> {t('Me')} · <span className="tick on them">✓</span> {partner.displayName}
      </p>

      <button ref={button} className={mineDone ? 'button closer-btn done' : 'button primary closer-btn'} onClick={checkIn} disabled={busy || mineDone}>
        {mineDone
          ? `✓ ${t(slot === 'morning' ? 'Checked in this morning' : slot === 'afternoon' ? 'Checked in this afternoon' : 'Checked in tonight')}`
          : `${win.emoji} ${t('Check in: {when}', { when: t(win.label) })}`}
      </button>
      {!together && <p className="muted small closer-hint">{t('Check in morning, afternoon and night. Every check-in brings you closer, all 6 and you meet 💞')}</p>}
      {error && <p className="error">{error}</p>}
    </section>
  )
}
