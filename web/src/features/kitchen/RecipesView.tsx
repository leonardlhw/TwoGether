import { useState, type FormEvent } from 'react'
import { Field } from '../../components/Field'
import { usePhotoPicker } from '../../components/PhotoPicker'
import { Sheet } from '../../components/Sheet'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { getLang, t } from '../../lib/i18n'
import { usePhotoUrl } from '../../lib/photos'
import type { Item } from '../../lib/types'
import { DishSheet } from './DishSheet'
import { DISHES, STYLES, type Style } from './dishes'
import { ING, ingName, matchIngredient } from './ingredients'
import { showIng } from './kitchenActions'
import { hasIng, timesCooked, type DishIng, type RecipeData } from './kitchenLogic'
import { dishName, spiceText, styleOf, type Kitchen, type Target } from './kitchenUi'
import { STEP_IDS } from './steps'

/** Our recipe book (dishes we've saved or written) and every built-in Malaysian dish with steps, by style. */
export function RecipesView({ k }: { k: Kitchen }) {
  const [q, setQ] = useState('')
  const [style, setStyle] = useState<Style | 'all'>('all')
  const [shown, setShown] = useState(20)
  const [open, setOpen] = useState<Target | null>(null)
  const [editing, setEditing] = useState<Item<RecipeData> | 'new' | null>(null)
  const query = q.trim().toLowerCase()
  const ours = k.recipes.filter((r) => !query || r.data.name.toLowerCase().includes(query)).sort((a, b) => a.data.name.localeCompare(b.data.name))
  const saved = new Set(k.recipes.map((r) => r.data.dishId).filter(Boolean))
  const need = (d: (typeof DISHES)[number]) => d.ings.filter((i) => !hasIng(i, k.have)).length
  // What we can cook with the least shopping first.
  const home = DISHES.filter(
    (d) => STEP_IDS.includes(d.id) && !saved.has(d.id) && (style === 'all' || d.style === style) && (!query || d.en.toLowerCase().includes(query) || d.zh.includes(query)),
  ).sort((a, b) => need(a) - need(b) || a.mins - b.mins)

  return (
    <>
      <div className="recipes-top">
        <input className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Search recipes')} aria-label={t('Search recipes')} />
        <button type="button" className="button primary" onClick={() => setEditing('new')}>
          ＋ {t('Recipe')}
        </button>
      </div>

      {(ours.length > 0 || !query) && (
        <section className="card">
          <div className="card-head">
            <h2>📖 {t('Our recipes')}</h2>
            <span className="muted small">{ours.length}</span>
          </div>
          {ours.length ? (
            <ul className="idea-list">
              {ours.map((r) => (
                <li key={r.id}>
                  <RecipeRow k={k} recipe={r} onOpen={() => setOpen({ kind: 'recipe', recipe: r })} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted small">{t('Dishes you save or write show up here, with how often you’ve cooked them.')}</p>
          )}
        </section>
      )}
      {query && !ours.length && !home.length && <p className="muted small recipes-none">{t('No recipe matches.')}</p>}

      <section className="card">
        <div className="card-head">
          <h2>🍲 {t('Recipes to try')}</h2>
          <span className="muted small">{home.length}</span>
        </div>
        <div className="chips scroll-chips recipes-styles">
          <button
            type="button"
            className={style === 'all' ? 'chip selected' : 'chip'}
            onClick={() => {
              setStyle('all')
              setShown(20)
            }}
          >
            {t('All styles')}
          </button>
          {STYLES.map((st) => (
            <button
              key={st.id}
              type="button"
              className={style === st.id ? 'chip selected' : 'chip'}
              onClick={() => {
                setStyle(st.id)
                setShown(20)
              }}
            >
              {st.emoji} {t(st.label)}
            </button>
          ))}
        </div>
        {home.length > 0 && (
          <ul className="idea-list">
            {home.slice(0, query ? 60 : shown).map((d) => {
              const need = d.ings.filter((i) => !hasIng(i, k.have)).length
              return (
                <li key={d.id}>
                  <button type="button" className="idea-row" onClick={() => setOpen({ kind: 'dish', dish: d })}>
                    <span className="idea-emoji" aria-hidden>
                      {styleOf(d.style)?.emoji ?? '🍲'}
                    </span>
                    <span className="idea-main">
                      <span className="idea-name">{dishName(d)}</span>
                      <span className="idea-sub">
                        {need ? <span className="idea-need">🛒 {t('Need {n}', { n: need })}</span> : <span className="idea-ok">{t('All at home')}</span>}
                        <span className="muted">
                          {' · '}⏱ {t('{n} min', { n: d.mins })}
                          {d.spice ? ` · ${spiceText(d.spice)}` : ''}
                        </span>
                      </span>
                    </span>
                    <span className="chevron" aria-hidden>
                      ›
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
        {!query && home.length > shown && (
          <button type="button" className="link-button idea-more" onClick={() => setShown(shown + 20)}>
            {t('Show {n} more', { n: Math.min(20, home.length - shown) })}
          </button>
        )}
      </section>

      {open && (
        <DishSheet
          k={k}
          target={open}
          onClose={() => setOpen(null)}
          onEdit={
            open.kind === 'recipe'
              ? () => {
                  setEditing(open.recipe)
                  setOpen(null)
                }
              : undefined
          }
        />
      )}
      {editing && <RecipeEditor k={k} recipe={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  )
}

function RecipeRow({ k, recipe, onOpen }: { k: Kitchen; recipe: Item<RecipeData>; onOpen: () => void }) {
  const r = recipe.data
  const photo = usePhotoUrl(r.photoId ?? null)
  const need = r.ings.filter((i) => !hasIng(i, k.have)).length
  const times = timesCooked(k.menu, {
    recipeId: recipe.id,
    dishId: r.dishId,
    name: r.name,
  })
  const style = styleOf(r.style)
  return (
    <button type="button" className="idea-row" onClick={onOpen}>
      {photo ? (
        <img className="idea-photo" src={photo} alt="" />
      ) : (
        <span className="idea-emoji" aria-hidden>
          {style?.emoji ?? '📖'}
        </span>
      )}
      <span className="idea-main">
        <span className="idea-name">{r.name}</span>
        <span className="idea-sub">
          {need ? <span className="idea-need">🛒 {t('Need {n}', { n: need })}</span> : <span className="idea-ok">{t('All at home')}</span>}
          {times > 0 && <span className="muted"> · {t('Cooked {n}×', { n: times })}</span>}
        </span>
      </span>
      <span className="chevron" aria-hidden>
        ›
      </span>
    </button>
  )
}

/** Write or change a recipe: name, style, ingredients, steps, time, spice, a photo. */
function RecipeEditor({ k, recipe, onClose }: { k: Kitchen; recipe: Item<RecipeData> | null; onClose: () => void }) {
  const d = recipe?.data
  const lang = getLang()
  const [name, setName] = useState(d?.name ?? '')
  const [style, setStyle] = useState<Style | ''>(d?.style ?? '')
  const [ings, setIngs] = useState<DishIng[]>(d?.ings ?? [])
  const [ingText, setIngText] = useState('')
  const [steps, setSteps] = useState(d?.steps ?? '')
  const [mins, setMins] = useState(d?.mins ? String(d.mins) : '')
  const [spice, setSpice] = useState<0 | 1 | 2 | 3>(d?.spice ?? 0)
  const [photoId, setPhotoId] = useState<string | null>(d?.photoId ?? null)
  const photo = usePhotoUrl(photoId)
  const picker = usePhotoPicker((ids) => setPhotoId(ids[0] ?? null), {
    multiple: false,
  })
  const { busy, error, run, setError } = useSubmit()

  function addIng() {
    const parts = ingText
      .split(/[,，、\n]/)
      .map((s) => s.trim())
      .filter(Boolean)
    if (!parts.length) return
    setIngs((l) => [...l, ...parts.map((p) => ({ name: p, id: matchIngredient(p) }))])
    setIngText('')
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return setError(t('Give it a name.'))
    const pending = ingText.trim()
      ? ingText
          .split(/[,，、\n]/)
          .map((p) => p.trim())
          .filter(Boolean)
          .map((p) => ({ name: p, id: matchIngredient(p) }))
      : []
    const data: RecipeData = {
      name: name.trim().slice(0, 60),
      style,
      ings: [...ings, ...pending],
      steps: steps.slice(0, 4000),
      mins: Number(mins) || undefined,
      spice,
      photoId,
      ...(d?.dishId ? { dishId: d.dishId } : {}),
    }
    if (await run(() => (recipe ? api.updateItem<RecipeData>(recipe.id, data) : api.addItem<RecipeData>('recipe', data)))) {
      k.reload()
      onClose()
    }
  }

  async function remove() {
    if (recipe && window.confirm(t('Delete this recipe?')) && (await run(() => api.removeItem(recipe.id)))) {
      k.reload()
      onClose()
    }
  }

  return (
    <Sheet title={recipe ? t('Edit recipe') : t('New recipe')} onClose={onClose}>
      <form className="form" onSubmit={save}>
        <Field label={t('Dish')} value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} placeholder={t('Mum’s curry chicken…')} />
        <div className="field">
          <span className="field-label">{t('Style')}</span>
          <div className="chips">
            {STYLES.map((s) => (
              <button key={s.id} type="button" className={style === s.id ? 'chip selected' : 'chip'} onClick={() => setStyle(style === s.id ? '' : s.id)}>
                {s.emoji} {t(s.label)}
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          <span className="field-label">{t('Ingredients')}</span>
          {ings.length > 0 && (
            <div className="chips">
              {ings.map((ing, i) => (
                <button key={i} type="button" className="chip ing-chip" onClick={() => setIngs((l) => l.filter((_, j) => j !== i))} aria-label={t('Remove {name}', { name: showIng(ing) })}>
                  {ing.id && ING.has(ing.id) ? ingName(ing.id, lang) : ing.name}
                  {ing.qty ? ` ${ing.qty}` : ''} ×
                </button>
              ))}
            </div>
          )}
          <div className="pantry-add-row">
            <input
              className="input"
              value={ingText}
              onChange={(e) => setIngText(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addIng())}
              placeholder={t('Add an ingredient…')}
              aria-label={t('Add an ingredient')}
            />
            <button type="button" className="button" onClick={addIng} disabled={!ingText.trim()}>
              ＋
            </button>
          </div>
        </div>
        <label className="field">
          <span className="field-label">{t('Steps (one per line)')}</span>
          <textarea className="textarea" rows={6} value={steps} onChange={(e) => setSteps(e.target.value)} placeholder={t('Fry the garlic, then add the chicken…')} maxLength={4000} />
        </label>
        <div className="two-col">
          <Field label={t('Minutes')} value={mins} onChange={(e) => setMins(e.target.value.replace(/\D/g, ''))} inputMode="numeric" placeholder="30" />
          <div className="field">
            <span className="field-label">{t('Spicy')}</span>
            <div className="chips">
              {([0, 1, 2, 3] as const).map((n) => (
                <button key={n} type="button" className={spice === n ? 'chip selected' : 'chip'} onClick={() => setSpice(n)} aria-label={t('Spice level {n}', { n })}>
                  {n ? spiceText(n) : '🙂'}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="meal-photo-row">
          {photo && <img className="meal-photo-preview" src={photo} alt="" />}
          <button type="button" className="button" onClick={picker.pick} disabled={picker.busy}>
            📷 {picker.status ?? (photoId ? t('Change photo') : t('Add a photo'))}
          </button>
          {photoId && (
            <button type="button" className="link-button" onClick={() => setPhotoId(null)}>
              {t('Remove')}
            </button>
          )}
          {picker.element}
        </div>
        {error && <p className="error">{error}</p>}
        <button className="button primary" disabled={busy}>
          {busy ? t('Saving…') : t('Save')}
        </button>
        {recipe && (
          <button type="button" className="button danger" onClick={() => void remove()} disabled={busy}>
            {t('Delete')}
          </button>
        )}
      </form>
    </Sheet>
  )
}
