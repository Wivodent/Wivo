/**
 * The questions about a shared framework (a bar) in the case editor
 * (docs/PLAN-FRAMEWORK.md §5, §12), drawn from the editor's waiting question
 * (frameworkAsk.ts BarAsk):
 *
 *   - "Which items are on this bar?" (a new bar, or "Edit bar"): the bar's
 *     type, a checkbox per item (one that cannot be on it greyed, with why),
 *     the span and, with the price book, the bar's price; Save, Cancel, and in
 *     Edit bar Remove bar;
 *   - "Same bar as Implant bridge 15–13 (Titanium bar)?" [Same bar] [A new bar];
 *   - "Is this on the existing bar (15–11)?" [Yes, on the bar] [No];
 *   - "The bar is on no item now. Remove the bar too?" [Remove the bar] [Keep it].
 *
 * Every screen that edits a case with useCaseEditor renders it (Add Job, Edit
 * job, the phone). The questions are about the order being entered: nothing
 * is proposed (not a medical device).
 */
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import {
  archOf, barOf, canBeOnBar, chartOrder, isFramework, membersOf, restorationLabel, teethLabel, teethOf,
  type BarRefusal, type CaseItem, type CaseState,
} from '@shared/case'
import { frameworkTypes, type WorkType } from '@shared/pricing/workTypes'
import { workTypePriceFor, type PriceBook } from '@shared/pricing/priceBook'
import type { MessageKey } from '@shared/i18n'
import { WivoIcon } from '@/components/icons/WivoIcon'
import { FOCUS_RING, WIZARD_INPUT, WIZARD_LABEL } from '../wizardTheme'
import { intlLocale, t } from '@/lib/i18n'
import type { BarAsk, WhichAnswer } from './frameworkAsk'
import { Layer } from '../../ui/Layer'

export const BTN = `min-h-[44px] px-4 rounded-xl text-base font-medium flex items-center justify-center gap-2 ${FOCUS_RING}`
export const PRIMARY = `${BTN} text-white bg-accent hover:opacity-90 disabled:opacity-40`
export const SECONDARY = `${BTN} border border-ink-faint/40 bg-bg-card text-ink hover:border-accent`
export const QUIET = `${BTN} text-ink-muted hover:text-ink`

const money = (n: number) => new Intl.NumberFormat(intlLocale, { style: 'currency', currency: 'EUR' }).format(n)

const REFUSAL_KEY: Record<Exclude<BarRefusal, 'on_other_bar'>, MessageKey> = {
  framework: 'framework.refusalFramework', overlay: 'framework.refusalOverlay', no_teeth: 'framework.refusalNoTeeth',
  both_jaws: 'framework.refusalBothJaws', other_jaw: 'framework.refusalOtherJaw',
}

/** An item as the dialogs name it: "Implant bridge 15–13". */
export const itemName = (item: CaseItem): string =>
  `${restorationLabel(item.restoration ?? 'other')} ${teethLabel(teethOf(item)) || '—'}`.trim()

/** A bar as the dialogs name it: "Implant bridge 15–13 (Titanium bar)" (its first item), else "Titanium bar 15–11". */
export function barName(kase: CaseState, bar: CaseItem): string {
  const first = membersOf(kase, bar)[0]
  return first ? `${itemName(first)} (${bar.too || restorationLabel('framework')})` : `${bar.too || restorationLabel('framework')} ${teethLabel(teethOf(bar))}`
}

/** The bar's price line in the dialog: "720 € · 5 × 144 €" or "650 €"; null without a price. */
export function barPriceText(typeName: string | null, units: number, book: PriceBook | undefined): string | null {
  if (!book || !typeName) return null
  const p = workTypePriceFor(typeName, book.workTypes, units)
  if (!p) return null
  return p.mode === 'hammas'
    ? t('framework.pricePerUnit', { total: money(p.amount), n: units, unit: money(p.unit) })
    : money(p.amount)
}

/** Why this item is greyed in "Which items are on this bar?", or null when it may be ticked. */
export function whyNot(kase: CaseState, item: CaseItem, barId: string | null, tickedJaw: 'upper' | 'lower' | null): string | null {
  const own = canBeOnBar(kase, item)
  if (own) return t(REFUSAL_KEY[own as Exclude<BarRefusal, 'on_other_bar'>])
  const on = barOf(kase, item.id)
  if (on && on.id !== barId) return t('framework.refusalOnOtherBar', { teeth: teethLabel(teethOf(on)) })
  if (tickedJaw && archOf(teethOf(item)[0]) !== tickedJaw) return t(REFUSAL_KEY.other_jaw)
  return null
}

function useEscape(active: boolean, onCancel: () => void) {
  useEffect(() => {
    if (!active) return
    // Escape answers Cancel and goes no further (the wizard or the job page would close on it).
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onCancel() } }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [active, onCancel])
}

export function FrameworkDialog({ ask, kase, types, colorOf, book, onWhich, onSame, onExisting, onLastItem }: {
  ask: BarAsk | null
  kase: CaseState
  types: readonly WorkType[]
  colorOf: (id: string) => string
  /** The client's price book: the bar's price in the dialog. Absent (no payments.read): no price. */
  book?: PriceBook
  onWhich: (answer: WhichAnswer | null) => void
  onSame: (choice: 'same' | 'new' | null) => void
  onExisting: (yes: boolean) => void
  onLastItem: (choice: 'remove' | 'keep') => void
}) {
  if (!ask) return null
  if (ask.kind === 'which') return <WhichItems key={ask.barId ?? 'new'} ask={ask} kase={kase} types={types} colorOf={colorOf} book={book} onAnswer={onWhich} />
  const bar = kase.items.find(i => i.id === ask.barId)
  if (!bar) return null
  if (ask.kind === 'same') {
    return (
      <Ask id="framework-same" title={t('framework.sameAsk', { item: barName(kase, bar) })} onCancel={() => onSame(null)}>
        <button type="button" className={PRIMARY} data-autofocus onClick={() => onSame('same')}><WivoIcon name="bar" size={18} /> {t('framework.sameYes')}</button>
        <button type="button" className={SECONDARY} onClick={() => onSame('new')}>{t('framework.sameNew')}</button>
        <button type="button" className={QUIET} onClick={() => onSame(null)}>{t('framework.cancel')}</button>
      </Ask>
    )
  }
  if (ask.kind === 'existing') {
    return (
      <Ask id="framework-existing" title={t('framework.existingAsk', { teeth: teethLabel(teethOf(bar)) })} onCancel={() => onExisting(false)}>
        <button type="button" className={PRIMARY} data-autofocus onClick={() => onExisting(true)}><WivoIcon name="bar" size={18} /> {t('framework.existingYes')}</button>
        <button type="button" className={SECONDARY} onClick={() => onExisting(false)}>{t('framework.existingNo')}</button>
      </Ask>
    )
  }
  return (
    <Ask id="framework-last" title={t('framework.lastItemAsk')} onCancel={() => onLastItem('keep')}>
      <button type="button" className={PRIMARY} data-autofocus onClick={() => onLastItem('remove')}>{t('framework.lastItemRemove')}</button>
      <button type="button" className={SECONDARY} onClick={() => onLastItem('keep')}>{t('framework.lastItemKeep')}</button>
    </Ask>
  )
}

/** A short question with its answers. */
export function Ask({ id, title, onCancel, children }: { id: string; title: string; onCancel: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEscape(true, onCancel)
  useEffect(() => { ref.current?.querySelector<HTMLButtonElement>('[data-autofocus]')?.focus() }, [])
  return (
    <Layer>
      <div className="fixed inset-0 z-modal flex items-center justify-center bg-black/30 p-4" data-framework-ask={id}>
        <div ref={ref} role="alertdialog" aria-modal="true" aria-labelledby={`${id}-title`} className="card w-full max-w-md p-5 flex flex-col gap-4 shadow-panel">
          <p id={`${id}-title`} className="text-lg font-semibold text-ink flex items-start gap-2">
            <WivoIcon name="bar" size={22} /> <span>{title}</span>
          </p>
          <div className="flex flex-col gap-2">{children}</div>
        </div>
      </div>
    </Layer>
  )
}

/** "Which items are on this bar?" */
function WhichItems({ ask, kase, types, colorOf, book, onAnswer }: {
  ask: Extract<BarAsk, { kind: 'which' }>
  kase: CaseState
  types: readonly WorkType[]
  colorOf: (id: string) => string
  book?: PriceBook
  onAnswer: (answer: WhichAnswer | null) => void
}) {
  const typeId = useId()
  const offered = frameworkTypes(types)
  // The bar's own type stays offered when it is no longer a framework type (archived, changed later).
  const choices = ask.typeName && !offered.some(x => x.nimi === ask.typeName) ? [{ nimi: ask.typeName }, ...offered] : offered
  const [typeName, setTypeName] = useState<string>(ask.typeName ?? choices[0]?.nimi ?? '')
  const [ticked, setTicked] = useState<string[]>(ask.ticked)
  useEscape(true, () => onAnswer(null))
  const items = kase.items.filter(i => !isFramework(i))
  const tickedItems = items.filter(i => ticked.includes(i.id))
  const tickedJaw = tickedItems.length > 0 ? archOf(teethOf(tickedItems[0])[0]) : null
  const span = useMemo(() => chartOrder(tickedItems.flatMap(teethOf)), [tickedItems])
  const price = barPriceText(typeName || null, span.length, book)
  const editing = !!ask.barId
  const canSave = !!typeName && (editing || ticked.length > 0)
  const toggle = (id: string) => setTicked(s => (s.includes(id) ? s.filter(x => x !== id) : [...s, id]))
  const first = useRef<HTMLSelectElement>(null)
  useEffect(() => { first.current?.focus() }, [])

  return (
    <Layer>
      <div className="fixed inset-0 z-modal flex items-center justify-center bg-black/30 p-4" data-framework-ask="which">
        <div role="dialog" aria-modal="true" aria-labelledby="framework-which-title" className="card w-full max-w-lg p-5 flex flex-col gap-4 shadow-panel max-h-[92vh] overflow-y-auto">
          <p id="framework-which-title" className="text-lg font-semibold text-ink flex items-start gap-2">
            <WivoIcon name="bar" size={22} /> <span>{editing ? t('framework.editTitle') : t('framework.whichTitle')}</span>
          </p>
          {choices.length === 0 ? (
            <p className="text-base text-amber-800" role="note" data-framework-no-type="">{t('framework.noType')}</p>
          ) : (
            <div>
              <label htmlFor={typeId} className={WIZARD_LABEL}>{t('framework.type')}</label>
              <select ref={first} id={typeId} className={WIZARD_INPUT} value={typeName} onChange={e => setTypeName(e.target.value)}>
                {choices.map(c => <option key={c.nimi} value={c.nimi}>{c.nimi}</option>)}
              </select>
            </div>
          )}
          <fieldset className="flex flex-col gap-1.5">
            <legend className={WIZARD_LABEL}>{t('framework.whichItems')}</legend>
            {items.length === 0 && <p className="text-sm text-ink-muted">{t('framework.noItems')}</p>}
            {items.map(item => {
              const on = ticked.includes(item.id)
              const no = on ? null : whyNot(kase, item, ask.barId, tickedJaw)
              return (
                <label key={item.id} data-bar-item={item.id} data-bar-refused={no ? '' : undefined}
                  className={`flex items-center gap-3 min-h-[44px] rounded-xl border px-3 py-1.5 ${no ? 'border-ink-faint/20 opacity-60' : 'border-ink-faint/40 cursor-pointer hover:border-accent'}`}>
                  <input type="checkbox" className="h-5 w-5 accent-accent" checked={on} disabled={!!no} onChange={() => toggle(item.id)} />
                  <span className="w-3 h-3 rounded-full flex-shrink-0" style={{ background: colorOf(item.id) }} aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="text-base font-semibold text-ink">{restorationLabel(item.restoration ?? 'other')}</span>{' '}
                    <span className="tabular-nums text-ink-soft">{teethLabel(teethOf(item)) || '—'}</span>
                    {no && <span className="block text-sm text-ink-muted">{no}</span>}
                  </span>
                </label>
              )
            })}
          </fieldset>
          <p className="text-base text-ink" data-bar-span="">
            {span.length > 0
              ? <>{t('framework.span', { teeth: teethLabel(span), n: span.length })}{price ? <span className="font-bold tabular-nums"> · {price}</span> : null}</>
              : <span className="text-ink-muted">{editing ? t('framework.noneTicked') : t('framework.tickSome')}</span>}
          </p>
          <div className="flex flex-wrap gap-2 justify-end">
            {editing && (
              <button type="button" className={`${BTN} mr-auto border border-red-300 text-red-700 hover:bg-red-50`} onClick={() => onAnswer('remove')}>
                {t('framework.removeBar')}
              </button>
            )}
            <button type="button" className={QUIET} onClick={() => onAnswer(null)}>{t('framework.cancel')}</button>
            <button type="button" className={PRIMARY} disabled={!canSave} onClick={() => onAnswer({ typeName, ids: ticked })}>{t('framework.save')}</button>
          </div>
        </div>
      </div>
    </Layer>
  )
}
