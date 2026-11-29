import { usePhotoPicker } from '../../components/PhotoPicker'
import { Segmented } from '../../components/Segmented'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import { usePhotoUrl } from '../../lib/photos'
import { canRecord, formatSeconds, useRecorder } from '../../lib/recorder'
import type { Space } from '../../lib/types'
import { floatingSettings, playSpeciesSound, type FloatingPetData } from '../pets/FloatingPet'
import { SPECIES, type PetData } from '../pets/pets'

/** Settings: show the floating pet, pick which pet (or my own picture), and its sound. */
export function FloatingPetCard({ space }: { space: Space }) {
  const settings = useItems<FloatingPetData>('floating_pet')
  const pets = useItems<PetData>('pet')
  const { item, data } = floatingSettings(settings.data, space.me)
  const { busy, error, run, setError } = useSubmit()
  const recorder = useRecorder()
  const image = usePhotoUrl(data.imageId)
  const voice = usePhotoUrl(data.voiceId)
  const chosen = pets.data?.find((p) => p.id === data.petId) ?? pets.data?.[0]

  const save = (patch: Partial<FloatingPetData>) =>
    run(() => (item ? api.updateItem(item.id, { ...data, ...patch }, 'private') : api.addItem('floating_pet', { ...data, ...patch }, 'private'))).then(settings.reload)

  // PNG keeps a cut-out picture's transparent background.
  const picker = usePhotoPicker((ids) => save({ imageId: ids[0] }), { multiple: false, max: 400, type: 'image/png' })

  async function record() {
    if (recorder.recording) {
      const clip = await recorder.stop()
      if (clip) await run(async () => save({ voiceId: await api.uploadPhoto(clip.blob) }))
    } else if (!(await recorder.start())) {
      setError(recorder.error === 'unsupported' ? t('This phone cannot record here.') : t('Please allow the microphone to record.'))
    }
  }

  function preview() {
    if (voice) new Audio(voice).play().catch(() => {})
    else playSpeciesSound(chosen?.data.species ?? 'Other')
  }

  function resetPosition() {
    try {
      localStorage.removeItem('twogether.petPos')
    } catch {
      // nothing saved
    }
    location.reload()
  }

  return (
    <section className="card form">
      <h2>🐾 {t('Floating pet')}</h2>
      <p className="muted small">{t('It floats on every screen. Drag it anywhere, tap it to hear it.')}</p>
      <Segmented
        label={t('Floating pet')}
        value={data.show ? 'on' : 'off'}
        options={[{ value: 'on', label: t('Show') }, { value: 'off', label: t('Hide') }]}
        onChange={(v) => save({ show: v === 'on' })}
      />

      {data.show && (
        <>
          <div className="field">
            <span className="field-label">{t('Picture')}</span>
            <div className="chips">
              {pets.data?.map((p) => (
                <button key={p.id} className={!data.imageId && chosen?.id === p.id ? 'chip selected' : 'chip'} onClick={() => save({ petId: p.id, imageId: null })} disabled={busy}>
                  {SPECIES.find((s) => s.value === p.data.species)?.emoji ?? '🐾'} {p.data.name}
                </button>
              ))}
              <button className={data.imageId ? 'chip selected' : 'chip'} onClick={picker.pick} disabled={busy || picker.busy}>
                🖼 {picker.busy ? t('Uploading…') : data.imageId ? t('Change my picture') : t('Upload my own')}
              </button>
            </div>
            {picker.element}
            {image && (
              <div className="floating-preview">
                <img src={image} alt="" />
                <button className="button small" onClick={() => save({ imageId: null })} disabled={busy}>
                  {t('Use a pet photo instead')}
                </button>
              </div>
            )}
            {!pets.data?.length && !data.imageId && <span className="field-hint">{t('Add a pet in Pets, or upload your own picture.')}</span>}
            <span className="field-hint">{t('Tip: a PNG with a see-through background looks best.')}</span>
          </div>

          <div className="field">
            <span className="field-label">{t('Sound')}</span>
            <p className="muted small">{data.voiceId ? t('Your own recording') : t('A cute {species} sound', { species: t(chosen?.data.species ?? 'Other') })}</p>
            <div className="row">
              <button className="button small" onClick={preview}>▶︎ {t('Play sound')}</button>
              {canRecord() && (
                <button className={recorder.recording ? 'button small danger' : 'button small'} onClick={record} disabled={busy}>
                  {recorder.recording ? `■ ${t('Stop')} ${formatSeconds(recorder.seconds)}` : `🎤 ${data.voiceId ? t('Record again') : t('Record my own')}`}
                </button>
              )}
              {data.voiceId && !recorder.recording && (
                <button className="button small" onClick={() => save({ voiceId: null })} disabled={busy}>
                  {t('Use pet sound')}
                </button>
              )}
            </div>
          </div>

          <button className="button small" onClick={resetPosition}>
            ↺ {t('Move it back to the corner')}
          </button>
        </>
      )}
      {(error || picker.error) && <p className="error">{error ?? picker.error}</p>}
    </section>
  )
}
