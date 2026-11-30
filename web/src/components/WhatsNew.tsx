import { useCallback, useEffect, useState } from 'react'
import { fetchChangelog, type ChangeEntry } from '../lib/changelog'
import { formatDate } from '../lib/dates'
import { t } from '../lib/i18n'
import { ChangeNotes } from './ChangeNotes'
import { Sheet } from './Sheet'

/** Settings → "What's new": the last few updates, newest first. */
export function WhatsNewButton() {
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  return (
    <>
      <button className="button" onClick={() => setOpen(true)}>
        ✨ {t('What’s new')}
      </button>
      {open && <WhatsNewSheet onClose={close} />}
    </>
  )
}

function WhatsNewSheet({ onClose }: { onClose: () => void }) {
  const [list, setList] = useState<ChangeEntry[] | null>(null)
  useEffect(() => {
    fetchChangelog().then(setList)
  }, [])
  return (
    <Sheet title={`✨ ${t('What’s new')}`} onClose={onClose}>
      {!list ? (
        <p className="muted small">{t('Loading…')}</p>
      ) : list.length === 0 ? (
        <p className="muted small">{t('Can’t load the update notes right now.')}</p>
      ) : (
        <div className="whats-new">
          {list.slice(0, 12).map((entry, i) => (
            <section key={i} className="whats-new-entry">
              <p className="muted small">{i === 0 ? t('Latest') : formatDate(entry.date)}</p>
              <ChangeNotes entry={entry} />
            </section>
          ))}
        </div>
      )}
    </Sheet>
  )
}
