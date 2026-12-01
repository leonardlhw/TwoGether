import { useState } from 'react'
import { showToast } from '../../lib/toast'
import { api } from '../../lib/api'
import { todayISO } from '../../lib/dates'
import { useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import { celebrate, floatText, haptic } from '../../lib/motion'
import { FlipNumber } from '../../components/FlipNumber'
import type { Space } from '../../lib/types'
import { playSound } from '../../lib/sound'
import { affirmationFor, AFFIRMATIONS, loveState, type LoveTapData } from './loveLogic'

/**
 * The daily love check-in: tap the heart once a day. Every day one of us taps adds a love day.
 * Missing a day never takes anything away, and it has nothing to do with the real days together.
 */
export function LoveCheckIn({ space }: { space: Space }) {
  const taps = useItems<LoveTapData>('love_tap')
  const [justTapped, setJustTapped] = useState(false)
  const [busy, setBusy] = useState(false)
  const today = todayISO()
  const partner = space.members.find((m) => m.id !== space.me)
  if (!taps.data) return <div className="love-checkin" aria-busy="true" />
  const s = loveState(taps.data, space.me, partner?.id, today)

  async function tap(el: HTMLElement) {
    haptic(20)
    if (s.meToday) {
      // Already checked in: an extra tap is just more hearts.
      floatText('❤️', el)
      return
    }
    setBusy(true)
    try {
      await api.addItem<LoveTapData>('love_tap', { day: today })
      celebrate(['❤️', '💕', '💖', '🥰'], el, 17)
      playSound('love')
      setJustTapped(true)
      taps.reload()
    } catch {
      showToast(t('Couldn’t save. Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="love-checkin">
      <button
        className={s.meToday ? 'love-button done' : 'love-button'}
        onClick={(e) => tap(e.currentTarget)}
        disabled={busy}
        aria-label={s.meToday ? t('Love sent today') : t('Send love for today')}
      >
        <span className="love-heart" aria-hidden>
          ❤️
        </span>
      </button>
      <div className="love-text">
        <p className="love-count">
          <strong>
            <FlipNumber value={s.loveDays} />
          </strong>{' '}
          {s.loveDays === 1 ? t('love day') : t('love days')}
        </p>
        <p className="small">
          {s.meToday
            ? s.partnerToday
              ? `💞 ${t('You both checked in today')}`
              : `✓ ${t('Love sent today')}${partner ? ` · ${t('waiting for {name}', { name: partner.displayName })}` : ''}`
            : s.partnerToday && partner
              ? `💌 ${t('{name} sent you love today. Send some back?', { name: partner.displayName })}`
              : t('Tap the heart once a day to check in')}
        </p>
        {(s.meToday || justTapped) && <p className="love-word">{t(affirmationFor(today, AFFIRMATIONS))}</p>}
      </div>
    </div>
  )
}
