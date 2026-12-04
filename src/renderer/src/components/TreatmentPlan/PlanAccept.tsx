/**
 * Step 4 of a plan, Accept (docs/PLAN-TREATMENT-PLAN.md 8.5, 9.2): the
 * checklist and "Accept plan · book N visits". In the app's language.
 *
 *   [ ] the patient got the options and prices (PDF): ticked by itself when
 *       a `presented` snapshot exists;
 *   [ ] the deposit received, with the method: with Edit payments the payment
 *       is recorded; without it "Deposit invoiced; reception records the
 *       payment";
 *   [ ] "The patient agreed to option B in person" (the doctor's tick).
 *
 * Accepting needs the "patient agreed" tick and treatment_plans.write only
 * (test finding T9, sql/197): the audit log records who, when and the
 * fingerprint. A code from the authenticator app only where the clinic asks
 * for one; a 4-digit PIN when the screen was idle (PlanVisitsStep). No drawn
 * signature in v1 (decision 3). After it: what was booked and invoiced, and the earlier
 * version's booked visits this one does not keep, listed to cancel or keep:
 * nothing is cancelled without the user.
 */
import { AlertTriangle, CalendarClock, CalendarX2, Check, Circle, Hammer, Loader2, ShieldCheck } from 'lucide-react'
import { format, isValid, parseISO } from 'date-fns'
import type { PaymentMethod } from '../../types/invoice'
import { PAYMENT_METHOD_LABEL } from '../../types/invoice'
import type { AcceptResult } from '../../hooks/useTreatmentPlans'
import type { PlanJobGap } from '@shared/plan'
import { t, dateLocale } from '@/lib/i18n'

const eur = (n: number): string => `${n.toFixed(2).replace(/\.00$/, '')} €`
const when = (s: string): string => {
  const d = parseISO(s)
  return isValid(d) ? format(d, 'EEE d MMM yyyy HH:mm', { locale: dateLocale }) : s
}

export interface PlanAcceptProps {
  optionLabel: string
  total: number
  payModeLabel: string
  visits: number
  /** A presented snapshot exists: the patient was given the options (screen or PDF). */
  presented: boolean
  deposit: number
  /** The deposit moved from the version before (its invoice stays): no new deposit. */
  depositMoved: boolean
  /** D2 (sql/198): the online booking fee credited against the deposit; the rest is received here. */
  bookingFee?: { amount: number; paidAt: string | null } | null
  /** Edit payments: the deposit's payment can be recorded here. */
  canPay: boolean
  depositReceived: boolean
  onDepositReceived: (v: boolean) => void
  method: PaymentMethod
  onMethod: (m: PaymentMethod) => void
  agreed: boolean
  onAgreed: (v: boolean) => void
  /** What stops accepting (no visit, a visit with no time, work at no visit, prices expired). */
  problems: readonly string[]
  busy: boolean
  error: string | null
  onAccept: () => void
  /** Accepted. */
  result?: AcceptResult | null
  /** The earlier version's booked visits not kept (or a cancelled plan's): cancel or keep. */
  leftVisits?: readonly { id: string; algus: string }[]
  canCancelVisits?: boolean
  onCancelVisits?: (ids: string[]) => void
  onKeepVisits?: () => void
  /** T3, after accepting: "Done · back to patient" (filled), "Open the jobs from this plan", "Change the schedule". */
  onDone?: () => void
  onOpenJobs?: () => void
  /** Only where the schedule may be changed. */
  onReschedule?: () => void
  /** T5: the jobs made from the plan on accepting, with what each still needs; "Set up now" opens the job. */
  jobs?: {
    busy: boolean
    rows: readonly { id: string; code: string | null; work: string; gaps: readonly PlanJobGap[] }[]
    failed: readonly string[]
    onSetUp?: (jobId: string) => void
  } | null
}

export function PlanAccept(p: PlanAcceptProps) {
  if (p.result) return <Accepted {...p} result={p.result} />
  const ready = p.agreed && p.problems.length === 0
  return (
    <section className="card mx-auto w-full max-w-2xl space-y-4 p-4" aria-label={t('plan.acceptTitle')} data-plan-accept>
      <div>
        <h3 className="text-base font-bold text-ink">{t('plan.acceptTitle')}</h3>
        <p className="text-sm text-ink-soft">{t('plan.acceptSummary', { label: p.optionLabel, total: eur(p.total), pay: p.payModeLabel, visits: p.visits })}</p>
      </div>
      <ul className="space-y-2" aria-label={t('plan.checklist')}>
        <li className="flex items-start gap-2 text-sm" data-plan-check-pdf>
          {p.presented ? <Check size={16} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden="true" /> : <Circle size={16} className="mt-0.5 shrink-0 text-ink-faint" aria-hidden="true" />}
          <span>
            <span className={p.presented ? 'text-ink' : 'text-ink-soft'}>{t('plan.checkPdf')}</span>
            {!p.presented && <span className="block text-xs text-ink-muted">{t('plan.checkPdfMissing')}</span>}
          </span>
        </li>
        <li className="flex items-start gap-2 text-sm" data-plan-check-deposit>
          {p.depositMoved || p.deposit - (p.bookingFee?.amount ?? 0) <= 0
            ? <><Check size={16} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden="true" /><span className="text-ink">{p.depositMoved ? t('plan.depositMoved') : p.deposit > 0 ? t('plan.depositByBookingFee', { amount: eur(p.deposit) }) : t('plan.noDeposit')}</span></>
            : p.canPay
              ? (
                <span className="flex flex-wrap items-center gap-2">
                  <label className="flex items-center gap-2 text-ink">
                    <input type="checkbox" checked={p.depositReceived} onChange={e => p.onDepositReceived(e.target.checked)} />
                    {t('plan.depositReceived', { amount: eur(Math.max(p.deposit - (p.bookingFee?.amount ?? 0), 0)) })}
                  </label>
                  {p.depositReceived && (
                    <select className="input w-auto py-1 text-sm" value={p.method} onChange={e => p.onMethod(e.target.value as PaymentMethod)} aria-label={t('plan.depositMethod')}>
                      {(Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[]).map(m => <option key={m} value={m}>{PAYMENT_METHOD_LABEL[m]}</option>)}
                    </select>
                  )}
                  {!p.depositReceived && <span className="block w-full text-xs text-ink-muted">{t('plan.depositInvoicedOnly')}</span>}
                </span>
              )
              : <><Circle size={16} className="mt-0.5 shrink-0 text-ink-faint" aria-hidden="true" /><span className="text-ink-soft">{t('plan.depositReception', { amount: eur(Math.max(p.deposit - (p.bookingFee?.amount ?? 0), 0)) })}</span></>}
          {p.bookingFee && p.bookingFee.amount > 0 && !p.depositMoved && (
            <span className="block w-full pl-6 text-xs text-ink-muted" data-plan-accept-fee>{t('plan.bookingFeeOnDeposit', { amount: eur(p.bookingFee.amount) })}</span>
          )}
        </li>
        <li className="flex items-start gap-2 text-sm" data-plan-check-agreed>
          <label className="flex items-start gap-2 font-semibold text-ink">
            <input type="checkbox" className="mt-0.5" checked={p.agreed} onChange={e => p.onAgreed(e.target.checked)} />
            {t('plan.patientAgreed', { label: p.optionLabel })}
          </label>
        </li>
      </ul>

      {p.problems.length > 0 && (
        <ul className="space-y-1 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-100" data-plan-problems>
          {p.problems.map(x => <li key={x} className="flex items-start gap-1.5"><AlertTriangle size={12} className="mt-0.5 shrink-0" aria-hidden="true" /> {x}</li>)}
        </ul>
      )}
      {p.error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800">{p.error}</p>}

      <div className="space-y-1">
        <button type="button" onClick={p.onAccept} disabled={!ready || p.busy} className="btn-primary w-full justify-center disabled:opacity-40" data-plan-accept-button>
          {p.busy ? <Loader2 size={14} className="animate-spin" /> : <ShieldCheck size={14} />} {t('plan.acceptButton', { n: p.visits })}
        </button>
        <p className="text-center text-xs text-ink-muted">{t('plan.acceptNote')}</p>
      </div>
    </section>
  )
}

function Accepted(p: PlanAcceptProps & { result: AcceptResult }) {
  const r = p.result
  return (
    <section className="card mx-auto w-full max-w-2xl space-y-3 p-4" aria-label={t('plan.acceptedTitle')} data-plan-accepted>
      <h3 className="flex items-center gap-2 text-base font-bold text-ink"><Check size={18} className="text-emerald-600" /> {t('plan.acceptedTitle')}</h3>
      <ul className="space-y-1 text-sm text-ink">
        <li>{t('plan.visitsBooked', { n: r.visits_booked })}</li>
        {r.deposit_invoice && (
          <li>{r.deposit_moved
            ? t('plan.depositKept', { number: r.deposit_number ?? '' })
            : r.deposit_paid ? t('plan.depositPaid', { number: r.deposit_number ?? '' }) : t('plan.depositOpen', { number: r.deposit_number ?? '' })}</li>
        )}
        {r.payment_plan && <li>{t('plan.instalmentsMade')}</li>}
        {(r.booking_fee ?? 0) > 0 && <li>{t('plan.bookingFeeCredited', { amount: eur(r.booking_fee!) })}</li>}
      </ul>
      <LeftVisits {...p} />
      {p.jobs && <MadeJobs {...p.jobs} />}
      <div className="flex flex-wrap items-center gap-2 border-t border-ink-faint/15 pt-3" data-plan-accepted-actions>
        {p.onDone && (
          <button type="button" onClick={p.onDone} className="btn-primary" data-plan-done>
            <Check size={15} /> {t('plan.doneBackToPatient')}
          </button>
        )}
        {p.onOpenJobs && (
          <button type="button" onClick={p.onOpenJobs} className="btn-secondary" data-plan-open-jobs>
            <Hammer size={15} /> {t('plan.openPlanJobs')}
          </button>
        )}
        {p.onReschedule && (
          <button type="button" onClick={p.onReschedule} className="btn-secondary" data-plan-reschedule-open>
            <CalendarClock size={15} /> {t('plan.rescheduleOpen')}
          </button>
        )}
      </div>
      <details className="text-xs text-ink-muted" data-plan-accepted-details>
        <summary className="cursor-pointer select-none font-medium text-ink-soft">{t('plan.acceptedDetails')}</summary>
        <p className="mt-1 break-all">{t('plan.acceptedHash', { hash: r.sha256 })}</p>
      </details>
    </section>
  )
}

const GAP_LABEL = (g: PlanJobGap): string => ({
  person: t('plan.gapPerson'), due: t('plan.gapDue'), shade: t('plan.gapShade'), material: t('plan.gapMaterial'),
})[g]

/** T5: the jobs made on accepting; each one's missing person, due date, shade or material, and "Set up now". */
function MadeJobs(p: NonNullable<PlanAcceptProps['jobs']>) {
  if (p.busy) return <p className="flex items-center gap-2 text-sm text-ink-muted"><Loader2 size={14} className="animate-spin" /> {t('plan.makingJobs')}</p>
  if (p.rows.length === 0 && p.failed.length === 0) return null
  return (
    <div className="space-y-2 rounded-lg border border-ink-faint/25 p-3" data-plan-made-jobs>
      <p className="flex items-center gap-1.5 text-sm font-semibold text-ink"><Hammer size={14} /> {t('plan.jobsMadeTitle', { n: p.rows.length })}</p>
      <ul className="space-y-1.5">
        {p.rows.map(r => (
          <li key={r.id} className="flex flex-wrap items-center gap-2 text-sm" data-plan-made-job={r.id}>
            <span className="min-w-0 flex-1">
              <span className="font-semibold text-ink">{r.code ? `${r.code} · ` : ''}{r.work}</span>
              {r.gaps.length > 0
                ? <span className="block text-xs text-amber-800 dark:text-amber-200">{t('plan.jobMissing', { what: r.gaps.map(GAP_LABEL).join(', ') })}</span>
                : <span className="block text-xs text-emerald-700">{t('plan.jobReady')}</span>}
            </span>
            {p.onSetUp && r.gaps.length > 0 && (
              <button type="button" className="btn-secondary px-2 py-1 text-xs" onClick={() => p.onSetUp!(r.id)} data-plan-setup-job>{t('plan.setUpNow')}</button>
            )}
          </li>
        ))}
      </ul>
      {p.failed.length > 0 && <p className="text-xs text-amber-800 dark:text-amber-200">{t('plan.jobsNotMade', { n: p.failed.length })}</p>}
    </div>
  )
}

/** Booked visits a new version does not keep, or a cancelled plan's: listed, cancelled only by the user. */
export function LeftVisits(p: Pick<PlanAcceptProps, 'leftVisits' | 'canCancelVisits' | 'onCancelVisits' | 'onKeepVisits' | 'busy'>) {
  if (!p.leftVisits?.length) return null
  return (
    <div className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-100" data-plan-left-visits>
      <p className="flex items-center gap-1.5 font-semibold"><CalendarX2 size={14} /> {t('plan.leftVisitsTitle', { n: p.leftVisits.length })}</p>
      <ul className="space-y-0.5 tabular-nums">{p.leftVisits.map(v => <li key={v.id}>{when(v.algus)}</li>)}</ul>
      {p.canCancelVisits
        ? (
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={p.busy} onClick={() => p.onCancelVisits?.(p.leftVisits!.map(v => v.id))} className="btn-secondary border-amber-500">{t('plan.cancelThoseVisits')}</button>
            <button type="button" disabled={p.busy} onClick={p.onKeepVisits} className="btn-secondary">{t('plan.keepThoseVisits')}</button>
          </div>
        )
        : <p className="text-xs">{t('plan.askReceptionVisits')}</p>}
    </div>
  )
}
