/**
 * Step 3 of a plan, Visits & payment (docs/PLAN-TREATMENT-PLAN.md 8.4, the
 * board PlanVisits): the chosen option split into visits, and how the patient
 * pays. In the app's language (the doctor's screen).
 *
 *   visits   Auto-split and + Visit; each visit with its day, its time, its
 *            length, its work (chips) and "paid at this visit". A chip moves
 *            to another visit by dragging it, or from the keyboard: pick it,
 *            then "Move here". A move is never refused: work placed earlier
 *            than the step before it plus its wait is only marked. Picking a
 *            day or a time opens the clinic's week (PlanWeekCalendar, S5):
 *            the calendar's visits in red with their type and length only,
 *            where this visit fits in green; a time that is taken, outside
 *            the clinic's hours or on another visit of the plan is warned of
 *            under the visit (shared/plan/booking.ts). Only warned: the
 *            doctor decides.
 *   payment  per visit, all at once (the clinic's discount on top), or the
 *            clinic's own instalments when on; the deposit; the schedule with
 *            the deposit first.
 *
 * Accepted (read only): the booked visits and the frozen schedule, with
 * "Invoice this visit" for Edit payments; at a visit where lab work starts
 * (a scan), "Make jobs" (PlanJobs, 8.4), and on every visit the jobs made
 * from its work ("-> Job 2026-0142"). The doctor decides the treatment; Wivo
 * only adds up prices and times.
 */
import { useState } from 'react'
import { AlertTriangle, ArrowRight, CalendarCheck2, CalendarDays, CalendarPlus, GripVertical, Hammer, MoveRight, Receipt, Shuffle, Trash2 } from 'lucide-react'
import { format, isValid, parseISO } from 'date-fns'
import { teethLabel } from '@shared/case'
import {
  earlyMarks, moveStep, ordered, payProblems, removeVisit, setStepPay, setVisit, addVisit, stepPayPct, waitBefore, minutesOf, slotProblems, weekOf,
  type BoardStep, type BusyBlock, type OpeningHours, type PlanSlot, type SlotProblem, type LabHint, type PayMode, type PaymentSchedule, type PlanStepKind, type VisitBoard, type WaitInfo,
} from '@shared/plan'
import type { ItemDraft } from './planDraft'
import type { PlanPaymentRow } from './planBoardRows'
import { TimeInput } from '../ui/TimeInput'
import { PlanWeekCalendar } from './PlanWeekCalendar'
import { t, dateLocale } from '@/lib/i18n'

/** A step kind in words (the same words as Settings -> Patient price list). */
export const STEP_KIND_LABEL = (k: PlanStepKind): string => ({
  treatment: t('plan.stepTreatment'), surgery: t('plan.stepSurgery'), scan: t('plan.stepScan'),
  fit: t('plan.stepFit'), check: t('plan.stepCheck'), other: t('plan.stepOther'),
})[k]

/** "3 120 €" / "420.50 €". */
const eur = (n: number): string => `${n.toFixed(2).replace(/\.00$/, '')} €`
const dayLabel = (s: string | null | undefined): string => {
  const d = s ? parseISO(s) : null
  return d && isValid(d) ? format(d, 'EEE d MMM yyyy', { locale: dateLocale }) : ''
}

/** The chip colour of a step's kind (the board's colours; text and a border, readable in both themes). */
export const KIND_CHIP: Record<PlanStepKind, string> = {
  surgery: 'border-rose-400/60 bg-rose-500/10',
  scan: 'border-sky-400/60 bg-sky-500/10',
  fit: 'border-emerald-400/60 bg-emerald-500/10',
  treatment: 'border-amber-400/60 bg-amber-500/10',
  check: 'border-violet-400/60 bg-violet-500/10',
  other: 'border-ink-faint/40 bg-ink-faint/10',
}

/** A visit already in the calendar, as the plan asks for it: never the patient's name or the visit's notes. */
export interface DayVisit { id: string; start: string; minutes: number; type: string | null }

/** A slot problem in words. */
export function slotProblemText(x: SlotProblem): string {
  switch (x.kind) {
    case 'closed': return t('plan.slotClosed')
    case 'outside': return t('plan.slotOutside', { hours: x.open })
    case 'full': return t('plan.slotFull', { taken: x.taken, chairs: x.chairs })
    case 'ownPlan': return t('plan.slotOwnPlan', { n: x.seq })
  }
}

/** "after 90 days", "after 3 months", "same day, after 4 h", "depends on the partner" (E1, E3). */
export function waitLabel(w: WaitInfo): string {
  if (w.partner) return t('plan.waitPartner')
  const n = w.n ?? w.days
  switch (w.unit) {
    case 'hours': return t('plan.afterHours', { n })
    case 'weeks': return t('plan.afterWeeks', { n })
    case 'months': return t('plan.afterMonths', { n })
    default: return w.lab ? t('plan.afterLabDays', { n: w.days }) : t('plan.afterDays', { n: w.days })
  }
}

export interface PlanVisitsProps {
  optionLabel: string
  board: VisitBoard
  /** The option's items, for the chips' words (the doctor's names and the teeth). */
  items: readonly ItemDraft[]
  closed: readonly string[]
  schedule: PaymentSchedule
  payMode: PayMode
  /** The clinic's own instalments: the months, or null when off. */
  instalmentMonths: number | null
  payAllPct: number
  /** The all-at-once total, for its label. */
  allAtOnceTotal: number
  deposit: number
  /** The deposit moved from the version before (9.3): not changed here. */
  depositMoved: boolean
  /** D2 (sql/198): the online booking fee the patient paid, credited against the first payment on accepting. */
  bookingFee?: { amount: number; paidAt: string | null } | null
  /** D2 (b): visit items already included in a treatment at the same visit, by item: the treatment's name. A warning only. */
  includedIn?: ReadonlyMap<string, string>
  /** Accepted, or no treatment_plans.write: nothing moves. */
  readOnly: boolean
  /** Today, 'YYYY-MM-DD' (+ Visit starts there). */
  today: string
  newId: () => string
  onBoard: (b: VisitBoard) => void
  onAutoSplit: () => void
  onPayMode: (m: PayMode) => void
  onDeposit: (n: number) => void
  /** E2: the usual lab wait for an item, from this clinic's own data; null when there is too little. */
  labHint?: (itemId: string) => LabHint | null
  /**
   * S5: the clinic's calendar for booking the visits: its hours and chairs
   * (null: not set, or not readable), the calendar's visits of a day (type
   * and length only; the plan's own booked visits left out), and the week the
   * doctor is looking at (its days are asked for).
   */
  calendar?: {
    hours: OpeningHours | null
    busyOn: (day: string) => { loading: boolean; busy: BusyBlock[] }
    onWeek: (day: string | null) => void
  }
  /** Accepted: the frozen schedule's rows, their invoices, and "Invoice this visit". */
  frozen?: {
    payments: readonly PlanPaymentRow[]
    invoiceNo: (id: string) => string | null
    canInvoice: boolean
    /** sql/194: an instalment made by changing the schedule is invoiced here (not one of the clinic's own instalments plan). */
    instalmentsHere?: boolean
    busyId: string | null
    onInvoice: (paymentId: string) => void
  }
  /** Accepted: the jobs made from each visit's work, and "Make jobs" where lab work starts without one. */
  jobs?: {
    /** By plan visit: the job numbers ('' when the job cannot be read). */
    made: ReadonlyMap<string, readonly string[]>
    /** The visits offering "Make jobs" (only for someone who may make jobs and plans). */
    makeAt: ReadonlySet<string>
    onMake: (visitId: string) => void
  }
}

export function PlanVisits(p: PlanVisitsProps) {
  const board = ordered(p.board)
  const [moving, setMoving] = useState<string | null>(null)
  // The visit whose week is open, and a day of the week shown.
  const [week, setWeek] = useState<{ visitId: string; day: string } | null>(null)
  const openWeek = (visitId: string, day: string) => {
    if (!p.calendar || p.readOnly) return
    setWeek({ visitId, day })
    p.calendar.onWeek(day)
  }
  const closeWeek = () => { setWeek(null); p.calendar?.onWeek(null) }
  /** The plan's visits with a time, as slots (all but one). */
  const slotsBut = (id: string): PlanSlot[] => board.visits
    .filter(x => x.id !== id && x.time && minutesOf(x.time) >= 0)
    .map(x => ({ seq: x.seq, day: x.day, start: minutesOf(x.time), minutes: x.chairMin }))
  const marks = earlyMarks(board, p.closed)
  const itemOf = new Map(p.items.map(i => [i.id, i]))
  const paidAt = new Map<number, number>()
  for (const r of p.schedule.rows) if (r.visitSeq !== null && (r.kind === 'visit' || r.kind === 'all')) paidAt.set(r.visitSeq, (paidAt.get(r.visitSeq) ?? 0) + r.amount)
  const unplaced = board.steps.filter(s => !s.visitId)

  const move = (stepId: string, to: string | null) => {
    if (p.readOnly) return
    p.onBoard(moveStep(board, stepId, to))
    setMoving(null)
  }
  const onDrop = (to: string | null) => (e: React.DragEvent) => {
    e.preventDefault()
    const id = e.dataTransfer.getData('text/plain')
    if (id) move(id, to)
  }

  const chip = (s: BoardStep) => {
    const item = itemOf.get(s.itemId)
    const name = item?.names.nimi ?? s.title
    const early = marks.has(s.id)
    return (
      <li key={s.id}>
        <button type="button" draggable={!p.readOnly} disabled={p.readOnly}
          onDragStart={e => { e.dataTransfer.setData('text/plain', s.id); e.dataTransfer.effectAllowed = 'move' }}
          onClick={() => !p.readOnly && setMoving(m => (m === s.id ? null : s.id))}
          onKeyDown={e => { if (e.key === 'Escape') setMoving(null) }}
          aria-pressed={moving === s.id}
          aria-label={t('plan.chipLabel', { work: `${name}${item?.teeth.length ? ` ${teethLabel(item.teeth)}` : ''}`, step: s.title || STEP_KIND_LABEL(s.kind) })}
          className={`flex max-w-full items-center gap-1.5 rounded-lg border px-2 py-1 text-left text-xs text-ink ${KIND_CHIP[s.kind]} ${moving === s.id ? 'ring-2 ring-accent' : ''} ${p.readOnly ? 'cursor-default' : 'cursor-grab'}`}
          data-plan-chip={s.id}>
          {!p.readOnly && <GripVertical size={12} className="shrink-0 text-ink-faint" aria-hidden="true" />}
          <span className="min-w-0 break-words">
            <span className="font-semibold">{name}</span>
            {item && item.teeth.length > 0 && <span> · {teethLabel(item.teeth)}</span>}
            <span className="text-ink-muted"> · {s.title || STEP_KIND_LABEL(s.kind)}</span>
            {p.includedIn?.has(s.itemId) && (
              <span className="block text-amber-800 dark:text-amber-200" data-plan-included>
                {t('plan.alreadyIncluded', { service: p.includedIn.get(s.itemId) ?? '' })}
              </span>
            )}
          </span>
          {early && (
            <span className="flex shrink-0 items-center gap-0.5 text-amber-700 dark:text-amber-300" title={t('plan.earlyMark')} data-plan-early>
              <AlertTriangle size={12} aria-hidden="true" /><span className="sr-only">{t('plan.earlyMark')}</span>
            </span>
          )}
        </button>
      </li>
    )
  }

  const moveHere = (to: string | null, label: string) => moving && board.steps.find(s => s.id === moving)?.visitId !== to && (
    <button type="button" onClick={() => move(moving, to)} className="flex items-center gap-1 rounded-lg border border-dashed border-accent px-2 py-1 text-xs font-semibold text-accent" data-plan-move-here>
      <MoveRight size={12} /> {label}
    </button>
  )

  return (
    <div className="grid min-h-0 grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(320px,420px)]" data-plan-visits>
      {/* ── The visits ────────────────────────────────────────────────────── */}
      <section className="card min-w-0 space-y-3 self-start p-3" aria-label={t('plan.visitsTitle', { label: p.optionLabel })}>
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="min-w-0 flex-1 text-base font-bold text-ink">{t('plan.visitsTitle', { label: p.optionLabel })}</h3>
          {!p.readOnly && (
            <>
              <button type="button" onClick={p.onAutoSplit} className="btn-secondary" data-plan-autosplit>
                <Shuffle size={14} /> {t('plan.autoSplit')}
              </button>
              <button type="button" onClick={() => p.onBoard(addVisit(board, board.visits[board.visits.length - 1]?.day ?? p.today, p.newId))}
                className="btn-secondary" data-plan-add-visit>
                <CalendarPlus size={14} /> {t('plan.addVisit')}
              </button>
            </>
          )}
        </div>
        {!p.readOnly && <p className="text-xs text-ink-muted">{t('plan.visitsNote')}</p>}
        {board.visits.length === 0 && <p className="text-sm text-ink-muted">{t('plan.noVisits')}</p>}

        <ol className="space-y-2">
          {board.visits.map(v => {
            const at = board.steps.filter(s => s.visitId === v.id)
            const wait = waitBefore(board, v.id)
            const open = week?.visitId === v.id ? week : null
            const cal = p.calendar && !p.readOnly ? p.calendar : null
            const onDay = cal?.busyOn(v.day)
            const problems = cal && onDay && !onDay.loading && v.time
              ? slotProblems({ day: v.day, time: v.time, minutes: v.chairMin, busy: onDay.busy, hours: cal.hours, plan: slotsBut(v.id) })
              : []
            return (
              <li key={v.id} onDragOver={e => { if (!p.readOnly) e.preventDefault() }} onDrop={onDrop(v.id)}
                className="rounded-xl border border-ink-faint/25 p-3" data-plan-visit={v.seq}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-ink">{t('plan.visitN', { n: v.seq })}</span>
                  <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold text-ink-soft ${KIND_CHIP[v.kind]}`}>{STEP_KIND_LABEL(v.kind)}</span>
                  {v.bookedId && <span className="flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300"><CalendarCheck2 size={12} /> {t('plan.booked')}</span>}
                  <span className="flex-1" />
                  <span className="text-sm tabular-nums text-ink" data-plan-paid-at>{t('plan.paidAtVisit', { amount: eur(paidAt.get(v.seq) ?? 0) })}</span>
                </div>
                <div className="mt-2 flex flex-wrap items-end gap-2">
                  <label className="flex flex-col text-xs text-ink-soft">{t('plan.visitDay')}
                    <input type="date" className="input mt-0.5 w-40 py-1 text-sm" value={v.day} disabled={p.readOnly}
                      onFocus={() => openWeek(v.id, v.day)}
                      onChange={e => { if (e.target.value) { openWeek(v.id, e.target.value); p.onBoard(setVisit(board, v.id, { day: e.target.value })) } }} />
                  </label>
                  <label className="flex flex-col text-xs text-ink-soft">{t('plan.visitTime')}
                    <TimeInput className={`input mt-0.5 block w-24 py-1 text-sm ${(!v.time || problems.length > 0) && !p.readOnly ? 'border-amber-500' : ''}`} value={v.time ?? ''} disabled={p.readOnly}
                      onFocus={() => openWeek(v.id, v.day)}
                      onChange={e => p.onBoard(setVisit(board, v.id, { time: e.target.value || null }))} data-plan-time />
                  </label>
                  <label className="flex flex-col text-xs text-ink-soft">{t('plan.visitLength')}
                    <input type="number" min={0} max={600} step={5} className="input mt-0.5 w-20 py-1 text-sm" value={v.chairMin} disabled={p.readOnly}
                      onChange={e => p.onBoard(setVisit(board, v.id, { chairMin: Math.max(0, Math.min(600, Number(e.target.value) || 0)) }))} />
                  </label>
                  {cal && (
                    <button type="button" onClick={() => (open ? closeWeek() : openWeek(v.id, v.day))} aria-expanded={!!open}
                      className="btn-ghost mb-0.5 border border-ink-faint/40 px-2 py-1 text-xs" data-plan-week-toggle>
                      <CalendarDays size={13} /> {open ? t('plan.hideWeek') : t('plan.openWeek')}
                    </button>
                  )}
                  {wait && <span className="pb-1.5 text-xs text-ink-muted" data-plan-wait>{waitLabel(wait)}</span>}
                  {(() => {
                    // E2: only a wait for the lab gets a hint, never healing (E4); the doctor moves the day.
                    if (!wait?.lab || !p.labHint) return null
                    const hint = at.map(s => (s.waitLab ? p.labHint!(s.itemId) : null)).find(Boolean)
                    return hint ? (
                      <span className="pb-1.5 text-xs text-ink-soft" data-plan-lab-hint
                        title={hint.source === 'partner' ? t('plan.labHintPartnerWhy', { jobs: hint.jobs }) : t('plan.labHintStepsWhy', { jobs: hint.jobs })}>
                        · {hint.source === 'partner' ? t('plan.labHintPartner', { n: hint.days }) : t('plan.labHintSteps', { n: hint.days })}
                      </span>
                    ) : null
                  })()}
                  {!p.readOnly && at.length === 0 && (
                    <button type="button" onClick={() => p.onBoard(removeVisit(board, v.id))} className="mb-1 p-1 text-ink-faint hover:text-red-600"
                      aria-label={t('plan.removeVisit', { n: v.seq })} title={t('plan.removeVisit', { n: v.seq })}><Trash2 size={14} /></button>
                  )}
                </div>
                {problems.length > 0 && (
                  <ul className="mt-1.5 space-y-0.5 text-xs text-amber-800 dark:text-amber-200" data-plan-slot-warning>
                    {problems.map((x, i) => (
                      <li key={i} className="flex items-start gap-1"><AlertTriangle size={12} className="mt-0.5 shrink-0" aria-hidden="true" /> {slotProblemText(x)}</li>
                    ))}
                  </ul>
                )}
                {cal && open && (
                  <PlanWeekCalendar day={open.day} visit={{ seq: v.seq, day: v.day, time: v.time, minutes: v.chairMin }}
                    busy={weekOf(open.day).flatMap(d => cal.busyOn(d).busy)}
                    loading={weekOf(open.day).some(d => cal.busyOn(d).loading)} hours={cal.hours} plan={slotsBut(v.id)}
                    onWeek={d => openWeek(v.id, d)}
                    onPick={(d, time) => p.onBoard(setVisit(board, v.id, { day: d, time }))} />
                )}
                {(p.jobs?.made.get(v.id)?.length || p.jobs?.makeAt.has(v.id)) && (
                  <div className="mt-2 flex flex-wrap items-center gap-2" data-plan-visit-jobs>
                    {(p.jobs?.made.get(v.id) ?? []).map((code, i) => (
                      <span key={i} className="flex items-center gap-1 rounded-full border border-emerald-400/60 bg-emerald-500/10 px-2 py-0.5 text-xs font-semibold text-ink" data-plan-to-job>
                        <ArrowRight size={12} aria-hidden="true" /> {code ? t('plan.toJob', { code }) : t('plan.toJobNoCode')}
                      </span>
                    ))}
                    {p.jobs?.makeAt.has(v.id) && (
                      <button type="button" onClick={() => p.jobs!.onMake(v.id)} className="btn-ghost border border-accent text-xs font-semibold text-accent" data-plan-make-jobs>
                        <Hammer size={13} /> {t('plan.makeJobs')}
                      </button>
                    )}
                  </div>
                )}
                <ul className="mt-2 flex flex-wrap gap-1.5" aria-label={t('plan.workAtVisit', { n: v.seq })}>
                  {at.map(chip)}
                  {at.length === 0 && <li className="text-xs text-ink-muted">{t('plan.emptyVisit')}</li>}
                  <li>{moveHere(v.id, t('plan.moveHere'))}</li>
                </ul>
              </li>
            )
          })}
        </ol>

        {(unplaced.length > 0 || (moving && board.steps.find(s => s.id === moving)?.visitId)) && !p.readOnly && (
          <div onDragOver={e => e.preventDefault()} onDrop={onDrop(null)} className="rounded-xl border border-dashed border-amber-500/60 p-3" data-plan-unplaced>
            <p className="text-sm font-semibold text-ink">{t('plan.notAtVisit')}</p>
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {unplaced.map(chip)}
              <li>{moveHere(null, t('plan.moveOff'))}</li>
            </ul>
          </div>
        )}
        {marks.size > 0 && (
          <p className="flex items-start gap-1.5 text-xs text-amber-800 dark:text-amber-200" data-plan-early-note>
            <AlertTriangle size={13} className="mt-0.5 shrink-0" aria-hidden="true" /> {t('plan.earlyNote')}
          </p>
        )}
      </section>

      {/* ── How the patient pays ──────────────────────────────────────────── */}
      <section className="card min-w-0 space-y-3 self-start p-3" aria-label={t('plan.howPays')} data-plan-pay>
        <h3 className="text-base font-bold text-ink">{t('plan.howPays')}</h3>
        <fieldset className="space-y-1.5" disabled={p.readOnly}>
          <legend className="sr-only">{t('plan.howPays')}</legend>
          <PayChoice mode="per_visit" current={p.payMode} onPick={p.onPayMode} label={t('plan.payPerVisit')} />
          <PayChoice mode="all_at_once" current={p.payMode} onPick={p.onPayMode}
            label={p.payAllPct > 0 ? t('plan.payAllAtOnceOff', { pct: p.payAllPct, amount: eur(p.allAtOnceTotal) }) : t('plan.payAllAtOnce')} />
          {p.instalmentMonths && (
            <PayChoice mode="instalments" current={p.payMode} onPick={p.onPayMode}
              label={t('plan.payInstalments', { months: p.instalmentMonths, amount: eur(p.schedule.rows.find(r => r.kind === 'instalment')?.amount ?? 0) })} />
          )}
        </fieldset>
        <label className="flex items-center justify-between gap-2 text-sm text-ink-soft">
          {t('plan.depositField')}
          <input type="number" min={0} step="10" className="input w-28 py-1 text-sm" value={p.deposit} disabled={p.readOnly || p.depositMoved}
            onChange={e => p.onDeposit(Math.max(0, Number(e.target.value) || 0))} data-plan-deposit />
        </label>
        {p.depositMoved && <p className="text-xs text-ink-muted">{t('plan.depositMovedNote')}</p>}
        {p.bookingFee && (
          <p className="rounded-lg border border-emerald-300 bg-emerald-50 px-2 py-1.5 text-xs text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-100" data-plan-booking-fee>
            {p.bookingFee.paidAt
              ? t('plan.bookingFeeCredit', { amount: eur(p.bookingFee.amount), date: dayLabel(p.bookingFee.paidAt.slice(0, 10)) })
              : t('plan.bookingFeeCreditNoDate', { amount: eur(p.bookingFee.amount) })}
          </p>
        )}
        {p.payMode === 'per_visit' && <PaidHere board={board} items={p.items} readOnly={p.readOnly} onBoard={p.onBoard} />}

        <table className="w-full text-sm" data-plan-schedule>
          <tbody>
            {p.schedule.rows.map(r => {
              const frozen = p.frozen?.payments.find(x => x.seq === r.seq)
              const invoiceNo = frozen?.invoice_id ? p.frozen!.invoiceNo(frozen.invoice_id) : null
              return (
                <tr key={r.seq} className="border-b border-ink-faint/15 align-top">
                  <td className="py-1.5 pr-2 text-ink-muted">{r.due ? dayLabel(r.due) : t('plan.onAccepting')}</td>
                  <td className="py-1.5 pr-2 text-ink">
                    {scheduleWhat(r)}
                    {r.depositApplied > 0 && <span className="block text-xs text-ink-muted">{t('plan.lessDeposit', { amount: eur(r.depositApplied) })}</span>}
                    {r.kind === 'deposit' && (Number(frozen?.fee_applied ?? 0) > 0 || (!p.frozen && p.bookingFee)) && (
                      <span className="block text-xs text-ink-muted" data-plan-fee-row>
                        {t('plan.inclBookingFee', { amount: eur(Math.min(r.amount, Number(frozen?.fee_applied ?? p.bookingFee?.amount ?? 0))) })}
                      </span>
                    )}
                    {p.frozen && frozen && (
                      frozen.invoice_id
                        ? <span className="block text-xs text-ink-muted"><Receipt size={11} className="inline" /> {invoiceNo ? t('plan.invoicedNo', { number: invoiceNo }) : t('plan.invoiced')}</span>
                        : p.frozen.canInvoice && (r.kind === 'visit' || r.kind === 'all' || (r.kind === 'instalment' && p.frozen.instalmentsHere)) && r.amount + r.depositApplied > 0 && (
                          <button type="button" onClick={() => p.frozen!.onInvoice(frozen.id)} disabled={p.frozen.busyId === frozen.id}
                            className="mt-0.5 block text-xs font-semibold text-accent hover:underline disabled:opacity-50" data-plan-invoice-visit>
                            {t('plan.invoiceVisit')}
                          </button>
                        )
                    )}
                  </td>
                  <td className="py-1.5 text-right tabular-nums text-ink">{eur(r.amount)}</td>
                </tr>
              )
            })}
            <tr className="font-bold">
              <td className="pt-2" />
              <td className="pt-2">{t('plan.total')}</td>
              <td className="pt-2 text-right tabular-nums" data-plan-schedule-total>{eur(p.schedule.total)}</td>
            </tr>
          </tbody>
        </table>
      </section>
    </div>
  )
}

/** D1: each treatment's "Paid here" %, per visit; the shares add up to 100. The service's default, changed for this plan. */
function PaidHere({ board, items, readOnly, onBoard }: { board: VisitBoard; items: readonly ItemDraft[]; readOnly: boolean; onBoard: (b: VisitBoard) => void }) {
  const bad = new Map(payProblems(board).map(x => [x.itemId, x.sum]))
  const seqOf = new Map(board.visits.map(v => [v.id, v.seq]))
  const multi = items.filter(i => board.steps.filter(s => s.itemId === i.id).length > 1)
  if (!multi.length && !bad.size) return null
  return (
    <details className="rounded-lg border border-ink-faint/20 p-2" open={bad.size > 0} data-plan-paid-here>
      <summary className="cursor-pointer text-sm font-semibold text-ink">{t('plan.paidHereTitle')}</summary>
      <p className="mt-1 text-xs text-ink-muted">{t('plan.paidHereHelp')}</p>
      <ul className="mt-2 space-y-2">
        {items.filter(i => multi.includes(i) || bad.has(i.id)).map(i => {
          const steps = board.steps.filter(s => s.itemId === i.id)
          return (
            <li key={i.id}>
              <p className="text-xs font-semibold text-ink">{i.names.nimi ?? i.service_id}{i.teeth.length ? ` · ${teethLabel(i.teeth)}` : ''}</p>
              <div className="mt-1 flex flex-wrap gap-2">
                {steps.map(s => (
                  <label key={s.id} className="flex items-center gap-1 text-xs text-ink-soft">
                    {s.visitId ? t('plan.visitN', { n: seqOf.get(s.visitId) ?? '?' }) : t('plan.notAtVisit')}
                    <input type="number" min={0} max={100} step={5} className="input w-16 py-0.5 text-xs" disabled={readOnly}
                      value={stepPayPct(s)} aria-label={t('plan.paidHerePct', { step: s.title || STEP_KIND_LABEL(s.kind) })}
                      onChange={e => onBoard(setStepPay(board, s.id, Math.max(0, Math.min(100, Number(e.target.value) || 0))))} />
                    %
                  </label>
                ))}
              </div>
              {bad.has(i.id) && <p role="alert" className="mt-1 text-xs font-medium text-amber-800 dark:text-amber-200" data-plan-pay-problem>{t('plan.paidHereSum', { n: bad.get(i.id)! })}</p>}
            </li>
          )
        })}
      </ul>
    </details>
  )
}

function PayChoice({ mode, current, onPick, label }: { mode: PayMode; current: PayMode; onPick: (m: PayMode) => void; label: string }) {
  return (
    <label className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm ${current === mode ? 'border-accent bg-accent/5 font-semibold text-ink' : 'border-ink-faint/25 text-ink-soft'}`}>
      <input type="radio" name="plan-pay-mode" checked={current === mode} onChange={() => onPick(mode)} />
      {label}
    </label>
  )
}

/** A schedule row's words: "Deposit", "Visit 2", "All at once, visit 1", "Instalment 3". */
export function scheduleWhat(r: PaymentSchedule['rows'][number]): string {
  switch (r.kind) {
    case 'deposit': return t('plan.depositRow')
    case 'all': return t('plan.allAtOnceRow', { n: r.visitSeq ?? 1 })
    case 'instalment': return t('plan.instalmentRow')
    default: return t('plan.visitN', { n: r.visitSeq ?? '' })
  }
}
