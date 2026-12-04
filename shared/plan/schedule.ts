/**
 * How the patient pays (docs/PLAN-TREATMENT-PLAN.md 6.4). Arithmetic only.
 *
 * - The deposit is always paid first, on accepting. It is part of the total.
 * - Per visit: each visit pays the items billed at it (their `arveldab`
 *   step), less the option's package discount pro rata; the cents left over
 *   go on the last payment; the deposit comes off the first payment above
 *   zero, and what it does not cover there carries to the next.
 * - All at once: the total less the clinic's "all at once" discount, on top
 *   of the package discount, at the first visit, less the deposit.
 * - Instalments (the clinic's own, interest-free): the total less the
 *   deposit, split over the months, the cents left over on the last.
 */
import type { PayMode, PlanItemLike, PlanOptionLike, PlanSettings } from './types'
import type { PlanVisitDraft } from './split'
import { itemTotal, optionTotals, round2 } from './totals'

export interface PaymentRow {
  seq: number
  kind: 'deposit' | 'visit' | 'instalment' | 'all'
  /** The visit's number, for a visit payment. */
  visitSeq: number | null
  /** null: on accepting (the deposit). */
  due: string | null
  amount: number
  /** How much of the deposit this payment took (its invoice's "Less deposit" line). */
  depositApplied: number
}

export interface PaymentSchedule {
  rows: PaymentRow[]
  /** What the patient pays in all: the option's total, less the "all at once" discount in that mode. */
  total: number
  deposit: number
}

/** A step's share of its item's price, %: its own, else all of it where it bills (lists saved before "Paid here" %). */
const pctOf = (s: { bills: boolean; payPct?: number }): number =>
  typeof s.payPct === 'number' && Number.isFinite(s.payPct) ? Math.min(Math.max(s.payPct, 0), 100) : s.bills ? 100 : 0

/** `total` in `count` parts of whole cents, the remainder on the last (as shared/billing splitAmount). */
function splitEven(total: number, count: number): number[] {
  if (count < 1) return []
  const per = Math.floor((total / count) * 100) / 100
  const parts = Array.from({ length: count - 1 }, () => per)
  parts.push(round2(total - per * (count - 1)))
  return parts
}

/** A month after a 'YYYY-MM-DD', the day kept where the month has it (31 Jan -> 28 Feb). */
export function addMonths(day: string, n: number): string {
  const y = Number(day.slice(0, 4))
  const m = Number(day.slice(5, 7)) - 1 + n
  const d = Number(day.slice(8, 10))
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate()
  return new Date(Date.UTC(y, m, Math.min(d, last))).toISOString().slice(0, 10)
}

export function paymentSchedule(
  option: PlanOptionLike,
  visits: readonly PlanVisitDraft[],
  mode: PayMode,
  deposit: number,
  settings: Pick<PlanSettings, 'planPayAllDiscountPct' | 'planInstalments'>,
): PaymentSchedule {
  const totals = optionTotals(option)
  const firstDay = visits[0]?.day ?? null
  let total = totals.total
  if (mode === 'all_at_once' && settings.planPayAllDiscountPct > 0) {
    total = round2(total * (1 - settings.planPayAllDiscountPct / 100))
  }
  const dep = round2(Math.min(Math.max(Number.isFinite(deposit) ? deposit : 0, 0), total))
  const rows: PaymentRow[] = []
  const push = (kind: PaymentRow['kind'], visitSeq: number | null, due: string | null, amount: number, depositApplied = 0) =>
    rows.push({ seq: rows.length + 1, kind, visitSeq, due, amount: round2(amount), depositApplied: round2(depositApplied) })
  if (dep > 0) push('deposit', null, null, dep)

  if (mode === 'all_at_once') {
    push('all', visits[0]?.seq ?? null, firstDay, total - dep, dep)
    return { rows, total, deposit: dep }
  }

  if (mode === 'instalments') {
    const months = Math.max(1, settings.planInstalments ?? 1)
    const parts = splitEven(round2(total - dep), months)
    parts.forEach((amount, i) => push('instalment', null, firstDay ? addMonths(firstDay, i) : null, amount))
    return { rows, total, deposit: dep }
  }

  // Per visit: what each visit bills, before the discount: each step its share ("Paid here", %) of its item.
  const byItem = new Map<string, PlanItemLike>(option.items.map(i => [i.id, i]))
  const placed = new Map<string, number>()
  const gross = visits.map(v => round2(v.steps.reduce((sum, s) => {
    const item = byItem.get(s.itemId)
    const pct = pctOf(s)
    if (!item || pct <= 0) return sum
    placed.set(s.itemId, (placed.get(s.itemId) ?? 0) + pct)
    return sum + itemTotal(item) * pct / 100
  }, 0)))
  // What no visit bills (an item without a paying step, or shares under 100 %) is billed at the last visit.
  const unbilled = option.items.reduce((sum, i) => sum + itemTotal(i) * Math.max(0, 100 - Math.min(placed.get(i.id) ?? 0, 100)) / 100, 0)
  if (gross.length) gross[gross.length - 1] = round2(gross[gross.length - 1] + unbilled)

  const factor = totals.treatment > 0 ? total / totals.treatment : 0
  const lastPaid = gross.reduce((last, g, i) => (g > 0 ? i : last), -1)
  const net = gross.map((g, i) => (i === lastPaid ? 0 : round2(g * factor)))
  if (lastPaid >= 0) net[lastPaid] = round2(total - net.reduce((a, b) => a + b, 0))

  let carry = dep
  visits.forEach((v, i) => {
    let amount = net[i]
    let off = 0
    if (carry > 0 && amount > 0) {
      off = Math.min(carry, amount)
      amount = round2(amount - off)
      carry = round2(carry - off)
    }
    push('visit', v.seq, v.day, amount, off)
  })
  return { rows, total, deposit: dep }
}

/** The schedule adds up to its total: a check the screens and tests share. */
export const scheduleSum = (s: PaymentSchedule): number => round2(s.rows.reduce((sum, r) => sum + r.amount, 0))

