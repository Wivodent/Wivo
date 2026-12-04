/**
 * An accepted plan: changing the schedule of what is not invoiced yet (test
 * feedback D3, sql/194), for Edit payments. Two quick ways, then each row's
 * day and amount by hand:
 * - "All the rest at once": one row of everything left;
 * - "A part in instalments": a payment split into equal monthly parts.
 * The new rows add up to what is left (the database checks it again), and
 * every change is in the audit log. The plan's price does not move.
 */
import { useState } from 'react'
import { CalendarClock, Loader2, Plus, Trash2 } from 'lucide-react'
import { inInstalments, leftToPay, rescheduleProblems, restAtOnce, type NewPayment } from '@shared/plan'
import type { PlanPaymentRow } from './planBoardRows'
import { t } from '@/lib/i18n'

const eur = (n: number): string => `${n.toFixed(2).replace(/\.00$/, '')} €`

export function PlanReschedule({ payments, today, busy, error, onSave, onClose }: {
  payments: readonly PlanPaymentRow[]
  today: string
  busy: boolean
  error: string | null
  onSave: (rows: NewPayment[], reason: string | null) => void
  onClose: () => void
}) {
  const left = leftToPay(payments)
  const open = payments.filter(r => r.kind !== 'deposit' && !r.invoice_id)
  const [rows, setRows] = useState<NewPayment[]>(() => open.map(r => ({
    kind: r.kind === 'deposit' ? 'visit' : r.kind, due: r.due ?? today, amount: Number(r.amount), plan_visit_id: r.plan_visit_id,
  })))
  const [reason, setReason] = useState('')
  const [splitAt, setSplitAt] = useState(0)
  const [parts, setParts] = useState(6)
  const problems = rescheduleProblems(rows, left)
  const sum = Math.round(rows.reduce((s, r) => s + Math.round(r.amount * 100), 0)) / 100
  const set = (i: number, patch: Partial<NewPayment>) => setRows(rs => rs.map((r, n) => (n === i ? { ...r, ...patch } : r)))

  return (
    <section className="card space-y-3 p-3" aria-label={t('plan.rescheduleTitle')} data-plan-reschedule>
      <div className="flex items-center gap-2">
        <CalendarClock size={15} className="text-accent" aria-hidden="true" />
        <h3 className="flex-1 text-base font-bold text-ink">{t('plan.rescheduleTitle')}</h3>
      </div>
      <p className="text-xs text-ink-muted">{t('plan.rescheduleHelp', { amount: eur(left) })}</p>

      <div className="flex flex-wrap items-end gap-2">
        <button type="button" className="btn-ghost border border-ink-faint/30 text-sm" disabled={busy}
          onClick={() => setRows(restAtOnce(left, today))} data-plan-rest-at-once>
          {t('plan.restAtOnce')}
        </button>
        <span className="text-xs text-ink-faint">{t('plan.or')}</span>
        <label className="flex flex-col text-xs text-ink-soft">{t('plan.splitWhich')}
          <select className="input mt-0.5 py-1 text-sm" value={splitAt} onChange={e => setSplitAt(Number(e.target.value))}>
            {rows.map((r, i) => <option key={i} value={i}>{`${i + 1}. ${eur(r.amount)} · ${r.due}`}</option>)}
          </select>
        </label>
        <label className="flex flex-col text-xs text-ink-soft">{t('plan.splitParts')}
          <input type="number" min={2} max={60} className="input mt-0.5 w-20 py-1 text-sm" value={parts}
            onChange={e => setParts(Math.max(2, Math.min(60, Number(e.target.value) || 2)))} />
        </label>
        <button type="button" className="btn-ghost border border-ink-faint/30 text-sm" disabled={busy || !rows[splitAt]}
          onClick={() => setRows(rs => [...rs.slice(0, splitAt), ...inInstalments(rs[splitAt].amount, parts, rs[splitAt].due), ...rs.slice(splitAt + 1)])}
          data-plan-split>
          {t('plan.splitInInstalments')}
        </button>
      </div>

      <table className="w-full text-sm">
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b border-ink-faint/15">
              <td className="py-1 pr-2 text-xs text-ink-muted">{r.kind === 'instalment' ? t('plan.kindInstalment') : r.kind === 'all' ? t('plan.kindAll') : t('plan.kindVisit')}</td>
              <td className="py-1 pr-2">
                <input type="date" className="input py-0.5 text-sm" value={r.due} aria-label={t('plan.rescheduleDue', { n: i + 1 })}
                  onChange={e => set(i, { due: e.target.value })} />
              </td>
              <td className="py-1 pr-2 text-right">
                <input type="number" min={0} step="0.01" className="input w-28 py-0.5 text-right text-sm" value={r.amount}
                  aria-label={t('plan.rescheduleAmount', { n: i + 1 })} onChange={e => set(i, { amount: Number(e.target.value) || 0 })} />
              </td>
              <td className="py-1 text-right">
                <button type="button" className="p-1 text-ink-faint hover:text-red-600" disabled={rows.length < 2}
                  aria-label={t('plan.rescheduleRemove', { n: i + 1 })} onClick={() => setRows(rs => rs.filter((_, n) => n !== i))}>
                  <Trash2 size={13} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <button type="button" className="flex items-center gap-1 text-xs font-semibold text-accent"
          onClick={() => setRows(rs => [...rs, { kind: 'instalment', due: today, amount: 0 }])}>
          <Plus size={12} /> {t('plan.rescheduleAdd')}
        </button>
        <span className={`tabular-nums ${problems.includes('total') ? 'font-semibold text-amber-800 dark:text-amber-200' : 'text-ink'}`} data-plan-reschedule-sum>
          {t('plan.rescheduleSum', { sum: eur(sum), left: eur(left) })}
        </span>
      </div>
      <label className="block text-xs text-ink-soft">{t('plan.rescheduleReason')}
        <input className="input mt-0.5 w-full text-sm" maxLength={500} value={reason} onChange={e => setReason(e.target.value)} />
      </label>
      {error && <p role="alert" className="text-xs font-medium text-red-700">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn-ghost border border-ink-faint/30 text-sm" onClick={onClose}>{t('security.cancel')}</button>
        <button type="button" className="btn-primary text-sm disabled:opacity-50" disabled={busy || problems.length > 0}
          title={problems.includes('total') ? t('plan.rescheduleSumWrong') : undefined}
          onClick={() => onSave(rows, reason.trim() || null)} data-plan-reschedule-save>
          {busy && <Loader2 size={13} className="animate-spin" />} {t('plan.rescheduleSave')}
        </button>
      </div>
    </section>
  )
}
