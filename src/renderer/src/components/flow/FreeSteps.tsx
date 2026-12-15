/**
 * Open steps (sql/213) where people work (2.5.0, the design of Kevin's hand
 * test, 12 Dec):
 *
 * - The board's "Free steps" mode: one column per kind of step, in the
 *   clinic's order, and one small card per free step: the patient, MY pay,
 *   the job code, the remake it redoes, the work type and teeth, ready now or
 *   after which step, the due date, and a round hand button that takes it.
 *   Filters: all / ready now / later, and only steps that pay me.
 * - A job card on the normal board: no take buttons, a small "hand 3" chip
 *   that opens Free steps for that job.
 * - The job page: in the flow's own step boxes (Kevin, 12 Dec: no row of
 *   cards of its own). A free step: my pay and a full "Take this step"; the
 *   owner may assign someone instead. A step I hold and have not started:
 *   Start and Mark done as on any step, and a small "Give back". Asked:
 *   "Asked, waiting" and Withdraw. The final Done step is never taken nor
 *   given back (sql/213).
 * - The phone's Home: the same cards, in a list.
 *
 * When the clinic wants the owner's OK, a take is a request: "Asked, waiting"
 * (and may be withdrawn); the owner answers yes or no. Someone faster gets
 * "Someone else took it" and the card leaves.
 */
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Check, ChevronDown, Hand, RotateCcw, X } from 'lucide-react'
import { format, parseISO } from 'date-fns'
import { usePipeline } from '@/context/PipelineContext'
import { useAuth } from '@/context/AuthContext'
import { useClinicProfiles } from '@/hooks/useClinicProfiles'
import { usePermissions } from '@/hooks/usePermissions'
import { describeError } from '@/components/Patients/errors'
import {
  FREE_STEPS_KEY, filterFreeSteps, freeStepColumns, freeStepCounts, freeStepView, isAlreadyTaken, money, stepBoxActions, takeLabel,
  useFreeSteps, useStepClaim, useStepTakeNeedsOk, type FreeStep, type FreeStepFilter,
} from '@/lib/freeSteps'
import { setJobNodePeople, startJobNode, useFlowRows } from '@/lib/jobFlow'
import type { FlowNode, FlowRow } from '@shared/workflow/flow'
import type { Job } from '@/types/job'
import { t, dateLocale } from '@/lib/i18n'
import { useWorkTypes } from '@/stores/useSettings'
import { WorkTypeChip } from '../ui/WorkTypeChip'
import { ToothBadges } from '../ui/ToothBadges'
import { FilterChip } from '../ui/FilterChip'
import { StageDot } from '../ui/StageDot'
import { Floating, Layer } from '../ui/Layer'

/*
 * Colours (Kevin, 12 Dec): every control here reads the theme's tokens
 * (styles/index.css, "Free steps"), never a colour of its own: text 4.5:1 on
 * its background and a control's edge 3:1 on what is around it, in every
 * theme. take-fill / take-outline / take-quiet / take-link are the card's
 * controls; on the page, btn-page-primary (pressed) and btn-on-page. Busy is
 * never faded. The hand chip on a job card is orange (free work to take),
 * never green: green is done or earned.
 */

const today = (): string => new Date().toISOString().slice(0, 10)
const shortDay = (d: string): string => {
  try { return format(parseISO(d), 'EEE d MMM', { locale: dateLocale }) } catch { return d }
}
const nameOf = (p: { full_name?: string | null; username?: string | null } | undefined): string =>
  p?.full_name?.trim() || p?.username?.trim() || t('wizard.unnamed')

/** A message that shows for a few seconds ("Someone else took it"). */
function useFlash(): [string | null, (m: string) => void] {
  const [msg, setMsg] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])
  return [msg, (m: string) => {
    setMsg(m)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => setMsg(null), 4000)
  }]
}

function Flash({ msg }: { msg: string | null }) {
  if (!msg) return null
  return (
    <Layer>
      <div role="status" className="fixed bottom-6 left-1/2 z-toast -translate-x-1/2 rounded-xl bg-ink px-4 py-2 text-sm font-semibold text-bg-card shadow-panel">
        {msg}
      </div>
    </Layer>
  )
}

/** Does taking a step ask the owner first (sql/213)? Not for whoever may edit a job's steps. */
function useAsks(): boolean {
  const needsOk = useStepTakeNeedsOk()
  const { isOwner, isOrgAdmin, can } = usePermissions()
  return !!needsOk && !(isOwner || isOrgAdmin || can('pipeline.write'))
}

/**
 * Take, give back, start, answer, assign: one at a time, the error said on
 * the card; "already taken" as the flash, and the card leaves.
 */
function useCardActions(step: Pick<FreeStep, 'stageId' | 'jobId'>, flash: (m: string) => void) {
  const claim = useStepClaim()
  const qc = useQueryClient()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const ids = { stageId: step.stageId, jobId: step.jobId }
  const reread = () => {
    void qc.invalidateQueries({ queryKey: FREE_STEPS_KEY })
    void qc.invalidateQueries({ queryKey: ['job_stages'] })
    void qc.invalidateQueries({ queryKey: ['jobs'] })
  }
  const run = async <T,>(fn: () => Promise<T>): Promise<T | undefined> => {
    if (busy) return undefined
    setBusy(true)
    setError(null)
    try {
      return await fn()
    } catch (e) {
      if (isAlreadyTaken(e)) {
        flash(t('freeSteps.someoneElse'))
        void qc.invalidateQueries({ queryKey: FREE_STEPS_KEY })
      } else setError(describeError(e))
      return undefined
    } finally { setBusy(false) }
  }
  return {
    busy, error,
    take: () => run(() => claim.take.mutateAsync(ids)),
    giveBack: () => run(async () => { await claim.giveBack.mutateAsync(ids); return true }),
    answer: (ok: boolean) => run(async () => { await claim.answer.mutateAsync({ ...ids, ok }); return true }),
    start: () => run(async () => { await startJobNode(step.stageId); reread(); return true }),
    assign: (profileId: string) => run(async () => { await setJobNodePeople(step.stageId, [profileId]); reread(); return true }),
  }
}

/** The round hand button: filled (the logo's navy) when the step is ready, outlined when its turn comes later. Long-press shows its label on touch. */
function HandButton({ label, ready, busy, onTake }: { label: string; ready: boolean; busy: boolean; onTake: () => void }) {
  const [tip, setTip] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pressed = useRef(false)
  const button = useRef<HTMLButtonElement>(null)
  const clear = () => { if (timer.current) clearTimeout(timer.current); timer.current = null }
  useEffect(() => () => clear(), [])
  return (
    <span className="relative flex-shrink-0">
      <Floating anchor={button} open={tip} placement="top-end" offset={6} role="tooltip" data="hand-tip"
        className="pointer-events-none w-max max-w-[14rem] rounded-lg bg-ink px-2 py-1 text-[11px] font-medium text-bg-card shadow-panel">
        {label}
      </Floating>
      <button ref={button} type="button" disabled={busy} title={label} aria-label={label} data-take-step
        onPointerDown={e => {
          pressed.current = false
          if (e.pointerType !== 'touch') return
          clear()
          timer.current = setTimeout(() => { pressed.current = true; setTip(true); setTimeout(() => setTip(false), 2500) }, 500)
        }}
        onPointerUp={clear} onPointerLeave={clear} onContextMenu={e => e.preventDefault()}
        onClick={() => { if (pressed.current) { pressed.current = false; return } onTake() }}
        className={`${ready ? 'take-fill' : 'take-outline'} flex h-10 w-10 items-center justify-center rounded-full transition-transform active:scale-95`}>
        <Hand size={18} aria-hidden="true" />
      </button>
    </span>
  )
}

/**
 * One free step, one card. `taken`: I took it just now (it is no longer free):
 * green, "Yours", Give back and Start.
 */
export function FreeStepCard({ step, job, rows, onOpenJob, taken = false, onTaken, onLeft, flash }: {
  step: FreeStep
  job?: Job
  rows?: readonly FlowRow[]
  onOpenJob?: (jobId: string) => void
  taken?: boolean
  /** Taken at once: the list keeps the card, green. */
  onTaken?: (step: FreeStep) => void
  /** Given back or started: the list lets the card go. */
  onLeft?: (step: FreeStep) => void
  flash: (m: string) => void
}) {
  const { stageMap, doneStageKey } = usePipeline()
  const { user } = useAuth()
  const { data: profiles = [] } = useClinicProfiles()
  const wt = useWorkTypes()
  const asks = useAsks()
  const act = useCardActions(step, flash)
  const stageLabel = (k: string) => stageMap[k]?.label ?? k
  const view = freeStepView(step, job, rows, { doneStageKey, stageLabel, today: today() })
  const label = takeLabel(stageLabel(step.stageKey), view.code, asks)
  const asked = step.requestedBy !== null && step.requestedBy === user?.id
  const askerName = nameOf(step.requestedBy ? profiles.find(p => p.id === step.requestedBy) : undefined)
  const stop = (e: React.SyntheticEvent) => e.stopPropagation()
  // Later: a dashed edge and the outlined hand, never faded (a faded card took its chips under 4.5:1).
  const later = !view.ready && !taken
  const types = view.workType ? view.workType.split(' + ') : []

  const code = onOpenJob
    ? <button type="button" className="take-ring font-mono text-[11px] tracking-wide text-accent-dark hover:underline" onClick={() => onOpenJob(step.jobId)}>{view.code}</button>
    : <span className="font-mono text-[11px] tracking-wide text-ink-muted">{view.code}</span>

  // The 2026 look (docs/design/2026-look/02-Free-steps.png): the name and my
  // pay, the code and the work type, the teeth, then when and by when beside
  // the round hand. Taken: a green edge, "Yours", Give back and Start.
  return (
    <article data-free-step={step.stageId} onClick={stop} onPointerDown={stop}
      className={`relative flex flex-col gap-2 rounded-card bg-bg-card p-3.5 shadow-card ${taken ? 'border-2 border-ok' : later ? 'border border-dashed border-ink-muted' : 'border border-line'}`}>
      <div className="flex items-start gap-2">
        <p className="min-w-0 flex-1 truncate text-[15px] font-bold text-ink" title={view.patient ?? view.code}>
          {view.patient ?? code}
        </p>
        <span className={`flex-shrink-0 rounded-full border px-2 py-0.5 text-xs font-bold tabular-nums ${view.pay ? 'border-ok bg-emerald-100 text-emerald-800' : 'border-ink-muted bg-bg-sidebar text-ink-soft'}`}>
          {view.pay ?? t('freeSteps.noRate')}
        </span>
      </div>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-ink-soft">
        {view.patient && code}
        {taken && (
          <span className="inline-flex items-center gap-0.5 rounded-full border border-ok px-1.5 py-0.5 text-[11px] font-bold text-ok">
            <Check size={12} aria-hidden="true" />{t('freeSteps.yoursShort')}
          </span>
        )}
        {view.revision !== null && (
          <span className="inline-flex items-center gap-1 rounded-md bg-ink px-1.5 py-0.5 text-[11px] font-bold text-bg-card">
            <RotateCcw size={10} aria-hidden="true" />{t('freeSteps.revision', { n: view.revision })}
          </span>
        )}
        {types.map(x => <WorkTypeChip key={x} label={x} hex={wt.hex(x)} />)}
      </p>
      {view.teeth.length > 0 && <ToothBadges hambad={view.teeth.join(',')} max={10} />}
      {step.toAnswer && <p className="text-xs text-ink-soft">{t('freeSteps.asks', { name: askerName })}</p>}
      {/* When and by when, the round hand beside it; words to press (Give back and Start, Approve and
          Decline, Asked and Withdraw) on a row of their own at the bottom right, as the design's taken card. */}
      <div className="flex items-end justify-between gap-2">
        <p className="min-w-0 text-xs leading-snug">
          {view.ready
            ? <span className="block font-semibold text-ok">● {t('freeSteps.readyNow')}</span>
            : <span className="block text-ink-muted">{view.after ? t('freeSteps.after', { step: view.after }) : t('freeSteps.later')}</span>}
          {view.due && (
            <span className={`block ${view.overdue ? 'font-semibold text-late' : 'text-ink-soft'}`}>
              {view.overdue ? t('jobCard.overdue', { date: shortDay(view.due) }) : t('jobCard.due', { date: shortDay(view.due) })}
            </span>
          )}
        </p>
        {!taken && !step.toAnswer && !asked && (
          <HandButton label={label} ready={view.ready} busy={act.busy}
            onTake={async () => { if (await act.take() === 'taken') onTaken?.(step) }} />
        )}
      </div>
      {taken ? (
        <div className="flex items-center justify-end gap-2">
          <button type="button" disabled={act.busy} className="take-link text-xs"
            onClick={async () => { if (await act.giveBack()) onLeft?.(step) }}>{t('freeSteps.giveBack')}</button>
          {view.ready && (
            <button type="button" disabled={act.busy} className="take-fill min-h-[32px] rounded-lg px-3 text-xs font-bold"
              onClick={async () => { if (await act.start()) onLeft?.(step) }}>{t('flow.start')}</button>
          )}
        </div>
      ) : step.toAnswer ? (
        <div className="flex items-center justify-end gap-1.5">
          <button type="button" disabled={act.busy} className="take-fill min-h-[30px] rounded-lg px-2.5 text-xs font-bold"
            onClick={() => act.answer(true)}>{t('freeSteps.approve')}</button>
          <button type="button" disabled={act.busy} className="take-quiet min-h-[30px] rounded-lg px-2.5 text-xs"
            onClick={() => act.answer(false)}>{t('freeSteps.decline')}</button>
        </div>
      ) : asked ? (
        <div className="flex items-center justify-end gap-2 text-xs">
          <span className="font-semibold text-ink-soft">{t('freeSteps.asked')}</span>
          <button type="button" disabled={act.busy} className="take-link" onClick={() => act.giveBack()}>{t('freeSteps.withdraw')}</button>
        </div>
      ) : null}
      {act.error && <p role="alert" className="text-xs font-medium text-late">{act.error}</p>}
    </article>
  )
}

/** The steps I took on this screen, kept as green cards until started or given back. */
function useTaken() {
  const [taken, setTaken] = useState<FreeStep[]>([])
  return {
    taken,
    add: (s: FreeStep) => setTaken(list => [...list.filter(x => x.stageId !== s.stageId), s]),
    drop: (s: FreeStep) => setTaken(list => list.filter(x => x.stageId !== s.stageId)),
  }
}

/** The Free steps view's filters (the page header's chips): what is shown, and only steps that pay me. */
export interface FreeStepsFilterState {
  filter: FreeStepFilter
  onlyMyRate: boolean
}

/**
 * The Free steps view's chips, in the page header (the 2026 look): All ·
 * Ready now · Later with their counts, "Only steps with my rate", and the
 * job filter from a card's chip (its code and ×).
 */
export function FreeStepsFilters({ value, onChange, jobId, jobs, onClearJob }: {
  value: FreeStepsFilterState
  onChange: (next: FreeStepsFilterState) => void
  jobId?: string | null
  jobs: readonly Job[]
  onClearJob?: () => void
}) {
  const steps = useFreeSteps()
  const counts = freeStepCounts(steps, { onlyMyRate: value.onlyMyRate, jobId })
  const filtered = jobId ? jobs.find(j => j.id === jobId)?.job_code ?? steps.find(s => s.jobId === jobId)?.jobCode ?? '' : null
  const chip = (key: FreeStepFilter, text: string) => (
    <FilterChip pressed={value.filter === key} onClick={() => onChange({ ...value, filter: key })} data={key}>{text}</FilterChip>
  )
  return (
    <>
      {chip('all', t('freeSteps.filterAll', { n: counts.all }))}
      {chip('ready', t('freeSteps.filterReady', { n: counts.ready }))}
      {chip('later', t('freeSteps.filterLater', { n: counts.later }))}
      <FilterChip pressed={value.onlyMyRate} onClick={() => onChange({ ...value, onlyMyRate: !value.onlyMyRate })} data="my-rate">
        {t('freeSteps.onlyMyRate')}
      </FilterChip>
      {filtered !== null && (
        <span className="chip-filter" aria-pressed="true" data-free-steps-job>
          <span className="font-mono">{filtered}</span>
          <button type="button" aria-label={t('freeSteps.allJobs')} title={t('freeSteps.allJobs')} onClick={onClearJob}
            className="rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-current"><X size={14} aria-hidden="true" /></button>
        </span>
      )}
    </>
  )
}

/**
 * The board's Free steps mode: a column per kind of step, a card per free
 * step. `jobId`: only that job's (from its card's chip). The filters are the
 * page header's (FreeStepsFilters); without them, all.
 */
export function FreeStepsBoard({ jobs, onOpenJob, jobId, filters = { filter: 'all', onlyMyRate: false } }: {
  jobs: readonly Job[]
  onOpenJob?: (jobId: string) => void
  jobId?: string | null
  filters?: FreeStepsFilterState
}) {
  const steps = useFreeSteps()
  const { stages } = usePipeline()
  const { filter, onlyMyRate } = filters
  const [msg, flash] = useFlash()
  const mine = useTaken()
  const shown = filterFreeSteps(steps, { filter, onlyMyRate, jobId })
  const takenShown = mine.taken.filter(s => !steps.some(x => x.stageId === s.stageId) && (!jobId || s.jobId === jobId))
  const columns = freeStepColumns([...shown, ...takenShown], stages.map(s => s.key))
  const { data: rows } = useFlowRows([...new Set([...steps, ...mine.taken].map(s => s.jobId))])
  const jobOf = (id: string) => jobs.find(j => j.id === id)

  return (
    <div className="flex flex-col gap-3" data-free-steps-board>
      <p className="flex items-center gap-1.5 text-[13px] text-page-muted">
        <Hand size={15} aria-hidden="true" className="flex-shrink-0 text-hand-ink" />{t('freeSteps.payHelp')}
      </p>
      {columns.length === 0 ? (
        <p className="rounded-card bg-bg-card px-4 py-6 text-center text-sm text-ink-muted">{t('freeSteps.none')}</p>
      ) : (
        <div className="flex w-max min-w-full items-start gap-3.5" data-board-row>
          {columns.map(c => {
            const stage = stages.find(s => s.key === c.stageKey)
            return (
              <section key={c.stageKey} aria-label={stage?.label ?? c.stageKey} data-free-column={c.stageKey}
                className="board-col flex w-[240px] flex-shrink-0 flex-grow flex-col gap-2.5 rounded-panel bg-column p-2">
                <h3 className="board-col-head flex items-center justify-between gap-2 px-2 pt-1.5 pb-0.5">
                  <span className="flex min-w-0 items-center gap-2">
                    <StageDot hex={stage?.hex} />
                    <span className="truncate text-[17px] font-bold text-ink">{stage?.label ?? c.stageKey}</span>
                  </span>
                  <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-bg-card px-1.5 text-xs font-bold tabular-nums text-ink-soft">{c.steps.length}</span>
                </h3>
                {c.steps.map(s => (
                  <FreeStepCard key={s.stageId} step={s} job={jobOf(s.jobId)} rows={rows?.get(s.jobId)} onOpenJob={onOpenJob} flash={flash}
                    taken={!steps.some(x => x.stageId === s.stageId)} onTaken={mine.add} onLeft={mine.drop} />
                ))}
              </section>
            )
          })}
        </div>
      )}
      <Flash msg={msg} />
    </div>
  )
}

/** The phone's Home: the free steps I may take, the same cards in a list. Nothing when there is none. */
export function FreeStepsList({ jobs, onOpenJob }: { jobs?: readonly Job[]; onOpenJob?: (jobId: string) => void }) {
  const steps = useFreeSteps()
  const [msg, flash] = useFlash()
  const mine = useTaken()
  const { data: rows } = useFlowRows([...new Set([...steps, ...mine.taken].map(s => s.jobId))])
  const all = [...steps, ...mine.taken.filter(s => !steps.some(x => x.stageId === s.stageId))]
  if (all.length === 0) return null
  return (
    <section aria-label={t('freeSteps.title')} data-free-steps="all" className="flex flex-col gap-1.5">
      <h3 className="text-xs font-bold uppercase tracking-wide text-page-muted">
        {t('freeSteps.title')} <span className="font-normal">{steps.length}</span>
      </h3>
      <p className="text-xs text-page-muted">{t('freeSteps.payHelp')}</p>
      <div className="flex flex-col gap-2">
        {all.map(s => (
          <FreeStepCard key={s.stageId} step={s} job={jobs?.find(j => j.id === s.jobId)} rows={rows?.get(s.jobId)} onOpenJob={onOpenJob}
            flash={flash} taken={!steps.some(x => x.stageId === s.stageId)} onTaken={mine.add} onLeft={mine.drop} />
        ))}
      </div>
      <Flash msg={msg} />
    </section>
  )
}

/** Opens the board's Free steps mode (for one job: its card's chip). */
export const FreeStepsOpen = createContext<((jobId: string | null) => void) | null>(null)

/** "3 free steps: take one" (the chip's tooltip and name). */
export const freeStepsChipLabel = (n: number): string => n === 1 ? t('freeSteps.chipOne') : t('freeSteps.chipTitle', { n })

/**
 * The chip's orange (the 2026 look, styles/index.css .hand-chip): the hand
 * tokens, #9a5200 on #fff3e3 5.4:1, the edge 3.4:1 or more on every theme's
 * card. Status colours, the same in every theme.
 */
const CHIP = 'hand-chip inline-flex flex-shrink-0 items-center justify-center gap-0.5 rounded-full font-bold tabular-nums'

/**
 * On a job's card, in its top-right corner just left of the "new" count:
 * "hand 3", the same height as that count ('lg': the phone's). On the board it
 * opens Free steps for this job; on the phone, where the whole row is one
 * button that opens the job, it is a mark. Nothing when the job has none.
 */
export function FreeStepsChip({ jobId, size = 'sm' }: { jobId: string; size?: 'sm' | 'lg' }) {
  const open = useContext(FreeStepsOpen)
  const n = useFreeSteps({ live: false }).filter(s => s.jobId === jobId).length
  if (n === 0) return null
  const label = freeStepsChipLabel(n)
  const big = size === 'lg'
  const cls = `${CHIP} ${big ? 'h-7 min-w-7 px-2 text-sm' : 'h-5 min-w-5 px-1.5 text-[11px]'}`
  const body = <><Hand size={big ? 15 : 12} aria-hidden="true" />{n}</>
  if (!open) return <span role="img" title={label} aria-label={label} data-free-steps-chip className={cls}>{body}</span>
  return (
    <button type="button" title={label} aria-label={label} data-free-steps-chip
      onClick={e => { e.stopPropagation(); open(jobId) }} onPointerDown={e => e.stopPropagation()}
      className={`${cls} hover:brightness-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-hand-ink`}>
      {body}
    </button>
  )
}

/**
 * The job page: what a step box of this job's flow offers about taking it, at
 * the box's foot (FlowGraph's `extra`). A free step: my pay and "Take this
 * step" (the owner also "Assign instead"); someone asks for it: Approve /
 * Decline; I asked: "Asked, waiting" and Withdraw; mine alone and not started:
 * "Give back" (Start and Mark done are the box's own). The final Done step:
 * nothing, ever. One box per step row: a row drawn twice gets them once.
 */
export function useJobStepActions({ jobId, nodes, me, doneStageKey, mayAssign, phone = false, onChanged }: {
  jobId: string
  nodes: readonly FlowNode[]
  me: string
  doneStageKey: string
  mayAssign: boolean
  /** The phone: thumb-sized. */
  phone?: boolean
  onChanged: () => void
}): { extra: (n: FlowNode) => ReactNode; flash: ReactNode } {
  const steps = useFreeSteps().filter(s => s.jobId === jobId)
  const { stageMap } = usePipeline()
  const [msg, flash] = useFlash()
  const actions = stepBoxActions(nodes, steps, me, doneStageKey)
  const extra = (n: FlowNode): ReactNode => {
    const a = actions.get(n.id)
    if (!a) return null
    const row = n.rowId ?? n.id
    const title = stageMap[n.stageKey]?.label ?? n.stageKey
    return a.kind === 'free'
      ? <NodeFreeStep key={row} step={a.step} title={title} mayAssign={mayAssign} phone={phone} flash={flash} onChanged={onChanged} />
      : <NodeGiveBack key={row} stageId={row} jobId={jobId} title={title} phone={phone} flash={flash} onChanged={onChanged} />
  }
  return { extra, flash: <Flash msg={msg} /> }
}

/** A box's buttons: small on the computer's drawing, thumb-sized on the phone. */
const boxBtn = (phone: boolean) => `${phone ? 'min-h-[44px] text-sm' : 'min-h-[30px] text-xs'} w-full rounded-lg px-2 font-bold leading-tight`
const boxText = (phone: boolean) => (phone ? 'text-sm' : 'text-[11px] leading-tight')

function NodeFreeStep({ step, title, mayAssign, phone, flash, onChanged }: {
  step: FreeStep; title: string; mayAssign: boolean; phone: boolean; flash: (m: string) => void; onChanged: () => void
}) {
  const { user } = useAuth()
  const { data: profiles = [] } = useClinicProfiles()
  const asks = useAsks()
  const act = useCardActions(step, flash)
  const [assigning, setAssigning] = useState(false)
  const asked = step.requestedBy !== null && step.requestedBy === user?.id
  const askerName = nameOf(step.requestedBy ? profiles.find(p => p.id === step.requestedBy) : undefined)
  const pay = step.myPay !== null && step.myPay > 0 ? money(step.myPay) : null
  const people = profiles.map(p => ({ id: p.id, name: nameOf(p) })).sort((a, b) => a.name.localeCompare(b.name))
  const after = (r: unknown) => { if (r !== undefined) onChanged() }

  return (
    <span className="flex flex-col gap-1" data-free-step={step.stageId}>
      {step.toAnswer ? (
        <>
          <span className={`${boxText(phone)} text-ink-soft`}>{t('freeSteps.asks', { name: askerName })}</span>
          <span className="flex gap-1">
            <button type="button" disabled={act.busy} className={`take-fill ${boxBtn(phone)}`}
              onClick={async () => after(await act.answer(true))}>{t('freeSteps.approve')}</button>
            <button type="button" disabled={act.busy} className={`take-quiet ${boxBtn(phone)}`}
              onClick={async () => after(await act.answer(false))}>{t('freeSteps.decline')}</button>
          </span>
        </>
      ) : asked ? (
        <span className={`flex flex-wrap items-center justify-between gap-x-2 ${boxText(phone)}`} data-asked-step>
          <span className="font-semibold text-ink-soft">{t('freeSteps.asked')}</span>
          <button type="button" disabled={act.busy} className="take-link" onClick={async () => after(await act.giveBack())}>{t('freeSteps.withdraw')}</button>
        </span>
      ) : (
        <>
          {pay && <span className={`${boxText(phone)} font-bold text-ok`} data-free-pay>{t('freeSteps.forYou', { amount: pay })}</span>}
          <button type="button" disabled={act.busy} data-take-step aria-label={takeLabel(title, step.jobCode ?? '', asks)}
            className={`take-fill flex items-center justify-center gap-1 ${boxBtn(phone)}`}
            onClick={async () => after(await act.take())}>
            <Hand size={phone ? 16 : 13} aria-hidden="true" className="flex-shrink-0" />
            {asks ? t('freeSteps.ask') : t('freeSteps.take')}
          </button>
        </>
      )}
      {mayAssign && !step.toAnswer && !asked && (
        assigning ? (
          <select autoFocus className={`input py-1 ${boxText(phone)}`} defaultValue="" aria-label={t('freeSteps.assignInstead')}
            onBlur={() => setAssigning(false)}
            onChange={async e => {
              const id = e.target.value
              if (!id) return
              setAssigning(false)
              after(await act.assign(id))
            }}>
            <option value="" disabled>{t('freeSteps.assignInstead')}</option>
            {people.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        ) : (
          <button type="button" data-assign-instead className={`take-link flex items-center justify-center gap-0.5 ${boxText(phone)}`} onClick={() => setAssigning(true)}>
            {t('freeSteps.assignInstead')}<ChevronDown size={12} aria-hidden="true" />
          </button>
        )
      )}
      {act.error && <span role="alert" className={`${boxText(phone)} font-medium text-late`}>{act.error}</span>}
    </span>
  )
}

function NodeGiveBack({ stageId, jobId, title, phone, flash, onChanged }: {
  stageId: string; jobId: string; title: string; phone: boolean; flash: (m: string) => void; onChanged: () => void
}) {
  const act = useCardActions({ stageId, jobId }, flash)
  return (
    <span className="flex flex-col gap-1" data-held-step={stageId}>
      <button type="button" disabled={act.busy} className={`take-link self-center ${boxText(phone)} ${phone ? 'min-h-[44px]' : ''}`}
        aria-label={`${t('freeSteps.giveBack')}: ${title}`}
        onClick={async () => { if (await act.giveBack() !== undefined) onChanged() }}>{t('freeSteps.giveBack')}</button>
      {act.error && <span role="alert" className={`${boxText(phone)} font-medium text-late`}>{act.error}</span>}
    </span>
  )
}
