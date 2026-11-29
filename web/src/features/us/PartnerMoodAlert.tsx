import { useState } from 'react'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { timeAgo } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { celebrate } from '../../lib/motion'
import type { Item, Member, MoodData, NudgeData } from '../../lib/types'
import type { Tab } from '../Shell'
import { moodFor } from './moods'

const RECENT_MS = 12 * 3_600_000
const HIDDEN_KEY = 'twogether.moodAlertHidden'

/** True when my partner's latest mood (in the last 12 hours) is Rough or Low. */
export function partnerFeelsBad(latest: Item<MoodData> | null, now = Date.now()) {
  return !!latest && latest.data.level <= 2 && now - new Date(latest.createdAt).getTime() < RECENT_MS
}

/**
 * At the very top of Us when my partner isn't doing well: hard to miss, with one-tap ways to
 * comfort them. It stays until their mood changes (or I close it for this mood).
 */
export function PartnerMoodAlert({ partner, latest, goTo }: { partner: Member; latest: Item<MoodData> | null; goTo: (tab: Tab) => void }) {
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(HIDDEN_KEY)
    } catch {
      return null
    }
  })
  const [sent, setSent] = useState<string | null>(null)
  const { busy, error, run } = useSubmit()
  if (!latest || !partnerFeelsBad(latest) || hidden === latest.id) return null
  const m = moodFor(latest.data.level)

  async function send(text: string, el: Element) {
    if (await run(() => api.addItem<NudgeData>('nudge', { text, to: partner.id }))) {
      setSent(text)
      celebrate(['💗', '🤗'], el, 10)
    }
  }

  const close = () => {
    try {
      localStorage.setItem(HIDDEN_KEY, latest.id)
    } catch {
      // stays until the mood changes
    }
    setHidden(latest.id)
  }

  const actions = [`🤗 ${t('Sending you a big hug')}`, `💗 ${t('I’m here for you')}`, `🍫 ${t('Want a treat?')}`]

  return (
    <section className="card mood-alert" role="alert">
      <div className="mood-alert-head">
        <span className="mood-alert-face" aria-hidden>
          {m.face}
        </span>
        <div>
          <p className="mood-alert-title">{t('{name} is feeling {mood}', { name: partner.displayName, mood: t(m.label).toLowerCase() })}</p>
          {latest.data.note && <p className="mood-alert-note">“{latest.data.note}”</p>}
          <p className="muted small">{timeAgo(latest.createdAt)} · {t('Maybe check in on them 💗')}</p>
        </div>
        <button className="icon-button" onClick={close} aria-label={t('Close')}>
          ×
        </button>
      </div>
      <div className="mood-alert-actions">
        {actions.map((a) => (
          <button key={a} className="chip" onClick={(e) => send(a, e.currentTarget)} disabled={busy || sent === a}>
            {sent === a ? t('Sent ✓') : a}
          </button>
        ))}
        <button className="button small primary" onClick={() => goTo('chat')}>
          💬 {t('Message')}
        </button>
      </div>
      {error && <p className="error">{error}</p>}
    </section>
  )
}
