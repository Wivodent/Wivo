/**
 * Steps 3 and 4 of a plan inside the builder (docs/PLAN-TREATMENT-PLAN.md
 * 8.4, 8.5, 9): Visits & payment (PlanVisits) and Accept (PlanAccept), with
 * their saving, the fresh code, and, on an accepted plan, "New version",
 * "Cancel plan" and "Invoice this visit".
 *
 * Accepting needs the patient's agreement and treatment_plans.write only
 * (T9, sql/197): a code from the authenticator app only where the clinic
 * asks for one; after a pause, a 4-digit PIN. Cancelling a plan with a
 * payment asks for the code.
 *
 * Save draft writes the visits, steps and the draft schedule (sql/177).
 * Accepting is the database's (sql/178 accept_treatment_plan): it recomputes
 * the totals and the schedule itself, books the visits, invoices the deposit
 * (and records its payment only for Edit payments), and freezes the plan.
 * On an accepted plan, "Make jobs" at the scan visit (PlanJobs, release 4)
 * for someone who may make plans and jobs.
 */
import { Suspense, lazy, useEffect, useMemo, useState } from 'react'
import { useQueries, useQuery } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight, Check, CopyPlus, Loader2, Save, XCircle } from 'lucide-react'
import {
  addDays, boardFromSplit, boardProblems, includedVisitWarnings, localDay, ordered, payProblems, paymentSchedule, splitIntoVisits, splitOf, waitBefore,
  leftToPay, planJobGaps, weekOf, type BusyBlock, type OpeningHours, type LabHint, type NewPayment, type PayMode, type PaymentSchedule, type PlanSettings, type VisitBoard,
} from '@shared/plan'
import type { PublicService } from '@shared/portal/publicService'
import type { Patient } from '../../types/patient'
import type { PaymentMethod } from '../../types/invoice'
import { supabase } from '../../lib/supabase'
import { usePermissions } from '../../hooks/usePermissions'
import { useHoldRestart } from '../../lib/restartGuard'
import {
  PlansNotAvailable, useAcceptPlan, useCancelBookedVisits, useCancelPlan, useInvoicePlanPayment, useNewPlanVersion,
  usePlanBoardRows, usePlanBookingFee, usePlanInvoices, usePlanJobCodes, usePlanJobDetails, useReschedulePlan, useSavePlanBoard, type AcceptResult,
} from '../../hooks/useTreatmentPlans'
import { FreshCodeDialog } from '../ui/FreshCodeDialog'
import { useIdle } from '../../lib/useIdle'
import { PinUnlockDialog } from './PinUnlockDialog'
import { useMakePlanJobs, type MadePlanJobs } from './planJobsAuto'
import { describeError } from '../Patients/errors'
import { isEditable, type PlanDraft, type PlanRow } from './planDraft'
import { openingBoard, type PlanPaymentRow } from './planBoardRows'
import { PlanVisits, type DayVisit } from './PlanVisits'
import { PlanReschedule } from './PlanReschedule'
import { LeftVisits, PlanAccept } from './PlanAccept'
import { jobItemsOf, jobsByVisit, visitsToMakeJobs } from './planJobRows'
import { useLabHints } from '../../hooks/usePlanLabHints'

// "Make jobs" with Add Job inside it: loaded when a doctor opens it, not with the plan.
const PlanJobs = lazy(() => import('./PlanJobs').then(m => ({ default: m.PlanJobs })))
import { t } from '@/lib/i18n'

const newId = (): string => crypto.randomUUID()
const eur = (n: number): string => `${n.toFixed(2).replace(/\.00$/, '')} €`

export const PAY_MODE_LABEL = (m: PayMode): string =>
  ({ per_visit: t('plan.payPerVisit'), all_at_once: t('plan.payAllAtOnce'), instalments: t('plan.payInstalmentsShort') })[m]

/** The accepted plan's frozen schedule as the screen shows it (the database's numbers, not the app's). */
export function frozenSchedule(rows: readonly PlanPaymentRow[], board: VisitBoard): PaymentSchedule {
  const seqOf = new Map(ordered(board).visits.map(v => [v.id, v.seq]))
  const out = [...rows].sort((a, b) => a.seq - b.seq).map(r => ({
    seq: r.seq, kind: r.kind, visitSeq: r.plan_visit_id ? seqOf.get(r.plan_visit_id) ?? null : null,
    due: r.kind === 'deposit' ? null : r.due, amount: Number(r.amount), depositApplied: Number(r.deposit_applied),
  }))
  const total = Math.round(out.reduce((s, r) => s + r.amount, 0) * 100) / 100
  return { rows: out, total, deposit: out.find(r => r.kind === 'deposit')?.amount ?? 0 }
}

/** A refusal of accepting, in words: the database's hint names the reason, never a migration. */
export function acceptError(e: unknown): string {
  if (e instanceof PlansNotAvailable) return t('app.notAvailableYet')
  const hint = (e as { hint?: string } | null)?.hint
  const known: Record<string, string> = {
    fresh_code_required: t('plan.errFreshCode'), prices_expired: t('plan.errPricesExpired'), no_visits: t('plan.errNoVisits'),
    visit_without_time: t('plan.errVisitTime'), step_without_visit: t('plan.errUnplaced'), not_agreed: t('plan.errNotAgreed'),
    instalments_off: t('plan.errInstalmentsOff'), plan_frozen: t('plan.errFrozen'), no_items: t('plan.addTreatmentFirst'),
    reason_required: t('plan.errReason'), not_accepted: t('plan.errFrozen'), pay_pct_sum: t('plan.errPayShares'),
  }
  return (hint && known[hint]) || t('plan.acceptFailed', { reason: describeError(e) })
}

/**
 * S5: the calendar's visits of some days, for booking the plan's visits: the
 * id (to leave the plan's own booked visits out), the start, the length and
 * the type. Never the patient's name or the notes: the patient may be looking
 * at the screen, and what is not asked for cannot be shown (visits.read; RLS
 * gives the others nothing).
 */
function useCalendarDays(days: readonly string[]) {
  return useQueries({
    queries: days.map(day => ({
      queryKey: ['plan_day_visits', day],
      staleTime: 30_000,
      queryFn: async (): Promise<DayVisit[]> => {
        const from = new Date(`${day}T00:00:00`)
        const to = new Date(from.getTime() + 86_400_000)
        const { data, error } = await supabase.from('visits').select('id, algus, kestus_min, tyyp, staatus')
          .gte('algus', from.toISOString()).lt('algus', to.toISOString()).neq('staatus', 'tuhistatud').order('algus')
        if (error) return []
        return (data ?? []).map(v => ({ id: v.id as string, start: v.algus as string, minutes: Number(v.kestus_min) || 0, type: (v.tyyp as string | null) ?? null }))
      },
    })),
  })
}

/** A calendar visit as a block of its local day (minutes from midnight). */
export function busyBlockOf(v: DayVisit): BusyBlock {
  const d = new Date(v.start)
  const start = d.getHours() * 60 + d.getMinutes()
  return { day: localDay(d), start, end: start + Math.max(1, v.minutes), minutes: v.minutes, type: v.type }
}

/** The clinic's opening hours and chairs (sql/205); null when not set, not readable, or on a database without 205. */
function useOpeningHours() {
  return useQuery<OpeningHours | null>({
    queryKey: ['clinic_opening_hours'],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('clinic_opening_hours')
      if (error || !data || typeof data !== 'object') return null
      return data as OpeningHours
    },
  })
}

export function PlanVisitsStep({ patient, draft, planRow, services, closed, settings, now, stage, onStage, onBack, onDone, onOpenPlan, onOpenJob, chosenId }: {
  patient: Patient
  /** The saved plan (the builder saves before it opens this). */
  draft: PlanDraft
  planRow: PlanRow | undefined
  services: readonly PublicService[]
  closed: readonly string[]
  settings: PlanSettings
  now: Date
  stage: 'visits' | 'accept'
  onStage: (s: 'visits' | 'accept') => void
  onBack: () => void
  /** T3: "Done · back to patient" after accepting: the plan closes. */
  onDone?: () => void
  /** T5: "Set up now" on a job made from the plan: its page. */
  onOpenJob?: (jobId: string) => void
  /** A new version was made: open it. */
  onOpenPlan?: (planId: string) => void
  /** The option just chosen in Present mode: preselected (A1). */
  chosenId?: string | null
}) {
  const perms = usePermissions()
  const editable = isEditable(draft.status)
  const canWrite = perms.can('treatment_plans.write')
  const canEdit = canWrite && editable
  const canPay = perms.can('payments.write')
  const today = localDay(now)
  const rows = usePlanBoardRows(draft.id)
  const save = useSavePlanBoard()
  const accept = useAcceptPlan()
  const newVersion = useNewPlanVersion()
  const cancelPlan = useCancelPlan()
  const invoicePayment = useInvoicePlanPayment()
  const cancelVisits = useCancelBookedVisits()
  const reschedule = useReschedulePlan()
  const [rescheduling, setRescheduling] = useState(false)
  const [rescheduleError, setRescheduleError] = useState<string | null>(null)

  const options = draft.options.filter(o => o.items.length > 0)
  const [optionId, setOptionId] = useState<string>(() => chosenId ?? planRow?.chosen_option_id ?? options[0]?.id ?? draft.options[0]?.id ?? '')
  const option = draft.options.find(o => o.id === optionId) ?? draft.options[0]
  // D2 (sql/198): an online booking fee the patient paid for one of these treatments counts as deposit already paid.
  const bookingFee = usePlanBookingFee(draft.id, option?.id ?? null, editable).data ?? null
  const fee = bookingFee?.amount ?? 0
  const [board, setBoard] = useState<VisitBoard | null>(null)
  const [base, setBase] = useState<string>('')
  const [payMode, setPayMode] = useState<PayMode>(planRow?.pay_mode ?? 'per_visit')
  const depositMoved = !!planRow?.deposit_invoice_id && editable
  const [deposit, setDeposit] = useState<number>(planRow?.deposit !== null && planRow?.deposit !== undefined ? Number(planRow.deposit) : settings.planDeposit)
  const [error, setError] = useState<string | null>(null)
  const [savedAt, setSavedAt] = useState<number | null>(null)
  // S5: the days the visits are on, and the week the doctor is looking at.
  const [weekDay, setWeekDay] = useState<string | null>(null)
  const calendarDays = useMemo(
    () => [...new Set([...(board?.visits.map(v => v.day) ?? []), ...(weekDay ? weekOf(weekDay) : [])])].filter(Boolean).sort(),
    [board, weekDay])
  const dayQueries = useCalendarDays(calendarDays)
  const openingHours = useOpeningHours().data ?? null
  const bookedIds = useMemo(() => new Set((board?.visits ?? []).map(v => v.bookedId).filter((x): x is string => !!x)), [board])
  const busyOn = (d: string): { loading: boolean; busy: BusyBlock[] } => {
    const q = dayQueries[calendarDays.indexOf(d)]
    if (!q) return { loading: true, busy: [] }
    return { loading: q.isLoading, busy: (q.data ?? []).filter(v => !bookedIds.has(v.id)).map(busyBlockOf) }
  }

  // Accept's own state.
  const [depositReceived, setDepositReceived] = useState(true)
  const [method, setMethod] = useState<PaymentMethod>('kaart')
  const [agreed, setAgreed] = useState(false)
  const [asking, setAsking] = useState(false)
  // T9: a fresh code only to cancel a plan that has payments (sql/197).
  const [cancelCode, setCancelCode] = useState(false)
  const [result, setResult] = useState<AcceptResult | null>(null)
  const makeJobs = useMakePlanJobs()
  const [jobsMade, setJobsMade] = useState<MadePlanJobs | null>(null)
  const [leftVisits, setLeftVisits] = useState<{ id: string; algus: string }[]>([])
  const [cancelling, setCancelling] = useState(false)
  const [reason, setReason] = useState('')
  const [busyPayment, setBusyPayment] = useState<string | null>(null)
  // "Make jobs" at a scan visit of the accepted plan (8.4): which visit's list is open.
  const [makingAt, setMakingAt] = useState<string | null>(null)
  const canMakeJobs = canWrite && draft.status === 'accepted' && perms.can('jobs.write')
  const stepRows = rows.data?.steps ?? []
  const jobItems = useMemo(() => jobItemsOf(option?.items ?? [], services), [option, services])
  const madeByVisit = useMemo(() => (board ? jobsByVisit(board, stepRows, jobItems) : new Map<string, string[]>()), [board, stepRows, jobItems])
  const jobCodes = usePlanJobCodes([...madeByVisit.values()].flat())
  const madeDetails = usePlanJobDetails(jobsMade?.made ?? [])

  const start = addDays(today, 1)
  const split = (b?: VisitBoard) => boardFromSplit(splitIntoVisits(option?.items ?? [], services, settings, start, closed), newId, b)

  // The board opens from the saved rows (Auto-split when none), once per option.
  useEffect(() => {
    if (!rows.data || !option) return
    const opened = openingBoard({ visits: rows.data.visits, steps: rows.data.steps, optionId: option.id, items: option.items, services, settings, start, closed, newId })
    setBoard(opened.board)
    setBase(opened.fresh ? '' : JSON.stringify(opened.board))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows.dataUpdatedAt, option?.id])

  const dirty = !!board && (JSON.stringify(board) !== base || (planRow?.pay_mode ?? 'per_visit') !== payMode
    || (!depositMoved && Number(planRow?.deposit ?? settings.planDeposit) !== deposit) || (planRow?.chosen_option_id ?? null) !== optionId)
  useHoldRestart(dirty && canEdit)

  // T9: the Accept screen left idle asks for a 4-digit PIN (any colleague's who may write plans, sql/196).
  const idle = useIdle(settings.planIdlePinMin, stage === 'accept' && canEdit && !result)
  const presented = (rows.data?.snapshots ?? []).some(s => s.kind === 'presented')
  const frozenRows = rows.data?.payments ?? []
  const invoiceIds = [...frozenRows.map(r => r.invoice_id), planRow?.deposit_invoice_id].filter((x): x is string => !!x)
  const invoices = usePlanInvoices(editable ? [] : invoiceIds)
  const invoiceNo = (id: string): string | null => invoices.data?.find(i => i.id === id)?.number ?? null

  const schedule = useMemo<PaymentSchedule | null>(() => {
    if (!board || !option) return null
    if (!editable) return frozenSchedule(frozenRows, board)
    return paymentSchedule(option, splitOf(board), payMode, depositMoved ? Number(planRow?.deposit ?? 0) : Math.max(deposit, fee), settings)
  }, [board, option, editable, frozenRows, payMode, deposit, depositMoved, planRow?.deposit, settings, fee])
  const allAtOnce = board && option ? paymentSchedule(option, splitOf(board), 'all_at_once', Math.max(deposit, fee), settings).total : 0

  // E2: the usual lab wait, by the item's maker (a partner's past jobs, else the work type's step times here).
  const byService = useMemo(() => new Map(services.map(x => [x.id, x])), [services])
  /** D2 (b): a visit item at a visit where a treatment of the plan is done: "Already included in <treatment>". */
  const includedIn = useMemo(() => {
    const items = option?.items ?? []
    const nameOf = new Map(items.map(i => [i.id, i.names.nimi]))
    return new Map((board ? includedVisitWarnings(board, items, services) : []).map(w => [w.itemId, nameOf.get(w.inItemId) ?? '']))
  }, [board, option, services])
  const labItems = (option?.items ?? []).filter(i => !!byService.get(i.service_id)?.raviplaan?.restoration)
  const hints = useLabHints(
    labItems.filter(i => i.made_by !== 'partner').map(i => byService.get(i.service_id)?.raviplaan?.workType ?? ''),
    labItems.filter(i => i.made_by === 'partner').map(i => i.partner_org ?? ''),
    editable,
  )
  const labHintOf = (itemId: string): LabHint | null => {
    const i = option?.items.find(x => x.id === itemId)
    if (!i || !hints.data) return null
    if (i.made_by === 'partner') return i.partner_org ? hints.data.partners.get(i.partner_org) ?? null : null
    const wt = byService.get(i.service_id)?.raviplaan?.workType
    return wt ? hints.data.steps.get(wt) ?? null : null
  }

  if (rows.error instanceof PlansNotAvailable) {
    return <Frame onBack={onBack} title={t('plan.visitsStep')}><p className="p-6 text-sm text-page-muted">{t('app.notAvailableYet')}</p></Frame>
  }
  if (!board || !schedule || !option) {
    return <Frame onBack={onBack} title={t('plan.visitsStep')}><p className="flex items-center gap-2 p-6 text-sm text-page-muted"><Loader2 size={14} className="animate-spin" /> {t('plan.loading')}</p></Frame>
  }

  const waitNote = (visitId: string): string | null => {
    const w = waitBefore(board, visitId)
    return w ? (w.lab ? t('plan.afterLabDays', { n: w.days }) : t('plan.afterDays', { n: w.days })) : null
  }
  const saveNow = async (): Promise<boolean> => {
    setError(null)
    try {
      await save.mutateAsync({
        planId: draft.id, patientId: patient.id, optionId: option.id, itemIds: option.items.map(i => i.id), board, schedule, payMode,
        deposit: depositMoved ? null : deposit, saved: rows.data, waitNote,
      })
      setBase(JSON.stringify(board))
      setSavedAt(Date.now())
      return true
    } catch (e) {
      setError(e instanceof PlansNotAvailable ? t('app.notAvailableYet') : t('plan.saveFailed'))
      return false
    }
  }

  const problems = (() => {
    const b = boardProblems(board)
    const out: string[] = []
    if (b.noVisits) out.push(t('plan.errNoVisits'))
    if (b.untimed) out.push(t('plan.untimed', { n: b.untimed }))
    if (b.unplaced) out.push(t('plan.errUnplaced'))
    if (payProblems(board).length) out.push(t('plan.errPayShares'))
    if (planRow?.prices_valid_until && planRow.prices_valid_until < today) out.push(t('plan.errPricesExpired'))
    if (payMode === 'instalments' && !settings.planInstalments) out.push(t('plan.errInstalmentsOff'))
    return out
  })()

  const goAccept = async () => {
    if (dirty && !(await saveNow())) return
    onStage('accept')
  }
  // T9 (sql/197): accepting needs the patient's agreement only; a code from the authenticator app
  // only where the clinic asks for one (or the database is older and still does).
  const doAccept = async () => {
    if (dirty && !(await saveNow())) return
    setError(null)
    if (settings.planAcceptCode) setAsking(true)
    else await confirmed(false)
  }
  const confirmed = async (withCode = true) => {
    try {
      const r = await accept.mutateAsync({
        planId: draft.id, patientId: patient.id, optionId: option.id, payMode,
        depositMethod: canPay && depositReceived ? method : null, agreed,
      })
      setResult(r)
      setLeftVisits(r.old_visits ?? [])
      // T5: the plan's jobs, made now so none gets lost (each "needs setup" until it has a person, a due date and a shade).
      if (board && canWrite && perms.can('jobs.write')) {
        const m = await makeJobs.mutateAsync({
          patient, planId: draft.id, doctorId: draft.doctor_id, board, jobItems, stepRows, closed, bufferDays: settings.planLabBufferDays,
        }).catch(e2 => ({ made: [], failed: [describeError(e2)] }))
        setJobsMade(m)
      }
    } catch (e) {
      if (!withCode && (e as { hint?: string } | null)?.hint === 'fresh_code_required') { setAsking(true); return }
      setError(acceptError(e))
    }
  }
  const makeNewVersion = async () => {
    setError(null)
    try {
      const id = await newVersion.mutateAsync({ planId: draft.id, patientId: patient.id })
      onOpenPlan?.(id)
    } catch (e) {
      setError(acceptError(e))
    }
  }
  const doCancel = async (withCode = false) => {
    setError(null)
    try {
      const r = await cancelPlan.mutateAsync({ planId: draft.id, patientId: patient.id, reason })
      setCancelling(false)
      setLeftVisits(r.visits ?? [])
    } catch (e) {
      // sql/197: a plan with a payment is cancelled only after a fresh code.
      if (!withCode && (e as { hint?: string } | null)?.hint === 'fresh_code_required') { setCancelCode(true); return }
      setError(acceptError(e))
    }
  }
  const saveSchedule = async (rows: NewPayment[], reason: string | null) => {
    setRescheduleError(null)
    try {
      await reschedule.mutateAsync({ planId: draft.id, patientId: patient.id, rows, reason })
      setRescheduling(false)
    } catch (e) {
      setRescheduleError(e instanceof PlansNotAvailable ? t('app.notAvailableYet')
        : (e as { hint?: string } | null)?.hint === 'total_changed' ? t('plan.rescheduleSumWrong')
        : t('plan.rescheduleFailed', { reason: describeError(e) }))
    }
  }
  const invoiceOne = async (paymentId: string) => {
    setBusyPayment(paymentId)
    setError(null)
    try {
      await invoicePayment.mutateAsync({ paymentId, planId: draft.id, patientId: patient.id })
    } catch (e) {
      setError(t('plan.invoiceFailed', { reason: describeError(e) }))
    } finally {
      setBusyPayment(null)
    }
  }
  const cancelLeft = async (ids: string[]) => {
    try {
      await cancelVisits.mutateAsync(ids)
      setLeftVisits([])
    } catch (e) {
      setError(t('plan.cancelVisitsFailed', { reason: describeError(e) }))
    }
  }

  const accepted = draft.status === 'accepted'
  /** An accepted plan's schedule may be changed here (what is not invoiced yet; not the clinic's own instalments plan). */
  const mayReschedule = (accepted || !!result) && canPay && !planRow?.payment_plan_id && leftToPay(frozenRows) > 0
  const header = (
    <>
      {canEdit && options.length > 1 && stage === 'visits' && (
        <div className="flex items-center gap-1" role="group" aria-label={t('plan.whichOption')}>
          {options.map(o => (
            <button key={o.id} type="button" aria-pressed={o.id === optionId} onClick={() => { setOptionId(o.id); setBoard(null) }}
              className={`min-h-[32px] rounded-lg border px-3 text-sm font-semibold ${o.id === optionId ? 'border-accent bg-accent text-white' : 'border-ink-faint/30 text-ink hover:bg-bg-sidebar'}`}>
              {t('plan.optionLabel', { label: o.label })}
            </button>
          ))}
        </div>
      )}
      {canEdit && !result && (
        <button type="button" onClick={() => void saveNow()} disabled={save.isPending || !dirty} className="btn-on-page disabled:opacity-40" data-plan-visits-save>
          {save.isPending ? <Loader2 size={14} className="animate-spin" /> : savedAt && !dirty ? <Check size={14} /> : <Save size={14} />}
          {savedAt && !dirty ? t('plan.saved') : t('plan.saveDraft')}
        </button>
      )}
      {canEdit && stage === 'visits' && !result && (
        <button type="button" onClick={() => void goAccept()} disabled={save.isPending} className="btn-page-primary" data-plan-next-accept>
          {t('plan.nextAccept')} <ArrowRight size={14} />
        </button>
      )}
      {canWrite && accepted && !result && (
        <>
          <button type="button" onClick={() => void makeNewVersion()} disabled={newVersion.isPending} className="btn-on-page" data-plan-new-version>
            <CopyPlus size={14} /> {t('plan.newVersion')}
          </button>
          <button type="button" onClick={() => setCancelling(true)} className="btn-on-page-danger" data-plan-cancel>
            <XCircle size={14} /> {t('plan.cancelPlan')}
          </button>
        </>
      )}
    </>
  )

  return (
    <Frame onBack={stage === 'accept' && !result ? () => onStage('visits') : onBack} backLabel={stage === 'accept' && !result ? t('plan.visitsStep') : undefined}
      title={stage === 'accept' ? t('plan.acceptStep') : t('plan.visitsStep')}
      sub={[t('plan.version', { n: draft.version }), statusWord(draft.status)].join(' · ')} actions={header}>
      {error && <p role="alert" className="mx-4 mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800 sm:mx-6">{error}</p>}
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
        {cancelling && (
          <div className="card mx-auto max-w-xl space-y-2 p-4" data-plan-cancel-panel>
            <p className="text-sm font-semibold text-ink">{t('plan.cancelTitle')}</p>
            <p className="text-xs text-ink-muted">{t('plan.cancelExplain')}</p>
            <textarea className="input min-h-[60px] text-sm" value={reason} maxLength={500} onChange={e => setReason(e.target.value)} placeholder={t('plan.cancelReason')} aria-label={t('plan.cancelReason')} />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCancelling(false)} className="btn-secondary">{t('plan.keepPlan')}</button>
              <button type="button" onClick={() => void doCancel()} disabled={!reason.trim() || cancelPlan.isPending} className="btn-primary bg-red-600 text-sm disabled:opacity-40">{t('plan.cancelPlan')}</button>
            </div>
          </div>
        )}
        {!result && <LeftVisits leftVisits={leftVisits} canCancelVisits={perms.can('visits.write')} onCancelVisits={ids => void cancelLeft(ids)} onKeepVisits={() => setLeftVisits([])} busy={cancelVisits.isPending} />}
        {makingAt && accepted && board.visits.some(v => v.id === makingAt) && stage === 'visits' && !result && (
          <Suspense fallback={<p className="flex items-center gap-2 text-sm text-page-muted"><Loader2 size={14} className="animate-spin" /> {t('plan.loading')}</p>}>
            <PlanJobs key={makingAt} patient={patient} planId={draft.id} visit={board.visits.find(v => v.id === makingAt)!} board={board}
              items={option.items} services={services} closed={closed} stepRows={stepRows} jobCodes={jobCodes.data ?? new Map()}
              onClose={() => setMakingAt(null)} />
          </Suspense>
        )}
        {stage === 'accept' && canEdit || result
          ? (
            <PlanAccept optionLabel={option.label} total={schedule.total} payModeLabel={PAY_MODE_LABEL(payMode)} visits={board.visits.length}
              presented={presented} deposit={depositMoved ? Number(planRow?.deposit ?? 0) : Math.min(Math.max(deposit, fee), schedule.total)} depositMoved={depositMoved}
              bookingFee={depositMoved || !bookingFee ? null : { amount: Math.min(fee, schedule.total), paidAt: bookingFee.paidAt }}
              canPay={canPay} depositReceived={depositReceived} onDepositReceived={setDepositReceived} method={method} onMethod={setMethod}
              agreed={agreed} onAgreed={setAgreed} problems={problems} busy={accept.isPending || save.isPending || cancelVisits.isPending} error={null}
              onAccept={() => void doAccept()} result={result} leftVisits={leftVisits} canCancelVisits={perms.can('visits.write')}
              onCancelVisits={ids => void cancelLeft(ids)} onKeepVisits={() => setLeftVisits([])}
              onDone={onDone ?? onBack} onOpenJobs={() => { setResult(null); onStage('visits') }}
              onReschedule={mayReschedule && !rescheduling ? () => setRescheduling(true) : undefined}
              jobs={makeJobs.isPending || jobsMade ? {
                busy: makeJobs.isPending,
                rows: (madeDetails.data ?? []).map(j => ({ id: j.id, code: j.job_code, work: [j.too, j.hambad].filter(Boolean).join(' '), gaps: planJobGaps(j) })),
                failed: jobsMade?.failed ?? [],
                onSetUp: onOpenJob,
              } : null} />
          )
          : (
            <PlanVisits optionLabel={option.label} board={board} items={option.items} closed={closed} schedule={schedule} payMode={payMode}
              labHint={labHintOf}
              instalmentMonths={settings.planInstalments} payAllPct={settings.planPayAllDiscountPct} allAtOnceTotal={allAtOnce}
              deposit={depositMoved ? Number(planRow?.deposit ?? 0) : deposit} depositMoved={depositMoved} readOnly={!canEdit} today={today} newId={newId}
              bookingFee={depositMoved || !bookingFee ? null : bookingFee}
              includedIn={includedIn}
              onBoard={setBoard} onAutoSplit={() => setBoard(split(board))} onPayMode={setPayMode} onDeposit={setDeposit}
              calendar={{ hours: openingHours, busyOn, onWeek: setWeekDay }}
              frozen={editable ? undefined : { payments: frozenRows, invoiceNo, canInvoice: canPay && accepted, instalmentsHere: !planRow?.payment_plan_id, busyId: busyPayment, onInvoice: id => void invoiceOne(id) }}
              jobs={accepted ? {
                made: new Map([...madeByVisit].map(([v, ids]) => [v, ids.map(id => jobCodes.data?.get(id) ?? '')])),
                makeAt: canMakeJobs ? visitsToMakeJobs(board, stepRows, jobItems) : new Set<string>(),
                onMake: setMakingAt,
              } : undefined} />
          )}
        {mayReschedule && (rescheduling ? (
          <PlanReschedule payments={frozenRows} today={today} busy={reschedule.isPending} error={rescheduleError}
            onSave={(rows, reason) => void saveSchedule(rows, reason)} onClose={() => { setRescheduling(false); setRescheduleError(null) }} />
        ) : !result && (
          <div className="flex justify-end">
            <button type="button" className="btn-on-page text-sm" onClick={() => setRescheduling(true)} data-plan-reschedule-open>
              {t('plan.rescheduleOpen')}
            </button>
          </div>
        ))}
        {!editable && planRow?.deposit_invoice_id && (
          <p className="text-center text-xs text-ink-muted">
            {invoiceNo(planRow.deposit_invoice_id) ? t('plan.depositInvoiceNo', { number: invoiceNo(planRow.deposit_invoice_id)! }) : t('plan.depositInvoiced', { amount: eur(Number(planRow.deposit ?? 0)) })}
          </p>
        )}
      </div>
      {asking && (
        <FreshCodeDialog title={t('plan.acceptCodeTitle')} explanation={t('plan.acceptCodeExplain')} confirmLabel={t('plan.acceptCodeConfirm')}
          onConfirmed={() => confirmed(true)} onClose={() => setAsking(false)} />
      )}
      {cancelCode && (
        <FreshCodeDialog title={t('plan.cancelCodeTitle')} explanation={t('plan.cancelCodeExplain')} confirmLabel={t('plan.cancelPlan')}
          onConfirmed={() => doCancel(true)} onClose={() => setCancelCode(false)} />
      )}
      {idle.idle && (
        <PinUnlockDialog planId={draft.id} why="accept" help={t('plan.idleLocked')} onUnlocked={idle.wake} />
      )}
      <footer className="border-t border-ink-faint/20 px-4 py-2 text-center text-xs font-medium text-page-muted sm:px-6">{t('plan.footer')}</footer>
    </Frame>
  )
}

const statusWord = (s: PlanDraft['status']): string => ({
  draft: t('plan.statusDraft'), presented: t('plan.statusPresented'), accepted: t('plan.statusAccepted'),
  replaced: t('plan.statusReplaced'), declined: t('plan.statusDeclined'), cancelled: t('plan.statusCancelled'),
})[s]

function Frame({ children, onBack, backLabel, title, sub, actions }: {
  children: React.ReactNode; onBack: () => void; backLabel?: string; title: string; sub?: string; actions?: React.ReactNode
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col" data-plan-visits-step>
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-ink-faint/20 px-4 py-3 sm:px-6">
        <button type="button" onClick={onBack} className="flex items-center gap-1.5 text-sm font-medium text-page-muted hover:text-page-ink">
          <ArrowLeft size={15} /> {backLabel ?? t('plan.backToPlan')}
        </button>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-bold text-page-ink">{title}</h2>
          {sub && <p className="text-xs text-page-muted">{sub}</p>}
        </div>
        {actions}
      </header>
      {children}
    </div>
  )
}
