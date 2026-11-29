import { useCallback, useRef, useState, type FormEvent } from 'react'
import { Field } from '../../components/Field'
import { Sheet } from '../../components/Sheet'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { formatDate, timeAgo, todayISO } from '../../lib/dates'
import { useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import { shrinkImage, usePhotoUrl } from '../../lib/photos'
import type { Item, Space } from '../../lib/types'
import { CARE, careFor, petAge, SPECIES, speciesEmoji, type PetCareData, type PetData, type PetPhotoData } from './pets'

export function PetsScreen({ space }: { space: Space }) {
  const pets = useItems<PetData>('pet')
  const care = useItems<PetCareData>('pet_care', 300)
  const [openId, setOpenId] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const closeAdd = useCallback(() => setAdding(false), [])
  const list = pets.data ?? []
  const open = list.find((p) => p.id === openId)

  if (open) {
    return <PetDetail pet={open} space={space} care={care.data ?? []} onBack={() => setOpenId(null)} onChange={() => { pets.reload(); care.reload() }} />
  }

  return (
    <>
      {list.length === 0 && pets.data && (
        <section className="card empty-state">
          <p className="empty-emoji" aria-hidden>
            🐾
          </p>
          <p>{t('Add your pet to keep its photos and who fed or walked it last.')}</p>
        </section>
      )}
      {list.map((pet) => {
        const last = (care.data ?? []).find((c) => c.data.petId === pet.id)
        return (
          <button key={pet.id} className="card pet-card" onClick={() => setOpenId(pet.id)}>
            <PetAvatar pet={pet.data} size={64} />
            <div>
              <p className="pet-name">{pet.data.name}</p>
              <p className="muted small">
                {t(pet.data.species)}
                {pet.data.birthday && ` · ${ageText(pet.data.birthday)}`}
              </p>
              {last && (
                <p className="small">
                  {careFor(last.data.type).emoji} {t(careFor(last.data.type).label)} · {timeAgo(last.createdAt)} · {who(space, last.owner)}
                </p>
              )}
            </div>
            <span className="chevron" aria-hidden>
              ›
            </span>
          </button>
        )
      })}
      <button className="button primary" onClick={() => setAdding(true)}>
        {t('+ Add a pet')}
      </button>
      {adding && (
        <Sheet title={t('Add a pet')} onClose={closeAdd}>
          <PetForm
            onSaved={() => {
              setAdding(false)
              pets.reload()
            }}
          />
        </Sheet>
      )}
    </>
  )
}

function who(space: Space, id: string) {
  return id === space.me ? t('Me') : (space.members.find((m) => m.id === id)?.displayName ?? '?')
}

function ageText(birthday: string) {
  const { years, months } = petAge(birthday, todayISO())
  if (years === 0) return t('{n} months old', { n: months })
  return months ? t('{y} y {m} m old', { y: years, m: months }) : t('{y} years old', { y: years })
}

function PetAvatar({ pet, size }: { pet: PetData; size: number }) {
  const url = usePhotoUrl(pet.photoId)
  return url ? (
    <img className="pet-avatar" src={url} width={size} height={size} alt={pet.name} />
  ) : (
    <span className="pet-avatar emoji" style={{ width: size, height: size, fontSize: size * 0.55 }} aria-hidden>
      {speciesEmoji(pet.species)}
    </span>
  )
}

/** Picks a photo from the phone (camera or library), shrinks it, uploads it, and returns its id. */
function usePhotoPicker(onPicked: (photoId: string) => void) {
  const input = useRef<HTMLInputElement>(null)
  const { busy, error, run } = useSubmit()
  const element = (
    <input
      ref={input}
      type="file"
      accept="image/*"
      hidden
      onChange={async (e) => {
        const file = e.target.files?.[0]
        e.target.value = ''
        if (!file) return
        await run(async () => onPicked(await api.uploadPhoto(await shrinkImage(file))))
      }}
    />
  )
  return { pick: () => input.current?.click(), busy, error, element }
}

function PetForm({ pet, onSaved }: { pet?: Item<PetData>; onSaved: () => void }) {
  const [name, setName] = useState(pet?.data.name ?? '')
  const [species, setSpecies] = useState(pet?.data.species ?? 'Dog')
  const [birthday, setBirthday] = useState(pet?.data.birthday ?? '')
  const [photoId, setPhotoId] = useState<string | null>(pet?.data.photoId ?? null)
  const photo = usePhotoPicker(setPhotoId)
  const preview = usePhotoUrl(photoId)
  const { busy, error, run } = useSubmit()

  async function save(e: FormEvent) {
    e.preventDefault()
    const data: PetData = { name: name.trim(), species, birthday: birthday || null, photoId, nextVet: pet?.data.nextVet ?? null }
    if (await run(() => (pet ? api.updateItem(pet.id, data) : api.addItem('pet', data)))) onSaved()
  }

  return (
    <form className="form" onSubmit={save}>
      <div className="photo-pick">
        {preview ? <img src={preview} alt="" /> : <span aria-hidden>{speciesEmoji(species)}</span>}
        <button type="button" className="button small" onClick={photo.pick} disabled={photo.busy}>
          {photo.busy ? t('Uploading…') : photoId ? t('Change photo') : t('Add photo')}
        </button>
        {photo.element}
      </div>
      {photo.error && <p className="error">{photo.error}</p>}
      <Field label={t('Name')} value={name} onChange={(e) => setName(e.target.value)} required maxLength={30} placeholder={t('Mochi')} />
      <div className="field">
        <span className="field-label">{t('Type')}</span>
        <div className="chips">
          {SPECIES.map((s) => (
            <button type="button" key={s.value} className={s.value === species ? 'chip selected' : 'chip'} onClick={() => setSpecies(s.value)}>
              {s.emoji} {t(s.value)}
            </button>
          ))}
        </div>
      </div>
      <Field label={t('Birthday (optional)')} type="date" value={birthday} onChange={(e) => setBirthday(e.target.value)} max={todayISO()} />
      {error && <p className="error">{error}</p>}
      <button className="button primary" disabled={busy || photo.busy}>
        {busy ? t('Saving…') : t('Save')}
      </button>
    </form>
  )
}

function PetDetail(props: { pet: Item<PetData>; space: Space; care: Item<PetCareData>[]; onBack: () => void; onChange: () => void }) {
  const { pet, space } = props
  const photos = useItems<PetPhotoData>('pet_photo')
  const [editing, setEditing] = useState(false)
  const [viewing, setViewing] = useState<string | null>(null)
  const [logged, setLogged] = useState<string | null>(null)
  const [nextVet, setNextVet] = useState(pet.data.nextVet ?? '')
  const closeEdit = useCallback(() => setEditing(false), [])
  const closeView = useCallback(() => setViewing(null), [])
  const { busy, error, run } = useSubmit()
  const history = props.care.filter((c) => c.data.petId === pet.id)
  const gallery = (photos.data ?? []).filter((p) => p.data.petId === pet.id).reverse()
  const picker = usePhotoPicker(async (photoId) => {
    await api.addItem<PetPhotoData>('pet_photo', { petId: pet.id, photoId })
    photos.reload()
  })

  async function log(type: string) {
    if (await run(() => api.addItem<PetCareData>('pet_care', { petId: pet.id, type }))) {
      setLogged(type)
      setTimeout(() => setLogged(null), 1500)
      props.onChange()
    }
  }

  async function saveVet(value: string) {
    setNextVet(value)
    if (await run(() => api.updateItem(pet.id, { ...pet.data, nextVet: value || null }))) props.onChange()
  }

  async function removePet() {
    if (!window.confirm(t('Delete {name} and all its photos and care history?', { name: pet.data.name }))) return
    await run(async () => {
      for (const c of history) await api.removeItem(c.id)
      for (const p of gallery) {
        await api.removeItem(p.id)
        await api.removePhoto(p.data.photoId).catch(() => {})
      }
      if (pet.data.photoId) await api.removePhoto(pet.data.photoId).catch(() => {})
      await api.removeItem(pet.id)
    })
    props.onChange()
    props.onBack()
  }

  return (
    <>
      <button className="back-link" onClick={props.onBack}>
        ‹ {t('All pets')}
      </button>

      <section className="card pet-hero">
        <PetAvatar pet={pet.data} size={120} />
        <h2>{pet.data.name}</h2>
        <p className="muted small">
          {speciesEmoji(pet.data.species)} {t(pet.data.species)}
          {pet.data.birthday && ` · ${ageText(pet.data.birthday)} · ${t('born {date}', { date: formatDate(pet.data.birthday) })}`}
        </p>
        <button className="button small" onClick={() => setEditing(true)}>
          {t('Edit')}
        </button>
      </section>

      <section className="card">
        <h2>{t('Just did')}</h2>
        <div className="care-grid">
          {CARE.map((c) => (
            <button key={c.type} className={logged === c.type ? 'care-button done' : 'care-button'} onClick={() => log(c.type)} disabled={busy}>
              <span aria-hidden>{logged === c.type ? '✅' : c.emoji}</span>
              {t(c.label)}
            </button>
          ))}
        </div>
        {error && <p className="error">{error}</p>}
      </section>

      <section className="card form">
        <h2>{t('Next vet visit')}</h2>
        <Field label={t('Date')} type="date" value={nextVet} onChange={(e) => saveVet(e.target.value)} hint={t('Shows in Coming up for both of us')} />
      </section>

      <section className="card">
        <div className="card-head">
          <h2>{t('Photos')}</h2>
          <button className="button small" onClick={picker.pick} disabled={picker.busy}>
            {picker.busy ? t('Uploading…') : t('+ Add photo')}
          </button>
          {picker.element}
        </div>
        {picker.error && <p className="error">{picker.error}</p>}
        {gallery.length === 0 ? (
          <p className="muted small">{t('No photos yet.')}</p>
        ) : (
          <div className="gallery">
            {gallery.map((p) => (
              <GalleryPhoto key={p.id} photoId={p.data.photoId} onOpen={() => setViewing(p.data.photoId)} />
            ))}
          </div>
        )}
      </section>

      <section className="card">
        <h2>{t('Care history')}</h2>
        {history.length === 0 ? (
          <p className="muted small">{t('Nothing logged yet.')}</p>
        ) : (
          <ul className="list">
            {history.slice(0, 20).map((c) => {
              const kind = careFor(c.data.type)
              return (
                <li key={c.id}>
                  <span className="history-face" aria-hidden>
                    {kind.emoji}
                  </span>
                  <div>
                    <p>
                      {t(kind.label)} · {who(space, c.owner)}
                    </p>
                  </div>
                  <span className="muted small nowrap">{timeAgo(c.createdAt)}</span>
                  <button className="icon-button" aria-label={t('Delete')} onClick={() => run(() => api.removeItem(c.id)).then(props.onChange)}>
                    ×
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <button className="button danger" onClick={removePet} disabled={busy}>
        {t('Delete {name}', { name: pet.data.name })}
      </button>

      {editing && (
        <Sheet title={t('Edit {name}', { name: pet.data.name })} onClose={closeEdit}>
          <PetForm
            pet={pet}
            onSaved={() => {
              setEditing(false)
              props.onChange()
            }}
          />
        </Sheet>
      )}
      {viewing && <PhotoViewer photoId={viewing} onClose={closeView} />}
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

function PhotoViewer({ photoId, onClose }: { photoId: string; onClose: () => void }) {
  const url = usePhotoUrl(photoId)
  return (
    <div className="viewer" onClick={onClose} role="dialog" aria-label={t('Photo')}>
      {url && <img src={url} alt="" />}
      <button className="viewer-close" aria-label={t('Close sheet')}>
        ×
      </button>
    </div>
  )
}
