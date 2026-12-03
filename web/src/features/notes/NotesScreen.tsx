import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Segmented } from '../../components/Segmented'
import { Sheet } from '../../components/Sheet'
import { ShareInChat } from '../../components/ShareInChat'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { timeAgo } from '../../lib/dates'
import { useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import { removeWithUndo } from '../../lib/toast'
import type { Item, Space } from '../../lib/types'
import { draftLetter } from '../letters/LettersScreen'
import type { Tab } from '../Shell'
import { notePreview, noteTitle, visibleNotes, type NoteData, type NoteFilter } from './notesLogic'

/** My notes: anything I want to write down, just for me or shared with my partner. */
export function NotesScreen({ space, goTo }: { space: Space; goTo: (tab: Tab) => void }) {
  const notes = useItems<NoteData>('note')
  const partner = space.members.find((m) => m.id !== space.me) ?? null
  const [filter, setFilter] = useState<NoteFilter>('all')
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState<Item<NoteData> | 'new' | null>(null)
  const close = useCallback(() => setOpen(null), [])
  const all = notes.data ?? []
  const list = visibleNotes(all, filter, query)
  const name = (id: string) => (id === space.me ? t('Me') : (space.members.find((m) => m.id === id)?.displayName ?? '?'))

  return (
    <div className="stack">
      <button className="button primary" onClick={() => setOpen('new')}>
        📝 {t('New note')}
      </button>
      {all.length > 0 && (
        <>
          {partner && (
            <Segmented
              label={t('Notes')}
              value={filter}
              onChange={setFilter}
              options={[
                { value: 'all', label: t('All') },
                { value: 'mine', label: `🔒 ${t('Only me')}` },
                { value: 'shared', label: `💞 ${t('Shared')}` },
              ]}
            />
          )}
          {all.length > 4 && <input className="search-input" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('Search notes')} aria-label={t('Search notes')} />}
        </>
      )}
      {notes.data && all.length === 0 && (
        <section className="card empty-state">
          <span className="empty-emoji" aria-hidden>
            📝
          </span>
          <p className="muted">{t('Write anything here: thoughts, plans, lists. Keep it just for you, or share it with {name}.', { name: partner?.displayName ?? t('your partner') })}</p>
        </section>
      )}
      {all.length > 0 && list.length === 0 && <p className="muted small">{t('No notes match.')}</p>}
      <div className="notes-grid">
        {list.map((n, i) => {
          const preview = notePreview(n.data)
          return (
            <button key={n.id} className={n.visibility === 'shared' ? 'card note-card shared' : 'card note-card'} onClick={() => setOpen(n)} style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}>
              <span className="note-card-title">
                {n.data.pinned && <span aria-label={t('Pinned')}>📌 </span>}
                {noteTitle(n.data) || t('Untitled')}
              </span>
              {preview && <span className="note-card-body">{preview}</span>}
              <span className="note-card-meta">
                {n.visibility === 'private' ? `🔒 ${t('Only me')}` : `💞 ${t('Shared')}`}
                {n.visibility === 'shared' && n.owner !== space.me && ` · ${name(n.owner)}`}
                {` · ${timeAgo(n.updatedAt)}`}
              </span>
            </button>
          )
        })}
      </div>
      {open && <NoteSheet item={open === 'new' ? null : open} space={space} onClose={close} onSaved={notes.reload} goTo={goTo} />}
    </div>
  )
}

/** Write or change a note; share it as a love letter or in chat; delete it. */
function NoteSheet(props: { item: Item<NoteData> | null; space: Space; onClose: () => void; onSaved: () => void; goTo: (tab: Tab) => void }) {
  const { item, space } = props
  const partner = space.members.find((m) => m.id !== space.me) ?? null
  const mine = !item || item.owner === space.me
  const [title, setTitle] = useState(item?.data.title ?? '')
  const [body, setBody] = useState(item?.data.body ?? '')
  const [pinned, setPinned] = useState(!!item?.data.pinned)
  const [visibility, setVisibility] = useState<'private' | 'shared'>(item?.visibility ?? 'private')
  const { busy, error, run, setError } = useSubmit()
  const area = useRef<HTMLTextAreaElement>(null)
  const changed = !item || title !== item.data.title || body !== item.data.body || pinned !== !!item.data.pinned || visibility !== item.visibility

  // The writing box grows with the words (up to most of the screen; then it scrolls).
  useEffect(() => {
    const el = area.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, window.innerHeight * 0.55)}px`
  }, [body])

  async function save(e?: FormEvent) {
    e?.preventDefault()
    if (!title.trim() && !body.trim()) return setError(t('Write something first.'))
    const data: NoteData = { ...item?.data, title: title.trim(), body: body.replace(/\s+$/, ''), pinned }
    if (await run(() => (item ? api.updateItem(item.id, data, mine ? visibility : undefined) : api.addItem('note', data, visibility)))) {
      props.onSaved()
      props.onClose()
    }
  }

  const current: NoteData = { title: title.trim(), body, pinned }
  const heading = noteTitle(current) || t('Untitled')

  return (
    <Sheet title={item ? `📝 ${t('Note')}` : `📝 ${t('New note')}`} onClose={props.onClose} dirty={changed && (!!title.trim() || !!body.trim())}>
      <form className="form note-form" onSubmit={save}>
        <input className="note-title-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('Title')} aria-label={t('Title')} maxLength={120} />
        <textarea ref={area} className="note-body-input" value={body} onChange={(e) => setBody(e.target.value)} placeholder={t('Write anything…')} aria-label={t('Note')} maxLength={20000} rows={8} autoFocus={!item} />
        {partner && mine && (
          <Segmented
            label={t('Who can see it')}
            value={visibility}
            onChange={setVisibility}
            options={[
              { value: 'private', label: `🔒 ${t('Only me')}` },
              { value: 'shared', label: `💞 ${t('Share with {name}', { name: partner.displayName })}` },
            ]}
          />
        )}
        {!mine && <p className="muted small">💞 {t('Shared by {name}. You can both change it.', { name: partner?.displayName ?? '' })}</p>}
        <label className="check">
          <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} />
          📌 {t('Pin to the top')}
        </label>
        {item && <p className="muted small">{t('Last changed {when}', { when: timeAgo(item.updatedAt) })}</p>}
        {error && <p className="error">{error}</p>}
        <button className="button primary" disabled={busy || !changed}>
          {busy ? t('Saving…') : t('Save')}
        </button>
        {item && partner && (
          <div className="row-buttons note-share">
            <button
              type="button"
              className="button"
              onClick={() => {
                draftLetter(heading, body)
                props.onClose()
                props.goTo('letters')
              }}
            >
              💌 {t('Send as a love letter')}
            </button>
            <ShareInChat
              share={{ kind: 'note', id: item.id, emoji: '📝', title: heading, tab: 'notes', text: body }}
              confirmText={item.visibility === 'private' ? t('This note is only for you. Send a copy to {name} in chat?', { name: partner.displayName }) : undefined}
            />
          </div>
        )}
        {item && (
          <button
            type="button"
            className="button danger"
            disabled={busy}
            onClick={() => {
              props.onClose()
              removeWithUndo(item, heading, props.onSaved)
            }}
          >
            {t('Delete')}
          </button>
        )}
      </form>
    </Sheet>
  )
}
