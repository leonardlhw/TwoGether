import { Avatar } from '../avatar/Avatar'
import { avatarOf, type AvatarData } from '../avatar/avatarLogic'
import { hiddenMoney, useBalancesShown } from '../../lib/hideMoney'
import { CountUp } from '../../lib/motion'
import { useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import { formatMoney } from '../../lib/money'
import { splitPct } from '../../lib/moneyPlan'
import type { Member } from '../../lib/types'
import { monthLabel } from './charts'

export interface VersusPerson {
  member: Member
  income: number
  spent: number
  /** Money in their accounts now (null: no accounts yet). */
  balance: number | null
}

/**
 * Me vs my partner, face to face: our income, spending and money now as one bar each, split by who
 * has how much, with the amounts and percentages on each side.
 */
export function VersusCard({ me, them, month, currency }: { me: VersusPerson; them: VersusPerson; month: string; currency: string }) {
  const avatars = useItems<AvatarData>('avatar')
  const [shownBal] = useBalancesShown()
  const rows = [
    { key: 'income', emoji: '💰', label: t('Income'), a: me.income, b: them.income },
    { key: 'spent', emoji: '💸', label: t('Spending'), a: me.spent, b: them.spent },
    { key: 'left', emoji: '🐷', label: t('Left over'), a: me.income - me.spent, b: them.income - them.spent },
    ...(me.balance != null || them.balance != null ? [{ key: 'balance', emoji: '🏦', label: t('Money now'), a: me.balance ?? 0, b: them.balance ?? 0 }] : []),
  ]
  // "Money now" is a balance: hidden with the others until the eye is tapped.
  const hide = (key: string) => key === 'balance' && !shownBal
  const face = (m: Member, i: number) => (
    <span className="vs-face">
      <Avatar data={avatarOf(avatars.data, m.id, i, m.gender)} full={false} />
    </span>
  )

  return (
    <section className="card versus">
      <h2>{t('Each of us this month')}</h2>
      <div className="vs-head">
        <span className="vs-who me">
          {face(me.member, 0)}
          <strong>{t('Me')}</strong>
        </span>
        <span className="vs-badge" aria-hidden>
          VS
        </span>
        <span className="vs-who them">
          <strong>{them.member.displayName}</strong>
          {face(them.member, 1)}
        </span>
      </div>
      {rows.map((r) => {
        const [pa, pb] = hide(r.key) ? [50, 50] : splitPct(r.a, r.b)
        return (
          <div key={r.key} className="vs-row">
            <p className="vs-label">
              {r.emoji} {r.label}
              {r.key === 'balance' ? '' : ` · ${monthLabel(month)}`}
            </p>
            <div className="vs-nums">
              <span className={r.a < 0 ? 'negative' : undefined}>
                <strong>{hide(r.key) ? hiddenMoney(currency) : <CountUp value={r.a} format={(n) => formatMoney(Math.round(n), currency)} />}</strong> {!hide(r.key) && <span className="muted">{pa}%</span>}
              </span>
              <span className={r.b < 0 ? 'negative' : undefined}>
                {!hide(r.key) && <span className="muted">{pb}%</span>} <strong>{hide(r.key) ? hiddenMoney(currency) : <CountUp value={r.b} format={(n) => formatMoney(Math.round(n), currency)} />}</strong>
              </span>
            </div>
            <div className={hide(r.key) ? 'vs-bar hidden' : 'vs-bar'} role="img" aria-label={`${t('Me')} ${pa}%, ${them.member.displayName} ${pb}%`}>
              <span className="me" style={{ width: `${pa}%` }} />
              <span className="them" style={{ width: `${pb}%` }} />
            </div>
          </div>
        )
      })}
      <p className="muted small chart-note">{t('Spending counts what each person paid. Private items are only counted for their owner.')}</p>
    </section>
  )
}
