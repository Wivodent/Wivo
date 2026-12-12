/**
 * "Make one bar" on an existing job (docs/PLAN-FRAMEWORK.md §10).
 *
 * A job made before bars may carry the framework option (Metal bar) on two
 * items or more: two copies of the option, priced per item. Such a job stays
 * exactly as it is: nothing converts it, not opening it, not saving it, not
 * the repricer (lib/repriceJobs.ts). A person may choose "Make one bar": Edit
 * job opens with the bar proposed (makeBar on those items, the option taken
 * off them) and the price before and after; nothing is saved until Save.
 *
 * Offered when at least two items carry the same option, the clinic has a
 * framework type that stands for it (WorkType.raamValik, frameworkTypeFor),
 * and the items can be on one bar on one jaw. Items on both jaws: one offer
 * per jaw with two items or more.
 *
 * Pure. Nothing here reads the patient's data or proposes a bar from it: the
 * offer is about the options the order already carries (not a medical device).
 */
import { archOf, barOf, canBeOnBar, makeBar, restorationLabel, teethLabel, teethOf, type CaseItem, type CaseState } from '@shared/case'
import { frameworkTypeFor, type WorkType } from '@shared/pricing/workTypes'
import type { WorkOption } from '@shared/pricing/workOptions'

/** One "Make one bar": the option, the framework type standing for it, and the items carrying it. */
export interface OneBarOffer {
  option: string
  /** The option's name in the clinic's library ("Metal bar"), else its id. */
  optionName: string
  /** The framework type the bar is made of ("Titanium bar"). */
  typeName: string
  /** The items carrying the option, in the case's order, all on one jaw. */
  itemIds: string[]
}

/** Does this item carry the option, in any of its groups? */
export const carriesOption = (item: Pick<CaseItem, 'valikud'>, option: string): boolean =>
  Object.values(item.valikud ?? {}).some(ids => Array.isArray(ids) && ids.includes(option))

/** An item as the offer names it: "Crown 12, 11" (its work type when it has no kind). */
export const itemName = (item: CaseItem): string =>
  `${item.restoration ? restorationLabel(item.restoration) : item.too} ${teethLabel(teethOf(item))}`.trim()

/** Every "Make one bar" this case allows, in the order its items carry the options. */
export function oneBarOffers(
  kase: CaseState, types: readonly Pick<WorkType, 'nimi' | 'raam' | 'arhiivis' | 'raamValik'>[], options: readonly WorkOption[] = [],
): OneBarOffer[] {
  // The options the items carry, in the case's order.
  const carried: string[] = []
  for (const item of kase.items) {
    for (const ids of Object.values(item.valikud ?? {})) {
      for (const id of Array.isArray(ids) ? ids : []) if (typeof id === 'string' && !carried.includes(id)) carried.push(id)
    }
  }
  const out: OneBarOffer[] = []
  for (const option of carried) {
    const type = frameworkTypeFor(types, option)
    if (!type) continue
    const byJaw = new Map<string, string[]>()
    for (const item of kase.items) {
      // An item already on a bar, a bar, an overlay, one with no teeth or across both jaws: not offered.
      if (!carriesOption(item, option) || canBeOnBar(kase, item) !== null || barOf(kase, item.id)) continue
      const jaw = archOf(teethOf(item)[0])
      byJaw.set(jaw, [...(byJaw.get(jaw) ?? []), item.id])
    }
    const optionName = options.find(o => o.id === option)?.nimi?.trim() || option
    for (const itemIds of byJaw.values()) {
      if (itemIds.length >= 2) out.push({ option, optionName, typeName: type.nimi, itemIds })
    }
  }
  return out
}

/** The bar proposed: a bar of the offer's type on its items, the option taken off them (makeBar). */
export function proposeOneBar(kase: CaseState, offer: OneBarOffer): { state: CaseState; made: string | null } {
  return makeBar(kase, offer.typeName, offer.itemIds, { option: offer.option })
}
