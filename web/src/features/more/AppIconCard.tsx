import { showToast } from '../../lib/toast'
import { useMemo, useRef, useState } from 'react'
import { drawIcon, ICONS, loadIcon, saveIcon, type IconChoice } from '../../lib/appIcon'
import { api } from '../../lib/api'
import { useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import { myPrefs, savePrefs, type PrefsData } from '../../lib/prefs'
import { celebrate } from '../../lib/motion'

/** Choose the home screen icon: a few designs, or one of our own photos. */
export function AppIconCard({ me }: { me: string }) {
  const prefs = useItems<PrefsData>('prefs')
  const [choice, setChoice] = useState<IconChoice>(loadIcon)
  const [changed, setChanged] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const previews = useMemo(() => Object.fromEntries(ICONS.map((i) => [i.id, i.id === 'default' ? '/apple-touch-icon.png' : drawIcon(i, 120)])), [])

  function pick(next: IconChoice, el?: Element) {
    setChoice(next)
    saveIcon(next)
    setChanged(true)
    celebrate(['✨'], el, 8)
    // Remember it on my account too, so Safari shows it when I add the app to the Home Screen.
    const item = myPrefs(prefs.data, me)
    savePrefs(item, { tz: item?.data.tz ?? Intl.DateTimeFormat().resolvedOptions().timeZone, ...item?.data, appIcon: { id: next.id, photoId: next.photoId ?? null } })
      .then(prefs.reload)
      .catch(() => showToast(t('Couldn’t save it to your account. Safari may still show the old icon.')))
  }

  /** Crops the middle square of a photo to 180×180 (what iPhone uses for the icon). */
  async function usePhoto(file: File) {
    setError(null)
    try {
      const bitmap = await createImageBitmap(file)
      const side = Math.min(bitmap.width, bitmap.height)
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 180
      canvas.getContext('2d')!.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 180, 180)
      bitmap.close()
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('empty'))), 'image/jpeg', 0.9))
      const photoId = await api.uploadPhoto(blob)
      pick({ id: 'photo', photo: canvas.toDataURL('image/jpeg', 0.9), photoId })
    } catch {
      setError(t('Could not read that photo'))
    }
  }

  return (
    <section className="card form">
      <h2>{t('App icon')}</h2>
      <div className="icon-grid" role="radiogroup" aria-label={t('App icon')}>
        {ICONS.map((i) => (
          <button key={i.id} role="radio" aria-checked={choice.id === i.id} className="icon-option" onClick={(e) => pick({ id: i.id }, e.currentTarget)}>
            <img src={previews[i.id]} alt="" />
            <span>{t(i.label)}</span>
          </button>
        ))}
        <button role="radio" aria-checked={choice.id === 'photo'} className="icon-option" onClick={() => fileInput.current?.click()}>
          {choice.id === 'photo' && choice.photo ? <img src={choice.photo} alt="" /> : <span className="icon-photo">📷</span>}
          <span>{t('Our photo')}</span>
        </button>
      </div>
      <input ref={fileInput} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) usePhoto(f) }} />
      {error && <p className="error">{error}</p>}
      {/* Always shown, so we know what to do after picking (iPhone only reads the icon when the app is added). */}
      <div className={changed ? 'icon-steps changed' : 'icon-steps'}>
        <p>
          <strong>{changed ? `✨ ${t('Icon picked! Now on your iPhone:')}` : t('To see the new icon on your iPhone:')}</strong>
        </p>
        <ol>
          <li>{t('Delete TwoGether from the Home Screen. Your data stays on the server.')}</li>
          <li>{t('Open the site in Safari, sign in, then tap Share → Add to Home Screen.')}</li>
          <li>{t('Sign in once more in the new app.')}</li>
        </ol>
      </div>
    </section>
  )
}
