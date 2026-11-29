import { useCallback, useRef, useState, type FormEvent } from 'react'
import { Field } from '../../components/Field'
import { Sheet } from '../../components/Sheet'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { formatLongDate, todayISO } from '../../lib/dates'
import { useItems } from '../../lib/hooks'
import { getLang, t } from '../../lib/i18n'
import { shrinkImage, usePhotoUrl } from '../../lib/photos'
import type { ISODate, Item } from '../../lib/types'

export interface MemoryData {
  title: string
  date: ISODate
  place: string
  note: string
  photoIds: string[]
}

const MAX_PHOTOS = 10

/** Memories from earlier years that happened on today's month and day. */
export function onThisDay(memories: Item<MemoryData>[], today: ISODate): Item<MemoryData>[] {
  const md = today.slice(5)
  return memories.filter((m) => m.data.date.slice(5) === md && m.data.date < today)
}

export function yearsAgo(date: ISODate, today: ISODate): number {
  return Number(today.slice(0, 4)) - Number(date.slice(0, 4))
}

function monthHeading(date: ISODate) {
  const [y, m] = date.split('-').map(Number)
  if (getLang() === 'zh') return `${y}年${m}月`
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en', { month: 'long', year: 'numeric', timeZone: 'UTC' })
}

export function MemoriesScreen() {
  const memories = useItems<MemoryData>('memory')
  const [adding, setAdding] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const closeAdd = useCallback(() => setAdding(false), [])
  const list = [...(memories.data ?? [])].sort((a, b) => b.data.date.localeCompare(a.data.date))
  const open = list.find((m) => m.id === openId)

  if (open) return <MemoryDetail memory={open} onBack={() => setOpenId(null)} onChange={memories.reload} />

  let lastMonth = ''
  return (
    <>
      <button className="button primary" onClick={() => setAdding(true)}>
        {t('+ Add a memory')}
      </button>
      {memories.data && list.length === 0 && (
        <section className="card empty-state">
          <p className="empty-emoji" aria-hidden>
            📸
          </p>
          <p>{t('Save your dates, trips and little moments here, with photos.')}</p>
        </section>
      )}
      <div className="timeline">
        {list.map((m) => {
          const month = m.data.date.slice(0, 7)
          const heading = month !== lastMonth
          lastMonth = month
          return (
            <div key={m.id}>
              {heading && <p className="timeline-month">{monthHeading(m.data.date)}</p>}
              <MemoryCard memory={m} onOpen={() => setOpenId(m.id)} />
            </div>
          )
        })}
      </div>
      {adding && (
        <Sheet title={t('Add a memory')} onClose={closeAdd}>
          <MemoryForm
            onSaved={() => {
              setAdding(false)
              memories.reload()
            }}
          />
        </Sheet>
      )}
    </>
  )
}

export function MemoryCard({ memory, onOpen, badge }: { memory: Item<MemoryData>; onOpen: () => void; badge?: string }) {
  const cover = usePhotoUrl(memory.data.photoIds[0])
  return (
    <button className="card memory-card" onClick={onOpen}>
      {memory.data.photoIds.length > 0 && (
        <div className="memory-cover">
          {cover ? <img src={cover} alt="" /> : <span className="gallery-loading" />}
          {memory.data.photoIds.length > 1 && <span className="memory-count">📷 {memory.data.photoIds.length}</span>}
        </div>
      )}
      <div className="memory-text">
        {badge && <p className="eyebrow accent">{badge}</p>}
        <p className="memory-title">{memory.data.title}</p>
        <p className="muted small">
          {formatLongDate(memory.data.date)}
          {memory.data.place && ` · 📍 ${memory.data.place}`}
        </p>
      </div>
    </button>
  )
}

function MemoryForm({ memory, onSaved }: { memory?: Item<MemoryData>; onSaved: () => void }) {
  const [title, setTitle] = useState(memory?.data.title ?? '')
  const [date, setDate] = useState(memory?.data.date ?? todayISO())
  const [place, setPlace] = useState(memory?.data.place ?? '')
  const [note, setNote] = useState(memory?.data.note ?? '')
  const [photoIds, setPhotoIds] = useState<string[]>(memory?.data.photoIds ?? [])
  const input = useRef<HTMLInputElement>(null)
  const upload = useSubmit()
  const { busy, error, run } = useSubmit()

  async function addPhotos(files: FileList) {
    const room = MAX_PHOTOS - photoIds.length
    await upload.run(async () => {
      for (const file of [...files].slice(0, room)) {
        const id = await api.uploadPhoto(await shrinkImage(file))
        setPhotoIds((ids) => [...ids, id])
      }
    })
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    const data: MemoryData = { title: title.trim(), date, place: place.trim(), note: note.trim(), photoIds }
    if (await run(() => (memory ? api.updateItem(memory.id, data) : api.addItem('memory', data)))) onSaved()
  }

  return (
    <form className="form" onSubmit={save}>
      <Field label={t('What happened')} value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={60} placeholder={t('Our first trip to Penang')} />
      <Field label={t('Date')} type="date" value={date} onChange={(e) => setDate(e.target.value)} required max={todayISO()} />
      <Field label={t('Place (optional)')} value={place} onChange={(e) => setPlace(e.target.value)} maxLength={60} placeholder={t('Batu Ferringhi beach')} />
      <label className="field">
        <span className="field-label">{t('Story (optional)')}</span>
        <textarea className="textarea" value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} rows={4} placeholder={t('What made it special…')} />
      </label>
      <div className="field">
        <span className="field-label">
          {t('Photos')} ({photoIds.length}/{MAX_PHOTOS})
        </span>
        <div className="gallery">
          {photoIds.map((id) => (
            <Thumb key={id} photoId={id} onRemove={() => setPhotoIds((ids) => ids.filter((x) => x !== id))} />
          ))}
          {photoIds.length < MAX_PHOTOS && (
            <button type="button" className="gallery-add" onClick={() => input.current?.click()} disabled={upload.busy}>
              {upload.busy ? '…' : '+'}
            </button>
          )}
        </div>
        <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => { if (e.target.files?.length) addPhotos(e.target.files); e.target.value = '' }} />
        {upload.error && <p className="error">{upload.error}</p>}
      </div>
      {error && <p className="error">{error}</p>}
      <button className="button primary" disabled={busy || upload.busy}>
        {busy ? t('Saving…') : t('Save')}
      </button>
    </form>
  )
}

function Thumb({ photoId, onRemove }: { photoId: string; onRemove: () => void }) {
  const url = usePhotoUrl(photoId)
  return (
    <div className="gallery-item thumb">
      {url ? <img src={url} alt="" /> : <span className="gallery-loading" />}
      <button type="button" className="thumb-remove" onClick={onRemove} aria-label={t('Remove photo')}>
        ×
      </button>
    </div>
  )
}

export function MemoryDetail({ memory, onBack, onChange }: { memory: Item<MemoryData>; onBack: () => void; onChange: () => void }) {
  const [editing, setEditing] = useState(false)
  const [viewing, setViewing] = useState<string | null>(null)
  const closeEdit = useCallback(() => setEditing(false), [])
  const { busy, error, run } = useSubmit()
  const today = todayISO()
  const ago = yearsAgo(memory.data.date, today)

  async function remove() {
    if (!window.confirm(t('Delete this memory and its photos?'))) return
    await run(async () => {
      for (const id of memory.data.photoIds) await api.removePhoto(id).catch(() => {})
      await api.removeItem(memory.id)
    })
    onChange()
    onBack()
  }

  return (
    <>
      <button className="back-link" onClick={onBack}>
        ‹ {t('All memories')}
      </button>
      <section className="card memory-detail">
        <p className="memory-title big">{memory.data.title}</p>
        <p className="muted small">
          {formatLongDate(memory.data.date)}
          {ago > 0 && ` · ${ago === 1 ? t('1 year ago') : t('{n} years ago', { n: ago })}`}
          {memory.data.place && ` · 📍 ${memory.data.place}`}
        </p>
        {memory.data.note && <p className="memory-note">{memory.data.note}</p>}
        {memory.data.photoIds.length > 0 && (
          <div className="gallery">
            {memory.data.photoIds.map((id) => (
              <GalleryPhoto key={id} photoId={id} onOpen={() => setViewing(id)} />
            ))}
          </div>
        )}
        <div className="row">
          <button className="button small" onClick={() => setEditing(true)}>
            {t('Edit')}
          </button>
          <button className="button small danger" onClick={remove} disabled={busy}>
            {t('Delete')}
          </button>
        </div>
        {error && <p className="error">{error}</p>}
      </section>
      {editing && (
        <Sheet title={t('Edit memory')} onClose={closeEdit}>
          <MemoryForm
            memory={memory}
            onSaved={() => {
              setEditing(false)
              onChange()
            }}
          />
        </Sheet>
      )}
      {viewing && (
        <div className="viewer" onClick={() => setViewing(null)} role="dialog" aria-label={t('Photo')}>
          <ViewerImage photoId={viewing} />
          <button className="viewer-close" aria-label={t('Close sheet')}>
            ×
          </button>
        </div>
      )}
    </>
  )
}

function GalleryPhoto({ photoId, onOpen }: { photoId: string; onOpen: () => void }) {
  const url = usePhotoUrl(photoId)
  return (
    <button className="gallery-item" onClick={onOpen} aria-label={t('Open photo')}>
      {url ? <img src={url} alt="" loading="lazy" /> : <span className="gallery-loading" />}
    </button>
  )
}

function ViewerImage({ photoId }: { photoId: string }) {
  const url = usePhotoUrl(photoId)
  return url ? <img src={url} alt="" /> : null
}
