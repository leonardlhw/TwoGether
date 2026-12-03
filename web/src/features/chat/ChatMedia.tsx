import { useState } from 'react'
import { PhotoViewer } from '../../components/PhotoViewer'
import { Segmented } from '../../components/Segmented'
import { Sheet } from '../../components/Sheet'
import { formatDate, todayISO } from '../../lib/dates'
import { useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import { usePhotoUrl } from '../../lib/photos'
import type { Item } from '../../lib/types'
import type { ChatData } from './ChatScreen'
import { VoiceNote } from './VoiceNote'
import { canTranscribe, setVoiceTextOn, voiceTextOn } from '../../lib/transcribe'

type View = 'photos' | 'links' | 'voice'
const LINK = /https?:\/\/[^\s<>"')]+/g

/** Links written in our messages, newest first. */
export function chatLinks(messages: Item<ChatData>[]): { url: string; at: string; id: string }[] {
  const out: { url: string; at: string; id: string }[] = []
  for (const m of messages) {
    if (m.data.unsent) continue
    for (const url of m.data.text?.match(LINK) ?? []) out.push({ url, at: m.createdAt, id: m.id })
  }
  return out.sort((a, b) => b.at.localeCompare(a.at))
}

/** Everything we've sent in chat, by type: photos, links and voice messages. */
export function ChatMediaSheet({ onClose }: { messages: Item<ChatData>[]; onClose: () => void; onJump: (id: string) => void }) {
  const all = useItems<ChatData>('chat')
  const [view, setView] = useState<View>('photos')
  const [viewing, setViewing] = useState<number | null>(null)
  const list = [...(all.data ?? [])].filter((m) => !m.data.unsent).reverse()
  const photos = list.filter((m) => m.data.photoId && !m.data.viewOnce).map((m) => m.data.photoId!)
  const links = chatLinks(list)
  const voices = list.filter((m) => m.data.audioId)
  const [textOn, setTextOn] = useState(voiceTextOn)

  return (
    <Sheet title={t('Photos, links and voice')} onClose={onClose} dirty={false}>
      <Segmented
        label={t('Show')}
        value={view}
        onChange={setView}
        options={[
          { value: 'photos', label: `📷 ${photos.length}` },
          { value: 'links', label: `🔗 ${links.length}` },
          { value: 'voice', label: `🎤 ${voices.length}` },
        ]}
      />
      {!all.data ? (
        <p className="muted">{t('Loading…')}</p>
      ) : view === 'photos' ? (
        photos.length ? (
          <div className="chat-media-grid">
            {photos.map((id, i) => (
              <MediaThumb key={id} id={id} onOpen={() => setViewing(i)} />
            ))}
          </div>
        ) : (
          <p className="muted">{t('No photos yet.')}</p>
        )
      ) : view === 'links' ? (
        links.length ? (
          <ul className="list chat-links">
            {links.map((l) => (
              <li key={l.id + l.url}>
                <a href={l.url} target="_blank" rel="noreferrer noopener">
                  {l.url.replace(/^https?:\/\/(www\.)?/, '')}
                </a>
                <span className="muted small">{formatDate(todayISO(new Date(l.at)))}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">{t('No links yet.')}</p>
        )
      ) : voices.length || canTranscribe() ? (
        <>
        {canTranscribe() && (
          <label className="check voice-text-setting">
            <input
              type="checkbox"
              checked={textOn}
              onChange={(e) => {
                setVoiceTextOn(e.target.checked)
                setTextOn(e.target.checked)
              }}
            />
            <span>
              {t('Write out my voice messages as text')}
              <span className="muted small block">{t('Done on this phone while you record. Try it: if your recordings come out silent, turn it off.')}</span>
            </span>
          </label>
        )}
        {!voices.length && <p className="muted">{t('No voice messages yet.')}</p>}
        <ul className="list chat-voices">
          {voices.map((m) => (
            <li key={m.id}>
              <VoiceNote audioId={m.data.audioId!} seconds={m.data.seconds} transcript={m.data.transcript} />
              <span className="muted small">{formatDate(todayISO(new Date(m.createdAt)))}</span>
            </li>
          ))}
        </ul>
        </>
      ) : (
        <p className="muted">{t('No voice messages yet.')}</p>
      )}
      {viewing !== null && <PhotoViewer photoIds={photos} start={viewing} onClose={() => setViewing(null)} />}
    </Sheet>
  )
}

function MediaThumb({ id, onOpen }: { id: string; onOpen: () => void }) {
  const url = usePhotoUrl(id)
  return <button className="chat-media-thumb" onClick={onOpen} aria-label={t('Open photo')} style={url ? { backgroundImage: `url(${url})` } : undefined} />
}
