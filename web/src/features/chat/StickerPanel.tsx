import { showToast } from '../../lib/toast'
import { useState } from 'react'
import { usePhotoPicker } from '../../components/PhotoPicker'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import { usePhotoUrl } from '../../lib/photos'
import { ACTIONS } from '../avatar/avatarLogic'
import { forgetSticker, PACKS, recentStickers } from './stickers'

interface MyStickerData {
  photoId: string
}

/** Shows one sticker: a big emoji, a word pill, or one of our own photo stickers. */
export function Sticker({ code, size }: { code: string; size: 'big' | 'small' }) {
  const kind = code.slice(0, 2)
  const value = code.slice(2)
  if (kind === 'p:') return <PhotoSticker photoId={value} size={size} />
  if (kind === 'w:') return <span className={`word-sticker ${size}`}>{t(value)}</span>
  // 'e:' emoji; anything without a known prefix is shown as it is rather than as an empty bubble.
  return (
    <span className={`emoji-sticker ${size}`} aria-hidden={size === 'small'}>
      {kind === 'e:' ? value : code}
    </span>
  )
}

function PhotoSticker({ photoId, size }: { photoId: string; size: 'big' | 'small' }) {
  const url = usePhotoUrl(photoId)
  return url ? <img className={`photo-sticker ${size}`} src={url} alt={t('Sticker')} /> : <span className={`photo-sticker ${size} loading`} />
}

/**
 * Sticker picker above the message box: recent ones, ready-made packs, and "Mine": stickers we
 * made from our own photos (shared by both of us, add several at once, remove any).
 */
export function StickerPanel({ onPick, onAvatar, busy }: { onPick: (code: string) => void; /** Send our avatars doing something (hug, kiss…) right from here. */ onAvatar?: (action: string) => void; busy: boolean }) {
  const mine = useItems<MyStickerData>('sticker')
  const [tab, setTab] = useState<string>(() => (recentStickers().length ? 'recent' : PACKS[0].id))
  const [editing, setEditing] = useState(false)
  const { run } = useSubmit()
  const upload = usePhotoPicker(
    async (ids) => {
      for (const photoId of ids) await api.addItem<MyStickerData>('sticker', { photoId })
      mine.reload()
    },
    { max: 512, type: 'image/png' },
  )
  const myStickers = mine.data ?? []
  const myCodes = new Set(myStickers.map((s) => `p:${s.data.photoId}`))
  // A sticker removed from "Mine" should not linger in Recent.
  const recent = recentStickers().filter((c) => !c.startsWith('p:') || myCodes.has(c) || !mine.data)

  /** Takes a sticker out of "Mine". Its image is kept, so messages that already used it still show it. */
  async function removeMine(id: string, photoId: string) {
    if (!window.confirm(t('Remove this sticker from our stickers? Messages that used it keep it.'))) return
    if (!(await run(() => api.removeItem(id)))) return showToast(t('Couldn’t delete it. Please try again.'))
    forgetSticker(`p:${photoId}`)
    mine.reload()
  }

  const tabs = [
    { id: 'recent', icon: '🕘', label: t('Recent') },
    ...(onAvatar ? [{ id: 'avatar', icon: '🫂', label: t('Avatar actions') }] : []),
    ...PACKS.map((p) => ({ id: p.id, icon: p.icon, label: t(p.label) })),
    { id: 'mine', icon: '⭐', label: t('Mine') },
  ]
  const pack = PACKS.find((p) => p.id === tab)
  const codes = tab === 'recent' ? recent : (pack?.stickers ?? [])

  return (
    <div className="sticker-panel">
      <div className="sticker-tabs" role="tablist">
        {tabs.map((tb) => (
          <button key={tb.id} role="tab" aria-selected={tab === tb.id} aria-label={tb.label} title={tb.label} onClick={() => { setTab(tb.id); setEditing(false) }}>
            {tb.icon}
          </button>
        ))}
      </div>

      {tab === 'avatar' && onAvatar ? (
        <div className="sticker-grid avatar-actions">
          {ACTIONS.map((a) => (
            <button key={a.id} className="sticker-button avatar-action" onClick={() => onAvatar(a.id)} disabled={busy}>
              <span className="avatar-action-emoji" aria-hidden>
                {a.emoji}
              </span>
              <span className="avatar-action-label">{t(a.label)}</span>
            </button>
          ))}
          <p className="muted small sticker-note">{t('Our avatars act it out in the chat.')}</p>
        </div>
      ) : tab === 'mine' ? (
        <div className="sticker-grid">
          <button className="sticker-add" onClick={upload.pick} disabled={upload.busy}>
            {upload.busy ? '…' : '+'}
            <span>{t('From photos')}</span>
          </button>
          {myStickers.map((s) => (
            <div key={s.id} className="sticker-cell">
              <button className="sticker-button" onClick={() => !editing && onPick(`p:${s.data.photoId}`)} disabled={busy}>
                <Sticker code={`p:${s.data.photoId}`} size="small" />
              </button>
              {editing && (
                <button className="thumb-remove" onClick={() => removeMine(s.id, s.data.photoId)} aria-label={t('Remove sticker')}>
                  ×
                </button>
              )}
            </div>
          ))}
          {upload.element}
          {myStickers.length > 0 && (
            <button className="button small sticker-edit" onClick={() => setEditing((v) => !v)}>
              {editing ? t('Done') : t('Edit')}
            </button>
          )}
          {upload.status && <p className="small accent sticker-note">{upload.status}</p>}
          {upload.error && <p className="error sticker-note">{upload.error}</p>}
          {myStickers.length === 0 && !upload.busy && (
            <p className="muted small sticker-note">{t('Turn your own photos into stickers. You can pick several at once.')}</p>
          )}
        </div>
      ) : codes.length === 0 ? (
        <p className="muted small sticker-note">{t('Stickers you send show up here.')}</p>
      ) : (
        <div className={pack?.id === 'words' ? 'sticker-grid words' : 'sticker-grid'}>
          {codes.map((code) => (
            <button key={code} className="sticker-button" onClick={() => onPick(code)} disabled={busy}>
              <Sticker code={code} size="small" />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
