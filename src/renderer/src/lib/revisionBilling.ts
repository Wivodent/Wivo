/**
 * Who pays for a remake (2.5.0, sql/210).
 *
 *   "Lab's cost (not invoiced)": the default, and what every remake written
 *       before this is. Its `price` is what the remake cost the lab; it is
 *       never on the client's bill.
 *   "Charge the client": `bill_to: 'client'` with a `client_price`: on the
 *       client's invoice like a normal item, and part of what the job is
 *       worth (jobTotalValue).
 *
 * The database's twin is public.revision_charged (sql/210), which the
 * automatic invoice reads: the two must agree.
 *
 * Pure: tested in revisionBilling.test.ts.
 */
import type { Job, Revision } from '../types/job'
import { quoteJob, quoteItemOf } from '@shared/pricing/quote'
import type { PriceBook } from '@shared/pricing/priceBook'

const round2 = (n: number) => Math.round(n * 100) / 100

/** Is this remake charged to the client? */
export const revisionCharged = (r: Pick<Revision, 'bill_to' | 'client_price'>): boolean =>
  r.bill_to === 'client' && Number(r.client_price ?? 0) > 0

/** What the client is charged for this remake: 0 when it is the lab's cost. */
export const revisionCharge = (r: Pick<Revision, 'bill_to' | 'client_price'>): number =>
  revisionCharged(r) ? round2(Number(r.client_price)) : 0

/** What the job's charged remakes add to its bill. */
export const revisionChargesTotal = (job: Pick<Job, 'revisions'>): number =>
  round2((job.revisions ?? []).reduce((s, r) => s + revisionCharge(r), 0))

/**
 * The client price a remake starts with when it is charged: its items at
 * the price list, its rush and model as on a job. Editable; null when the
 * price list has no price for its work.
 */
export function revisionListPrice(
  r: Pick<Revision, 'work_items' | 'materjal' | 'kiirtoo' | 'mudel'>,
  book: PriceBook,
): number | null {
  const items = r.work_items ?? []
  if (items.length === 0) return null
  const quote = quoteJob({
    items: items.map((i, _, all) => quoteItemOf(i, all)),
    materjal: r.materjal ?? null, kiirtoo: r.kiirtoo ?? false, mudel: r.mudel ?? false,
    disainHind: null, extras: [],
  }, book)
  return quote.unpriced.length === 0 && quote.total > 0 ? round2(quote.total) : null
}
