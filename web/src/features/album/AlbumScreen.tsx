import { Skeleton } from '../../components/Skeleton'
import { useState } from 'react'
import { PhotoViewer } from '../../components/PhotoViewer'
import { Segmented } from '../../components/Segmented'
import { todayISO } from '../../lib/dates'
import { useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import { usePhotoUrl } from '../../lib/photos'
import type { Item } from '../../lib/types'
import { monthLabel } from '../money/charts'

type Source = 'all' | 'chat' | 'moments' | 'memories' | 'meals' | 'pets'

interface Photo {
  id: string
  at: string
  source: Exclude<Source, 'all'>
}

type Any = Record<string, unknown>

/** Every photo we've shared, in one place: chat photos, moments, memories and our pets, month by month. */
export function AlbumScreen() {
  const chat = useItems<Any>('chat')
  const moments = useItems<Any>('moment')
  const memories = useItems<Any>('memory')
  const pets = useItems<Any>('pet_photo')
  const meals = useItems<Any>('meal_log')
  const [source, setSource] = useState<Source>('all')
  const [viewing, setViewing] = useState<number | null>(null)

  const s = (v: unknown) => (typeof v === 'string' ? v : null)
  const photos: Photo[] = []
  const add = (items: Item<Any>[] | null, src: Photo['source'], pick: (d: Any) => string[], at: (i: Item<Any>) => string = (i) => i.createdAt) =>
    (items ?? []).forEach((i) => pick(i.data).forEach((id) => photos.push({ id, at: at(i), source: src })))
  add(chat.data, 'chat', (d) => (d.viewOnce ? [] : [s(d.photoId)].filter(Boolean) as string[]))
  add(moments.data, 'moments', (d) => [s(d.photoId)].filter(Boolean) as string[])
  add(memories.data, 'memories', (d) => (Array.isArray(d.photoIds) ? (d.photoIds as string[]) : []), (i) => (s(i.data.date) ? `${i.data.date}T12:00:00` : i.createdAt))
  add(meals.data, 'meals', (d) => (Array.isArray(d.photoIds) && d.photoIds.length ? (d.photoIds as string[]) : ([s(d.photoId)].filter(Boolean) as string[])), (i) => (s(i.data.date) ? `${i.data.date}T12:00:00` : i.createdAt))
  add(pets.data, 'pets', (d) => [s(d.photoId)].filter(Boolean) as string[])

  const shown = photos.filter((p) => source === 'all' || p.source === source).sort((a, b) => b.at.localeCompare(a.at))
  const months = new Map<string, Photo[]>()
  for (const p of shown) {
    const m = todayISO(new Date(p.at)).slice(0, 7)
    months.set(m, [...(months.get(m) ?? []), p])
  }
  const loading = !chat.data || !moments.data || !memories.data || !pets.data || !meals.data

  return (
    <div className="stack">
      <Segmented
        label={t('Photos from')}
        value={source}
        onChange={setSource}
        options={[
          { value: 'all', label: t('All') },
          { value: 'chat', label: '💬' },
          { value: 'moments', label: '📸' },
          { value: 'memories', label: '💞' },
          { value: 'meals', label: '🍽️' },
          { value: 'pets', label: '🐾' },
        ]}
      />
      {loading && <Skeleton rows={4} card />}
      {!loading && shown.length === 0 && (
        <section className="card empty-state">
          <span className="empty-emoji" aria-hidden>
            🖼️
          </span>
          <p className="muted">{t('No photos here yet. Photos from chat, moments, memories, meals and pets all show up here.')}</p>
        </section>
      )}
      {[...months.entries()].map(([month, list]) => (
        <section key={month} className="card album-month">
          <h2>
            {monthLabel(month, true)} <span className="muted small">{list.length === 1 ? t('1 photo') : t('{n} photos', { n: list.length })}</span>
          </h2>
          <div className="album-grid">
            {list.map((p) => (
              <Thumb key={p.id + p.source} id={p.id} source={p.source} onOpen={() => setViewing(shown.indexOf(p))} />
            ))}
          </div>
        </section>
      ))}
      {viewing !== null && <PhotoViewer photoIds={shown.map((p) => p.id)} start={viewing} onClose={() => setViewing(null)} />}
    </div>
  )
}

const BADGE: Record<Photo['source'], string> = { chat: '💬', moments: '📸', memories: '💞', meals: '🍽️', pets: '🐾' }

function Thumb({ id, source, onOpen }: { id: string; source: Photo['source']; onOpen: () => void }) {
  const url = usePhotoUrl(id)
  return (
    <button className="album-thumb" onClick={onOpen} aria-label={t('Open photo')}>
      {url ? <img src={url} alt="" loading="lazy" /> : <span className="album-loading" />}
      <span className="album-badge" aria-hidden>
        {BADGE[source]}
      </span>
    </button>
  )
}
