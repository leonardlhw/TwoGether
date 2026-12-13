import { useState } from 'react'
import { PhotoViewer } from '../../components/PhotoViewer'
import { useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import { usePhotoUrl } from '../../lib/photos'
import type { ISODate, Item } from '../../lib/types'

type Any = Record<string, unknown>

/** Photos we shared on this day in earlier years (chat, moments, meals, pets), grouped by how long ago. */
export function onThisDayPhotos(sources: { items: Item<Any>[] | null; day?: (i: Item<Any>) => string }[], today: ISODate): { years: number; ids: string[] }[] {
  const md = today.slice(5)
  const year = Number(today.slice(0, 4))
  const byYears = new Map<number, string[]>()
  for (const { items, day } of sources) {
    for (const i of items ?? []) {
      const d = i.data
      const ids = Array.isArray(d.photoIds) && d.photoIds.length ? (d.photoIds as string[]) : typeof d.photoId === 'string' ? [d.photoId] : []
      if (d.viewOnce || !ids.length) continue
      const when = day?.(i) ?? localDay(i.createdAt)
      if (when.slice(5) !== md) continue
      const years = year - Number(when.slice(0, 4))
      if (years < 1) continue
      byYears.set(years, [...(byYears.get(years) ?? []), ...ids])
    }
  }
  return [...byYears.entries()].sort((a, b) => a[0] - b[0]).map(([years, ids]) => ({ years, ids }))
}

function localDay(iso: string): string {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** On Us: "1 year ago today" with that day's photos. Hidden when there are none. */
export function OnThisDayPhotos({ today }: { today: ISODate }) {
  const chat = useItems<Any>('chat')
  const moments = useItems<Any>('moment')
  const meals = useItems<Any>('meal_log')
  const pets = useItems<Any>('pet_photo')
  const [viewing, setViewing] = useState<{ ids: string[]; i: number } | null>(null)
  const mealDay = (i: Item<Any>) => (typeof i.data.date === 'string' ? i.data.date : localDay(i.createdAt))
  const groups = onThisDayPhotos([{ items: chat.data }, { items: moments.data }, { items: meals.data, day: mealDay }, { items: pets.data }], today)
  if (!groups.length) return null
  return (
    <>
      {groups.map((g) => (
        <section key={g.years} className="card on-this-day">
          <p className="eyebrow">📅 {g.years === 1 ? t('1 year ago today') : t('{n} years ago today', { n: g.years })}</p>
          <div className="on-this-day-photos">
            {g.ids.slice(0, 6).map((id, i) => (
              <Thumb key={id} id={id} more={i === 5 && g.ids.length > 6 ? g.ids.length - 6 : 0} onOpen={() => setViewing({ ids: g.ids, i })} />
            ))}
          </div>
        </section>
      ))}
      {viewing && <PhotoViewer photoIds={viewing.ids} start={viewing.i} onClose={() => setViewing(null)} />}
    </>
  )
}

function Thumb({ id, more, onOpen }: { id: string; more: number; onOpen: () => void }) {
  const url = usePhotoUrl(id)
  return (
    <button className="on-this-day-photo" onClick={onOpen} aria-label={t('Open photo')} style={url ? { backgroundImage: `url(${url})` } : undefined}>
      {more > 0 && <span>+{more}</span>}
    </button>
  )
}
