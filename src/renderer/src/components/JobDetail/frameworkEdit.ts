/**
 * A shared framework (a bar) changed on an existing job, in Edit job
 * (docs/PLAN-FRAMEWORK.md §8, §9.3), as data:
 *
 *   - which bars this edit changes (its items, its teeth, its type, or the bar
 *     removed), and whether the bar's own steps are already done: "The bar is
 *     already milled" with [Remake the bar] [Make a new bar] (§8.2);
 *   - "Make a new bar": the change becomes a new bar item; the old one keeps
 *     what it was made as and is left on no item (the editor's "Remove the
 *     bar too?" follows);
 *   - the bar's price line: "600 € → 720 € (5 → 6 units)", offered, never
 *     applied by itself (§8.3); on an invoice, the difference billed as its
 *     own line (a revision with the difference as its price) or, lower, the
 *     invoice named for a credit note;
 *   - what an older build left wrong on a stored bar, for "The bar was changed
 *     in an older version of Wivo" and [Fix the bar] (§9.3).
 *
 * Pure. Nothing here reads the patient's data or proposes a bar: every
 * question is about the order the person is changing (not a medical device).
 */
import {
  barIds, barOf, barsOf, frameworkProblems, isFramework, membersOf, newItemId, teethLabel, teethOf,
  type CaseItem, type CaseState, type FrameworkProblem,
} from '@shared/case'
import { frameworkTypes } from '@shared/pricing/workTypes'
import { optionLines } from '@shared/pricing/workOptions'
import type { FlowNode } from '@shared/workflow/flow'
import { quoteItemOf, quoteJob } from '@shared/pricing/quote'
import type { PriceBook } from '@shared/pricing/priceBook'
import type { Revision } from '@/types/job'
import { t } from '@/lib/i18n'

/** A bar this edit changes: its items, its teeth or its type ('changed'), or the bar taken away ('removed'). */
export interface BarChange {
  barId: string
  kind: 'changed' | 'removed'
  /** The bar as the job opened. */
  before: CaseItem
  /** The bar as it is now; null when removed. */
  after: CaseItem | null
}

const sameList = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, i) => x === b[i])
const sameTeeth = (a: CaseItem, b: CaseItem) => {
  const x = teethOf(a); const y = teethOf(b)
  return x.length === y.length && x.every(n => y.includes(n))
}

/** The bars the edit changes (§8.1), in the order the job opened with them. */
export function barChanges(start: CaseState, kase: CaseState): BarChange[] {
  const out: BarChange[] = []
  for (const before of barsOf(start)) {
    const after = kase.items.find(i => i.id === before.id && isFramework(i)) ?? null
    if (!after) { out.push({ barId: before.id, kind: 'removed', before, after: null }); continue }
    const was = membersOf(start, before).map(i => i.id)
    const now = membersOf(kase, after).map(i => i.id)
    if (!sameList(was, now) || !sameTeeth(before, after) || before.too !== after.too) {
      out.push({ barId: before.id, kind: 'changed', before, after })
    }
  }
  return out
}

/**
 * The bar's own nodes: the job's nodes with the bar on them and none of the
 * items it was on (its design, its milling); the rest are shared with them.
 */
export function barOwnNodes(nodes: readonly FlowNode[], barId: string, wasOn: readonly string[]): FlowNode[] {
  return nodes.filter(n => n.itemIds.includes(barId) && !n.itemIds.some(id => id !== barId && wasOn.includes(id)))
}

/** "The bar is already milled (Milling done 2 Dec, Kadri)": a changed bar and the last of its own steps done. */
export interface DoneBar {
  change: BarChange
  /** The last done node of the bar's own steps. */
  node: FlowNode
}

/**
 * The first bar this edit changes whose own steps have a done mark (§8.2),
 * not yet answered in this edit (`answered`: bar ids); null when there is none.
 */
export function doneBarAsk(start: CaseState, kase: CaseState, nodes: readonly FlowNode[], answered: ReadonlySet<string> = new Set()): DoneBar | null {
  for (const change of barChanges(start, kase)) {
    if (answered.has(change.barId)) continue
    const own = barOwnNodes(nodes, change.barId, barIds(change.before))
      .filter(n => !!n.doneAt && !n.skipped)
      .sort((a, b) => a.position - b.position)
    const node = own[own.length - 1]
    if (node) return { change, node }
  }
  return null
}

/**
 * "Make a new bar" (§8.2): the change becomes a new bar item (a new id, so it
 * gets its own steps, §7.3), right after the old one, on the items the bar is
 * on now. The old bar keeps what it was made as (its type, material, teeth,
 * note and steps) and is on no item: its items are the new bar's, or were
 * taken off it. The editor's "Remove the bar too?" follows. Returns the case
 * and the new bar's id (null: nothing to do).
 */
export function newBarInstead(start: CaseState, kase: CaseState, barId: string, newId: () => string = newItemId): { state: CaseState; newId: string | null } {
  const before = start.items.find(i => i.id === barId && isFramework(i))
  const now = kase.items.find(i => i.id === barId && isFramework(i))
  if (!before || !now || membersOf(kase, now).length === 0) return { state: kase, newId: null }
  const id = newId()
  const made: CaseItem = { ...now, id, framework: { ...now.framework, on: barIds(now) } }
  const old: CaseItem = { ...before, framework: { ...before.framework, on: [] } }
  const items = kase.items.flatMap(i => (i.id === barId ? [old, made] : [i]))
  return { state: { ...kase, items }, newId: id }
}

/** A bar as the warnings name it: "Titanium bar 15–11". */
export const barLabel = (bar: CaseItem): string => `${bar.too} ${teethLabel(teethOf(bar))}`.trim()

/** The bar's price line (§8.3): its quote line before and after this edit. */
export interface BarPriceChange {
  barId: string
  label: string
  /** null: no bar then (added), or no price in the price list. */
  before: number | null
  after: number | null
  unitsBefore: number
  unitsAfter: number
  spanBefore: string
  spanAfter: string
  /**
   * "Make one bar" (§10): a bar made in this edit on items that carried the
   * option its type stands for. `before` is then what that option cost on
   * those items ("Now: Metal bar on 2 items, 400 €"), not a bar's price.
   */
  fromOption?: { name: string; items: number }
}

const round2 = (n: number) => Math.round(n * 100) / 100

/**
 * One bar's price as the quote makes it (its type, per job, per unit of its
 * span or per implant that carries it, the rush on it); null without one.
 * `items`: the job's items, for a bar priced per implant (sql/195).
 */
export function barPrice(bar: CaseItem, book: PriceBook, opts: { rush?: boolean; useDiscount?: boolean } = {}, items?: readonly CaseItem[]): number | null {
  const q = quoteJob({ items: [quoteItemOf(bar, items)], kiirtoo: !!opts.rush, useDiscount: !!opts.useDiscount }, book)
  return q.unpriced.length > 0 ? null : round2(q.production)
}

/**
 * Every bar whose price line this edit changes: a bar added or removed, a new
 * span on a price per unit, a new type. Nothing when the line is the same.
 */
export function barPriceChanges(start: CaseState, kase: CaseState, book: PriceBook, opts: { rush?: boolean; useDiscount?: boolean } = {}): BarPriceChange[] {
  const ids = [...new Set([...barsOf(start), ...barsOf(kase)].map(b => b.id))]
  const out: BarPriceChange[] = []
  for (const id of ids) {
    const b = start.items.find(i => i.id === id && isFramework(i)) ?? null
    const a = kase.items.find(i => i.id === id && isFramework(i)) ?? null
    const converted = !b && a ? convertedFrom(start, kase, a, book) : null
    if (converted) {
      const after = barPrice(a!, book, opts, kase.items)
      const before = optionCost(converted.items, converted.option, book, opts)
      if (before === after) continue
      out.push({
        barId: id, label: barLabel(a!), before, after,
        unitsBefore: 0, unitsAfter: teethOf(a!).length, spanBefore: '—', spanAfter: teethLabel(teethOf(a!)),
        fromOption: { name: converted.name, items: converted.items.length },
      })
      continue
    }
    const before = b ? barPrice(b, book, opts, start.items) : 0
    const after = a ? barPrice(a, book, opts, kase.items) : 0
    if (before === after) continue
    out.push({
      barId: id, label: barLabel((a ?? b)!),
      before: b ? before : null, after: a ? after : null,
      unitsBefore: b ? teethOf(b).length : 0, unitsAfter: a ? teethOf(a).length : 0,
      spanBefore: b ? teethLabel(teethOf(b)) : '—', spanAfter: a ? teethLabel(teethOf(a)) : '—',
    })
  }
  return out
}

/**
 * A bar new in this edit whose type stands for an option (raamValik) that
 * items carried when the job opened and carry no more ("Make one bar", §10):
 * those items as they opened (on this bar, or taken off every bar and
 * counted on the first such bar), the option and its name; null otherwise.
 */
function convertedFrom(start: CaseState, kase: CaseState, bar: CaseItem, book: PriceBook): { items: CaseItem[]; option: string; name: string } | null {
  const type = frameworkTypes(book.workTypes).find(t => t.nimi === bar.too)
  const option = type?.raamValik
  if (!option) return null
  const holds = (i: CaseItem) => Object.values(i.valikud ?? {}).some(ids => Array.isArray(ids) && ids.includes(option))
  const newBarsOfOption = barsOf(kase).filter(x => x.too === bar.too && !start.items.some(i => i.id === x.id))
  const first = newBarsOfOption[0]?.id === bar.id
  const items = start.items.filter(was => {
    if (isFramework(was) || !holds(was)) return false
    const now = kase.items.find(i => i.id === was.id)
    if (!now || holds(now)) return false
    const on = barOf(kase, now.id)
    return on ? on.id === bar.id : first
  })
  if (items.length === 0) return null
  return { items, option, name: book.options?.find(o => o.id === option)?.nimi?.trim() || option }
}

/**
 * What one option cost on these items: its lines as the quote adds them
 * (optionLines: the option's price, or the item's type's own, per item or per
 * tooth), the rush on them as on the job. Read from the option itself, so an
 * item whose own work has no price still shows what its option cost.
 */
function optionCost(items: readonly CaseItem[], option: string, book: PriceBook, opts: { rush?: boolean }): number {
  const sum = items.reduce((s, i) => s + optionLines(i, book.options, book.workTypes).filter(l => l.id === option).reduce((x, l) => x + l.price, 0), 0)
  return round2(opts.rush && sum > 0 ? sum * book.kiirtooKordaja : sum)
}

/** What the bars' price lines add up to: after − before (an unpriced side counts as nothing). */
export const priceDifference = (changes: readonly BarPriceChange[]): number =>
  round2(changes.reduce((s, c) => s + (c.after ?? 0) - (c.before ?? 0), 0))

/**
 * [Bill the difference] (§8.3, invoiced and higher): a revision charged to
 * the client with the difference as its client price (2.5.0, sql/210), billed
 * as its own line as charged remakes are (invoiceCandidates,
 * `job_id:revision_id`). No `price`: it cost the lab nothing. Done at once (it
 * is no work), no pay for anyone (`taspidev: false`), the note naming the change.
 */
export function differenceRevision(changes: readonly BarPriceChange[], at: { id: string; ts: string; today: string; doneStageKey: string }): Revision {
  const note = changes.map(c => (c.fromOption
    ? t('framework.oneBarBillNote', { option: c.fromOption.name, n: c.fromOption.items, bar: c.label })
    : t('framework.billNote', { from: c.spanBefore, to: c.spanAfter }))).join('; ')
  return {
    id: at.id, ts: at.ts, note, bill_to: 'client', client_price: priceDifference(changes),
    status: at.doneStageKey, valmis_kuupaev: at.today, taspidev: false,
  }
}

/** The invoice (not cancelled) the job itself is on, for "This job is on invoice 2026-041"; null when none. */
export function jobInvoice<I extends { number: string; status: string; lines: readonly { job_id: string | null; revision_id: string | null }[] }>(
  invoices: readonly I[], jobId: string,
): I | null {
  return invoices.find(inv => inv.status !== 'tuhistatud' && inv.lines.some(l => l.job_id === jobId && !l.revision_id)) ?? null
}

/**
 * What an older build left wrong on a stored bar that [Fix the bar] mends
 * (settleFrameworks): a stale span, an item that is gone, an item on two
 * bars. A bar on no item is a choice ("Keep it"), and a bar across both jaws
 * is never written by any build: neither is offered here.
 */
export function oldBuildProblems(kase: CaseState): FrameworkProblem[] {
  return frameworkProblems(kase).filter(p => p.code === 'span_stale' || p.code === 'unknown_item' || p.code === 'item_on_two_bars')
}

/** The notice's words for one problem: "15–12 is stored, its items cover 15–11". */
export function oldBuildText(kase: CaseState, p: FrameworkProblem): string {
  const bar = kase.items.find(i => i.id === p.barId)
  const name = bar ? barLabel(bar) : ''
  if (p.code === 'span_stale') return t('framework.oldSpan', { stored: teethLabel(p.stored) || '—', span: teethLabel(p.span) || '—' })
  if (p.code === 'unknown_item') return t('framework.oldGoneItem', { bar: name })
  return t('framework.oldTwoBars', { bar: name })
}
