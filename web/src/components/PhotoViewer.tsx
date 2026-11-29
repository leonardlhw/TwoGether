import { useEffect, useRef, useState, type ReactNode } from 'react'
import { t } from '../lib/i18n'
import { photoBlob, usePhotoUrl } from '../lib/photos'

/**
 * Full-screen photos: swipe (or use the arrows / keyboard) to move between them, and save or
 * share the one on screen. `actions` adds buttons for the current photo (set as profile, delete…).
 */
export function PhotoViewer(props: {
  photoIds: string[]
  start: number
  onClose: () => void
  actions?: (photoId: string, close: () => void) => ReactNode
  /** View-once photos: no save button. */
  noSave?: boolean
}) {
  const { photoIds, onClose } = props
  const [index, setIndex] = useState(Math.min(props.start, photoIds.length - 1))
  const [note, setNote] = useState<string | null>(null)
  const touchX = useRef<number | null>(null)
  const id = photoIds[index]
  const url = usePhotoUrl(id)
  const count = photoIds.length

  const go = (delta: number) => setIndex((i) => Math.min(count - 1, Math.max(0, i + delta)))

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowRight') go(1)
      if (e.key === 'ArrowLeft') go(-1)
    }
    document.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
    }
  })

  // If the photo on screen was deleted, stay in range (or close when none are left).
  useEffect(() => {
    if (count === 0) onClose()
    else if (index > count - 1) setIndex(count - 1)
  }, [count, index, onClose])

  async function save() {
    setNote(null)
    try {
      const blob = await photoBlob(id)
      const file = new File([blob], `twogether-${id.slice(0, 8)}.jpg`, { type: blob.type || 'image/jpeg' })
      // On phones, the share sheet has "Save Image"; elsewhere, download the file.
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file] })
      } else {
        const link = document.createElement('a')
        link.href = URL.createObjectURL(blob)
        link.download = file.name
        link.click()
        URL.revokeObjectURL(link.href)
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setNote(t("Couldn't save this photo."))
    }
  }

  if (!id) return null
  return (
    <div className="viewer" role="dialog" aria-label={t('Photo')}>
      <div
        className="viewer-stage"
        onClick={onClose}
        onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          if (touchX.current === null) return
          const dx = e.changedTouches[0].clientX - touchX.current
          touchX.current = null
          if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1)
        }}
      >
        {url && <img src={url} alt="" onClick={(e) => e.stopPropagation()} />}
      </div>

      <div className="viewer-top">
        {count > 1 && (
          <span className="viewer-count">
            {index + 1} / {count}
          </span>
        )}
        <button className="viewer-close" onClick={onClose} aria-label={t('Close sheet')}>
          ×
        </button>
      </div>

      {count > 1 && index > 0 && (
        <button className="viewer-arrow left" onClick={() => go(-1)} aria-label={t('Previous photo')}>
          ‹
        </button>
      )}
      {count > 1 && index < count - 1 && (
        <button className="viewer-arrow right" onClick={() => go(1)} aria-label={t('Next photo')}>
          ›
        </button>
      )}

      <div className="viewer-actions">
        {!props.noSave && (
          <button className="viewer-action" onClick={save}>
            ⬇️ {t('Save')}
          </button>
        )}
        {props.actions?.(id, onClose)}
      </div>
      {note && <p className="viewer-note">{note}</p>}
    </div>
  )
}
