import { useCallback, useState, type FormEvent } from 'react'
import { Field } from '../../components/Field'
import { Sheet } from '../../components/Sheet'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { daysBetween, daysLeftLabel, formatLongDate, todayISO } from '../../lib/dates'
import { useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import type { ISODate, Item, Space } from '../../lib/types'

export interface LetterData {
  to: string
  title: string
  /** Null for the reader while the letter is still sealed (the server leaves it out). */
  body: string | null
  /** The moment it opens: midnight at the start of openOn, on the writer's phone. */
  openAt: string
  openOn: ISODate
  sealed?: boolean
}

/** Letters for me that are still sealed, or that I have not opened yet. */
export function unopenedLetters(letters: Item<LetterData>[] | null, me: string): number {
  if (!letters) return 0
  return letters.filter((l) => l.data.to === me && !openedIds().includes(l.id)).length
}

const OPENED_KEY = 'twogether.lettersOpened'

function openedIds(): string[] {
  try {
    return JSON.parse(localStorage.getItem(OPENED_KEY) ?? '[]')
  } catch {
    return []
  }
}

function markOpened(id: string) {
  try {
    localStorage.setItem(OPENED_KEY, JSON.stringify([...new Set([...openedIds(), id])]))
  } catch {
    // not important
  }
}

export function LettersScreen({ space }: { space: Space }) {
  const letters = useItems<LetterData>('letter')
  const [writing, setWriting] = useState(false)
  const [reading, setReading] = useState<Item<LetterData> | null>(null)
  const closeWrite = useCallback(() => setWriting(false), [])
  const partner = space.members.find((m) => m.id !== space.me)
  const all = [...(letters.data ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const received = all.filter((l) => l.data.to === space.me)
  const sent = all.filter((l) => l.owner === space.me)
  const today = todayISO()

  function open(letter: Item<LetterData>) {
    if (letter.data.sealed) return
    markOpened(letter.id)
    setReading(letter)
  }

  if (reading) {
    const from = reading.owner === space.me ? t('Me') : (partner?.displayName ?? '')
    return (
      <>
        <button className="back-link" onClick={() => setReading(null)}>
          ‹ {t('All letters')}
        </button>
        <article className="letter-paper">
          <p className="letter-date">{formatLongDate(reading.data.openOn)}</p>
          <h2>{reading.data.title}</h2>
          <p className="letter-body">{reading.data.body}</p>
          <p className="letter-sign">— {from} ♥</p>
        </article>
      </>
    )
  }

  return (
    <>
      <button className="button primary" onClick={() => setWriting(true)} disabled={!partner}>
        {t('✍️ Write a letter')}
      </button>
      {!partner && <p className="muted small">{t('Your partner has not joined yet.')}</p>}

      <section className="card">
        <h2>{t('For me')}</h2>
        {received.length === 0 ? (
          <p className="muted small">{t('No letters yet.')}</p>
        ) : (
          <ul className="list letters">
            {received.map((l) => {
              const days = daysBetween(today, l.data.openOn)
              const unread = !l.data.sealed && !openedIds().includes(l.id)
              return (
                <li key={l.id}>
                  <button className={l.data.sealed ? 'letter-row sealed' : 'letter-row'} onClick={() => open(l)} disabled={l.data.sealed}>
                    <span className="envelope" aria-hidden>
                      {l.data.sealed ? '🔒' : unread ? '💌' : '📖'}
                    </span>
                    <span className="letter-row-text">
                      <strong>{l.data.title}</strong>
                      <span className="muted small">
                        {l.data.sealed
                          ? t('Opens {when} · {date}', { when: daysLeftLabel(Math.max(days, 0)).toLowerCase(), date: formatLongDate(l.data.openOn) })
                          : unread
                            ? t('Ready to open!')
                            : formatLongDate(l.data.openOn)}
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <section className="card">
        <h2>{t('Sent by me')}</h2>
        {sent.length === 0 ? (
          <p className="muted small">{t('No letters yet.')}</p>
        ) : (
          <ul className="list letters">
            {sent.map((l) => {
              const days = daysBetween(today, l.data.openOn)
              return (
                <li key={l.id}>
                  <button className="letter-row" onClick={() => setReading(l)}>
                    <span className="envelope" aria-hidden>
                      ✉️
                    </span>
                    <span className="letter-row-text">
                      <strong>{l.data.title}</strong>
                      <span className="muted small">
                        {days > 0
                          ? t('{name} can open it {when}', { name: partner?.displayName ?? '', when: daysLeftLabel(days).toLowerCase() })
                          : t('{name} can read it now', { name: partner?.displayName ?? '' })}
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {writing && partner && (
        <Sheet title={t('Write a letter')} onClose={closeWrite}>
          <LetterForm
            to={partner.id}
            onSaved={() => {
              setWriting(false)
              letters.reload()
            }}
          />
        </Sheet>
      )}
    </>
  )
}

/** Midnight at the start of `date` on this phone, as an exact moment the server can compare. */
function startOfDay(date: ISODate): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y, m - 1, d).toISOString()
}

function LetterForm({ to, onSaved }: { to: string; onSaved: () => void }) {
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [openOn, setOpenOn] = useState(todayISO())
  const { busy, error, run } = useSubmit()

  async function save(e: FormEvent) {
    e.preventDefault()
    const data: LetterData = { to, title: title.trim(), body: body.trim(), openOn, openAt: startOfDay(openOn) }
    if (await run(() => api.addItem('letter', data))) onSaved()
  }

  return (
    <form className="form" onSubmit={save}>
      <Field label={t('Title')} value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={60} placeholder={t('For our anniversary')} />
      <label className="field">
        <span className="field-label">{t('Your letter')}</span>
        <textarea className="textarea letter-input" value={body} onChange={(e) => setBody(e.target.value)} required maxLength={8000} rows={8} placeholder={t('Dear…')} />
      </label>
      <Field
        label={t('Can be opened on')}
        type="date"
        value={openOn}
        onChange={(e) => setOpenOn(e.target.value)}
        required
        min={todayISO()}
        hint={t('Pick today to let it be read straight away. Until then, only the title shows.')}
      />
      {error && <p className="error">{error}</p>}
      <button className="button primary" disabled={busy}>
        {busy ? t('Sending…') : t('Seal and send 💌')}
      </button>
    </form>
  )
}
