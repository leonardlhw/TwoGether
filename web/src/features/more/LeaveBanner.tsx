import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { t } from '../../lib/i18n'
import { fullNameOf, type Space } from '../../lib/types'

/** My partner asked to leave: ask me on every screen until I answer. */
export function LeaveBanner({ space, onTalk }: { space: Space; onTalk: () => void }) {
  const { busy, error, run } = useSubmit()
  const r = space.leaveRequest
  if (!r || r.by === space.me) return null
  const name = fullNameOf(space.members.find((m) => m.id === r.by))

  function approve() {
    if (window.confirm(t("Let {name} leave? Their account and everything they added will be deleted. This can't be undone.", { name }))) {
      run(api.approveLeave)
    }
  }

  return (
    <section className="card leave-banner" role="alert">
      <p>
        <strong>🥺 {t('{name} asked to leave TwoGether', { name })}</strong>
      </p>
      <p className="muted small">{t('Nothing happens unless you approve. Maybe talk it through first?')}</p>
      <div className="row">
        <button
          className="button primary"
          disabled={busy}
          onClick={async () => {
            if (await run(api.cancelLeave)) onTalk()
          }}
        >
          💬 {t("Say no, let's talk")}
        </button>
        <button className="button danger small" onClick={approve} disabled={busy}>
          {t('Approve')}
        </button>
      </div>
      {error && <p className="error">{error}</p>}
    </section>
  )
}
