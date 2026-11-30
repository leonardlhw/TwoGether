import { useEffect, useState } from 'react'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { useItems } from '../../lib/hooks'
import { getLang, t } from '../../lib/i18n'
import { myPrefs, savePrefs, type PrefsData } from '../../lib/prefs'
import { Segmented } from '../../components/Segmented'

type State = 'loading' | 'ios-home-screen' | 'unsupported' | 'no-worker' | 'blocked' | 'off' | 'on'

function isIos() {
  return /iPhone|iPad|iPod/.test(navigator.userAgent)
}

function isInstalled() {
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
}

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const b64 = base64url.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (base64url.length % 4)) % 4)
  const raw = atob(b64)
  const out = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

/** Turns phone notifications on or off for this device: partner's moods and quick replies. */
export function NotificationsCard({ me }: { me: string }) {
  const [state, setState] = useState<State>('loading')
  const [message, setMessage] = useState<string | null>(null)
  const { busy, error, run } = useSubmit()

  async function refresh() {
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
      setState(isIos() && !isInstalled() ? 'ios-home-screen' : 'unsupported')
      return
    }
    if (Notification.permission === 'denied') {
      setState('blocked')
      return
    }
    const reg = await navigator.serviceWorker.getRegistration()
    if (!reg) {
      setState('no-worker')
      return
    }
    setState((await reg.pushManager.getSubscription()) ? 'on' : 'off')
  }

  useEffect(() => {
    refresh()
  }, [])

  async function turnOn() {
    setMessage(null)
    await run(async () => {
      // Must follow a tap: iPhones only show the permission question in response to one.
      const permission = await Notification.requestPermission()
      if (permission !== 'granted') {
        await refresh()
        return
      }
      const reg = await navigator.serviceWorker.ready
      const { publicKey } = await api.pushKey()
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) }))
      await api.pushSubscribe(sub.toJSON(), getLang())
      await refresh()
      setMessage(t("You'll be notified when your partner shares a mood or sends a quick reply."))
    })
  }

  async function turnOff() {
    setMessage(null)
    await run(async () => {
      const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription()
      if (sub) {
        await api.pushUnsubscribe(sub.endpoint).catch(() => {})
        await sub.unsubscribe()
      }
      await refresh()
    })
  }

  async function test() {
    setMessage(null)
    await run(async () => {
      await api.pushTest()
      setMessage(t('Test sent. It should arrive in a few seconds.'))
    })
  }

  return (
    <section className="card form">
      <h2>{t('Notifications')}</h2>
      {state === 'loading' && <p className="muted small">{t('Loading…')}</p>}
      {state === 'ios-home-screen' && (
        <p className="muted small">
          {t('On iPhone, notifications only work from the home screen app: tap Share, then "Add to Home Screen", and open TwoGether from there.')}
        </p>
      )}
      {state === 'unsupported' && <p className="muted small">{t("This browser can't show notifications.")}</p>}
      {state === 'no-worker' && <p className="muted small">{t('Notifications work in the installed app. Open TwoGether from your home screen.')}</p>}
      {state === 'blocked' && (
        <p className="muted small">{t('Notifications are blocked for TwoGether. Allow them in your phone settings, then come back.')}</p>
      )}
      {state === 'off' && (
        <>
          <p className="muted small">{t('Get a notification when your partner shares a mood or sends you a quick reply.')}</p>
          <button className="button primary" onClick={turnOn} disabled={busy}>
            {t('Turn on notifications')}
          </button>
        </>
      )}
      {state === 'on' && (
        <>
          <p className="small">✅ {t('Notifications are on for this phone.')}</p>
          <WaterReminderToggle me={me} />
          <CloserReminderToggle me={me} />
          <PartnerActivityToggle me={me} />
          <div className="row">
            <button className="button" onClick={test} disabled={busy}>
              {t('Send a test')}
            </button>
            <button className="button" onClick={turnOff} disabled={busy}>
              {t('Turn off')}
            </button>
          </div>
        </>
      )}
      {message && <p className="small">{message}</p>}
      {error && <p className="error">{error}</p>}
    </section>
  )
}

/** The 3 pm "drink some water" nudge (only sent if I use the water tracker and I'm under half my goal). */
function WaterReminderToggle({ me }: { me: string }) {
  const prefs = useItems<PrefsData>('prefs')
  const item = myPrefs(prefs.data, me)
  const on = item?.data.waterReminder !== false
  return (
    <div className="field">
      <span className="field-label">💧 {t('Water reminder in the afternoon')}</span>
      <Segmented
        label={t('Water reminder in the afternoon')}
        value={on ? 'on' : 'off'}
        options={[{ value: 'on', label: t('On') }, { value: 'off', label: t('Off') }]}
        onChange={(v) =>
          savePrefs(item, { tz: Intl.DateTimeFormat().resolvedOptions().timeZone, ...item?.data, waterReminder: v === 'on' })
            .then(prefs.reload)
            .catch(() => {})
        }
      />
      <span className="field-hint">{t('Around 3 pm, if you are under half your water goal.')}</span>
    </div>
  )
}

/** "Getting closer": a reminder when each check-in opens (8 am, 12 pm, 6 pm) and a last call. */
function CloserReminderToggle({ me }: { me: string }) {
  const prefs = useItems<PrefsData>('prefs')
  const item = myPrefs(prefs.data, me)
  const on = item?.data.closerReminder !== false
  return (
    <div className="field">
      <span className="field-label">🌍 {t('Check-in reminders (getting closer)')}</span>
      <Segmented
        label={t('Check-in reminders (getting closer)')}
        value={on ? 'on' : 'off'}
        options={[{ value: 'on', label: t('On') }, { value: 'off', label: t('Off') }]}
        onChange={(v) =>
          savePrefs(item, { tz: Intl.DateTimeFormat().resolvedOptions().timeZone, ...item?.data, closerReminder: v === 'on' })
            .then(prefs.reload)
            .catch(() => {})
        }
      />
      <span className="field-hint">{t('When each check-in opens (8 am, 12 pm, 6 pm), and a last call if you haven’t checked in.')}</span>
    </div>
  )
}

function PartnerActivityToggle({ me }: { me: string }) {
  const prefs = useItems<PrefsData>('prefs')
  const item = myPrefs(prefs.data, me)
  const on = item?.data.partnerActivity !== false
  return (
    <div className="field">
      <span className="field-label">🔔 {t('My partner’s updates')}</span>
      <Segmented
        label={t('My partner’s updates')}
        value={on ? 'on' : 'off'}
        options={[{ value: 'on', label: t('On') }, { value: 'off', label: t('Off') }]}
        onChange={(v) =>
          savePrefs(item, { tz: Intl.DateTimeFormat().resolvedOptions().timeZone, ...item?.data, partnerActivity: v === 'on' })
            .then(prefs.reload)
            .catch(() => {})
        }
      />
      <span className="field-hint">{t('Meals, poops, water goal, waking up, to-dos, spending and memories.')}</span>
    </div>
  )
}
