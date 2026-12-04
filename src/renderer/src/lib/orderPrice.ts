/**
 * A Network order's price on accepting (sql/153): the price engine (quoteJob)
 * on the order's work type, teeth and options, with the client's own prices
 * (its discount and own price list: shared/pricing/clientPrices). What the
 * Accept dialog fills in and the clinic may change; the job gets it.
 *
 *   needsQuote   "Other / custom request", or a type "on request": the
 *                clinic quotes a price and the client approves it first
 *   amount       null when the engine cannot price it (no price in the list):
 *                the clinic types one; never 0 (sql/163: a price is above 0)
 *   items        each item's own price (sql/163: the job's items keep them,
 *                and the invoice has a line per item), when they add up to
 *                the amount; null otherwise
 *
 * A shared bar (order version 4, sql/191) is an item priced once, by its
 * framework type only (quoteItemOf with `framework`: per job, or per unit of
 * its span; never by material or per tooth).
 */
import { quoteItemOf, quoteJob } from '@shared/pricing/quote'
import type { PriceBook } from '@shared/pricing/priceBook'
import { clientPriceBook, clientPriceForm, type ClientPricing } from '@shared/pricing/clientPrices'
import { isCaseOrder, orderItems, type WivoOrder } from '@shared/network/order'

export interface OrderPriceSuggestion { amount: number | null; needsQuote: boolean; items?: number[] | null }

export function orderPriceFor(order: { work_type: string; payload: WivoOrder | null }, book: PriceBook, client: ClientPricing | null): OrderPriceSuggestion {
  const p = order.payload
  if (p && p.version === 2 && p.custom) return { amount: null, needsQuote: true, items: null }
  // Any version as items: a case order (v3, sql/158; v4 with bars, sql/191) is priced item by item, like the job it becomes.
  // A v1 / v2 order is priced by the order's own work type, as before (the row's column).
  const items = isCaseOrder(p) ? orderItems(p)
    : [{ ...(p ? orderItems(p)[0] : { teeth: '', options: {}, implants: '', abutment: null }), work_type: order.work_type }]
  if (items.some(i => clientPriceForm(book.workTypes.find(w => w.nimi === i.work_type)) === 'request')) return { amount: null, needsQuote: true, items: null }
  const prices = clientPriceBook(book, client)
  // An order's bar names its items by place; as job items, each place is an id, so a bar priced per implant counts theirs (sql/195).
  const asJob = items.map((i, n) => ({
    id: String(n), too: i.work_type, hambad: i.teeth ?? '', valikud: i.options ?? null, implantaadid: i.implants ?? '',
    framework: 'framework' in i && i.framework ? { on: (i.framework.on ?? []).map(String) } : undefined,
  }))
  const asItem = (i: (typeof items)[number]) => quoteItemOf(asJob[items.indexOf(i)], asJob)
  const quote = quoteJob({ items: items.map(asItem) }, prices)
  const amount = quote.unpriced.length === 0 && quote.total > 0 ? Math.round(quote.total * 100) / 100 : null
  // Each item on its own; kept only when they add up to the whole (a job-wide rule would make them differ).
  const each = items.map(i => { const q = quoteJob({ items: [asItem(i)] }, prices); return q.unpriced.length === 0 ? Math.round(q.total * 100) / 100 : null })
  const sum = Math.round(each.reduce<number>((a, b) => a + (b ?? 0), 0) * 100) / 100
  const ok = amount != null && each.every(x => x != null) && sum === amount
  return { amount, needsQuote: false, items: ok ? (each as number[]) : null }
}

/** A client's record as the price engine reads it (customers.discount_pct, client_prices). */
export const clientPricingOf = (c: { discount_pct?: number | null; client_prices?: Record<string, unknown> | null } | null | undefined): ClientPricing | null =>
  c ? { discountPct: c.discount_pct ?? null, prices: c.client_prices ?? null } : null

/** The item prices to send with a price: only when they add up to it (else the database refuses them). */
export const itemPricesFor = (price: number | null, items: readonly number[] | null | undefined): number[] | null =>
  price != null && items && items.length > 0 && Math.round(items.reduce((a, b) => a + b, 0) * 100) / 100 === price ? [...items] : null

/** A price typed into a field: a number of 0 or more with at most two decimals, or null. */
export function parsePrice(text: string): number | null {
  const s = text.trim().replace(',', '.')
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null
  const n = Number(s)
  return Number.isFinite(n) && n <= 9_999_999 ? n : null
}
