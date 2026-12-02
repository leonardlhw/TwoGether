import { Avatar as AvatarFigure } from '../avatar/Avatar'
import { avatarOf, hasAvatar, type AvatarData } from '../avatar/avatarLogic'
import { useCallback, useState, type ReactNode } from 'react'
import { useItems, usePresence } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import { usePhotoUrl } from '../../lib/photos'
import type { Item, Member, Space } from '../../lib/types'
import type { Tab } from '../Shell'
import { MomentComposer } from './MomentComposer'
import { MomentViewer } from './MomentViewer'
import { activeMoments, BACKGROUNDS, hasUnseen, seenUpTo, startIndex, type MomentData, type MomentSeenData } from './momentsLogic'

/** The row of circles at the top of Us: my moment (or +), and my partner's, ringed when new. */
export function MomentsBar({ space, goTo, note, under }: { space: Space; goTo: (tab: Tab) => void; note?: (member: Member) => ReactNode; under?: (member: Member) => ReactNode }) {
  const moments = useItems<MomentData>('moment', 200)
  const seen = useItems<MomentSeenData>('moment_seen')
  const [watching, setWatching] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const closeAdd = useCallback(() => setAdding(false), [])
  const reload = () => {
    moments.reload()
    seen.reload()
  }
  const people = [...space.members].sort((a) => (a.id === space.me ? -1 : 1))
  const all = moments.data ?? []
  const partner = space.members.find((m) => m.id !== space.me)

  const watchingList = watching ? activeMoments(all, watching) : []
  const mySeen = seenUpTo(seen.data, space.me)

  return (
    <section className={note ? 'moments-bar with-notes' : 'moments-bar'} aria-label={t('Moments')}>
      {people.map((p) => {
        const list = activeMoments(all, p.id)
        const mine = p.id === space.me
        const unseen = !mine && hasUnseen(list, mySeen)
        return (
          <div key={p.id} className="moment-person">
            {note?.(p)}
            <button
              className={['moment-ring', list.length ? (mine ? 'has' : unseen ? 'new' : 'seen') : 'empty'].join(' ')}
              onClick={() => (list.length ? setWatching(p.id) : mine && setAdding(true))}
              aria-label={list.length ? t("{name}'s moments", { name: mine ? t('Me') : p.displayName }) : t('New moment')}
            >
              <Avatar member={p} latest={list.at(-1) ?? null} />
            </button>
            {!mine && <OnlineDot member={p.id} />}
            {mine && (
              <button className="moment-add" onClick={() => setAdding(true)} aria-label={t('New moment')}>
                +
              </button>
            )}
            <span className="moment-name">{mine ? t('Me') : p.displayName}</span>
            {under?.(p)}
          </div>
        )
      })}
      <button className="moment-all" onClick={() => goTo('moments')}>
        {t('All moments')} ›
      </button>

      {watching && watchingList.length > 0 && (
        <MomentViewer
          space={space}
          owner={watching}
          moments={watchingList}
          start={watching === space.me ? 0 : startIndex(watchingList, mySeen)}
          seenItem={seen.data?.find((s) => s.owner === space.me) ?? null}
          partnerSeenUpTo={partner ? seenUpTo(seen.data, partner.id) : ''}
          onClose={() => setWatching(null)}
          onChanged={reload}
        />
      )}
      {adding && <MomentComposer onClose={closeAdd} onPosted={reload} />}
    </section>
  )
}

export function Avatar({ member, latest }: { member: Member; latest: Item<MomentData> | null }) {
  const photo = usePhotoUrl(latest?.data.photoId)
  const avatars = useItems<AvatarData>('avatar')
  const face = hasAvatar(avatars.data, member.id) ? <AvatarFigure data={avatarOf(avatars.data, member.id)} full={false} /> : null
  if (photo) return <img className="moment-avatar" src={photo} alt="" />
  if (latest && !latest.data.photoId) {
    return (
      <span className={face ? 'moment-avatar words has-face' : 'moment-avatar words'} style={{ background: BACKGROUNDS[latest.data.bg] ?? BACKGROUNDS.rose }}>
        {face ?? 'Aa'}
      </span>
    )
  }
  // My cartoon avatar if I've made one, else my initial.
  return face ? <span className="moment-avatar has-face">{face}</span> : <span className="moment-avatar initial">{member.displayName.slice(0, 1).toUpperCase()}</span>
}

/** Green while my partner has the app open (like Instagram's active dot). */
export function OnlineDot({ member }: { member: string }) {
  const { online } = usePresence(member)
  if (!online) return null
  return <span className="online-dot" role="img" aria-label={t('Online')} title={t('Online')} />
}
