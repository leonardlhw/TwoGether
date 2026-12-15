import { removeWithUndo, showToast } from '../../lib/toast'
import { putAway } from '../kitchen/kitchenActions'
import type { PantryData } from '../kitchen/kitchenLogic'
import { useState, type FormEvent } from 'react'
import { celebrate } from '../../lib/motion'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import type { Item, Space } from '../../lib/types'
import { Field } from '../../components/Field'
import { Segmented } from '../../components/Segmented'
import { Sheet } from '../../components/Sheet'
import { todayISO } from '../../lib/dates'
import { DEFAULT_BUDGET, parseAmount, type BudgetData, type ExpenseData, type Split } from '../../lib/money'

/** One thing to buy. Either of us can add, tick or remove it, and both phones update live. */
export interface ShoppingData {
  text: string
  done: boolean
  /** Who put it in the basket. */
  doneBy?: string | null
  /** The kitchen ingredient it is (added from Kitchen: once bought, it goes into the kitchen). */
  ing?: string | null
  /** Added from Kitchen. */
  kitchen?: boolean
}

export const QUICK_ADD = ['Milk', 'Eggs', 'Bread', 'Rice', 'Fruit', 'Vegetables', 'Chicken', 'Toilet paper', 'Snacks', 'Bottled water']

/** Open items on the list (for the shortcut tile). */
export function toBuy(items: Item<ShoppingData>[] | null): number {
  return items?.filter((i) => !i.data.done).length ?? 0
}

export function ShoppingScreen({ space }: { space: Space }) {
  const list = useItems<ShoppingData>('shopping')
  const pantry = useItems<PantryData>('pantry')
  const [text, setText] = useState('')
  const { busy, error, run } = useSubmit()
  const items = list.data ?? []
  const open = items.filter((i) => !i.data.done).reverse() // newest on top
  const basket = items.filter((i) => i.data.done)
  const onList = new Set(open.map((i) => i.data.text.toLowerCase()))
  const nameOf = (id: string | null | undefined) =>
    id === space.me ? t('Me') : (space.members.find((m) => m.id === id)?.displayName ?? '')

  async function add(value: string) {
    // Several at once: "eggs, milk, bread"
    const names = value.split(/[,，\n]/).map((s) => s.trim()).filter((s) => s && !onList.has(s.toLowerCase()))
    if (!names.length) return
    if (await run(async () => {
      for (const n of names) await api.addItem<ShoppingData>('shopping', { text: (n[0].toUpperCase() + n.slice(1)).slice(0, 80), done: false })
    })) {
      setText('')
      list.reload()
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    add(text)
  }

  const toggle = async (i: Item<ShoppingData>) => {
    if (await run(() => api.updateItem<ShoppingData>(i.id, { ...i.data, done: !i.data.done, doneBy: i.data.done ? null : space.me }))) {
      // The last thing on the list went in the basket.
      if (!i.data.done && open.length === 1) celebrate(['🛒', '🎉', '✨'], null, 22)
      list.reload()
      // Bought: into the kitchen (if we use Kitchen, or it came from there).
      if (!i.data.done && (i.data.kitchen || (pantry.data?.length ?? 0) > 0)) {
        const where = await putAway(i.data, pantry.data ?? []).catch(() => null)
        if (where) {
          showToast(t('{name} → {place}', { name: i.data.text, place: where }))
          pantry.reload()
        }
      }
    }
  }
  const remove = (i: Item<ShoppingData>) => removeWithUndo(i, i.data.text, list.reload)
  const [costFor, setCostFor] = useState<string[] | null>(null)
  const clearBasket = async () => {
    if (!confirm(t('Remove everything in the basket?'))) return
    const names = basket.map((i) => i.data.text)
    if (await run(async () => {
      for (const i of basket) await api.removeItem(i.id)
    })) {
      list.reload()
      setCostFor(names) // then: how much was it? (logged in Money)
    }
  }

  return (
    <div className="stack">
      <form className="card form" onSubmit={submit}>
        <div className="shop-add">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t('Add something… (eggs, milk)')}
            aria-label={t('Add something to buy')}
            enterKeyHint="done"
            maxLength={200}
          />
          <button className="button primary" disabled={busy || !text.trim()}>
            {t('Add')}
          </button>
        </div>
        <div className="chips">
          {QUICK_ADD.filter((q) => !onList.has(t(q).toLowerCase())).map((q) => (
            <button type="button" key={q} className="chip" onClick={() => add(t(q))} disabled={busy}>
              + {t(q)}
            </button>
          ))}
        </div>
        {error && <p className="error">{error}</p>}
      </form>

      <section className="card">
        <div className="card-head">
          <h2>🛒 {t('To buy')}</h2>
          <span className="muted small">{open.length}</span>
        </div>
        {open.length === 0 ? (
          <p className="muted small">{t('Nothing to buy. 🎉')}</p>
        ) : (
          <ul className="list shop-list">
            {open.map((i) => (
              <li key={i.id}>
                <button className="shop-item" onClick={() => toggle(i)} disabled={busy}>
                  <span className="shop-box" aria-hidden />
                  <span className="shop-text">{i.data.text}</span>
                  <span className="muted small">{nameOf(i.owner)}</span>
                </button>
                <button className="icon-button" onClick={() => remove(i)} aria-label={t('Delete')}>
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {basket.length > 0 && (
        <section className="card">
          <div className="card-head">
            <h2>🧺 {t('In the basket')}</h2>
            <button className="button small" onClick={clearBasket} disabled={busy}>
              {t('Clear basket')}
            </button>
          </div>
          <ul className="list shop-list">
            {basket.map((i) => (
              <li key={i.id}>
                <button className="shop-item done" onClick={() => toggle(i)} disabled={busy}>
                  <span className="shop-box" aria-hidden>
                    ✓
                  </span>
                  <span className="shop-text">{i.data.text}</span>
                  <span className="muted small">{nameOf(i.data.doneBy)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {costFor && <CostSheet space={space} items={costFor} onClose={() => setCostFor(null)} />}
    </div>
  )
}

/** After shopping: how much did it cost? Saved as a Groceries expense in Money (or skip). */
function CostSheet({ space, items, onClose }: { space: Space; items: string[]; onClose: () => void }) {
  const partner = space.members.find((m) => m.id !== space.me)
  const budgets = useItems<BudgetData>('budget')
  const currency = budgets.data?.[0]?.data.currency || DEFAULT_BUDGET.currency
  const [amount, setAmount] = useState('')
  const [paidBy, setPaidBy] = useState(space.me)
  const [split, setSplit] = useState<Split>('personal')
  const { busy, error, run, setError } = useSubmit()
  const note = `${t('Groceries')}: ${items.slice(0, 5).join(', ')}${items.length > 5 ? '…' : ''}`

  async function save(e: FormEvent) {
    e.preventDefault()
    const cents = parseAmount(amount)
    if (!cents) return setError(t('Enter an amount above zero.'))
    const data: ExpenseData = { amount: cents, note: note.slice(0, 60), category: 'Groceries', paidBy: split === 'personal' ? space.me : paidBy, split, date: todayISO() }
    if (await run(() => api.addItem('expense', data))) {
      celebrate(['🧾', '✨'], null, 10)
      onClose()
    }
  }

  return (
    <Sheet title={`🧾 ${t('How much did it cost?')}`} onClose={onClose}>
      <form className="form" onSubmit={save}>
        <p className="muted small">{t('Save this shop as a Groceries expense in Money.')}</p>
        <Field label={t('Amount ({currency})', { currency })} value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="85.00" autoFocus />
        {partner && (
          <>
            <Segmented label={t('Who paid')} value={paidBy} onChange={setPaidBy} options={[{ value: space.me, label: t('Me') }, { value: partner.id, label: partner.displayName }]} />
            <Segmented
              label={t('Split')}
              value={split}
              onChange={setSplit}
              options={[
                { value: 'equal', label: t('Half each') },
                { value: 'personal', label: t('Just mine') },
              ]}
            />
          </>
        )}
        {error && <p className="error">{error}</p>}
        <button className="button primary" disabled={busy}>
          {busy ? t('Saving…') : t('Save to Money')}
        </button>
        <button type="button" className="button" onClick={onClose}>
          {t('Skip')}
        </button>
      </form>
    </Sheet>
  )
}
