import { t } from '../lib/i18n'
import { usePhotoUrl } from '../lib/photos'

/** One picked photo in an editor's grid, with × to take it out. Use inside a `.gallery`. */
export function RemovableThumb({ id, onRemove }: { id: string; onRemove: () => void }) {
  const url = usePhotoUrl(id)
  return (
    <div className="gallery-item thumb">
      {url ? <img src={url} alt="" /> : <span className="gallery-loading" />}
      <button type="button" className="thumb-remove" onClick={onRemove} aria-label={t('Remove photo')}>
        ×
      </button>
    </div>
  )
}
