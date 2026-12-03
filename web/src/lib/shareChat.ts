import { formatDate } from './dates'
import { t } from './i18n'
import { sendChat } from './outbox'
import { showToast } from './toast'

/**
 * Something from another screen shared into our chat as a little card ("📅 Dinner at Mama's · Sat"):
 * tap it to open that screen. A note can carry its words (`text`), so a private note can be read
 * by my partner right there in the chat.
 */
export interface ShareData {
  /** The record's kind and id (what it was when shared). */
  kind: string
  id: string
  emoji: string
  title: string
  sub?: string
  /** The screen it opens (a Tab id). */
  tab: string
  /** The full words, for a note (up to 2000 characters). */
  text?: string
}

/** Sends it to chat (works offline too: it goes out when we're back online). */
export async function shareInChat(share: ShareData): Promise<boolean> {
  const clean: ShareData = {
    ...share,
    title: share.title.trim().slice(0, 120) || t('Untitled'),
    sub: share.sub?.trim().slice(0, 120) || undefined,
    text: share.text?.slice(0, 2000) || undefined,
  }
  const ok = await sendChat({ share: clean })
  showToast(ok ? `💬 ${t('Shared in chat')}` : t('Couldn’t send. It will try again when you’re online.'))
  return ok
}

/** A day for a shared card, as a date ("6 Dec"), not "Today": the card is read later too. */
export function shareDay(date: string | null | undefined): string {
  return date ? formatDate(date, undefined, { relative: false }) : ''
}
