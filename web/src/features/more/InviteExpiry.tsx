import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { getLang, t } from '../../lib/i18n'
import type { Space } from '../../lib/types'

/** Under an invite code: until when it works (7 days), or that it expired, with a button for a new one. */
export function InviteExpiry({ space }: { space: Space }) {
  const { busy, error, run } = useSubmit()
  const until = space.inviteExpiresAt ? new Date(space.inviteExpiresAt) : null
  const expired = until !== null && until.getTime() < Date.now()
  const day = until?.toLocaleDateString(getLang() === 'zh' ? 'zh-CN' : undefined, { month: 'short', day: 'numeric', weekday: 'short' })

  return (
    <div className="invite-expiry">
      {until && (
        <p className={expired ? 'error small' : 'muted small'}>
          {expired ? t('This code has expired. Make a new one for your partner.') : t('Works until {day}', { day: day ?? '' })}
        </p>
      )}
      <button className={expired ? 'button primary' : 'button'} onClick={() => run(api.newInviteCode)} disabled={busy}>
        {busy ? t('Making…') : t('Make a new code')}
      </button>
      {error && <p className="error">{error}</p>}
    </div>
  )
}
