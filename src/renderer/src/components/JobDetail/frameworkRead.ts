/**
 * A shared framework (a bar) on the read side (docs/PLAN-FRAMEWORK.md §5.5,
 * step 6): what the job page, its print and the Mouth map say about a bar and
 * the items on it, from the job's stored work items. The bar is one line with
 * its span ("Titanium bar · 15–11 · 5 units · Under Implant bridge 15–13,
 * Crown 12, 11"); each item on it says "On the bar 15–11". Pure.
 */
import { barOf, isFramework, membersOf, restorationLabel, teethLabel, teethOf, type CaseItem, type CaseState } from '@shared/case'
import { t } from '@/lib/i18n'

/** An item as these lines name it: "Implant bridge 15–13" (its work type when it has no kind). */
const nameOf = (item: CaseItem): string =>
  `${item.restoration ? restorationLabel(item.restoration) : item.too} ${teethLabel(teethOf(item))}`.trim()

export type BarRead =
  /** The bar itself: its span and units, and what it is under (none: "On no item"). */
  | { kind: 'bar'; span: string; units: number; under: string | null }
  /** An item on a bar: the bar's span. */
  | { kind: 'on'; teeth: string }

/** What a work item's line says about a bar; null for an item that has nothing to do with one. */
export function barRead(items: readonly CaseItem[], item: CaseItem): BarRead | null {
  const kase: CaseState = { items: [...items], missing: [] }
  if (isFramework(item)) {
    const members = membersOf(kase, item)
    const teeth = teethOf(item)
    return { kind: 'bar', span: teethLabel(teeth), units: teeth.length, under: members.length ? members.map(nameOf).join(', ') : null }
  }
  const bar = barOf(kase, item.id)
  return bar ? { kind: 'on', teeth: teethLabel(teethOf(bar)) } : null
}

/** The line in words: "15–11 · 5 units · Under …" / "On the bar 15–11". */
export function barReadText(r: BarRead): string {
  if (r.kind === 'on') return t('framework.onBar', { teeth: r.teeth })
  return [t('framework.span', { teeth: r.span, n: r.units }), r.under ? t('framework.under', { items: r.under }) : t('framework.onNoItem')].join(' · ')
}
