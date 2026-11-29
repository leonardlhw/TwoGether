import { useEffect, type ReactNode } from 'react'
import { t } from '../lib/i18n'

/**
 * A bottom sheet, like iOS: slides up over a dimmed screen. Tap outside, press Escape,
 * or use the close button to dismiss it. The page behind it does not scroll.
 */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
    }
  }, [onClose])

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-grip" aria-hidden />
        <div className="sheet-head">
          <h2>{title}</h2>
          <button className="icon-button" onClick={onClose} aria-label={t('Close sheet')}>
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}
