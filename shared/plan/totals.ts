/**
 * What a treatment costs (docs/PLAN-TREATMENT-PLAN.md 5.1 and 6.1): a unit's
 * patient price from the clinic's patient price list, an item's total, and an
 * option's total with its package discount. Arithmetic only.
 */
import type { PlanUnitKind, PublicService } from '../portal/publicService'
import type { OptionTotals, PlanItemLike, PlanOptionLike } from './types'

export const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100

/** An item's total: the doctor's price when changed by hand, else unit price times quantity. */
export function itemTotal(item: Pick<PlanItemLike, 'unit_price' | 'qty' | 'price_override'>): number {
  if (item.price_override !== null && item.price_override !== undefined && Number.isFinite(item.price_override)) return round2(item.price_override)
  return round2((item.unit_price || 0) * (item.qty || 0))
}

/**
 * An option's treatment total, its package discount and its total. The
 * discount is applied once, on the option's total: a fixed amount when the
 * doctor gave one, else the percentage. It never makes the total negative.
 */
export function optionTotals(option: PlanOptionLike): OptionTotals {
  const treatment = round2(option.items.reduce((sum, i) => sum + itemTotal(i), 0))
  const amount = option.discount_amount
  const pct = option.discount_pct
  const raw = amount !== null && amount !== undefined && amount > 0
    ? amount
    : pct !== null && pct !== undefined && pct > 0 ? treatment * pct / 100 : 0
  const discount = round2(Math.min(Math.max(raw, 0), treatment))
  return { treatment, discount, total: round2(treatment - discount) }
}

/** The units an item is priced by: teeth, bridge units, jaws, or once. */
export function qtyFor(kind: PlanUnitKind, teeth: readonly number[], arch?: 'upper' | 'lower' | 'both' | null): number {
  switch (kind) {
    case 'tooth': case 'bridge': case 'implant': return teeth.length
    case 'arch': {
      if (arch === 'both') return 2
      if (arch) return 1
      const jaws = new Set(teeth.map(t => (t >= 31 ? 'lower' : 'upper')))
      return Math.max(jaws.size, 1)
    }
    case 'mouth': case 'item': return 1
  }
}

/** The tier for a quantity, as shared/pricing tierFor: the highest `alates` at or below it wins. */
function tierPrice(base: number, tiers: readonly { alates: number; hind: number }[] | undefined, qty: number): number {
  let best: { alates: number; hind: number } | null = null
  for (const t of tiers ?? []) if (t.alates <= qty && (!best || t.alates > best.alates)) best = t
  return best ? best.hind : base
}

/**
 * The patient price of one unit (5.1): the chosen material's price; else the
 * website calculator's per-tooth price with its volume tiers; else the plan
 * price. Null when the clinic has given none: a price is never guessed.
 */
/**
 * A framework (a bar) is a plan item of its own (test feedback C1): the
 * treatment's service, the material key `raam:<framework key>`, its price from
 * the service's frameworks, and the teeth it carries. It makes no chair time
 * of its own (split) and becomes a framework item of the job (`framework.on`).
 */
export const BAR_KEY_PREFIX = 'raam:'
export const isBarItem = (i: { material_key: string | null }): boolean => !!i.material_key?.startsWith(BAR_KEY_PREFIX)
export const barKeyOf = (i: { material_key: string | null }): string | null => (isBarItem(i) ? i.material_key!.slice(BAR_KEY_PREFIX.length) : null)

export function unitPriceFor(service: PublicService, materialKey: string | null, qty: number): number | null {
  const plan = service.raviplaan
  if (materialKey?.startsWith(BAR_KEY_PREFIX)) {
    const bar = plan?.raamid?.find(f => f.key === materialKey.slice(BAR_KEY_PREFIX.length))
    return bar && Number.isFinite(bar.hind) ? round2(bar.hind) : null
  }
  const material = materialKey ? plan?.materjalid.find(m => m.key === materialKey) : undefined
  if (material && Number.isFinite(material.hind)) return round2(material.hind)
  const calc = service.kalkulaator
  if (calc && Number.isFinite(calc.hambaHind) && calc.hambaHind > 0) return round2(tierPrice(calc.hambaHind, calc.astmed, qty))
  if (plan?.hind !== undefined && Number.isFinite(plan.hind)) return round2(plan.hind)
  return null
}

/** The services offered in plans, in the clinic's own order, never sorted by anything else. */
export function offeredInPlans(list: readonly PublicService[]): PublicService[] {
  return list
    .filter(s => s.raviplaan?.pakutav)
    .map((s, i) => ({ s, i }))
    .sort((a, b) => (a.s.jarjekord - b.s.jarjekord) || (a.i - b.i))
    .map(x => x.s)
}

/** A plan price outside the website's published range: Settings warns, so the two never contradict each other. */
export function outsidePublishedRange(service: PublicService): number[] {
  const plan = service.raviplaan
  if (!plan || !(service.hinnaAlates > 0) || !(service.hinnaKuni > 0)) return []
  const prices = [...plan.materjalid.filter(m => !m.arhiivis).map(m => m.hind), ...(plan.hind !== undefined ? [plan.hind] : [])]
  return prices.filter(p => Number.isFinite(p) && (p < service.hinnaAlates || p > service.hinnaKuni))
}
