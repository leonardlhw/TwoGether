import { useState } from 'react'
import { t } from '../lib/i18n'
import { shareInChat, type ShareData } from '../lib/shareChat'

/**
 * "💬 Share in chat" for any record (an event, a trip, an expense…): sends a card my partner can tap
 * to open it. `confirmText` asks first (e.g. a private note about to be seen).
 */
export function ShareInChat({ share, confirmText, onShared, small }: { share: ShareData; confirmText?: string; onShared?: () => void; small?: boolean }) {
  const [busy, setBusy] = useState(false)
  return (
    <button
      type="button"
      className={small ? 'button small share-chat' : 'button share-chat'}
      disabled={busy}
      onClick={async () => {
        if (confirmText && !window.confirm(confirmText)) return
        setBusy(true)
        const ok = await shareInChat(share)
        setBusy(false)
        if (ok) onShared?.()
      }}
    >
      💬 {t('Share in chat')}
    </button>
  )
}
