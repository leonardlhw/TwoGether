import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useSpace } from '../../lib/hooks'
import { useShareDefault } from '../more/ShareToChatCard'
import { api } from '../../lib/api'
import { t } from '../../lib/i18n'
import { celebrate } from '../../lib/motion'
import { shrinkImage } from '../../lib/photos'
import { BACKGROUNDS, type MomentData } from './momentsLogic'

/** Share what's happening right now: a photo with a caption, or a few words on a colour. */
export function MomentComposer({ onClose, onPosted }: { onClose: () => void; onPosted: () => void }) {
  const fileInput = useRef<HTMLInputElement>(null)
  const [mode, setMode] = useState<'pick' | 'photo' | 'text'>('pick')
  const [file, setFile] = useState<Blob | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [caption, setCaption] = useState('')
  const [text, setText] = useState('')
  const [bg, setBg] = useState('rose')
  const [busy, setBusy] = useState(false)
  const me = useSpace().data?.me ?? ''
  const shareDefault = useShareDefault(me, 'shareMoments')
  const [shareChat, setShareChat] = useState<boolean | null>(null)
  const sharing = shareChat ?? shareDefault
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = overflow
    }
  }, [])
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview])

  async function choose(f: File) {
    try {
      const small = await shrinkImage(f, 1440, 0.82)
      setFile(small)
      setPreview(URL.createObjectURL(small))
      setMode('photo')
    } catch {
      setError(t('Could not read that photo'))
    }
  }

  async function post() {
    setBusy(true)
    setError(null)
    try {
      const data: MomentData =
        mode === 'photo' && file
          ? { photoId: await api.uploadPhoto(file), text: '', bg: '', caption: caption.trim() }
          : { photoId: null, text: text.trim(), bg, caption: '' }
      const posted = await api.addItem<MomentData>('moment', data)
      // Let my partner know in chat too: a little card they can tap to watch it (unless I said no).
      if (sharing) await api
        .addItem('chat', { moment: { id: posted.id, photoId: data.photoId, text: data.text, bg: data.bg, caption: data.caption } })
        .catch(() => {})
      celebrate(['📸', '✨', '💕'], null, 20)
      onPosted()
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : t('Something went wrong. Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  const keys = Object.keys(BACKGROUNDS)
  return createPortal(
    <div className="story composer-story" role="dialog" aria-modal="true" aria-label={t('New moment')}>
      <div className="story-card">
        <div className="story-top">
          <div className="story-head">
            <strong>{t('New moment')}</strong>
            <button className="story-close" onClick={onClose} aria-label={t('Close')}>
              ×
            </button>
          </div>
        </div>

        {mode === 'pick' && (
          <div className="moment-pick">
            <p>{t("What's happening right now?")}</p>
            <button className="moment-choice" onClick={() => fileInput.current?.click()}>
              <span aria-hidden>📷</span>
              {t('Photo')}
            </button>
            <button className="moment-choice" onClick={() => setMode('text')}>
              <span aria-hidden>Aa</span>
              {t('Words')}
            </button>
            <p className="muted small">{t('Moments disappear after 24 hours.')}</p>
          </div>
        )}

        {mode === 'photo' && preview && (
          <div className="story-media">
            <img className="story-bg" src={preview} alt="" aria-hidden />
            <img className="story-photo" src={preview} alt="" />
          </div>
        )}

        {mode === 'text' && (
          <div className="story-media">
            <div className="story-text" style={{ background: BACKGROUNDS[bg] }}>
              <textarea
                autoFocus
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={t('Type something…')}
                maxLength={200}
                aria-label={t('Type something…')}
              />
            </div>
          </div>
        )}

        <input ref={fileInput} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) choose(f) }} />

        {mode !== 'pick' && (
          <div className="story-bottom">
            {mode === 'text' && (
              <div className="moment-bgs" role="radiogroup" aria-label={t('Colour')}>
                {keys.map((k) => (
                  <button key={k} role="radio" aria-checked={bg === k} aria-label={k} style={{ background: BACKGROUNDS[k] }} onClick={() => setBg(k)} />
                ))}
              </div>
            )}
            {mode === 'photo' && (
              <input
                className="moment-caption"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder={t('Add a caption…')}
                aria-label={t('Add a caption…')}
                maxLength={150}
              />
            )}
            <label className="moment-share">
              <input type="checkbox" checked={sharing} onChange={(e) => setShareChat(e.target.checked)} />
              💬 {t('Also share in chat')}
            </label>
            {error && <p className="story-error">{error}</p>}
            <div className="moment-actions">
              <button className="button" onClick={() => (mode === 'photo' ? fileInput.current?.click() : setMode('pick'))} disabled={busy}>
                {mode === 'photo' ? t('Another photo') : t('Back')}
              </button>
              <button className="button primary" onClick={post} disabled={busy || (mode === 'text' && !text.trim())}>
                {busy ? t('Sharing…') : t('Share moment')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
