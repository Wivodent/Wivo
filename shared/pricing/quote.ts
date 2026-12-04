/**
 * What a job costs. THE implementation — see `shared/README.md`.
 *
 * This replaces two copies that had already drifted apart: the job form's live
 * auto-price and `lib/repriceJobs.ts`. Where they disagreed, this file follows
 * the repricer, because the repricer's behaviour is the one consistent with
 * what HANDOFF.md asks of anything that handles money:
 *
 *   > Prefer a number that admits what it cannot see over one that looks
 *   > complete and is wrong.
 *
 * Two behaviours therefore differ from what the job form used to do:
 *
 *  1. **An unpriceable job reports `unpriced`, it does not quote 0 €.** With
 *     `hambaHind = 0` and a material that has no price, the form used to
 *     compute `teeth * 0` and stamp a free job onto the record. The repricer
 *     refused. Refusing is right — nobody meant that work to be free.
 *
 *  2. **Every work item is priced, not just the first.** Both copies read the
 *     denormalised `too` / `hambad` fields, so a job holding 10 crowns and 4
 *     bridges was quoted as one work type spread across all 14 teeth. Items
 *     are separate pieces of work and each one costs what its own type costs.
 *     A job that still has no `work_items` passes a single legacy item and is
 *     therefore quoted exactly as before.
 */
import type { PriceBook } from './priceBook'
import { calcProduction, workTypePriceFor } from './priceBook'
import { toothCount } from './teeth'
import { frameworkUnitOf, resolveWorkType } from './workTypes'
import { optionLines, type ItemOptions } from './workOptions'
import { t } from '../i18n'

/** One piece of work: a type, the teeth it covers, and what it is made of. */
export interface QuoteItem {
  /** Free text as typed — resolved against the work-type list, not matched exactly. */
  too: string
  /** FDI numbers, comma separated. */
  hambad: string
  /**
   * What THIS piece of work is made of. Falls back to the job-level material.
   *
   * `WorkItem.materjal` has existed since work items did, and nothing priced it:
   * a case of crowns in Ceramic Crown and bridges in OnX Tough 2 was quoted as
   * if all of it were the first material. Same class of mistake as pricing every
   * item as one work TYPE, which this file already fixed — the material half was
   * simply left behind.
   */
  materjal?: string | null
  /** The options chosen for this piece of work (group key → option ids). */
  valikud?: ItemOptions | null
  /**
   * A framework (a bar) under other items (docs/PLAN-FRAMEWORK.md §6.2): priced
   * from its work type only, once, per job or per unit of its span. Never
   * from a material or €/tooth: a bar priced as five teeth of zirconia is
   * wrong. No type price: unpriced.
   */
  framework?: boolean
  /**
   * A bar only: how many implants carry it, the distinct implants of the
   * items on it (quoteItemOf with the job's items). A framework type priced
   * per implant (sql/195, Q34) counts these instead of its span's teeth.
   */
  implants?: number
}

/**
 * A work item as the quote reads it: its type, teeth, material, options, and
 * whether it is a bar. Every caller builds its items with this, so a bar is
 * priced as a bar everywhere (the job page, Add Job, Case details, invoices,
 * the repricer).
 */
type ItemLike = {
  id?: string; too: string; hambad: string; materjal?: string | null; valikud?: ItemOptions | null; framework?: unknown
  implantaadid?: string | null
}

/** The distinct implants of the items a bar is on (its `framework.on` ids among `items`). */
export function barImplantCount(bar: Pick<ItemLike, 'framework'>, items: readonly Pick<ItemLike, 'id' | 'implantaadid'>[]): number {
  const on = (bar.framework as { on?: unknown } | null | undefined)?.on
  const ids = new Set(Array.isArray(on) ? on.filter((x): x is string => typeof x === 'string') : [])
  const teeth = new Set<string>()
  for (const i of items) {
    if (!i.id || !ids.has(i.id)) continue
    for (const t of (i.implantaadid ?? '').split(',')) if (t.trim()) teeth.add(t.trim())
  }
  return teeth.size
}

/**
 * `items`: the job's items, so a bar knows how many implants carry it. A
 * caller with one item and no list prices a per-implant bar as unpriced:
 * pass the list.
 */
export function quoteItemOf(i: ItemLike, items?: readonly ItemLike[]): QuoteItem {
  return {
    too: i.too, hambad: i.hambad, materjal: i.materjal ?? null, valikud: i.valikud ?? null,
    ...(i.framework ? { framework: true, implants: items ? barImplantCount(i, items) : 0 } : {}),
  }
}

export interface QuoteInput {
  /**
   * One entry per work item. A job with no `work_items` passes exactly one
   * entry built from its `too` / `hambad` — see `jobWorkItems()` in types/job.
   */
  items: QuoteItem[]
  /** Job-level material, used for the per-tooth fallback on every item. */
  materjal?: string | null
  /** Rush job — multiplies production only, never the design fee or extras. */
  kiirtoo?: boolean
  /**
   * The job carries a printed model — `job.mudel`, the toggle next to Kiirtöö.
   *
   * NOT a work item. A model is something a case has ALONGSIDE its crowns, and
   * putting it in `items` would have made it compete for the work-type price of
   * the teeth. `book.mudeliHind` is what it costs.
   */
  mudel?: boolean
  /** Use the work type's discount price where one is configured. */
  useDiscount?: boolean
  /** Design fee as it stands on the job. Added on top; not a production cost. */
  disainHind?: number | null
  /** Extra services already chosen for this job. */
  extras?: { nimi: string; hind: number }[]
}

export type QuoteSource = 'tüüp' | 'materjal' | 'hambad' | 'valik' | 'kiirtöö' | 'mudel' | 'disain' | 'lisateenus'

/** The sources of a work item's own line: how the work itself was priced (the rest ride on top). */
export const ITEM_SOURCES: readonly QuoteSource[] = ['tüüp', 'materjal', 'hambad']
/** The lines that ride on top, by name, so a caller can word them itself (an invoice in its own language). */
export const RIDER_SOURCES = { option: 'valik', rush: 'kiirtöö', model: 'mudel', design: 'disain', extra: 'lisateenus' } as const satisfies Record<string, QuoteSource>

export interface QuoteLine {
  source: QuoteSource
  label: string
  amount: number
}

export interface Quote {
  /** Production price — this is what belongs in `job.hind`. Rush included. */
  production: number
  /** Design fee, unchanged from the input. Belongs in `job.disain_hind`. */
  disain: number
  /** Extras total. Belongs alongside `job.extras`. */
  lisateenused: number
  /** What the customer owes: production + design + extras. */
  total: number
  /** Every component, in the order it was applied. For showing the maths. */
  lines: QuoteLine[]
  rush: boolean
  /**
   * Human-readable reasons a part of this job could not be priced.
   *
   * **Non-empty means do not stamp a price.** `production` still holds whatever
   * *could* be worked out, so a caller can show "400 € + 1 tööosa hinnata" —
   * but writing that partial number onto the job as if it were the price is
   * exactly the bug this function exists to stop.
   */
  unpriced: string[]
}

const round2 = (n: number): number => Math.round(n * 100) / 100

const perImplant = (item: QuoteItem, book: PriceBook): boolean =>
  frameworkUnitOf(resolveWorkType(item.too, book.workTypes)) === 'implant'

/** What one item costs before the rush multiplier, or null if unknowable. */
function priceItem(
  item: QuoteItem,
  materjal: string | null | undefined,
  book: PriceBook,
  useDiscount: boolean
): { amount: number; source: QuoteSource } | null {
  const teeth = toothCount(item.hambad)
  // A bar of a type priced per implant counts the implants that carry it
  // (sql/195, Q34): two implants under a five-unit bar are two.
  const qty = item.framework && perImplant(item, book) ? item.implants ?? 0 : teeth

  // 1. The configured work type. Applies even with no teeth picked when the
  //    type is priced per job — that is the point of quoting a case.
  const typePrice = workTypePriceFor(item.too, book.workTypes, qty, useDiscount)
  if (typePrice) return { amount: typePrice.amount, source: 'tüüp' }
  // A bar is priced by its framework type or not at all (§6.2).
  if (item.framework) return null

  // 2. What this material costs across these teeth. The item's own material
  //    first — the job-level one is only the answer for items that name none.
  const mat = item.materjal?.trim() || materjal
  if (mat && teeth > 0) {
    const p = calcProduction(item.hambad, mat, book.materialPrices)
    if (p > 0) return { amount: p, source: 'materjal' }
  }

  // 3. Last resort €/tooth. Guarded: a rate of 0 is not a price of 0, it is a
  //    rate nobody has set yet.
  if (teeth > 0 && book.hambaHind > 0) {
    return { amount: teeth * book.hambaHind, source: 'hambad' }
  }

  return null
}

export function quoteJob(input: QuoteInput, book: PriceBook): Quote {
  const useDiscount = input.useDiscount ?? false
  const rush = input.kiirtoo ?? false
  const lines: QuoteLine[] = []
  const unpriced: string[] = []

  let base = 0
  let priced = 0

  for (const item of input.items) {
    const label = item.too?.trim() || t('pricing.unspecifiedJob')
    const result = priceItem(item, input.materjal, book, useDiscount)
    if (!result) {
      unpriced.push(
        item.framework && perImplant(item, book) && !item.implants ? t('pricing.frameworkNoImplants', { label })
        : item.framework ? t('pricing.frameworkNoPrice', { label })
        : toothCount(item.hambad) === 0
          ? t('pricing.noTeethSelectedAndTheWork', { label })
          : t('pricing.thePriceCannotBeWorkedOut', { label })
      )
      continue
    }
    base += result.amount
    priced++
    lines.push({ source: result.source, label, amount: round2(result.amount) })
    // The options chosen for this work: each its own line, so the price says
    // "All-on-4" and "Metal bar" apart. Part of production, so a rush job
    // multiplies them like the work they belong to.
    for (const o of optionLines(item, book.options, book.workTypes)) {
      if (o.price === 0) continue
      base += o.price
      lines.push({ source: 'valik', label: `${label} · ${o.nimi}`, amount: o.price })
    }
  }

  // Nothing at all could be priced — say so rather than reporting a zero total
  // that reads like a decision someone made.
  if (priced === 0 && input.items.length > 0) {
    base = 0
  }

  let production = round2(base)
  if (rush && production > 0) {
    const uplift = round2(production * book.kiirtooKordaja - production)
    lines.push({ source: 'kiirtöö', label: t('pricing.rush', { kiirtooKordaja: book.kiirtooKordaja }), amount: uplift })
    production = round2(production * book.kiirtooKordaja)
  }

  // The model. `mudeliHind` has been in Seaded and on the Mudel button's label
  // since the flag existed, and nothing ever read it — the only way to bill a
  // model was to add a "Mudel" WORK TYPE, which is a second place to say the
  // same thing and prices the model as if it were the teeth.
  //
  // After the rush, deliberately, and for the same reason the design fee is:
  // printing one takes what it takes however urgent the case is.
  if (input.mudel && book.mudeliHind > 0) {
    const amount = round2(book.mudeliHind)
    lines.push({ source: 'mudel', label: t('pricing.model'), amount })
    production = round2(production + amount)
  }

  const disain = round2(Number(input.disainHind ?? 0))
  if (disain > 0) lines.push({ source: 'disain', label: t('pricing.design'), amount: disain })

  let lisateenused = 0
  for (const e of input.extras ?? []) {
    const amount = round2(Number(e.hind ?? 0))
    if (amount === 0) continue
    lisateenused = round2(lisateenused + amount)
    lines.push({ source: 'lisateenus', label: e.nimi || t('pricing.extraService'), amount })
  }

  return {
    production,
    disain,
    lisateenused,
    total: round2(production + disain + lisateenused),
    lines,
    rush,
    unpriced,
  }
}
