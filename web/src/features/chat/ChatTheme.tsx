import { logChatEvent } from './chatEvents'
import { useState } from 'react'
import { usePhotoPicker } from '../../components/PhotoPicker'
import { Sheet } from '../../components/Sheet'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { t } from '../../lib/i18n'
import { usePhotoUrl } from '../../lib/photos'
import type { Item } from '../../lib/types'

/** The chat's look, shared by both of us (one "chat_theme" item). */
export interface ChatThemeData {
  wallpaper: string
  bubble: string
  photoId?: string | null
}

export const WALLPAPERS = ['plain', 'blush', 'sky', 'mint', 'hearts', 'stars', 'night', 'photo'] as const
const WALLPAPER_LABELS: Record<string, string> = {
  plain: 'Plain', blush: 'Blush', sky: 'Sky', mint: 'Mint', hearts: 'Hearts', stars: 'Stars', night: 'Night', photo: 'Our photo',
}
export const BUBBLES: { value: string; color: string; label: string }[] = [
  { value: 'theme', color: 'var(--accent)', label: 'App colour' },
  { value: 'pink', color: '#e8578f', label: 'Pink' },
  { value: 'blue', color: '#2f7fd6', label: 'Blue' },
  { value: 'green', color: '#1b9470', label: 'Green' },
  { value: 'purple', color: '#7b5cd6', label: 'Purple' },
  { value: 'orange', color: '#e0702a', label: 'Orange' },
  { value: 'black', color: '#2b2b30', label: 'Black' },
]
export const THEME_LABELS = [...Object.values(WALLPAPER_LABELS), ...BUBBLES.map((b) => b.label)]

export const DEFAULT_CHAT_THEME: ChatThemeData = { wallpaper: 'plain', bubble: 'theme' }

export function bubbleColor(theme: ChatThemeData): string {
  return BUBBLES.find((b) => b.value === theme.bubble)?.color ?? 'var(--accent)'
}

/** The wallpaper layer behind the messages. */
export function ChatWallpaper({ theme }: { theme: ChatThemeData }) {
  const photo = usePhotoUrl(theme.wallpaper === 'photo' ? theme.photoId : null)
  if (theme.wallpaper === 'plain') return null
  return (
    <div
      className={`chat-wallpaper wp-${theme.wallpaper}`}
      // A light veil keeps messages readable while our photo still shows clearly.
      style={photo ? { backgroundImage: `linear-gradient(color-mix(in srgb, var(--bg) 18%, transparent), color-mix(in srgb, var(--bg) 32%, transparent)), url("${photo}")` } : undefined}
      aria-hidden
    />
  )
}

export function ChatThemeSheet(props: { item: Item<ChatThemeData> | null; onClose: () => void; onSaved: () => void }) {
  const [theme, setTheme] = useState<ChatThemeData>(props.item?.data ?? DEFAULT_CHAT_THEME)
  const { busy, error, run } = useSubmit()
  const photo = usePhotoPicker((ids) => setTheme((th) => ({ ...th, wallpaper: 'photo', photoId: ids[0] })), { multiple: false })
  const ourPhoto = usePhotoUrl(theme.photoId)

  async function save() {
    const before = props.item?.data ?? DEFAULT_CHAT_THEME
    if (await run(() => (props.item ? api.updateItem(props.item.id, theme) : api.addItem('chat_theme', theme)))) {
      // Leave a note in the chat, so we both see what changed and when.
      if (before.wallpaper !== theme.wallpaper || (theme.wallpaper === 'photo' && before.photoId !== theme.photoId)) {
        await logChatEvent({ type: 'wallpaper', detail: WALLPAPER_LABELS[theme.wallpaper as keyof typeof WALLPAPER_LABELS] ?? theme.wallpaper })
      }
      if (before.bubble !== theme.bubble) await logChatEvent({ type: 'bubble' })
      props.onSaved()
      props.onClose()
    }
  }

  return (
    <Sheet title={t('Chat theme')} onClose={props.onClose}>
      <div className="form">
        <div className="field">
          <span className="field-label">{t('Wallpaper')}</span>
          <div className="wp-options">
            {WALLPAPERS.map((w) => (
              <button
                key={w}
                className={`wp-option wp-${w}`}
                aria-pressed={theme.wallpaper === w}
                style={w === 'photo' && ourPhoto ? { backgroundImage: `url("${ourPhoto}")`, backgroundSize: 'cover', backgroundPosition: 'center' } : undefined}
                onClick={() => (w === 'photo' && !theme.photoId ? photo.pick() : setTheme({ ...theme, wallpaper: w }))}
              >
                <span>{t(WALLPAPER_LABELS[w])}</span>
              </button>
            ))}
          </div>
          {photo.element}
          {photo.error && <p className="error">{photo.error}</p>}
          {theme.wallpaper === 'photo' && (
            <button className="button small" onClick={photo.pick} disabled={photo.busy}>
              {photo.busy ? t('Uploading…') : t('Choose another photo')}
            </button>
          )}
        </div>
        <div className="field">
          <span className="field-label">{t('My bubbles')}</span>
          <div className="swatches">
            {BUBBLES.map((b) => (
              <button
                key={b.value}
                className="swatch-button"
                role="radio"
                aria-checked={theme.bubble === b.value}
                aria-label={t(b.label)}
                title={t(b.label)}
                style={{ background: b.color }}
                onClick={() => setTheme({ ...theme, bubble: b.value })}
              />
            ))}
          </div>
        </div>
        <p className="field-hint">{t('The chat theme changes for both of you.')}</p>
        {error && <p className="error">{error}</p>}
        <button className="button primary" onClick={save} disabled={busy || photo.busy}>
          {busy ? t('Saving…') : t('Save')}
        </button>
      </div>
    </Sheet>
  )
}
