import { useCallback, useState } from 'react'
import { usePhotoPicker } from '../../components/PhotoPicker'
import { PhotoViewer } from '../../components/PhotoViewer'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { t } from '../../lib/i18n'
import { usePhotoUrl } from '../../lib/photos'
import type { Item } from '../../lib/types'
import type { PetData, PetPhotoData } from './pets'

/**
 * A pet's photos: add many at once, open one to swipe through them, save or share,
 * set one as the profile photo, delete one, or select several to delete together.
 */
export function PetGallery(props: { pet: Item<PetData>; photos: Item<PetPhotoData>[]; onChange: () => void }) {
  const { pet, photos } = props
  const [viewing, setViewing] = useState<number | null>(null)
  const [selecting, setSelecting] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const closeViewer = useCallback(() => setViewing(null), [])
  const { busy, error, run } = useSubmit()
  const picker = usePhotoPicker(async (ids) => {
    for (const photoId of ids) await api.addItem<PetPhotoData>('pet_photo', { petId: pet.id, photoId })
    props.onChange()
  })

  /** Deletes gallery entries, and their image unless it is also the profile photo. */
  async function remove(items: Item<PetPhotoData>[]) {
    await run(async () => {
      for (const item of items) {
        await api.removeItem(item.id)
        if (item.data.photoId !== pet.data.photoId) await api.removePhoto(item.data.photoId).catch(() => {})
      }
    })
    props.onChange()
  }

  async function setProfile(photoId: string) {
    await run(() => api.updateItem<PetData>(pet.id, { ...pet.data, photoId }))
    props.onChange()
  }

  function toggle(id: string) {
    setSelected((s) => {
      const next = new Set(s)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function stopSelecting() {
    setSelecting(false)
    setSelected(new Set())
  }

  async function deleteSelected() {
    const items = photos.filter((p) => selected.has(p.id))
    if (items.length && window.confirm(t('Delete {n} photo(s)?', { n: items.length }))) {
      await remove(items)
      stopSelecting()
    }
  }

  return (
    <section className="card">
      <div className="card-head">
        <h2>
          {t('Photos')} {photos.length > 0 && <span className="muted small">({photos.length})</span>}
        </h2>
        <div className="row">
          {photos.length > 0 &&
            (selecting ? (
              <button className="button small" onClick={stopSelecting}>
                {t('Cancel')}
              </button>
            ) : (
              <button className="button small" onClick={() => setSelecting(true)}>
                {t('Select')}
              </button>
            ))}
          {!selecting && (
            <button className="button small primary" onClick={picker.pick} disabled={picker.busy}>
              {picker.busy ? '…' : t('+ Add photos')}
            </button>
          )}
        </div>
        {picker.element}
      </div>

      {picker.status && <p className="small accent">{picker.status}</p>}
      {(picker.error || error) && <p className="error">{picker.error || error}</p>}

      {photos.length === 0 ? (
        <button className="gallery-empty" onClick={picker.pick} disabled={picker.busy}>
          <span aria-hidden>📷</span>
          {t('Add photos of {name}. You can choose several at once.', { name: pet.data.name })}
        </button>
      ) : (
        <div className="gallery">
          {photos.map((p, i) => (
            <Thumb
              key={p.id}
              photoId={p.data.photoId}
              isProfile={p.data.photoId === pet.data.photoId}
              selecting={selecting}
              selected={selected.has(p.id)}
              onTap={() => (selecting ? toggle(p.id) : setViewing(i))}
            />
          ))}
        </div>
      )}

      {selecting && (
        <div className="select-bar">
          <span className="small">{t('{n} selected', { n: selected.size })}</span>
          <button className="button small" onClick={() => setSelected(selected.size === photos.length ? new Set() : new Set(photos.map((p) => p.id)))}>
            {selected.size === photos.length ? t('Clear') : t('Select all')}
          </button>
          <button className="button small danger" onClick={deleteSelected} disabled={busy || selected.size === 0}>
            🗑 {t('Delete')}
          </button>
        </div>
      )}

      {viewing !== null && (
        <PhotoViewer
          photoIds={photos.map((p) => p.data.photoId)}
          start={viewing}
          onClose={closeViewer}
          actions={(photoId) => (
            <>
              {photoId !== pet.data.photoId ? (
                <button className="viewer-action" onClick={() => setProfile(photoId)} disabled={busy}>
                  ⭐ {t('Set as profile')}
                </button>
              ) : (
                <span className="viewer-action static">⭐ {t('Profile photo')}</span>
              )}
              <button
                className="viewer-action danger"
                disabled={busy}
                onClick={() => {
                  const item = photos.find((p) => p.data.photoId === photoId)
                  if (item && window.confirm(t('Delete this photo?'))) remove([item])
                }}
              >
                🗑 {t('Delete')}
              </button>
            </>
          )}
        />
      )}
    </section>
  )
}

function Thumb(props: { photoId: string; isProfile: boolean; selecting: boolean; selected: boolean; onTap: () => void }) {
  const url = usePhotoUrl(props.photoId)
  return (
    <button
      className={props.selected ? 'gallery-item picked' : 'gallery-item'}
      onClick={props.onTap}
      aria-label={t('Open photo')}
      aria-pressed={props.selecting ? props.selected : undefined}
    >
      {url ? <img src={url} alt="" loading="lazy" /> : <span className="gallery-loading" />}
      {props.isProfile && <span className="thumb-badge">⭐</span>}
      {props.selecting && <span className={props.selected ? 'thumb-check on' : 'thumb-check'}>{props.selected ? '✓' : ''}</span>}
    </button>
  )
}
