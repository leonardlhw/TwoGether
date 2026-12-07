import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Field } from '../../components/Field'
import { Sheet } from '../../components/Sheet'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { daysBetween, daysLeftLabel, formatLongDate, todayISO, relativeDay } from '../../lib/dates'
import { useItems } from '../../lib/hooks'
import { getLang, t } from '../../lib/i18n'
import type { ISODate, Item, Space } from '../../lib/types'
import { Segmented } from '../../components/Segmented'
import { usePhotoPicker } from '../../components/PhotoPicker'
import { PhotoViewer } from '../../components/PhotoViewer'
import { usePhotoUrl } from '../../lib/photos'
import { canRecord, formatSeconds, useRecorder } from '../../lib/recorder'

/** How many photos one letter can hold (the photo picker's own limit). */
const MAX_LETTER_PHOTOS = 30
import { VoiceNote } from '../chat/VoiceNote'

export interface LetterData {
  to: string
  title: string
  /** Null for the reader while the letter is still sealed (the server leaves it out). */
  body: string | null
  /** The moment it opens: midnight at the start of openOn, on the writer's phone. */
  openAt: string
  openOn: ISODate
  sealed?: boolean
  /** "Open when you're sad": no date; the reader opens it when the moment comes. */
  openWhen?: string
  /** Photos and a voice note inside the letter (hidden too while it's sealed). */
  photoIds?: string[]
  audioId?: string | null
  seconds?: number
  /** Sent by itself (an automatic letter): what my partner's letter answered. */
  auto?: AutoLetterData['trigger']
  /** Which automatic letter sent it. */
  fromAuto?: string
  /** When the person it's for first opened it (set by the server). */
  openedAt?: string
  /** Opened before the app kept track (we don't know exactly when). */
  openedEarlier?: boolean
}

/** Why an automatic letter reached me: it answers something I just did. */
const AUTO_REASONS: Record<AutoLetterData['trigger'], string> = {
  thinking: '💭 You were thinking of {name}, so this letter found you',
  love: '❤️ You sent {name} your love, and this was waiting for you',
  hug: '🤗 You sent {name} a hug, so here’s one back in words',
  sad: '😢 You were feeling low, so {name} left this to cheer you up',
  kiss: '😘 You sent {name} a kiss, and this one came back',
  yes: '🥳 You said LET’S GO to {name}, so here’s a thank-you',
  chore: '🧽 You did a chore, so {name} left you a thank-you',
  bedtime: '🌙 Bedtime, so {name} left you a goodnight letter',
  back: '🏡 You’ve been away a few days, and {name} missed you',
  period: '🌸 Your period started, so {name} left you some comfort',
}
export const AUTO_REASON_TEXTS = Object.values(AUTO_REASONS)
export function autoReason(trigger: AutoLetterData['trigger'] | undefined, name: string): string | null {
  const text = trigger && AUTO_REASONS[trigger]
  return text ? t(text, { name }) : null
}

export const OPEN_WHEN = ['you’re sad', 'you miss me', 'you can’t sleep', 'we just had a fight', 'you need a laugh', 'you’re stressed', 'it’s our anniversary']

/** Letters for me that are still sealed, or that I have not opened yet. */
export function unopenedLetters(letters: Item<LetterData>[] | null, me: string): number {
  if (!letters) return 0
  return letters.filter((l) => l.data.to === me && !l.data.openedAt && !openedIds().includes(l.id)).length
}

const OPENED_KEY = 'twogether.lettersOpened'

/** The pop-up leaves the letter's id here; Letters opens it. */
export const OPEN_LETTER_KEY = 'twogether.openLetter'
const LETTER_DRAFT_KEY = 'twogether.letterDraft'

/** Start a letter with these words (from a note): the Letters screen opens with it ready to send. */
export function draftLetter(title: string, body: string) {
  try {
    sessionStorage.setItem(LETTER_DRAFT_KEY, JSON.stringify({ title: title.slice(0, 60), body: body.slice(0, 8000) }))
  } catch {
    // the screen just opens normally
  }
}

function takeLetterDraft(): { title: string; body: string } | null {
  try {
    const raw = sessionStorage.getItem(LETTER_DRAFT_KEY)
    sessionStorage.removeItem(LETTER_DRAFT_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function openedIds(): string[] {
  try {
    return JSON.parse(localStorage.getItem(OPENED_KEY) ?? '[]')
  } catch {
    return []
  }
}

export function markOpened(id: string) {
  try {
    localStorage.setItem(OPENED_KEY, JSON.stringify([...new Set([...openedIds(), id])]))
  } catch {
    // not important
  }
  // Let the writer know (the server only takes it from the person the letter is for, the first time).
  api.letterOpened(id).catch(() => {})
}

/** A little envelope: sealed with a heart until my partner opens it, then open with the letter peeking out. */
export function MiniEnvelope({ open }: { open: boolean }) {
  return (
    <span className={open ? 'mini-env open' : 'mini-env'} aria-hidden>
      <span className="me-back" />
      <span className="me-paper" />
      <span className="me-front" />
      <span className="me-flap" />
      {!open && <span className="me-seal">♥</span>}
    </span>
  )
}

/**
 * Letters this phone opened before the server kept track (only this phone knew): tell it now, once,
 * so the writer sees them as opened. No "opened your letter" notification for these.
 */
const reported = new Set<string>()
export function reportOpenedEarlier(letters: Item<LetterData>[] | null | undefined, me: string) {
  if (!letters) return
  const mine = new Set(openedIds())
  for (const l of letters) {
    if (l.data.to !== me || l.owner === me || l.data.openedAt || !mine.has(l.id) || reported.has(l.id)) continue
    reported.add(l.id)
    api.letterOpened(l.id, true).catch(() => reported.delete(l.id))
  }
}

/** "Opened · 2h ago" / "Not opened yet", for letters I sent. */
export function openedLabel(d: LetterData): string {
  if (!d.openedAt) return `🕊️ ${t('Not opened yet')}`
  const at = new Date(d.openedAt)
  const day = relativeDay(todayISO(at)) ?? at.toLocaleDateString(getLang() === 'zh' ? 'zh-CN' : [], { day: 'numeric', month: 'short' })
  const time = at.toLocaleTimeString(getLang() === 'zh' ? 'zh-CN' : [], { hour: 'numeric', minute: '2-digit' })
  return `💌 ${t('Opened · {date}, {time}', { date: day, time })}`
}

export function LettersScreen({ space }: { space: Space }) {
  const letters = useItems<LetterData>('letter')
  // Opened from a note ("Send as a love letter"): start writing with its words.
  const [draft] = useState(takeLetterDraft)
  const [writing, setWriting] = useState(!!draft)
  const [reading, setReading] = useState<Item<LetterData> | null>(null)
  const [editingLetter, setEditingLetter] = useState<Item<LetterData> | null>(null)
  // Opened from the "you've got a letter" pop-up: show that letter straight away.
  const [wantOpen] = useState(() => {
    try {
      const id = sessionStorage.getItem(OPEN_LETTER_KEY)
      sessionStorage.removeItem(OPEN_LETTER_KEY)
      return id
    } catch {
      return null
    }
  })
  useEffect(() => {
    const l = wantOpen && letters.data?.find((x) => x.id === wantOpen)
    if (l && !l.data.sealed) {
      markOpened(l.id)
      setReading(l)
    }
  }, [wantOpen, letters.data])
  const closeWrite = useCallback(() => setWriting(false), [])
  const partner = space.members.find((m) => m.id !== space.me)
  const all = [...(letters.data ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const received = all.filter((l) => l.data.to === space.me)
  const sent = all.filter((l) => l.owner === space.me)
  const today = todayISO()

  async function removeLetter(letter: Item<LetterData>) {
    if (!window.confirm(t('Remove this letter? {name} won’t get it.', { name: partner?.displayName ?? '' }))) return
    try {
      await api.removeItem(letter.id)
      setReading(null)
      letters.reload()
    } catch (e) {
      window.alert(e instanceof Error ? e.message : t('Something went wrong. Try again.'))
    }
  }

  function open(letter: Item<LetterData>) {
    if (letter.data.sealed) return
    // "Open when…": only when the moment is right (asked once).
    if (letter.data.openWhen && !openedIds().includes(letter.id) && !window.confirm(t('Open when {when}. Open it now?', { when: t(letter.data.openWhen) }))) return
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
        {reading.data.auto && (
          <div className="auto-reason">
            <p>
              {reading.owner === space.me
                ? `✨ ${t('Sent by itself')} · ${t(TRIGGERS.find((x) => x.value === reading.data.auto)?.label ?? '')}`
                : autoReason(reading.data.auto, partner?.displayName ?? '')}
            </p>
            {reading.owner !== space.me && <p className="muted small">{t('{name} wrote it ahead of time, just for this moment.', { name: partner?.displayName ?? '' })}</p>}
          </div>
        )}
        {reading.owner === space.me && <p className={reading.data.openedAt ? 'small letter-opened yes' : 'small letter-opened'}>{openedLabel(reading.data)}</p>}
        <article className="letter-paper">
          <p className="letter-date">{reading.data.openWhen ? t('Open when {when}', { when: t(reading.data.openWhen) }) : formatLongDate(reading.data.openOn)}</p>
          <h2>{reading.data.title}</h2>
          <p className="letter-body">{reading.data.body}</p>
          {reading.data.audioId && <VoiceNote audioId={reading.data.audioId} seconds={reading.data.seconds} />}
          {!!reading.data.photoIds?.length && <LetterPhotos ids={reading.data.photoIds} />}
          <p className="letter-sign">— {from} ♥</p>
        </article>
        {reading.owner === space.me && !reading.data.openedAt && (
          <div className="letter-actions">
            <button className="button" onClick={() => setEditingLetter(reading)}>
              ✏️ {t('Edit')}
            </button>
            <button className="button danger" onClick={() => removeLetter(reading)}>
              🗑️ {t('Remove')}
            </button>
            <p className="muted small">{t('You can change or remove it until {name} opens it.', { name: partner?.displayName ?? '' })}</p>
          </div>
        )}
        {editingLetter && partner && (
          <Sheet title={t('Edit letter')} onClose={() => setEditingLetter(null)}>
            <LetterForm
              to={partner.id}
              item={editingLetter}
              onSaved={() => {
                setEditingLetter(null)
                setReading(null)
                letters.reload()
              }}
            />
          </Sheet>
        )}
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
                      {l.data.sealed ? '🔒' : unread ? (l.data.openWhen ? '💗' : '💌') : '📖'}
                    </span>
                    <span className="letter-row-text">
                      <strong>{l.data.title}</strong>
                      <span className="muted small">
                        {l.data.openWhen
                          ? t('Open when {when}', { when: t(l.data.openWhen) })
                          : l.data.sealed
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
                    <MiniEnvelope open={!!l.data.openedAt} />
                    <span className="letter-row-text">
                      <strong>{l.data.title}</strong>
                      <span className="muted small">
                        {l.data.openWhen
                          ? t('Open when {when}', { when: t(l.data.openWhen) })
                          : days > 0
                          ? t('{name} can open it {when}', { name: partner?.displayName ?? '', when: daysLeftLabel(days).toLowerCase() })
                          : t('{name} can read it now', { name: partner?.displayName ?? '' })}
                      </span>
                      {days <= 0 && <span className={l.data.openedAt ? 'small letter-opened yes' : 'small letter-opened'}>{openedLabel(l.data)}</span>}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {partner && <AutoLetters partner={partner} />}

      {writing && partner && (
        <Sheet title={t('Write a letter')} onClose={closeWrite}>
          <LetterForm
            to={partner.id}
            draft={draft}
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

function LetterForm({ to, item, draft, onSaved }: { to: string; item?: Item<LetterData>; draft?: { title: string; body: string } | null; onSaved: () => void }) {
  const d = item?.data
  const [title, setTitle] = useState(d?.title ?? draft?.title ?? '')
  const [body, setBody] = useState(d?.body ?? draft?.body ?? '')
  const [openOn, setOpenOn] = useState(d && !d.openWhen ? d.openOn : todayISO())
  const [mode, setMode] = useState<'date' | 'when'>(d?.openWhen ? 'when' : 'date')
  const [when, setWhen] = useState(d?.openWhen ?? OPEN_WHEN[0])
  const [photoIds, setPhotoIds] = useState<string[]>(d?.photoIds ?? [])
  const [voice, setVoice] = useState<{ id: string; seconds: number } | null>(d?.audioId ? { id: d.audioId, seconds: d.seconds ?? 0 } : null)
  const recorder = useRecorder()
  const upload = usePhotoPicker((ids) => setPhotoIds((current) => [...current, ...ids].slice(0, MAX_LETTER_PHOTOS)), { limit: MAX_LETTER_PHOTOS - photoIds.length })
  const { busy, error, run } = useSubmit()

  async function save(e: FormEvent) {
    e.preventDefault()
    const extras = { ...(photoIds.length ? { photoIds } : {}), ...(voice ? { audioId: voice.id, seconds: voice.seconds } : {}) }
    const data: LetterData =
      mode === 'when'
        ? { to, title: title.trim(), body: body.trim(), openOn: todayISO(), openAt: '', openWhen: when.trim().slice(0, 60), ...extras }
        : { to, title: title.trim(), body: body.trim(), openOn, openAt: startOfDay(openOn), ...extras }
    // Editing: keep where it came from (an automatic letter).
    const kept = d ? { ...(d.auto ? { auto: d.auto } : {}), ...(d.fromAuto ? { fromAuto: d.fromAuto } : {}) } : {}
    if (await run(() => (item ? api.updateItem(item.id, { ...data, ...kept }) : api.addItem('letter', data)))) onSaved()
  }

  async function toggleVoice() {
    if (!recorder.recording) {
      await recorder.start()
      return
    }
    const clip = await recorder.stop()
    if (clip) await run(async () => setVoice({ id: await api.uploadPhoto(clip.blob), seconds: clip.seconds }))
  }

  return (
    <form className="form" onSubmit={save}>
      <Field label={t('Title')} value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={60} placeholder={t('For our anniversary')} />
      <label className="field">
        <span className="field-label">{t('Your letter')}</span>
        <textarea className="textarea letter-input" value={body} onChange={(e) => setBody(e.target.value)} required maxLength={8000} rows={8} placeholder={t('Dear…')} />
      </label>
      <div className="field">
        <span className="field-label">
          {t('Photos and voice (optional)')}
          {photoIds.length > 0 && <span className="muted small"> · 📷 {photoIds.length}/{MAX_LETTER_PHOTOS}</span>}
        </span>
        <div className="letter-gallery">
          <div className="gallery">
            {photoIds.map((id) => (
              <LetterThumb key={id} id={id} onRemove={() => setPhotoIds((ids) => ids.filter((x) => x !== id))} />
            ))}
            {photoIds.length < MAX_LETTER_PHOTOS && (
              <button type="button" className="gallery-add" onClick={upload.pick} disabled={upload.busy} aria-label={t('Add photos')}>
                {upload.busy ? '…' : '+'}
              </button>
            )}
          </div>
        </div>
        {upload.element}
        {upload.error && <p className="error">{upload.error}</p>}
        {voice ? (
          <div className="letter-voice">
            <VoiceNote audioId={voice.id} seconds={voice.seconds} />
            <button type="button" className="icon-button" onClick={() => setVoice(null)} aria-label={t('Remove')}>
              ×
            </button>
          </div>
        ) : (
          canRecord() && (
            <button type="button" className={recorder.recording ? 'button small recording' : 'button small'} onClick={toggleVoice} disabled={busy}>
              {recorder.recording ? `⏹ ${t('Stop')} · ${formatSeconds(recorder.seconds)}` : `🎤 ${t('Record a voice note')}`}
            </button>
          )
        )}
      </div>
      <Segmented
        label={t('When can it be opened?')}
        value={mode}
        onChange={setMode}
        options={[
          { value: 'date', label: `📅 ${t('On a day')}` },
          { value: 'when', label: `💗 ${t('Open when…')}` },
        ]}
      />
      {mode === 'date' ? (
        <Field
          label={t('Can be opened on')}
          type="date"
          value={openOn}
          onChange={(e) => setOpenOn(e.target.value)}
          required
          min={item ? undefined : todayISO()}
          hint={t('Pick today to let it be read straight away. Until then, only the title shows.')}
        />
      ) : (
        <div className="field">
          <span className="field-label">{t('Open when…')}</span>
          <div className="chips">
            {OPEN_WHEN.map((w) => (
              <button type="button" key={w} className={when === w ? 'chip selected' : 'chip'} aria-pressed={when === w} onClick={() => setWhen(w)}>
                {t(w)}
              </button>
            ))}
          </div>
          <input className="input" value={OPEN_WHEN.includes(when) ? '' : when} onChange={(e) => setWhen(e.target.value)} placeholder={t('Or write your own…')} maxLength={60} aria-label={t('Open when…')} />
          <p className="field-hint">{t('They can open it any time, when that moment comes.')}</p>
        </div>
      )}
      {error && <p className="error">{error}</p>}
      <button className="button primary" disabled={busy}>
        {busy ? (item ? t('Saving…') : t('Sending…')) : item ? t('Save changes') : t('Seal and send 💌')}
      </button>
    </form>
  )
}

function LetterThumb({ id, onRemove }: { id: string; onRemove: () => void }) {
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

/** The photos inside a letter: tap one to see it big. */
function LetterPhotos({ ids }: { ids: string[] }) {
  const [viewing, setViewing] = useState<number | null>(null)
  return (
    <>
      <div className={ids.length > 6 ? 'letter-photos strip' : 'letter-photos'}>
        {ids.map((id, i) => (
          <LetterPhoto key={id} id={id} onOpen={() => setViewing(i)} />
        ))}
      </div>
      {viewing !== null && <PhotoViewer photoIds={ids} start={viewing} onClose={() => setViewing(null)} />}
    </>
  )
}

function LetterPhoto({ id, onOpen }: { id: string; onOpen: () => void }) {
  const url = usePhotoUrl(id)
  return <button className="letter-photo" onClick={onOpen} aria-label={t('Open photo')} style={url ? { backgroundImage: `url(${url})` } : undefined} />
}

/** A letter written ahead, sent by itself when my partner does something (private until then). */
export interface AutoLetterData {
  to: string
  title: string
  body: string
  trigger: 'thinking' | 'love' | 'hug' | 'sad' | 'kiss' | 'yes' | 'chore' | 'bedtime' | 'back' | 'period'
  /** Send it only the first time, or every time (at most every 6 hours). */
  once: boolean
  /** How often: only once, once a day, or every time (at most every 30 minutes). Older letters: `once`. */
  repeat?: 'once' | 'daily' | 'every'
  sentCount?: number
  lastSentAt?: string | null
}

const TRIGGERS: { value: AutoLetterData['trigger']; emoji: string; label: string }[] = [
  { value: 'thinking', emoji: '💭', label: 'When they tap Thinking of you' },
  { value: 'love', emoji: '❤️', label: 'When they send the daily love' },
  { value: 'hug', emoji: '🤗', label: 'When they send a hug' },
  { value: 'sad', emoji: '😢', label: 'When they’re feeling low' },
  { value: 'kiss', emoji: '😘', label: 'When they send a kiss' },
  { value: 'yes', emoji: '🥳', label: 'When they say LET’S GO to your Can I?' },
  { value: 'chore', emoji: '🧽', label: 'When they do a chore' },
  { value: 'bedtime', emoji: '🌙', label: 'When they go to bed' },
  { value: 'back', emoji: '🏡', label: 'When they’re back after 3+ days away' },
  { value: 'period', emoji: '🌸', label: 'When their period starts' },
]
/** How often a letter is sent (older letters only have `once`). */
export function repeatOf(d: Pick<AutoLetterData, 'once' | 'repeat'>): 'once' | 'daily' | 'every' {
  return d.repeat ?? (d.once ? 'once' : 'every')
}
export const AUTO_TRIGGER_LABELS = TRIGGERS.map((x) => x.label)

function AutoLetters({ partner }: { partner: { id: string; displayName: string } }) {
  const autos = useItems<AutoLetterData>('letter_auto')
  const letters = useItems<LetterData>('letter')
  const [editing, setEditing] = useState<Item<AutoLetterData> | 'new' | null>(null)
  const list = autos.data ?? []
  return (
    <section className="card">
      <div className="card-head">
        <h2>✨ {t('Automatic letters')}</h2>
        <button className="button small" onClick={() => setEditing('new')}>
          + {t('Add')}
        </button>
      </div>
      <p className="muted small">{t('Write one now; it reaches {name} by itself at the right moment. They can’t see it until then.', { name: partner.displayName })}</p>
      {list.length > 0 && (
        <ul className="list auto-letters">
          {list.map((a) => {
            const trig = TRIGGERS.find((x) => x.value === a.data.trigger)
            const used = repeatOf(a.data) === 'once' && (a.data.sentCount ?? 0) > 0
            // The newest letter this one sent, to show whether it was opened.
            const latest = (letters.data ?? []).filter((l) => l.data.fromAuto === a.id).sort((x, y) => (x.createdAt < y.createdAt ? 1 : -1))[0]
            return (
              <li key={a.id}>
                <button className="row-button" onClick={() => setEditing(a)}>
                  <div>
                    <p>
                      {trig?.emoji} {a.data.title}
                    </p>
                    <p className="muted small">
                      {t(trig?.label ?? '')} · {repeatOf(a.data) === 'once' ? t('once') : repeatOf(a.data) === 'daily' ? t('once a day') : t('every time')}
                      {' · '}
                      {used ? `✓ ${t('sent')}` : a.data.sentCount ? t('sent {n}×', { n: a.data.sentCount }) : t('waiting')}
                    </p>
                    {latest && (
                      <p className={latest.data.openedAt ? 'small letter-opened yes' : 'small letter-opened'}>
                        {(a.data.sentCount ?? 0) > 1 ? `${t('Latest one')}: ` : ''}
                        {openedLabel(latest.data)}
                      </p>
                    )}
                  </div>
                  <span className="chevron" aria-hidden>
                    ✏️
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {editing && (
        <AutoLetterSheet
          item={editing === 'new' ? null : editing}
          to={partner.id}
          onClose={() => setEditing(null)}
          onSaved={autos.reload}
        />
      )}
    </section>
  )
}

function AutoLetterSheet({ item, to, onClose, onSaved }: { item: Item<AutoLetterData> | null; to: string; onClose: () => void; onSaved: () => void }) {
  const d = item?.data
  const [trigger, setTrigger] = useState<AutoLetterData['trigger']>(d?.trigger ?? 'thinking')
  const [repeat, setRepeat] = useState<'once' | 'daily' | 'every'>(d ? repeatOf(d) : 'once')
  const once = repeat === 'once'
  const [title, setTitle] = useState(d?.title ?? '')
  const [body, setBody] = useState(d?.body ?? '')
  const { busy, error, run, setError } = useSubmit()

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!title.trim() || !body.trim()) return setError(t('Give it a title and a few words.'))
    // Changing what it says or when it goes out makes it ready to send again.
    const reset = !d || d.trigger !== trigger || (d ? repeatOf(d) : 'once') !== repeat || d.body !== body.trim()
    const data: AutoLetterData = { ...d, to, title: title.trim(), body: body.trim(), trigger, once, repeat, ...(reset ? { sentCount: 0, lastSentAt: null } : {}) }
    // Private: my partner's phone never gets it until it's sent as a real letter.
    if (await run(() => (item ? api.updateItem(item.id, data, 'private') : api.addItem('letter_auto', data, 'private')))) {
      onSaved()
      onClose()
    }
  }
  async function remove() {
    if (item && window.confirm(t('Delete this automatic letter?')) && (await run(() => api.removeItem(item.id)))) {
      onSaved()
      onClose()
    }
  }

  return (
    <Sheet title={`✨ ${t('Automatic letter')}`} onClose={onClose}>
      <form className="form" onSubmit={save}>
        <div className="field">
          <span className="field-label">{t('Send it…')}</span>
          <div className="auto-triggers">
            {TRIGGERS.map((x) => (
              <button type="button" key={x.value} className={trigger === x.value ? 'chip selected' : 'chip'} aria-pressed={trigger === x.value} onClick={() => setTrigger(x.value)}>
                {x.emoji} {t(x.label)}
              </button>
            ))}
          </div>
        </div>
        <Segmented
          label={t('How often')}
          value={repeat}
          onChange={setRepeat}
          options={[
            { value: 'once', label: t('Only once') },
            { value: 'daily', label: t('Once a day') },
            { value: 'every', label: t('Every time') },
          ]}
        />
        {repeat === 'every' && <p className="field-hint">{t('Every time it happens (not twice within 30 minutes).')}</p>}
        {repeat === 'daily' && <p className="field-hint">{t('At most once each day, the first time it happens.')}</p>}
        <Field label={t('Title')} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} placeholder={t('Thinking of you too 💭')} />
        <label className="field">
          <span className="field-label">{t('Your letter')}</span>
          <textarea className="textarea letter-input" value={body} onChange={(e) => setBody(e.target.value)} maxLength={4000} rows={6} placeholder={t('Dear…')} />
        </label>
        {error && <p className="error">{error}</p>}
        <button className="button primary" disabled={busy}>
          {busy ? t('Saving…') : t('Save')}
        </button>
        {item && (
          <button type="button" className="button danger" onClick={remove} disabled={busy}>
            {t('Delete')}
          </button>
        )}
      </form>
    </Sheet>
  )
}
