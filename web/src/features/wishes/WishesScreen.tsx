import { ShareInChat } from '../../components/ShareInChat'
import { removeWithUndo } from '../../lib/toast'
import { useCallback, useState } from 'react'
import { celebrate } from '../../lib/motion'
import { Field } from '../../components/Field'
import { Segmented } from '../../components/Segmented'
import { Sheet } from '../../components/Sheet'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { daysBetween, nextYearly, todayISO } from '../../lib/dates'
import { useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import { DEFAULT_BUDGET, formatMoney, parseAmount, type BudgetData } from '../../lib/money'
import type { Item, Space } from '../../lib/types'

/** Something I'd love to get. Shared, so my partner can see it. */
export interface WishData {
  title: string
  link: string
  /** Cents, or null. */
  price: number | null
  note: string
  /** The shop page's picture (https), found when the link was saved. */
  image?: string
}

/** "I'll get this": private to the person buying, so the wisher never sees it. */
export interface WishClaimData {
  wishId: string
}

/** My secret gift ideas for my partner (private). */
export interface GiftIdeaData {
  title: string
  note: string
  bought: boolean
}

type View = 'theirs' | 'mine' | 'ideas'

/** The next birthday or anniversary coming within `days`, for the gift reminder on Us. */
export function nextOccasion(space: Space, today = todayISO(), days = 21): { title: string; daysLeft: number } | null {
  const partner = space.members.find((m) => m.id !== space.me)
  const list: { title: string; daysLeft: number }[] = []
  if (partner?.birthday) {
    const next = nextYearly(partner.birthday, today)
    list.push({ title: t("{name}'s birthday", { name: partner.displayName }), daysLeft: daysBetween(today, next.date) })
  }
  if (space.startDate) {
    const next = nextYearly(space.startDate, today)
    if (next.years > 0) list.push({ title: t('Our anniversary'), daysLeft: daysBetween(today, next.date) })
  }
  return list.filter((o) => o.daysLeft <= days).sort((a, b) => a.daysLeft - b.daysLeft)[0] ?? null
}

export function WishesScreen({ space }: { space: Space }) {
  const partner = space.members.find((m) => m.id !== space.me)
  const [view, setView] = useState<View>(partner ? 'theirs' : 'mine')
  const occasion = nextOccasion(space)

  return (
    <div className="stack">
      {occasion && (
        <section className="card occasion">
          <span aria-hidden>🎁</span>
          <div>
            <strong>{occasion.title}</strong>
            <p className="muted small">{occasion.daysLeft === 0 ? t('Today!') : occasion.daysLeft === 1 ? t('Tomorrow!') : t('In {n} days', { n: occasion.daysLeft })}</p>
          </div>
        </section>
      )}
      <Segmented
        label={t('Wishlist')}
        value={view}
        onChange={setView}
        options={[
          ...(partner ? [{ value: 'theirs' as View, label: t("{name}'s", { name: partner.displayName }) }] : []),
          { value: 'mine', label: t('Mine') },
          { value: 'ideas', label: t('Gift ideas 🤫') },
        ]}
      />
      {view === 'theirs' && partner && <TheirWishes space={space} name={partner.displayName} />}
      {view === 'mine' && <MyWishes space={space} />}
      {view === 'ideas' && <GiftIdeas name={partner?.displayName ?? ''} />}
    </div>
  )
}

function useCurrency() {
  const budgets = useItems<BudgetData>('budget')
  return budgets.data?.[0]?.data.currency || DEFAULT_BUDGET.currency
}

function TheirWishes({ space, name }: { space: Space; name: string }) {
  const wishes = useItems<WishData>('wish')
  const claims = useItems<WishClaimData>('wish_claim')
  const currency = useCurrency()
  const { busy, error, run } = useSubmit()
  const theirs = (wishes.data ?? []).filter((w) => w.owner !== space.me).reverse()
  const claimOf = (id: string) => claims.data?.find((c) => c.owner === space.me && c.data.wishId === id) ?? null

  const toggle = (w: Item<WishData>, el?: Element) => {
    const c = claimOf(w.id)
    if (!c) celebrate(['🎁', '💝', '✨'], el, 14)
    run(() => (c ? api.removeItem(c.id) : api.addItem<WishClaimData>('wish_claim', { wishId: w.id }, 'private'))).then(claims.reload)
  }

  if (!wishes.data) return <p className="muted loading-note">{wishes.error || t('Loading…')}</p>
  return (
    <>
      <p className="muted small hint-line">🤫 {t("{name} can't see what you mark as \"I'll get this\".", { name })}</p>
      {theirs.length === 0 && (
        <section className="card empty-state">
          <span className="empty-emoji" aria-hidden>🎁</span>
          <p className="muted">{t('{name} has no wishes yet. Ask them to add some!', { name })}</p>
        </section>
      )}
      {theirs.map((w) => {
        const claimed = !!claimOf(w.id)
        return (
          <section key={w.id} className={claimed ? 'card wish claimed' : 'card wish'}>
            <WishBody w={w.data} currency={currency} />
            <button className={claimed ? 'button small' : 'button primary small'} onClick={(e) => toggle(w, e.currentTarget)} disabled={busy}>
              {claimed ? `✓ ${t("You're getting this")} · ${t('Undo')}` : `🎁 ${t("I'll get this")}`}
            </button>
          </section>
        )
      })}
      {error && <p className="error">{error}</p>}
    </>
  )
}

function WishBody({ w, currency }: { w: WishData; currency: string }) {
  const [broken, setBroken] = useState(false)
  return (
    <div className={w.image && !broken ? 'wish-body has-image' : 'wish-body'}>
      {w.image && !broken && (
        <a className="wish-image" href={w.link || undefined} target="_blank" rel="noreferrer">
          <img src={w.image} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} />
        </a>
      )}
      <div className="wish-text">
      <div className="wish-title">
        <strong>{w.title}</strong>
        {w.price !== null && <span className="wish-price">{formatMoney(w.price, currency)}</span>}
      </div>
      {w.note && <p className="muted small">{w.note}</p>}
      {w.link && (
        <a className="small" href={w.link} target="_blank" rel="noreferrer">
          🔗 {linkLabel(w.link)}
        </a>
      )}
      </div>
    </div>
  )
}

function linkLabel(link: string): string {
  try {
    return new URL(link).hostname.replace(/^www\./, '')
  } catch {
    return link
  }
}

function MyWishes({ space }: { space: Space }) {
  const wishes = useItems<WishData>('wish')
  const currency = useCurrency()
  const [editing, setEditing] = useState<Item<WishData> | 'new' | null>(null)
  const close = useCallback(() => setEditing(null), [])
  const mine = (wishes.data ?? []).filter((w) => w.owner === space.me).reverse()

  return (
    <>
      <button className="button primary" onClick={() => setEditing('new')}>
        + {t('Add a wish')}
      </button>
      {wishes.data && mine.length === 0 && <p className="muted small hint-line">{t('Add things you would love to get. Your partner will see this list.')}</p>}
      {mine.map((w) => (
        <button key={w.id} className="card wish wish-mine" onClick={() => setEditing(w)}>
          <WishBody w={w.data} currency={currency} />
          <span className="chevron" aria-hidden>
            ›
          </span>
        </button>
      ))}
      {editing && <WishSheet item={editing === 'new' ? null : editing} currency={currency} onClose={close} onSaved={wishes.reload} />}
    </>
  )
}

function WishSheet(props: { item: Item<WishData> | null; currency: string; onClose: () => void; onSaved: () => void }) {
  const d = props.item?.data
  const [title, setTitle] = useState(d?.title ?? '')
  const [link, setLink] = useState(d?.link ?? '')
  const [price, setPrice] = useState(d?.price != null ? String(d.price / 100) : '')
  const [note, setNote] = useState(d?.note ?? '')
  const { busy, error, run, setError } = useSubmit()

  async function save() {
    if (!title.trim()) return setError(t('What do you wish for?'))
    const cleanLink = link.trim() && !/^https?:\/\//i.test(link.trim()) ? `https://${link.trim()}` : link.trim()
    // The shop's picture: looked up again only when the link changed (best effort, a few seconds at most).
    let image = cleanLink && cleanLink === d?.link ? d?.image : undefined
    if (cleanLink && cleanLink !== d?.link) {
      image = await Promise.race([
        api.linkPreview(cleanLink).then((p) => p.image || undefined, () => undefined),
        new Promise<undefined>((r) => setTimeout(() => r(undefined), 6000)),
      ])
    }
    const data: WishData = { title: title.trim(), link: cleanLink, price: price.trim() ? parseAmount(price) : null, note: note.trim(), ...(image ? { image } : {}) }
    if (await run(() => (props.item ? api.updateItem(props.item.id, data) : api.addItem('wish', data)))) {
      props.onSaved()
      props.onClose()
    }
  }

  async function remove() {
    if (props.item && confirm(t('Remove this wish?')) && (await run(() => api.removeItem(props.item!.id)))) {
      props.onSaved()
      props.onClose()
    }
  }

  return (
    <Sheet title={props.item ? t('Edit wish') : t('Add a wish')} onClose={props.onClose}>
      <div className="form">
        <Field label={t('I wish for…')} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} placeholder={t('New headphones')} />
        <Field label={t('Price ({currency}, optional)', { currency: props.currency })} value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" />
        <Field label={t('Link (optional)')} value={link} onChange={(e) => setLink(e.target.value)} inputMode="url" placeholder="shopee.com.my/…" />
        <Field label={t('Note (size, colour…)')} value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} />
        {error && <p className="error">{error}</p>}
        <button className="button primary" onClick={save} disabled={busy}>
          {busy ? t('Saving…') : t('Save')}
        </button>
        {props.item && <ShareInChat share={{ kind: 'wish', id: props.item.id, emoji: '🎁', title: props.item.data.title, sub: props.item.data.price ? `${props.currency} ${(props.item.data.price / 100).toFixed(2)}` : undefined, tab: 'wishes' }} />}
        {props.item && (
          <button className="button danger" onClick={remove} disabled={busy}>
            {t('Delete')}
          </button>
        )}
      </div>
    </Sheet>
  )
}

function GiftIdeas({ name }: { name: string }) {
  const ideas = useItems<GiftIdeaData>('gift_idea')
  const [title, setTitle] = useState('')
  const [note, setNote] = useState('')
  const { busy, error, run } = useSubmit()
  const list = [...(ideas.data ?? [])].reverse()

  async function add() {
    if (!title.trim()) return
    if (await run(() => api.addItem<GiftIdeaData>('gift_idea', { title: title.trim(), note: note.trim(), bought: false }, 'private'))) {
      setTitle('')
      setNote('')
      ideas.reload()
    }
  }

  const toggle = (i: Item<GiftIdeaData>) => run(() => api.updateItem(i.id, { ...i.data, bought: !i.data.bought }, 'private')).then(ideas.reload)
  const remove = (i: Item<GiftIdeaData>) => removeWithUndo(i, i.data.title, ideas.reload)

  return (
    <>
      <p className="muted small hint-line">🤫 {t('Only you can see these. Jot down ideas for {name} when they come to you.', { name: name || t('your partner') })}</p>
      <section className="card form">
        <Field label={t('Gift idea')} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} placeholder={t('That thing they looked at twice')} />
        <Field label={t('Note (optional)')} value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} />
        <button className="button primary" onClick={add} disabled={busy || !title.trim()}>
          + {t('Save idea')}
        </button>
        {error && <p className="error">{error}</p>}
      </section>
      {list.length > 0 && (
        <section className="card">
          <ul className="list shop-list">
            {list.map((i) => (
              <li key={i.id}>
                <button className={i.data.bought ? 'shop-item done' : 'shop-item'} onClick={() => toggle(i)} disabled={busy}>
                  <span className="shop-box" aria-hidden>
                    {i.data.bought ? '✓' : ''}
                  </span>
                  <span className="shop-text">
                    {i.data.title}
                    {i.data.note && <span className="muted small"> · {i.data.note}</span>}
                  </span>
                </button>
                <button className="icon-button" onClick={() => remove(i)} aria-label={t('Delete')}>
                  ×
                </button>
              </li>
            ))}
          </ul>
          <p className="muted small">{t('Tick an idea once you have bought it.')}</p>
        </section>
      )}
    </>
  )
}
