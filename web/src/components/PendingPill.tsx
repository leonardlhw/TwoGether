import { flushPending, usePending } from '../lib/pending'
import { t } from '../lib/i18n'

/** While some changes are still only on this phone: how many, and a button to try sending now. */
export function PendingPill() {
  const pending = usePending()
  if (!pending.length) return null
  return (
    <button type="button" className="pending-pill" onClick={() => void flushPending()}>
      ☁️ {pending.length === 1 ? t('1 change saves when you’re online') : t('{n} changes save when you’re online', { n: pending.length })}
    </button>
  )
}
