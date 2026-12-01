import { useState } from 'react'
import { celebrate } from '../../lib/motion'
import { sendThinkingOfYou } from './QuickAdd'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { timeAgo } from '../../lib/dates'
import { useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import type { Item, Space } from '../../lib/types'

/** "I'm home safe" and friends. A location is only sent when I tap Share location; nothing tracks us. */
export interface CheckInData {
  type: 'home' | 'leaving' | 'arrived' | 'location'
  lat?: number
  lng?: number
  /** Metres. */
  accuracy?: number
}

const TYPES: { type: CheckInData['type']; emoji: string; label: string; said: string }[] = [
  { type: 'home', emoji: '🏠', label: 'Home safe', said: '{name} is home safe' },
  { type: 'leaving', emoji: '🚗', label: 'On my way', said: '{name} is on the way' },
  { type: 'arrived', emoji: '📍', label: 'Arrived', said: '{name} has arrived' },
  { type: 'location', emoji: '🗺️', label: 'Share location', said: '{name} shared their location' },
]
export const CHECKIN_TEXTS = TYPES.flatMap((x) => [x.label, x.said])

const DAY_MS = 86_400_000

export function mapsLink(c: CheckInData): string | null {
  return c.lat === undefined || c.lng === undefined ? null : `https://maps.apple.com/?ll=${c.lat},${c.lng}&q=${c.lat},${c.lng}`
}

export function CheckInCard({ space }: { space: Space }) {
  const checkins = useItems<CheckInData>('checkin', 20)
  const { busy, error, run, setError } = useSubmit()
  const [sent, setSent] = useState<string | null>(null)
  const partner = space.members.find((m) => m.id !== space.me)
  const recent = (owner: string) => checkins.data?.find((c) => c.owner === owner && Date.now() - new Date(c.createdAt).getTime() < DAY_MS) ?? null
  const theirs = partner ? recent(partner.id) : null
  const mine = recent(space.me)

  /** Finding GPS can take a few seconds: say so, and don't let more taps send more check-ins. */
  const [locating, setLocating] = useState(false)
  async function send(type: CheckInData['type'], el?: Element) {
    let data: CheckInData = { type }
    if (type === 'location') {
      setLocating(true)
      const pos = await where()
        .catch((e: Error) => {
          setError(e.message)
          return null
        })
        .finally(() => setLocating(false))
      if (!pos) return
      data = { type, lat: round(pos.coords.latitude), lng: round(pos.coords.longitude), accuracy: Math.round(pos.coords.accuracy) }
    }
    if (await run(() => api.addItem('checkin', data))) {
      setSent(type)
      celebrate([TYPES.find((x) => x.type === type)!.emoji, '💕'], el, 10)
      setTimeout(() => setSent(null), 2000)
      checkins.reload()
    }
  }

  return (
    <section className="card checkin">
      <h2>{t('Check in')}</h2>
      {theirs && partner && <CheckInLine c={theirs} name={partner.displayName} />}
      {mine && <CheckInLine c={mine} name="" mine />}
      <div className="checkin-buttons">
        {TYPES.map((x) => (
          <button key={x.type} className={sent === x.type ? 'checkin-button done' : 'checkin-button'} onClick={(e) => send(x.type, e.currentTarget)} disabled={busy || locating}>
            <span aria-hidden>{sent === x.type ? '✅' : x.emoji}</span>
            {locating && x.type === 'location' ? t('Finding you…') : t(x.label)}
          </button>
        ))}
      </div>
      <button
        className={sent === 'thinking' ? 'checkin-button thinking done' : 'checkin-button thinking'}
        onClick={async (e) => {
          const el = e.currentTarget
          if (await run(() => sendThinkingOfYou(space, el))) {
            setSent('thinking')
            setTimeout(() => setSent(null), 2000)
          }
        }}
        disabled={busy}
      >
        <span aria-hidden>{sent === 'thinking' ? '✅' : '💭'}</span>
        {t('Thinking of you')}
      </button>
      <p className="muted small">{t('Your partner gets a notification. Location is only sent when you tap Share location.')}</p>
      {error && <p className="error">{error}</p>}
    </section>
  )
}

function CheckInLine({ c, name, mine }: { c: Item<CheckInData>; name: string; mine?: boolean }) {
  const x = TYPES.find((y) => y.type === c.data.type) ?? TYPES[0]
  const link = mapsLink(c.data)
  return (
    <p className={mine ? 'checkin-line mine' : 'checkin-line'}>
      <span aria-hidden>{x.emoji}</span>
      <span>
        <strong>{mine ? t('You: {what}', { what: t(x.label) }) : t(x.said, { name })}</strong>
        <span className="muted small"> · {timeAgo(c.createdAt)}</span>
        {link && (
          <>
            {' · '}
            <a href={link} target="_blank" rel="noreferrer">
              {t('Open in Maps')}
            </a>
            {c.data.accuracy !== undefined && c.data.accuracy > 100 && <span className="muted small"> ({t('about {n} m', { n: c.data.accuracy })})</span>}
          </>
        )}
      </span>
    </p>
  )
}

/** About 10 m precision is plenty and keeps less detail stored. */
function round(n: number) {
  return Math.round(n * 10_000) / 10_000
}

function where(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error(t("This phone can't share its location here.")))
    navigator.geolocation.getCurrentPosition(resolve, (e) =>
      reject(new Error(e.code === e.PERMISSION_DENIED ? t('Please allow location for TwoGether in your phone settings.') : t("Couldn't find your location. Try again outside."))),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 },
    )
  })
}
