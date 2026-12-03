/**
 * Edit job's parts for a shared framework (a bar) on an existing job
 * (docs/PLAN-FRAMEWORK.md §8, §9.3); the logic is frameworkEdit.ts:
 *
 *   - DoneBarDialog: "The bar's Milling is already done (2 Dec, Kadri).
 *     Changing which items are on it means making it again." [Remake the bar]
 *     [Make a new bar] [Cancel]; then, for a new bar, "Remove the old bar
 *     too?"; a done bar removed: [Remove the bar] [Cancel];
 *   - BarPriceLine: "The bar's price: 600 € → 720 € (5 → 6 units)" with [Use
 *     the new price]; on an invoice, [Bill the difference] or the invoice
 *     named for a credit note. Never applied by itself;
 *   - OldBuildNotice: "The bar was changed in an older version of Wivo: …"
 *     with [Fix the bar];
 *   - MakeOneBarOffer: "Metal bar is on 2 items (Crown 12, Crown 11): they
 *     can share one bar" with [Make one bar] (§10, makeOneBar.ts), on the
 *     job page and in Edit job.
 */
import { useState } from 'react'
import { format } from 'date-fns'
import { AlertTriangle } from 'lucide-react'
import type { CaseState } from '@shared/case'
import { dateLocale, intlLocale, t } from '@/lib/i18n'
import { Ask, PRIMARY, QUIET, SECONDARY } from '../NewJobWizard/case/FrameworkDialog'
import { barLabel, oldBuildProblems, oldBuildText, priceDifference, type BarPriceChange, type DoneBar } from './frameworkEdit'
import { itemName, type OneBarOffer } from './makeOneBar'

const money = (n: number) => new Intl.NumberFormat(intlLocale, { style: 'currency', currency: 'EUR' }).format(n)

export type DoneBarAnswer = 'remake' | 'newBar' | 'remove' | 'cancel'

/** §8.2: the bar's own steps are done. `stepName` / `personName` name the step and who did it. */
export function DoneBarDialog({ ask, stepName, personName, onAnswer }: {
  ask: DoneBar
  stepName: (key: string) => string
  personName: (id: string | null | undefined) => string | null
  onAnswer: (a: DoneBarAnswer) => void
}) {
  const { change, node } = ask
  const when = node.doneAt && node.doneAt !== 'before' && !Number.isNaN(Date.parse(node.doneAt))
    ? format(new Date(node.doneAt), 'd MMM', { locale: dateLocale }) : null
  const who = personName(node.doneBy)
  const done = [when, who].filter(Boolean).join(', ')
  const title = t('framework.doneTitle', { step: stepName(node.stageKey) })
  return (
    <Ask id="framework-done" title={title} onCancel={() => onAnswer('cancel')}>
      <p className="text-sm text-ink-soft" data-bar-done="">
        {barLabel(change.before)}{done ? ` · ${t('framework.doneWhen', { step: stepName(node.stageKey), when: done })}` : ''}
      </p>
      <p className="text-sm text-ink">{t(change.kind === 'removed' ? 'framework.doneRemoveBody' : 'framework.doneBody')}</p>
      {change.kind === 'removed' ? (
        <button type="button" className={PRIMARY} data-autofocus onClick={() => onAnswer('remove')}>{t('framework.lastItemRemove')}</button>
      ) : (
        <>
          <button type="button" className={PRIMARY} data-autofocus onClick={() => onAnswer('remake')}>{t('framework.remake')}</button>
          <button type="button" className={SECONDARY} onClick={() => onAnswer('newBar')}>{t('framework.newBar')}</button>
        </>
      )}
      <button type="button" className={QUIET} onClick={() => onAnswer('cancel')}>{t('framework.cancel')}</button>
    </Ask>
  )
}

/** After "Make a new bar": the old one is on no item. */
export function OldBarLeftDialog({ onAnswer }: { onAnswer: (a: 'remove' | 'keep') => void }) {
  return (
    <Ask id="framework-old-left" title={t('framework.oldBarLeft')} onCancel={() => onAnswer('keep')}>
      <button type="button" className={PRIMARY} data-autofocus onClick={() => onAnswer('remove')}>{t('framework.lastItemRemove')}</button>
      <button type="button" className={SECONDARY} onClick={() => onAnswer('keep')}>{t('framework.lastItemKeep')}</button>
    </Ask>
  )
}

/** One bar's price line in words: "Titanium bar 15–11: 600 € → 720 € (5 → 6 units)". */
export function barPriceLineText(c: BarPriceChange): string {
  // "Make one bar" (§10): what the option cost on its items, and the one bar instead.
  if (c.fromOption) {
    return t('framework.oneBarPriceLine', {
      option: c.fromOption.name, n: c.fromOption.items, before: money(c.before ?? 0),
      bar: c.label, after: c.after === null ? t('framework.noPrice') : money(c.after),
    })
  }
  const side = (v: number | null, had: boolean) => (had ? (v === null ? t('framework.noPrice') : money(v)) : money(0))
  return t('framework.priceLine', {
    bar: c.label,
    before: side(c.before, c.unitsBefore > 0 || c.before !== null),
    after: side(c.after, c.unitsAfter > 0 || c.after !== null),
    units: `${c.unitsBefore} → ${c.unitsAfter}`,
  })
}

/**
 * §8.3: the bars' price lines changed by this edit. Not on an invoice: [Use
 * the new price] (the job's price moves by the difference, on that click
 * only). On an invoice: higher, [Bill the difference] (a line of its own);
 * lower, the invoice is named for a credit note. Each answer once per change.
 */
export function BarPriceLine({ changes, invoiceNumber, onUse, onBill }: {
  changes: readonly BarPriceChange[]
  /** The invoice the job is on (not cancelled), or null. */
  invoiceNumber: string | null
  onUse: (difference: number) => void
  onBill: () => void
}) {
  const key = JSON.stringify(changes)
  const [done, setDone] = useState<string | null>(null)
  if (changes.length === 0) return null
  const diff = priceDifference(changes)
  const answered = done === key
  return (
    <div className="card p-4 flex flex-col gap-2 border border-amber-300" data-bar-price="">
      {changes.map(c => <p key={c.barId} className="text-sm text-ink">{barPriceLineText(c)}</p>)}
      {diff !== 0 && !invoiceNumber && (answered
        ? <p className="text-sm text-emerald-700">{t('framework.priceUsed')}</p>
        : <button type="button" className={`${SECONDARY} self-start`} onClick={() => { setDone(key); onUse(diff) }}>{t('framework.useNewPrice')}</button>)}
      {diff > 0 && invoiceNumber && (answered
        ? <p className="text-sm text-emerald-700">{t('framework.differenceBilled', { amount: money(diff) })}</p>
        : <>
            <p className="text-sm text-ink-soft">{t('framework.invoicedUp', { invoice: invoiceNumber, amount: money(diff) })}</p>
            <button type="button" className={`${SECONDARY} self-start`} onClick={() => { setDone(key); onBill() }}>{t('framework.billDifference')}</button>
          </>)}
      {diff < 0 && invoiceNumber && (
        <p className="text-sm text-ink-soft" data-bar-credit="">{t('framework.invoicedDown', { invoice: invoiceNumber, amount: money(-diff) })}</p>
      )}
    </div>
  )
}

/** §9.3: what an older build left wrong on a stored bar, and [Fix the bar]. Nothing when all is well. */
export function OldBuildNotice({ kase, onFix }: { kase: CaseState; onFix: () => void }) {
  const problems = oldBuildProblems(kase)
  if (problems.length === 0) return null
  return (
    <div role="status" className="card p-4 flex flex-col gap-2 border border-amber-300 bg-amber-50" data-bar-old-build="">
      <p className="text-sm font-semibold text-amber-900 flex items-center gap-2">
        <AlertTriangle size={16} aria-hidden="true" /> {t('framework.oldTitle')}
      </p>
      <ul className="text-sm text-amber-900 list-disc pl-5">
        {[...new Set(problems.map(p => oldBuildText(kase, p)))].map(x => <li key={x}>{x}</li>)}
      </ul>
      <button type="button" className={`${SECONDARY} self-start`} onClick={onFix}>{t('framework.fixBar')}</button>
    </div>
  )
}

/**
 * §10: items that carry the framework option, and a framework type standing
 * for it: [Make one bar]. On the job page it opens Edit job with the bar
 * proposed; in Edit job it proposes it there. Nothing is saved until Save.
 * Nothing when there is no offer.
 */
export function MakeOneBarOffer({ kase, offers, where, onMake, className = '' }: {
  kase: CaseState
  offers: readonly OneBarOffer[]
  where: 'page' | 'edit'
  onMake: (offer: OneBarOffer) => void
  className?: string
}) {
  if (offers.length === 0) return null
  const names = (o: OneBarOffer) => o.itemIds.map(id => kase.items.find(i => i.id === id)).filter(i => !!i).map(i => itemName(i!)).join(', ')
  return (
    <div className={`card p-4 flex flex-col gap-2 border border-sky-300 ${className}`} data-make-one-bar="">
      {offers.map(o => (
        <div key={`${o.option}:${o.itemIds.join(',')}`} className="flex flex-wrap items-center gap-3">
          <p className="text-sm text-ink flex-1 min-w-[14rem]">
            {t('framework.oneBarOffer', { option: o.optionName, n: o.itemIds.length, items: names(o), type: o.typeName })}
          </p>
          <button type="button" className={SECONDARY} onClick={() => onMake(o)}>{t('framework.makeOneBar')}</button>
        </div>
      ))}
      <p className="text-xs text-ink-soft">{t(where === 'page' ? 'framework.oneBarHintPage' : 'framework.oneBarHintEdit')}</p>
    </div>
  )
}
