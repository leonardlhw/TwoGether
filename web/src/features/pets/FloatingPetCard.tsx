import { useRef, useState } from 'react'
import { usePhotoPicker } from '../../components/PhotoPicker'
import { Segmented } from '../../components/Segmented'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import { usePhotoUrl } from '../../lib/photos'
import { canRecord, formatSeconds, useRecorder } from '../../lib/recorder'
import type { Space } from '../../lib/types'
import { floatingSettings, OWN, playSpeciesSound, resetPetPositions, type FloatingPetData, type FloatingSettings } from './FloatingPet'
import { SPECIES, type PetData } from './pets'

interface Row {
  id: string
  name: string
  species: string
  photoId: string | null
}

/** In Pets, shared by both of us: every pet floats; per pet, show or hide it, give it my own picture, or record its sound. */
export function FloatingPetCard({ space }: { space: Space }) {
  const settings = useItems<FloatingPetData>('floating_pet')
  const pets = useItems<PetData>('pet')
  const { item, data } = floatingSettings(settings.data, space.me, pets.data)
  const { busy, error, run, setError } = useSubmit()
  const recorder = useRecorder()
  const [recordingFor, setRecordingFor] = useState<string | null>(null)
  const pickingFor = useRef<string>(OWN)

  const rows: Row[] = pets.data?.length
    ? pets.data.map((p) => ({ id: p.id, name: p.data.name, species: p.data.species, photoId: p.data.photoId }))
    : [{ id: OWN, name: t('My own picture'), species: 'Other', photoId: null }]

  // Always write the new shape, so older single-pet settings are converted on the first change.
  const save = (next: FloatingSettings) => {
    const body: FloatingPetData = { show: next.show, hidden: next.hidden, images: next.images, voices: next.voices }
    // Shared, so both phones show the same pets, pictures and sounds. (My older private setting becomes the shared one.)
    const canShare = item && (item.visibility === 'shared' || item.owner === space.me)
    return run(() => (canShare ? api.updateItem(item.id, body, 'shared') : api.addItem('floating_pet', body, 'shared'))).then(settings.reload)
  }
  const without = (map: Record<string, string>, id: string) => Object.fromEntries(Object.entries(map).filter(([k]) => k !== id))

  // PNG keeps a cut-out picture's transparent background.
  const picker = usePhotoPicker((ids) => save({ ...data, images: { ...data.images, [pickingFor.current]: ids[0] } }), { multiple: false, max: 400, type: 'image/png' })

  function pick(id: string) {
    pickingFor.current = id
    picker.pick()
  }

  async function record(id: string) {
    if (recorder.recording) {
      const clip = await recorder.stop()
      setRecordingFor(null)
      if (clip) await run(async () => save({ ...data, voices: { ...data.voices, [id]: await api.uploadPhoto(clip.blob) } }))
    } else if (await recorder.start()) {
      setRecordingFor(id)
    } else {
      setError(recorder.error === 'unsupported' ? t('This phone cannot record here.') : t('Please allow the microphone to record.'))
    }
  }

  function toggle(id: string) {
    const hidden = data.hidden.includes(id) ? data.hidden.filter((h) => h !== id) : [...data.hidden, id]
    save({ ...data, hidden })
  }

  function resetPosition() {
    resetPetPositions()
    location.reload()
  }

  return (
    <section className="card form">
      <h2>🐾 {t('Floating pets')}</h2>
      <p className="muted small">{t('They float on every screen. Drag them anywhere, tap one to hear it.')}</p>
      <p className="muted small">💞 {t('Shared: changes here show on both our phones.')}</p>
      <Segmented
        label={t('Floating pets')}
        value={data.show ? 'on' : 'off'}
        options={[{ value: 'on', label: t('Show') }, { value: 'off', label: t('Hide') }]}
        onChange={(v) => save({ ...data, show: v === 'on' })}
      />

      {data.show && (
        <>
          <ul className="list floater-list">
            {rows.map((r) => (
              <FloaterRow
                key={r.id}
                row={r}
                own={r.id === OWN}
                shown={!data.hidden.includes(r.id)}
                imageId={data.images[r.id] ?? null}
                voiceId={data.voices[r.id] ?? null}
                busy={busy || picker.busy}
                recording={recordingFor === r.id ? recorder.seconds : null}
                otherRecording={recorder.recording && recordingFor !== r.id}
                onToggle={() => toggle(r.id)}
                onPick={() => pick(r.id)}
                onRemoveImage={() => save({ ...data, images: without(data.images, r.id) })}
                onRecord={() => record(r.id)}
                onRemoveVoice={() => save({ ...data, voices: without(data.voices, r.id) })}
              />
            ))}
          </ul>
          {picker.element}
          {!pets.data?.length && <span className="field-hint">{t('Add a pet above, or upload your own picture.')}</span>}
          <span className="field-hint">{t('Tip: a PNG with a see-through background looks best.')}</span>
          <button className="button small" onClick={resetPosition}>
            ↺ {t('Move them back to the corner')}
          </button>
        </>
      )}
      {(error || picker.error) && <p className="error">{error ?? picker.error}</p>}
    </section>
  )
}

function FloaterRow(props: {
  row: Row
  own: boolean
  shown: boolean
  imageId: string | null
  voiceId: string | null
  busy: boolean
  recording: number | null
  otherRecording: boolean
  onToggle: () => void
  onPick: () => void
  onRemoveImage: () => void
  onRecord: () => void
  onRemoveVoice: () => void
}) {
  const { row } = props
  const image = usePhotoUrl(props.imageId ?? row.photoId)
  const voice = usePhotoUrl(props.voiceId)
  const emoji = SPECIES.find((s) => s.value === row.species)?.emoji ?? '🐾'

  function play() {
    if (voice) new Audio(voice).play().catch(() => {})
    else playSpeciesSound(row.species)
  }

  return (
    <li className={props.shown ? 'floater-row' : 'floater-row off'}>
      <div className="floater-head">
        <span className={props.imageId ? 'floater-avatar custom' : 'floater-avatar'}>{image ? <img src={image} alt="" /> : emoji}</span>
        <div className="floater-name">
          <strong>{row.name}</strong>
          <span className="muted small">
            {props.voiceId ? t('Your own recording') : t('A cute {species} sound', { species: t(row.species).toLowerCase() })}
          </span>
        </div>
        {!props.own && (
          <button className={props.shown ? 'chip selected' : 'chip'} onClick={props.onToggle} disabled={props.busy} aria-pressed={props.shown}>
            {props.shown ? t('Showing') : t('Hidden')}
          </button>
        )}
      </div>
      {props.shown && (
        <div className="row floater-actions">
          <button className="button small" onClick={play}>▶︎ {t('Play sound')}</button>
          <button className="button small" onClick={props.onPick} disabled={props.busy}>
            🖼 {props.imageId ? t('Change picture') : t('Upload picture')}
          </button>
          {props.imageId && (
            <button className="button small" onClick={props.onRemoveImage} disabled={props.busy}>
              {props.own ? t('Remove') : t('Use pet photo')}
            </button>
          )}
          {canRecord() && (
            <button className={props.recording !== null ? 'button small danger' : 'button small'} onClick={props.onRecord} disabled={props.busy || props.otherRecording}>
              {props.recording !== null ? `■ ${t('Stop')} ${formatSeconds(props.recording)}` : `🎤 ${props.voiceId ? t('Record again') : t('Record sound')}`}
            </button>
          )}
          {props.voiceId && props.recording === null && (
            <button className="button small" onClick={props.onRemoveVoice} disabled={props.busy}>
              {t('Use pet sound')}
            </button>
          )}
        </div>
      )}
    </li>
  )
}
