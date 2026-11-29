import { useRef, useState } from 'react'
import { Segmented } from '../../components/Segmented'
import { playSound, setSoundsOn, soundsOn } from '../../lib/sound'
import { t } from '../../lib/i18n'
import { shrinkImage } from '../../lib/photos'
import { ACCENTS, BACKGROUNDS, loadBackgroundImage, loadTheme, saveBackgroundImage, saveTheme, type Background, type Theme } from '../../lib/theme'

export const BG_LABELS: Record<Background, string> = {
  none: 'Plain',
  gradient: 'Glow',
  hearts: 'Hearts',
  dots: 'Dots',
  stars: 'Stars',
  image: 'My photo',
}

/** Light/dark, colour theme and background for this phone. Changes apply straight away. */
export function AppearanceCard() {
  const [sounds, setSounds] = useState(soundsOn)
  const [theme, setTheme] = useState<Theme>(loadTheme)
  const [hasImage, setHasImage] = useState(() => !!loadBackgroundImage())
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  function update(patch: Partial<Theme>) {
    const next = { ...theme, ...patch }
    setTheme(next)
    saveTheme(next)
  }

  async function pickImage(file: File) {
    setError(null)
    setBusy(true)
    try {
      await saveBackgroundImage(await shrinkImage(file, 1080, 0.72))
      setHasImage(true)
      update({ background: 'image' })
    } catch {
      setError(t("Couldn't use that photo. Try a smaller one."))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="card form">
      <h2>{t('Appearance')}</h2>

      <div className="field">
        <span className="field-label">{t('Mode')}</span>
        <Segmented
          label={t('Mode')}
          value={theme.mode}
          onChange={(mode) => update({ mode })}
          options={[
            { value: 'system', label: t('Auto') },
            { value: 'light', label: t('Light') },
            { value: 'dark', label: t('Dark') },
            { value: 'night', label: `🌙 ${t('Night')}` },
          ]}
        />
        {theme.mode === 'night' && <span className="field-hint">{t('Light by day, dark from 10 pm to 7 am.')}</span>}
      </div>

      <div className="field">
        <span className="field-label">{t('Colour')}</span>
        <div className="swatches" role="radiogroup" aria-label={t('Colour')}>
          {ACCENTS.map((a) => (
            <button
              key={a.value}
              type="button"
              role="radio"
              aria-checked={theme.accent === a.value}
              aria-label={t(a.label)}
              title={t(a.label)}
              className="swatch-button"
              style={{ background: a.color }}
              onClick={() => update({ accent: a.value })}
            />
          ))}
        </div>
      </div>

      <div className="field">
        <span className="field-label">{t('Background')}</span>
        <div className="bg-options" role="radiogroup" aria-label={t('Background')}>
          {BACKGROUNDS.map((bg) => (
            <button
              key={bg}
              type="button"
              role="radio"
              aria-checked={theme.background === bg}
              className={`bg-option bg-preview-${bg}`}
              onClick={() => (bg === 'image' && !hasImage ? input.current?.click() : update({ background: bg }))}
              disabled={busy}
            >
              <span className="bg-sample" aria-hidden />
              {t(BG_LABELS[bg])}
            </button>
          ))}
        </div>
        <input ref={input} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) pickImage(f) }} />
        {hasImage && (
          <button type="button" className="button small" onClick={() => input.current?.click()} disabled={busy}>
            {busy ? t('Uploading…') : t('Choose another photo')}
          </button>
        )}
        {error && <p className="error">{error}</p>}
        <p className="field-hint">{t('Only changes this phone. Your partner can pick their own look.')}</p>
      </div>
      <div className="field">
        <span className="field-label">🔔 {t('Sounds')}</span>
        <Segmented
          label={t('Sounds')}
          value={sounds ? 'on' : 'off'}
          onChange={(v) => {
            setSoundsOn(v === 'on')
            setSounds(v === 'on')
            if (v === 'on') playSound('receive')
          }}
          options={[
            { value: 'on', label: t('On') },
            { value: 'off', label: t('Off') },
          ]}
        />
        <span className="field-hint">{t('Soft sounds for messages, love taps and celebrations.')}</span>
      </div>
    </section>
  )
}
