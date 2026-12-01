import { removeWithUndo } from '../../lib/toast'
import { useCallback, useState, type FormEvent } from 'react'
import { floatText } from '../../lib/motion'
import { Field } from '../../components/Field'
import { Sheet } from '../../components/Sheet'
import { usePhotoPicker } from '../../components/PhotoPicker'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { timeAgo, todayISO } from '../../lib/dates'
import { useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import { usePhotoUrl } from '../../lib/photos'
import type { Item, Space } from '../../lib/types'
import { FloatingPetCard } from './FloatingPetCard'
import { PetGallery } from './PetGallery'
import { PetIdCard } from './PetIdCard'
import { CARE, careFor, SPECIES, speciesEmoji, type PetCareData, type PetData, type PetPhotoData } from './pets'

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
          <button key={pet.id} className="pet-id-button" onClick={() => setOpenId(pet.id)} aria-label={pet.data.name}>
            <PetIdCard pet={pet} space={space} compact />
            {last && (
              <p className="pet-last small">
                {careFor(last.data.type).emoji} {t(careFor(last.data.type).label)} · {timeAgo(last.createdAt)} · {who(space, last.owner)}
              </p>
            )}
          </button>
        )
      })}
      <button className="button primary" onClick={() => setAdding(true)}>
        {t('+ Add a pet')}
      </button>
      <FloatingPetCard space={space} />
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




function PetForm({ pet, onSaved }: { pet?: Item<PetData>; onSaved: () => void }) {
  const [name, setName] = useState(pet?.data.name ?? '')
  const [species, setSpecies] = useState(pet?.data.species ?? 'Dog')
  const [birthday, setBirthday] = useState(pet?.data.birthday ?? '')
  const [photoId, setPhotoId] = useState<string | null>(pet?.data.photoId ?? null)
  const photo = usePhotoPicker((ids) => setPhotoId(ids[0]), { multiple: false })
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
  const [logged, setLogged] = useState<string | null>(null)
  const [nextVet, setNextVet] = useState(pet.data.nextVet ?? '')
  const [planningVet, setPlanningVet] = useState(false)
  const closeEdit = useCallback(() => setEditing(false), [])
  const { busy, error, run } = useSubmit()
  const history = props.care.filter((c) => c.data.petId === pet.id)
  const gallery = (photos.data ?? []).filter((p) => p.data.petId === pet.id).reverse()

  async function log(type: string, el?: Element | null) {
    if (await run(() => api.addItem<PetCareData>('pet_care', { petId: pet.id, type }))) {
      floatText(CARE.find((c) => c.type === type)?.emoji ?? '✅', el)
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
    // The pet first; then its history and photos (if that fails half way, nothing is left broken).
    const ok = await run(async () => {
      await api.removeItem(pet.id)
      for (const c of history) await api.removeItem(c.id).catch(() => {})
      for (const p of gallery) {
        await api.removeItem(p.id).catch(() => {})
        await api.removePhoto(p.data.photoId).catch(() => {})
      }
      if (pet.data.photoId) await api.removePhoto(pet.data.photoId).catch(() => {})
    })
    if (!ok) return
    props.onChange()
    props.onBack()
  }

  return (
    <>
      <button className="back-link" onClick={props.onBack}>
        ‹ {t('All pets')}
      </button>

      <PetIdCard pet={pet} space={space} />
      <button className="button small edit-pet" onClick={() => setEditing(true)}>
        ✏️ {t('Edit')}
      </button>

      <section className="card">
        <h2>{t('Just did')}</h2>
        <div className="care-grid">
          {CARE.map((c) => (
            <button key={c.type} className={logged === c.type ? 'care-button done' : 'care-button'} onClick={(e) => log(c.type, e.currentTarget)} disabled={busy}>
              <span aria-hidden>{logged === c.type ? '✅' : c.emoji}</span>
              {t(c.label)}
            </button>
          ))}
        </div>
        {error && <p className="error">{error}</p>}
      </section>

      <section className="card form">
        <div className="card-head">
          <h2>{t('Next vet visit')}</h2>
          <span className="muted small">{t('Optional')}</span>
        </div>
        {nextVet || planningVet ? (
          <>
            <Field label={t('Date')} type="date" value={nextVet} onChange={(e) => saveVet(e.target.value)} hint={t('Shows in Coming up for both of us')} />
            <button className="button small" onClick={() => { setPlanningVet(false); saveVet('') }} disabled={busy}>
              {t('No visit planned')}
            </button>
          </>
        ) : (
          <div className="row center">
            <p className="muted small">{t('No visit planned.')}</p>
            <button className="button small" onClick={() => setPlanningVet(true)}>
              + {t('Plan a visit')}
            </button>
          </div>
        )}
      </section>

      <PetGallery pet={pet} photos={gallery} onChange={() => { photos.reload(); props.onChange() }} />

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
                  <button className="icon-button" aria-label={t('Delete')} onClick={() => removeWithUndo(c, t(kind.label), props.onChange)}>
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
    </>
  )
}


