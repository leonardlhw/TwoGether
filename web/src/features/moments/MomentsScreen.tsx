import { useCallback, useState } from 'react'
import { formatDate, todayISO } from '../../lib/dates'
import { useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import { usePhotoUrl } from '../../lib/photos'
import type { Item, Space } from '../../lib/types'
import { MomentViewer } from './MomentViewer'
import { MomentComposer } from './MomentComposer'
import { BACKGROUNDS, DAY_MS, seenUpTo, type MomentData, type MomentSeenData } from './momentsLogic'

/** Every moment we've shared, newest first, by day (moments leave the top of Us after 24 hours, but stay here). */
export function MomentsScreen({ space }: { space: Space }) {
  const moments = useItems<MomentData>('moment')
  const seen = useItems<MomentSeenData>('moment_seen')
  const [open, setOpen] = useState<Item<MomentData> | null>(null)
  const [adding, setAdding] = useState(false)
  const closeAdd = useCallback(() => setAdding(false), [])
  const addButton = (
    <button className="button primary big moment-new" onClick={() => setAdding(true)}>
      📸 {t('New moment')}
    </button>
  )
  const composer = adding && <MomentComposer onClose={closeAdd} onPosted={moments.reload} />
  const list = [...(moments.data ?? [])].reverse()
  const partner = space.members.find((m) => m.id !== space.me)

  const days = new Map<string, Item<MomentData>[]>()
  for (const m of list) {
    const d = todayISO(new Date(m.createdAt))
    days.set(d, [...(days.get(d) ?? []), m])
  }

  if (moments.data && list.length === 0) {
    return (
      <div className="stack">
        {addButton}
        <section className="card empty-state">
          <span className="empty-emoji" aria-hidden>
            📸
          </span>
          <p className="muted">{t('No moments yet. Tap + on Us to share what is happening right now.')}</p>
        </section>
        {composer}
      </div>
    )
  }

  return (
    <div className="stack">
      {addButton}
      {composer}
      {[...days.entries()].map(([day, items]) => (
        <section key={day} className="card">
          <h2>{formatDate(day)}</h2>
          <div className="moment-grid">
            {items.map((m) => (
              <Tile key={m.id} m={m} live={Date.now() - new Date(m.createdAt).getTime() < DAY_MS} name={m.owner === space.me ? t('Me') : (partner?.displayName ?? '')} onOpen={() => setOpen(m)} />
            ))}
          </div>
        </section>
      ))}
      {open && (
        <MomentViewer
          space={space}
          owner={open.owner}
          moments={[open]}
          start={0}
          seenItem={seen.data?.find((s) => s.owner === space.me) ?? null}
          partnerSeenUpTo={partner ? seenUpTo(seen.data, partner.id) : ''}
          onClose={() => setOpen(null)}
          onChanged={() => {
            moments.reload()
            seen.reload()
          }}
        />
      )}
    </div>
  )
}

function Tile({ m, name, live, onOpen }: { m: Item<MomentData>; name: string; live: boolean; onOpen: () => void }) {
  const photo = usePhotoUrl(m.data.photoId)
  return (
    <button className="moment-tile" onClick={onOpen} style={!m.data.photoId ? { background: BACKGROUNDS[m.data.bg] ?? BACKGROUNDS.rose } : undefined}>
      {photo ? <img src={photo} alt="" /> : !m.data.photoId && <span className="moment-tile-text">{m.data.text}</span>}
      <span className="moment-tile-who">
        {name}
        {live && ' · 🟢'}
      </span>
    </button>
  )
}
