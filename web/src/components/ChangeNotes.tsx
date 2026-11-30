import { lineText, type ChangeEntry } from '../lib/changelog'
import { t } from '../lib/i18n'

/** "✨ New", "🛠 Fixed" and "🎨 UI improvements", a short line each. */
export function ChangeNotes({ entry }: { entry: ChangeEntry }) {
  return (
    <div className="change-notes">
      {entry.new.length > 0 && (
        <div>
          <p className="change-head">✨ {t('New')}</p>
          <ul>
            {entry.new.map((l, i) => (
              <li key={i}>{lineText(l)}</li>
            ))}
          </ul>
        </div>
      )}
      {entry.fixed.length > 0 && (
        <div>
          <p className="change-head">🛠 {t('Fixed')}</p>
          <ul>
            {entry.fixed.map((l, i) => (
              <li key={i}>{lineText(l)}</li>
            ))}
          </ul>
        </div>
      )}
      {entry.ui && <p className="change-head">🎨 {t('UI improvements')}</p>}
    </div>
  )
}
