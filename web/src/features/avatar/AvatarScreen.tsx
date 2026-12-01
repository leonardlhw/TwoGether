import { useState } from 'react'
import { Segmented } from '../../components/Segmented'
import { Sheet } from '../../components/Sheet'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import { celebrate, haptic } from '../../lib/motion'
import type { Space } from '../../lib/types'
import { logChatEvent } from '../chat/chatEvents'
import type { Tab } from '../Shell'
import { Avatar } from './Avatar'
import { ACTIONS, avatarOf, EXTRAS, EYES, HAIR_COLORS, HAIRS, hasAvatar, LABELS, MOUTHS, OUTFITS, SKINS, type AvatarData } from './avatarLogic'
import { AvatarScene } from './AvatarScene'

/** Our avatars: make mine, and have them hug, kiss, high five… (sent to my partner in chat). */
export function AvatarScreen({ space, goTo }: { space: Space; goTo: (tab: Tab) => void }) {
  const avatars = useItems<AvatarData>('avatar')
  const partner = space.members.find((m) => m.id !== space.me)
  const me = avatarOf(avatars.data, space.me, 0, space.members.find((m) => m.id === space.me)?.gender)
  const them = partner ? avatarOf(avatars.data, partner.id, 1, partner.gender) : avatarOf(null, 'x', 1)
  const [action, setAction] = useState<string | null>('wave')
  const [play, setPlay] = useState(0)
  const [editing, setEditing] = useState(false)
  const [sent, setSent] = useState<string | null>(null)
  const { busy, error, run } = useSubmit()

  async function doAction(id: string, el: Element) {
    haptic(15)
    setAction(id)
    setPlay((p) => p + 1)
    if (!partner) return
    if (await run(() => api.addItem('chat', { avatar: { action: id } }))) {
      setSent(id)
      setTimeout(() => setSent(null), 2200)
      celebrate([ACTIONS.find((a) => a.id === id)?.emoji ?? '💕'], el, 8)
    }
  }

  return (
    <div className="stack">
      <section className="card avatar-stage">
        <AvatarScene left={me} right={them} action={action} play={play} />
        <div className="avatar-names">
          <span>{t('Me')}</span>
          <span>{partner?.displayName ?? ''}</span>
        </div>
        {!hasAvatar(avatars.data, space.me) && avatars.data && <p className="muted small">{t('This is a starter avatar. Make it look like you! 👇')}</p>}
        <button className="button" onClick={() => setEditing(true)}>
          🧑‍🎨 {t('Edit my avatar')}
        </button>
      </section>

      <section className="card">
        <h2>{t('Do something together')}</h2>
        <p className="muted small">{partner ? t('Tap an action: it plays here and {name} gets it in chat.', { name: partner.displayName }) : t('Tap an action to see it.')}</p>
        <div className="action-grid">
          {ACTIONS.map((a) => (
            <button key={a.id} className={action === a.id ? 'action-btn on' : 'action-btn'} onClick={(e) => doAction(a.id, e.currentTarget)} disabled={busy}>
              <span aria-hidden>{a.emoji}</span>
              {sent === a.id ? t('Sent ✓') : t(a.label)}
            </button>
          ))}
        </div>
        {error && <p className="error">{error}</p>}
        {partner && (
          <button className="link-button" onClick={() => goTo('chat')}>
            💬 {t('See it in chat')} ›
          </button>
        )}
      </section>

      {editing && (
        <AvatarEditor
          start={me}
          existing={(avatars.data ?? []).filter((a) => a.owner === space.me).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0] ?? null}
          onClose={() => setEditing(false)}
          onSaved={() => {
            avatars.reload()
            setAction('love')
            setPlay((p) => p + 1)
          }}
        />
      )}
    </div>
  )
}

type Part = 'skin' | 'hair' | 'eyes' | 'mouth' | 'extra' | 'outfit'

function AvatarEditor({ start, existing, onClose, onSaved }: { start: AvatarData; existing: { id: string } | null; onClose: () => void; onSaved: () => void }) {
  const [a, setA] = useState<AvatarData>(start)
  const [part, setPart] = useState<Part>('hair')
  const { busy, error, run } = useSubmit()
  const set = (patch: Partial<AvatarData>) => setA((x) => ({ ...x, ...patch }))

  async function save(el: Element) {
    if (await run(() => (existing ? api.updateItem(existing.id, a) : api.addItem('avatar', a)))) {
      await logChatEvent({ type: 'avatar' })
      celebrate(['✨', '💕', '🎨'], el, 16)
      onSaved()
      onClose()
    }
  }

  const options = (list: readonly string[], key: keyof AvatarData) => (
    <div className="chips">
      {list.map((v) => (
        <button key={v} type="button" className={a[key] === v ? 'chip selected' : 'chip'} onClick={() => set({ [key]: v } as Partial<AvatarData>)}>
          {t(LABELS[v] ?? v)}
        </button>
      ))}
    </div>
  )
  const swatches = (list: string[], key: keyof AvatarData) => (
    <div className="swatches">
      {list.map((c) => (
        <button key={c} type="button" className={a[key] === c ? 'swatch on' : 'swatch'} style={{ background: c }} onClick={() => set({ [key]: c } as Partial<AvatarData>)} aria-label={c} />
      ))}
    </div>
  )

  return (
    <Sheet title={`🧑‍🎨 ${t('My avatar')}`} onClose={onClose}>
      <div className="form avatar-editor">
        <div className="avatar-preview">
          <Avatar data={a} />
        </div>
        <Segmented
          label={t('Change')}
          value={part}
          onChange={setPart}
          options={[
            { value: 'skin', label: '🎨' },
            { value: 'hair', label: '💇' },
            { value: 'eyes', label: '👀' },
            { value: 'mouth', label: '👄' },
            { value: 'extra', label: '🎀' },
            { value: 'outfit', label: '👕' },
          ]}
        />
        {part === 'skin' && (
          <div className="field">
            <span className="field-label">{t('Skin')}</span>
            {swatches(SKINS, 'skin')}
          </div>
        )}
        {part === 'hair' && (
          <>
            <div className="field">
              <span className="field-label">{t('Hairstyle')}</span>
              {options(HAIRS, 'hair')}
            </div>
            <div className="field">
              <span className="field-label">{t('Hair colour')}</span>
              {swatches(HAIR_COLORS, 'hairColor')}
            </div>
          </>
        )}
        {part === 'eyes' && (
          <div className="field">
            <span className="field-label">{t('Eyes')}</span>
            {options(EYES, 'eyes')}
          </div>
        )}
        {part === 'mouth' && (
          <div className="field">
            <span className="field-label">{t('Mouth')}</span>
            {options(MOUTHS, 'mouth')}
          </div>
        )}
        {part === 'extra' && (
          <div className="field">
            <span className="field-label">{t('Extras')}</span>
            {options(EXTRAS, 'extra')}
          </div>
        )}
        {part === 'outfit' && (
          <div className="field">
            <span className="field-label">{t('Outfit')}</span>
            {swatches(OUTFITS, 'outfit')}
          </div>
        )}
        {error && <p className="error">{error}</p>}
        <button className="button primary" onClick={(e) => save(e.currentTarget)} disabled={busy}>
          {busy ? t('Saving…') : t('Save my avatar')}
        </button>
      </div>
    </Sheet>
  )
}
