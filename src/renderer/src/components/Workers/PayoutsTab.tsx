/**
 * Payroll → Payouts (2.3.2): every payout, by month and person, the exports,
 * and — across everyone — the unpaid step lines whose job was cancelled
 * (Kevin, 2026-11-29: the admin fixes those by hand; the payout screen says
 * which they are).
 */
import { useMemo } from 'react'
import { StepIcon } from '../icons/StepIcon'
import { AlertTriangle } from 'lucide-react'
import { format } from 'date-fns'
import { t } from '@/lib/i18n'
import type { WorkerPayout } from '../../hooks/useWorkerPay'
import type { StepPayLine } from '@shared/workflow/stepPay'
import { PayoutRow, monthLabel, fmtDate } from './payrollParts'
import { StepLineActions } from './StepLineActions'

export function PayoutsTab({
  payouts, nameOf, isOwner, onMarkPaid, onUnmarkPaid, onDelete, stepLines, stageLabel, people, exports,
}: {
  payouts: WorkerPayout[]
  nameOf: (id: string) => string
  isOwner: boolean
  onMarkPaid: (id: string, paidAt: string) => void
  onUnmarkPaid: (id: string) => void
  onDelete: (id: string) => void
  stepLines: StepPayLine[]
  stageLabel: (k: string) => string
  people: { id: string; name: string }[]
  exports: React.ReactNode
}) {
  const cancelled = stepLines.filter(l => l.job_cancelled && !l.voided_at && !l.frozen)
  // Paid, then the step was undone (sql/162): left as paid, for the payroll manager to settle by hand.
  const undone = stepLines.filter(l => l.undone_at && l.frozen && !l.voided_at)
  const months = useMemo(() => {
    const by = new Map<string, WorkerPayout[]>()
    for (const p of payouts) {
      const list = by.get(p.period_start) ?? []
      list.push(p)
      by.set(p.period_start, list)
    }
    return [...by.entries()].sort((a, b) => b[0].localeCompare(a[0]))
  }, [payouts])

  return (
    <div className="space-y-3">
      <section className="card p-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-ink">{t('payouts.exports')}</h2>
          <p className="text-sm text-ink-muted mt-0.5">{t('payouts.exportsHelp')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">{exports}</div>
      </section>

      {cancelled.length > 0 && (
        <section className="card p-6 bg-orange-50">
          <h2 className="text-lg font-bold text-orange-900 flex items-center gap-2">
            <AlertTriangle size={18} aria-hidden="true" /> {t('payouts.cancelledTitle', { n: cancelled.length })}
          </h2>
          <p className="text-sm text-orange-900 mt-0.5 mb-2">{t('payouts.cancelledHelp')}</p>
          <div className="rows">
            {cancelled.map(l => (
              <div key={l.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-[15px] text-ink">
                <span className="min-w-0">
                  <b>{nameOf(l.profile_id)}</b> · <StepIcon stageKey={l.stage_key} size={14} className="inline align-[-2px] mr-0.5" />{stageLabel(l.stage_key)} · {l.job_code ?? '—'} · {fmtDate(l.earned_on)}
                </span>
                <span className="flex items-center gap-3">
                  <b className="tabular-nums">{l.amount.toFixed(2)} €</b>
                  {isOwner && <StepLineActions line={l} people={people} />}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {undone.length > 0 && (
        <section className="card p-6 bg-orange-50">
          <h2 className="text-lg font-bold text-orange-900 flex items-center gap-2">
            <AlertTriangle size={18} aria-hidden="true" /> {t('payouts.undoneTitle', { n: undone.length })}
          </h2>
          <p className="text-sm text-orange-900 mt-0.5 mb-2">{t('payouts.undoneHelp')}</p>
          <div className="rows">
            {undone.map(l => (
              <div key={l.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-[15px] text-ink">
                <span className="min-w-0">
                  <b>{nameOf(l.profile_id)}</b> · <StepIcon stageKey={l.stage_key} size={14} className="inline align-[-2px] mr-0.5" />{stageLabel(l.stage_key)} · {l.job_code ?? '—'} · {fmtDate(l.earned_on)}
                </span>
                <b className="tabular-nums">{l.amount.toFixed(2)} €</b>
              </div>
            ))}
          </div>
        </section>
      )}

      {months.length === 0 ? (
        <section className="card p-6">
          <p className="text-sm text-ink-muted">{t('payouts.none')}</p>
        </section>
      ) : months.map(([start, list]) => (
        <section key={start} className="card p-6">
          <div className="flex items-baseline justify-between gap-3 mb-2">
            <h2 className="text-lg font-bold text-ink first-letter:uppercase">{monthLabel(start)}</h2>
            <span className="text-sm text-ink-muted tabular-nums">
              {t('payouts.monthTotal', { sum: list.reduce((s, p) => s + Number(p.total), 0).toFixed(2) })}
            </span>
          </div>
          <div className="rows">
            {list.map(p => (
              <div key={p.id} className="py-2">
                <p className="text-sm font-semibold text-ink mb-1">{nameOf(p.profile_id)}</p>
                <PayoutRow payout={p} isOwner={isOwner}
                  onMarkPaid={() => onMarkPaid(p.id, format(new Date(), 'yyyy-MM-dd'))}
                  onUnmarkPaid={() => onUnmarkPaid(p.id)}
                  onDelete={() => onDelete(p.id)} />
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
