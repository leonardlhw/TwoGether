import { useState, type FormEvent } from 'react'
import { Field } from '../../components/Field'
import { Segmented } from '../../components/Segmented'
import { Sheet } from '../../components/Sheet'
import { t } from '../../lib/i18n'
import { checkPasscode, forgetPasscode, isFourDigits, setLockAfter, setPasscode, usePasscode } from '../../lib/passcode'
import { showToast } from '../../lib/toast'

const AFTER = [0, 1, 5, 15]

/** Settings: lock the app on this phone with a 4-digit passcode. */
export function PasscodeCard() {
  const setting = usePasscode()
  const [mode, setMode] = useState<'set' | 'change' | 'off' | null>(null)
  return (
    <section className="card form">
      <h2>🔐 {t('Passcode lock')}</h2>
      <p className="muted small">{t('Ask for a 4-digit passcode when TwoGether opens on this phone. Only this phone; your partner sets their own.')}</p>
      {setting ? (
        <>
          <div className="field">
            <span className="field-label">{t('Ask again after the app was away')}</span>
            <Segmented
              label={t('Ask again after the app was away')}
              value={String(setting.after)}
              onChange={(v) => setLockAfter(Number(v))}
              options={AFTER.map((m) => ({ value: String(m), label: m === 0 ? t('Right away') : t('{n} min', { n: m }) }))}
            />
          </div>
          <div className="row-buttons">
            <button className="button" onClick={() => setMode('change')}>
              {t('Change passcode')}
            </button>
            <button className="button danger" onClick={() => setMode('off')}>
              {t('Turn off')}
            </button>
          </div>
        </>
      ) : (
        <button className="button primary" onClick={() => setMode('set')}>
          🔐 {t('Turn on passcode')}
        </button>
      )}
      {mode && <PasscodeSheet mode={mode} after={setting?.after ?? 0} onClose={() => setMode(null)} />}
    </section>
  )
}

function PasscodeSheet({ mode, after, onClose }: { mode: 'set' | 'change' | 'off'; after: number; onClose: () => void }) {
  const [current, setCurrent] = useState('')
  const [code, setCode] = useState('')
  const [again, setAgain] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const digits = (v: string) => v.replace(/\D/g, '').slice(0, 4)

  async function save(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (mode !== 'set') {
      const r = await checkPasscode(current)
      if (r !== 'ok') return setError(r === 'wait' ? t('Too many tries. Wait a moment and try again.') : t('That’s not your current passcode.'))
    }
    if (mode === 'off') {
      forgetPasscode()
      showToast(`🔓 ${t('Passcode turned off')}`)
      return onClose()
    }
    if (!isFourDigits(code)) return setError(t('The passcode is 4 digits.'))
    if (code !== again) return setError(t('The two passcodes don’t match.'))
    setBusy(true)
    await setPasscode(code, after)
    setBusy(false)
    showToast(`🔐 ${mode === 'set' ? t('Passcode on') : t('Passcode changed')}`)
    onClose()
  }

  const pin = { type: 'password', inputMode: 'numeric' as const, pattern: '[0-9]*', autoComplete: 'off', maxLength: 4, className: 'pin-input' }
  return (
    <Sheet title={mode === 'set' ? t('Turn on passcode') : mode === 'change' ? t('Change passcode') : t('Turn off passcode')} onClose={onClose}>
      <form className="form" onSubmit={save}>
        {mode !== 'set' && <Field label={t('Current passcode')} value={current} onChange={(e) => setCurrent(digits(e.target.value))} {...pin} autoFocus />}
        {mode !== 'off' && (
          <>
            <Field label={t('New passcode (4 digits)')} value={code} onChange={(e) => setCode(digits(e.target.value))} {...pin} autoFocus={mode === 'set'} />
            <Field label={t('Type it again')} value={again} onChange={(e) => setAgain(digits(e.target.value))} {...pin} />
            <p className="muted small">{t('Forgot it later? Sign out and sign in with your password; that removes the passcode.')}</p>
          </>
        )}
        {error && <p className="error">{error}</p>}
        <button className={mode === 'off' ? 'button danger' : 'button primary'} disabled={busy}>
          {mode === 'off' ? t('Turn off') : t('Save')}
        </button>
      </form>
    </Sheet>
  )
}
