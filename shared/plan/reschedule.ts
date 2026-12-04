/**
 * Changing an accepted plan's schedule (test feedback D3, sql/194): what is
 * not invoiced yet becomes new rows that add up to the same amount. The two
 * ways the screen offers, and the check the database makes again:
 * - the whole remaining work at once: one row of everything left;
 * - a part in instalments: one row split into equal monthly parts, the cents
 *   on the last.
 * Pure: no React, no database.
 */
import { addMonths } from './schedule'

export interface NewPayment { kind: 'visit' | 'instalment' | 'all'; due: string; amount: number; plan_visit_id?: string | null }

const cents = (n: number): number => Math.round(n * 100)

/** What is left to pay: the rows not invoiced, the deposit aside. */
export function leftToPay(rows: readonly { kind: string; amount: number | string; invoice_id: string | null }[]): number {
  return rows.filter(r => r.kind !== 'deposit' && !r.invoice_id).reduce((s, r) => s + cents(Number(r.amount)), 0) / 100
}

/** One row of everything left, due on `due`. */
export function restAtOnce(left: number, due: string): NewPayment[] {
  return [{ kind: 'all', due, amount: cents(left) / 100 }]
}

/** `amount` in `n` monthly instalments from `first`, whole cents, the remainder on the last. */
export function inInstalments(amount: number, n: number, first: string): NewPayment[] {
  const count = Math.max(1, Math.floor(n))
  const total = cents(amount)
  const per = Math.floor(total / count)
  return Array.from({ length: count }, (_, i) => ({
    kind: 'instalment' as const,
    due: addMonths(first, i),
    amount: (i < count - 1 ? per : total - per * (count - 1)) / 100,
  }))
}

/** Why a new schedule cannot be saved: the sum differs, an amount or a day is missing. Empty when it can. */
export function rescheduleProblems(rows: readonly NewPayment[], left: number): ('total' | 'amount' | 'due' | 'empty')[] {
  const out: ('total' | 'amount' | 'due' | 'empty')[] = []
  if (!rows.length) out.push('empty')
  if (rows.some(r => !(r.amount > 0) || cents(r.amount) / 100 !== r.amount)) out.push('amount')
  if (rows.some(r => !/^\d{4}-\d{2}-\d{2}$/.test(r.due))) out.push('due')
  if (rows.reduce((s, r) => s + cents(r.amount), 0) !== cents(left)) out.push('total')
  return out
}
