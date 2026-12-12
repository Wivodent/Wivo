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
 * - The job page: each free step as a card with a full "Take this step"
 *   button and my pay; the owner may assign someone instead. A step I hold
 *   and have not started: Start, Mark done, Give back.
 * - The phone's Home: the same cards, in a list.
 *
 * When the clinic wants the owner's OK, a take is a request: "Asked, waiting"
 * (and may be withdrawn); the owner answers yes or no. Someone faster gets
 * "Someone else took it" and the card leaves.
 */
import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Check, ChevronDown, Hand, RotateCcw, X } from 'lucide-react'
import { format, parseISO } from 'date-fns'
import { usePipeline } from '@/context/PipelineContext'
import { useAuth } from '@/context/AuthContext'
import { useClinicProfiles } from '@/hooks/useClinicProfiles'
import { usePermissions } from '@/hooks/usePermissions'
import { describeError } from '@/components/Patients/errors'
import {
  FREE_STEPS_KEY, filterFreeSteps, freeStepColumns, freeStepCounts, freeStepView, givableBack, isAlreadyTaken, money, takeLabel,
  useFreeSteps, useStepClaim, useStepTakeNeedsOk, type FreeStep, type FreeStepFilter,
} from '@/lib/freeSteps'
import { setJobNodePeople, startJobNode, useFlowRows } from '@/lib/jobFlow'
import type { FlowNode, FlowRow } from '@shared/workflow/flow'
import type { Job } from '@/types/job'
import { t, dateLocale } from '@/lib/i18n'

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
  try { return format(parseISO(d), 'd MMM', { locale: dateLocale }) } catch { return d }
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
    <div role="status" className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-xl bg-ink px-4 py-2 text-sm font-semibold text-bg-card shadow-panel">
      {msg}
    </div>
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
  const clear = () => { if (timer.current) clearTimeout(timer.current); timer.current = null }
  useEffect(() => () => clear(), [])
  return (
    <span className="relative flex-shrink-0">
      {tip && (
        <span role="tooltip" className="absolute bottom-full right-0 mb-1.5 w-max max-w-[14rem] rounded-lg bg-ink px-2 py-1 text-[11px] font-medium text-bg-card shadow-panel">
          {label}
        </span>
      )}
      <button type="button" disabled={busy} title={label} aria-label={label} data-take-step
        onPointerDown={e => {
          pressed.current = false
          if (e.pointerType !== 'touch') return
          clear()
          timer.current = setTimeout(() => { pressed.current = true; setTip(true); setTimeout(() => setTip(false), 2500) }, 500)
        }}
        onPointerUp={clear} onPointerLeave={clear} onContextMenu={e => e.preventDefault()}
        onClick={() => { if (pressed.current) { pressed.current = false; return } onTake() }}
        className={`${ready ? 'take-fill' : 'take-outline'} flex h-9 w-9 items-center justify-center rounded-full transition-transform active:scale-95`}>
        <Hand size={17} aria-hidden="true" />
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
  const teeth = step.teeth === 1 ? t('freeSteps.oneTooth') : step.teeth > 1 ? t('freeSteps.teeth', { n: step.teeth }) : ''

  const code = onOpenJob
    ? <button type="button" className="take-ring font-mono font-semibold text-accent-dark hover:underline" onClick={() => onOpenJob(step.jobId)}>{view.code}</button>
    : <span className="font-mono font-semibold text-ink-soft">{view.code}</span>

  return (
    <article data-free-step={step.stageId} onClick={stop} onPointerDown={stop}
      className={`relative flex flex-col gap-1 rounded-xl bg-bg-card p-2.5 shadow-card ${taken ? 'border-2 border-ok' : later ? 'border border-dashed border-ink-muted' : 'border border-ink-faint/25'}`}>
      <div className="flex items-start gap-2">
        <p className="min-w-0 flex-1 truncate text-sm font-bold text-ink" title={view.patient ?? view.code}>
          {view.patient ?? code}
        </p>
        <span className={`flex-shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-bold tabular-nums ${view.pay ? 'border-ok bg-emerald-100 text-emerald-800' : 'border-ink-muted bg-bg-sidebar text-ink-soft'}`}>
          {view.pay ?? t('freeSteps.noRate')}
        </span>
      </div>
      <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-ink-soft">
        {view.patient && code}
        {view.revision !== null && (
          <span className="inline-flex items-center gap-0.5 rounded border border-orange-600 bg-orange-100 px-1 font-semibold text-orange-800">
            <RotateCcw size={10} aria-hidden="true" />{t('freeSteps.revision', { n: view.revision })}
          </span>
        )}
        <span className="min-w-0 truncate">{[view.workType, teeth].filter(Boolean).join(' · ')}</span>
      </p>
      {view.teeth.length > 0 && (
        <span className="flex flex-wrap gap-1">
          {view.teeth.slice(0, 10).map(x => (
            <span key={x} className="rounded border border-ink-muted bg-bg-sidebar px-1 text-[10px] font-semibold tabular-nums text-ink-soft">{x}</span>
          ))}
          {view.teeth.length > 10 && <span className="text-[10px] text-ink-soft">+{view.teeth.length - 10}</span>}
        </span>
      )}
      {step.toAnswer && <p className="text-xs text-ink-soft">{t('freeSteps.asks', { name: askerName })}</p>}
      <div className="mt-1 flex items-end justify-between gap-2">
        <p className="min-w-0 text-[11px] leading-tight">
          {view.ready
            ? <span className="font-semibold text-ok">● {t('freeSteps.readyNow')}</span>
            : <span className="text-ink-muted">{view.after ? t('freeSteps.after', { step: view.after }) : t('freeSteps.later')}</span>}
          {view.due && (
            <span className={view.overdue ? 'font-semibold text-late' : 'text-ink-muted'}>
              {' · '}{view.overdue ? t('freeSteps.overdue') : shortDay(view.due)}
            </span>
          )}
        </p>
        {taken ? (
          <span className="flex flex-shrink-0 items-center gap-2">
            <span className="inline-flex items-center gap-0.5 text-xs font-bold text-ok"><Check size={13} aria-hidden="true" />{t('freeSteps.yoursShort')}</span>
            <button type="button" disabled={act.busy} className="take-link text-xs"
              onClick={async () => { if (await act.giveBack()) onLeft?.(step) }}>{t('freeSteps.giveBack')}</button>
            {view.ready && (
              <button type="button" disabled={act.busy} className="take-fill min-h-[30px] rounded-lg px-2.5 text-xs font-bold"
                onClick={async () => { if (await act.start()) onLeft?.(step) }}>{t('flow.start')}</button>
            )}
          </span>
        ) : step.toAnswer ? (
          <span className="flex flex-shrink-0 gap-1.5">
            <button type="button" disabled={act.busy} className="take-fill min-h-[30px] rounded-lg px-2.5 text-xs font-bold"
              onClick={() => act.answer(true)}>{t('freeSteps.approve')}</button>
            <button type="button" disabled={act.busy} className="take-quiet min-h-[30px] rounded-lg px-2.5 text-xs"
              onClick={() => act.answer(false)}>{t('freeSteps.decline')}</button>
          </span>
        ) : asked ? (
          <span className="flex flex-shrink-0 items-center gap-2 text-xs">
            <span className="font-semibold text-ink-soft">{t('freeSteps.asked')}</span>
            <button type="button" disabled={act.busy} className="take-link" onClick={() => act.giveBack()}>{t('freeSteps.withdraw')}</button>
          </span>
        ) : (
          <HandButton label={label} ready={view.ready} busy={act.busy}
            onTake={async () => { if (await act.take() === 'taken') onTaken?.(step) }} />
        )}
      </div>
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

/**
 * The board's Free steps mode: a column per kind of step, a card per free
 * step. `jobId`: only that job's (from its card's chip).
 */
export function FreeStepsBoard({ jobs, onOpenJob, jobId, onClearJob }: {
  jobs: readonly Job[]
  onOpenJob?: (jobId: string) => void
  jobId?: string | null
  onClearJob?: () => void
}) {
  const steps = useFreeSteps()
  const { stages } = usePipeline()
  const [filter, setFilter] = useState<FreeStepFilter>('all')
  const [onlyMyRate, setOnlyMyRate] = useState(false)
  const [msg, flash] = useFlash()
  const mine = useTaken()
  const counts = freeStepCounts(steps, { onlyMyRate, jobId })
  const shown = filterFreeSteps(steps, { filter, onlyMyRate, jobId })
  const takenShown = mine.taken.filter(s => !steps.some(x => x.stageId === s.stageId) && (!jobId || s.jobId === jobId))
  const columns = freeStepColumns([...shown, ...takenShown], stages.map(s => s.key))
  const { data: rows } = useFlowRows([...new Set([...steps, ...mine.taken].map(s => s.jobId))])
  const jobOf = (id: string) => jobs.find(j => j.id === id)
  const filtered = jobId ? jobOf(jobId)?.job_code ?? steps.find(s => s.jobId === jobId)?.jobCode ?? '' : null

  const chip = (key: FreeStepFilter, text: string) => (
    <button type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}
      className={filter === key ? 'btn-page-primary py-1' : 'btn-on-page py-1'}>{text}</button>
  )

  return (
    <div className="flex flex-col gap-2" data-free-steps-board>
      <div className="flex flex-wrap items-center gap-2">
        {chip('all', t('freeSteps.filterAll', { n: counts.all }))}
        {chip('ready', t('freeSteps.filterReady', { n: counts.ready }))}
        {chip('later', t('freeSteps.filterLater', { n: counts.later }))}
        <label className="btn-on-page flex cursor-pointer items-center gap-1.5 py-1">
          <input type="checkbox" className="h-4 w-4 accent-page-ink" checked={onlyMyRate} onChange={e => setOnlyMyRate(e.target.checked)} />
          {t('freeSteps.onlyMyRate')}
        </label>
        {filtered !== null && (
          <span className="btn-page-primary flex items-center gap-1 py-1" data-free-steps-job>
            <span className="font-mono">{filtered}</span>
            <button type="button" aria-label={t('freeSteps.allJobs')} title={t('freeSteps.allJobs')} onClick={onClearJob}
              className="rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-current"><X size={14} aria-hidden="true" /></button>
          </span>
        )}
      </div>
      <p className="text-xs text-page-ink/80">{t('freeSteps.payHelp')}</p>
      {columns.length === 0 ? (
        <p className="rounded-xl bg-bg-card px-4 py-6 text-center text-sm text-ink-muted">{t('freeSteps.none')}</p>
      ) : (
        <div className="flex w-max min-w-full gap-3" data-board-row>
          {columns.map(c => {
            const stage = stages.find(s => s.key === c.stageKey)
            return (
              <section key={c.stageKey} aria-label={stage?.label ?? c.stageKey} data-free-column={c.stageKey}
                className="flex w-[264px] flex-shrink-0 flex-col gap-2 rounded-panel bg-bg-sidebar p-2">
                <h3 className="flex items-center justify-between px-1 text-xs font-bold uppercase tracking-wide text-ink-soft">
                  <span className="truncate">{stage?.label ?? c.stageKey}</span>
                  <span className="font-normal text-ink-muted">{c.steps.length}</span>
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

/** The board's top button: "Free steps · 3", on and off. */
export function FreeStepsModeButton({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  const steps = useFreeSteps()
  if (steps.length === 0 && !on) return null
  return (
    <button type="button" aria-pressed={on} onClick={onToggle} data-free-steps-button
      className={`${on ? 'btn-page-primary' : 'btn-on-page'} flex items-center gap-1.5 py-1.5`}>
      <Hand size={15} aria-hidden="true" />{t('freeSteps.title')} · {steps.length}
    </button>
  )
}

/** "3 free steps: take one" (the chip's tooltip and name). */
export const freeStepsChipLabel = (n: number): string => n === 1 ? t('freeSteps.chipOne') : t('freeSteps.chipTitle', { n })

/**
 * The orange edge, fill and ink of the chip: orange-800 on orange-50 6.8:1,
 * orange-600's edge 3.4:1 or more on every theme's card. Status colours, the
 * same in every theme.
 */
const CHIP = 'inline-flex flex-shrink-0 items-center justify-center gap-0.5 rounded-full border-[1.5px] border-orange-600 bg-orange-50 font-bold tabular-nums text-orange-800'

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
      className={`${cls} hover:bg-orange-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-orange-800`}>
      {body}
    </button>
  )
}

/**
 * The job page: each free step of this job as a card, with a full "Take this
 * step" and my pay; the owner may assign someone instead. A step I hold and
 * have not started yet: Start (its turn now), Mark done, Give back.
 */
export function JobFreeSteps({ jobId, nodes, me, itemsLine, mayAssign, canStart, canDone, onDone, onChanged }: {
  jobId: string
  nodes: readonly FlowNode[]
  me: string
  itemsLine: (n: FlowNode) => string
  mayAssign: boolean
  canStart: (n: FlowNode) => boolean
  canDone: (n: FlowNode) => boolean
  onDone: (n: FlowNode) => void
  onChanged: () => void
}) {
  const steps = useFreeSteps().filter(s => s.jobId === jobId)
  const { stageMap } = usePipeline()
  const [msg, flash] = useFlash()
  const label = (k: string) => stageMap[k]?.label ?? k
  // Mine alone, not started, not done: the step I took (or was given).
  const held = givableBack(nodes, me)
  if (steps.length === 0 && held.length === 0) return null
  const nodeOf = (stageId: string) => nodes.find(n => (n.rowId ?? n.id) === stageId)
  return (
    <section aria-label={t('freeSteps.title')} data-free-steps={jobId} className="flex flex-wrap gap-2">
      {steps.map(s => {
        const n = nodeOf(s.stageId)
        return <JobFreeStepCard key={s.stageId} step={s} title={label(s.stageKey)} items={n ? itemsLine(n) : ''}
          mayAssign={mayAssign} flash={flash} onChanged={onChanged} />
      })}
      {held.map(n => (
        <HeldStepCard key={n.id} node={n} title={label(n.stageKey)} items={itemsLine(n)} jobId={jobId}
          canStart={canStart(n)} canDone={canDone(n)} onDone={() => onDone(n)} onChanged={onChanged} flash={flash} />
      ))}
      <Flash msg={msg} />
    </section>
  )
}

const CARD = 'flex w-full max-w-[22rem] flex-col gap-1.5 rounded-xl border bg-bg-card p-3'

function JobFreeStepCard({ step, title, items, mayAssign, flash, onChanged }: {
  step: FreeStep; title: string; items: string; mayAssign: boolean; flash: (m: string) => void; onChanged: () => void
}) {
  const { user } = useAuth()
  const { data: profiles = [] } = useClinicProfiles()
  const asks = useAsks()
  const act = useCardActions(step, flash)
  const [assigning, setAssigning] = useState(false)
  const asked = step.requestedBy !== null && step.requestedBy === user?.id
  const askerName = nameOf(step.requestedBy ? profiles.find(p => p.id === step.requestedBy) : undefined)
  const pay = step.myPay !== null && step.myPay > 0 ? money(step.myPay) : null
  const teeth = step.teeth === 1 ? t('freeSteps.oneTooth') : step.teeth > 1 ? t('freeSteps.teeth', { n: step.teeth }) : ''
  const people = profiles.map(p => ({ id: p.id, name: nameOf(p) })).sort((a, b) => a.name.localeCompare(b.name))
  const after = async (r: unknown) => { if (r !== undefined) onChanged() }

  return (
    <div className={`${CARD} border-ink-faint/30`} data-free-step={step.stageId}>
      <p className="text-sm font-bold text-ink">{title}</p>
      {(items || teeth) && <p className="text-xs text-ink-soft">{[items, teeth].filter(Boolean).join(' · ')}</p>}
      {!step.ready && <p className="text-xs text-ink-muted">{t('freeSteps.later')}</p>}
      {step.toAnswer ? (
        <>
          <p className="text-xs text-ink-soft">{t('freeSteps.asks', { name: askerName })}</p>
          <span className="flex gap-1.5">
            <button type="button" disabled={act.busy} className="take-fill min-h-[36px] flex-1 rounded-lg px-3 text-sm font-bold"
              onClick={async () => after(await act.answer(true))}>{t('freeSteps.approve')}</button>
            <button type="button" disabled={act.busy} className="take-quiet min-h-[36px] flex-1 rounded-lg px-3 text-sm"
              onClick={async () => after(await act.answer(false))}>{t('freeSteps.decline')}</button>
          </span>
        </>
      ) : asked ? (
        <span className="flex items-center gap-3 text-sm">
          <span className="font-semibold text-ink-soft">{t('freeSteps.asked')}</span>
          <button type="button" disabled={act.busy} className="take-link" onClick={() => act.giveBack()}>{t('freeSteps.withdraw')}</button>
        </span>
      ) : (
        <button type="button" disabled={act.busy} data-take-step aria-label={takeLabel(title, step.jobCode ?? '', asks)}
          className="take-fill flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg px-3 text-sm font-bold"
          onClick={async () => after(await act.take())}>
          <Hand size={16} aria-hidden="true" />
          {asks ? t('freeSteps.ask') : pay ? t('freeSteps.takeWithPay', { amount: pay }) : t('freeSteps.take')}
        </button>
      )}
      {mayAssign && !step.toAnswer && (
        assigning ? (
          <select autoFocus className="input py-1 text-sm" defaultValue="" aria-label={t('freeSteps.assignInstead')}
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
          <button type="button" data-assign-instead className="take-link flex items-center justify-center gap-0.5 text-xs" onClick={() => setAssigning(true)}>
            {t('freeSteps.assignInstead')}<ChevronDown size={12} aria-hidden="true" />
          </button>
        )
      )}
      {act.error && <p role="alert" className="text-xs font-medium text-late">{act.error}</p>}
    </div>
  )
}

function HeldStepCard({ node, title, items, jobId, canStart, canDone, onDone, onChanged, flash }: {
  node: FlowNode; title: string; items: string; jobId: string; canStart: boolean; canDone: boolean
  onDone: () => void; onChanged: () => void; flash: (m: string) => void
}) {
  const stageId = node.rowId ?? node.id
  const act = useCardActions({ stageId, jobId }, flash)
  const after = (r: unknown) => { if (r !== undefined) onChanged() }
  return (
    <div className={`${CARD} border-2 border-ok`} data-held-step={stageId}>
      <p className="flex items-center justify-between gap-2 text-sm font-bold text-ink">
        <span>{title}</span>
        <span className="inline-flex items-center gap-0.5 text-xs text-ok"><Check size={13} aria-hidden="true" />{t('freeSteps.yoursShort')}</span>
      </p>
      {items && <p className="text-xs text-ink-soft">{items}</p>}
      <span className="flex flex-wrap items-center gap-2">
        {canStart && (
          <button type="button" disabled={act.busy} className="take-outline min-h-[36px] flex-1 rounded-lg px-3 text-sm font-bold"
            onClick={async () => after(await act.start())}>{t('flow.start')}</button>
        )}
        {canDone && (
          <button type="button" disabled={act.busy} className="take-fill min-h-[36px] flex-1 rounded-lg px-3 text-sm font-bold"
            onClick={onDone}>{t('flow.done')}</button>
        )}
        <button type="button" disabled={act.busy} className="take-link text-sm"
          onClick={async () => after(await act.giveBack())}>{t('freeSteps.giveBack')}</button>
      </span>
      {act.error && <p role="alert" className="text-xs font-medium text-late">{act.error}</p>}
    </div>
  )
}
