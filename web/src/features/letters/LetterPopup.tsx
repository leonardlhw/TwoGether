import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useItems } from '../../lib/hooks'
import { popupSlot } from '../../lib/popupSlot'
import { t } from '../../lib/i18n'
import { celebrate } from '../../lib/motion'
import type { Item, Space } from '../../lib/types'
import type { Tab } from '../Shell'
import { autoReason, markOpened, OPEN_LETTER_KEY, openedIds, reportOpenedEarlier, type LetterData } from './LettersScreen'

const SEEN_KEY = 'twogether.lettersPopped'

function readSeen(): Set<string> | null {
  try {
    const raw = localStorage.getItem(SEEN_KEY)
    return raw ? new Set(JSON.parse(raw) as string[]) : null
  } catch {
    return new Set()
  }
}
function writeSeen(seen: Set<string>) {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify([...seen].slice(-300)))
  } catch {
    // shown again next time, at worst
  }
}

/**
 * A letter for me just became readable (sent now, or its opening day came, while I was online or
 * away): an envelope pops up on any screen. Tap it to open it and see the start; "Open when…"
 * letters ask first. Once per letter.
 */
export function LetterPopup({ space, goTo }: { space: Space; goTo: (tab: Tab) => void }) {
  const letters = useItems<LetterData>('letter')
  const [seen, setSeen] = useState<Set<string> | null>(readSeen)
  const [opened, setOpened] = useState(false)
  /** The letter on screen once its envelope is opened (it then counts as read, but stays shown here). */
  const [showing, setShowing] = useState<Item<LetterData> | null>(null)

  // Letters read here before the app kept track: let the writer know they were opened.
  useEffect(() => reportOpenedEarlier(letters.data, space.me), [letters.data, space.me])

  // First time on this phone: only letters from now on pop up, not every old one.
  useEffect(() => {
    if (seen || !letters.data) return
    const all = new Set(letters.data.filter((l) => l.data.to === space.me && !l.data.sealed).map((l) => l.id))
    writeSeen(all)
    setSeen(all)
  }, [seen, letters.data, space.me])

  if (!seen || !letters.data) return null
  const already = new Set(openedIds())
  const next =
    showing ??
    letters.data
    .filter((l) => l.data.to === space.me && l.owner !== space.me && !l.data.sealed && !seen.has(l.id) && !already.has(l.id) && !l.data.openedAt)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0]
  if (!next) return null

  const d = next.data
  const from = space.members.find((m) => m.id === next.owner)?.displayName ?? ''

  function done(letter: Item<LetterData>) {
    const all = new Set(seen)
    all.add(letter.id)
    writeSeen(all)
    setSeen(all)
    setOpened(false)
    setShowing(null)
  }
  function open(el: Element) {
    setShowing(next)
    markOpened(next.id)
    setOpened(true)
    celebrate(['💌', '💕', '✨', '💗'], el, 22)
  }
  function readAll() {
    markOpened(next.id)
    try {
      sessionStorage.setItem(OPEN_LETTER_KEY, next.id)
    } catch {
      // Letters opens on the list instead
    }
    done(next)
    goTo('letters')
  }

  const preview = (d.body ?? '').trim()
  return createPortal(
    <div className="sheet-backdrop ask-popup-backdrop" role="dialog" aria-modal="true" aria-label={t('{name} wrote you a letter', { name: from })}>
      <div className={opened ? 'letter-popup open' : 'letter-popup'}>
        {!opened ? (
          <>
            <p className="eyebrow">💌 {t('{name} wrote you a letter', { name: from })}</p>
            <button className="envelope-big" onClick={(e) => open(e.currentTarget)} aria-label={t('Tap to open')}>
              <span className="env-back" />
              <span className="env-flap" />
              <span className="env-heart" aria-hidden>
                💗
              </span>
            </button>
            <h2>{d.title}</h2>
            {d.auto && (
              <div className="auto-reason">
                <p>{autoReason(d.auto, from)}</p>
                <p className="muted small">{t('{name} wrote it ahead of time, just for this moment.', { name: from })}</p>
              </div>
            )}
            {d.openWhen ? (
              <p className="muted small">{t('Open when {when}', { when: t(d.openWhen) })}</p>
            ) : (
              <p className="muted small">{t('Tap the envelope to open it')}</p>
            )}
            <div className="ask-popup-actions">
              {d.openWhen && (
                <button className="button" onClick={() => done(next)}>
                  {t('Keep it for that moment')}
                </button>
              )}
              {!d.openWhen && (
                <button className="link-button small" onClick={() => done(next)}>
                  {t('Later')}
                </button>
              )}
            </div>
          </>
        ) : (
          <>
            <article className="letter-paper letter-preview">
              <h2>{d.title}</h2>
              <p className="letter-body">{preview.length > 320 ? `${preview.slice(0, 320)}…` : preview}</p>
              {(d.photoIds?.length || d.audioId) && <p className="muted small">{[d.photoIds?.length ? `📷 ${d.photoIds.length}` : '', d.audioId ? '🎤' : ''].filter(Boolean).join(' · ')}</p>}
              <p className="letter-sign">— {from} ♥</p>
            </article>
            <div className="ask-popup-actions">
              <button className="button primary" onClick={readAll}>
                💌 {t('Read the whole letter')}
              </button>
              <button className="link-button small" onClick={() => done(next)}>
                {t('Close')}
              </button>
            </div>
          </>
        )}
      </div>
    </div>,
    popupSlot('letter'),
  )
}
