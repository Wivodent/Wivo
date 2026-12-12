/**
 * Open steps (sql/213): a job's step with no doer, which whoever may do it
 * takes themselves. Assigning stays possible, never required.
 *
 * `free_job_steps()` lists the open steps I may take, with my own pay for
 * each (my rate, else the clinic's, times the units), and for whoever may
 * edit a job's steps the requests waiting for their OK. Taking locks the step
 * in the database: of two at once the first wins, the second gets WV005
 * ("already taken"). A database without sql/213 has none of this: the list is
 * empty and nothing is offered.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from './supabase'
import { useAuth } from '../context/AuthContext'
import { useRealtimeInvalidate } from '../hooks/useRealtimeInvalidate'
import { intlLocale, t } from './i18n'
import type { FlowNode, FlowRow } from '@shared/workflow/flow'
import type { Job } from '../types/job'
import { jobWorkItems } from '../types/job'

export interface FreeStep {
  stageId: string
  jobId: string
  jobCode: string | null
  stageKey: string
  /** Its place in the job's flow. */
  position: number
  /** The job's items it is for; null: all of them. */
  itemIds: string[] | null
  teeth: number
  /** Its turn now (the steps before it are done). */
  ready: boolean
  /** My pay for it, when the step pays by step; null: it does not. */
  myPay: number | null
  /** Someone asked the owner to take it (the clinic wants an OK). */
  requestedBy: string | null
  /** I may answer that request. */
  toAnswer: boolean
}

interface Row {
  stage_id: string; job_id: string; job_code: string | null; stage_key: string; teeth: number | null; ready: boolean
  stage_position?: number | null; item_ids?: string[] | null
  my_pay: number | string | null; requested_by: string | null; to_answer: boolean
}

export const freeStepOf = (r: Row): FreeStep => ({
  stageId: r.stage_id, jobId: r.job_id, jobCode: r.job_code, stageKey: r.stage_key,
  position: Number(r.stage_position ?? 0), itemIds: r.item_ids ?? null, teeth: Number(r.teeth ?? 0),
  ready: !!r.ready, myPay: r.my_pay === null || r.my_pay === undefined ? null : Number(r.my_pay),
  requestedBy: r.requested_by ?? null, toAnswer: !!r.to_answer,
})

export const FREE_STEPS_KEY = ['free_job_steps'] as const

/**
 * The open steps I may take (and requests I may answer). Empty on a database
 * without sql/213. `live: false`: no realtime channel of its own (a board
 * card's chip; the board's own list keeps the shared answer fresh).
 */
export function useFreeSteps({ live = true }: { live?: boolean } = {}): FreeStep[] {
  const { user } = useAuth()
  useRealtimeInvalidate('job_stage', [FREE_STEPS_KEY], !!user && live)
  const { data = [] } = useQuery<FreeStep[]>({
    queryKey: [...FREE_STEPS_KEY, user?.id ?? ''],
    enabled: !!user,
    // Taking adds a person to the step, which realtime does not carry: look again every minute.
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data: rows, error } = await supabase.rpc('free_job_steps')
      if (error) return []
      return ((rows ?? []) as Row[]).map(freeStepOf)
    },
  })
  return data
}

export const money = (n: number) => new Intl.NumberFormat(intlLocale, { style: 'currency', currency: 'EUR' }).format(n)

/** "Printing · 4 teeth · your pay €40.00": the step, its teeth, my pay when it pays by step. */
export function freeStepLine(step: Pick<FreeStep, 'teeth' | 'myPay'>, stageLabel: string): string {
  return [
    stageLabel,
    ...(step.teeth === 1 ? [t('freeSteps.oneTooth')] : step.teeth > 1 ? [t('freeSteps.teeth', { n: step.teeth })] : []),
    ...(step.myPay !== null ? [t('freeSteps.yourPay', { amount: money(step.myPay) })] : []),
  ].join(' · ')
}

/** My steps I may still give back: me alone on it, not started, not done or skipped. */
export const givableBack = (nodes: readonly FlowNode[], me: string): FlowNode[] =>
  me ? nodes.filter(n => n.people.length === 1 && n.people[0] === me && !n.startedAt && !n.doneAt && !n.skipped) : []

/** What a step box on the job page offers about taking it: a free step, or mine to give back. */
export type StepBoxAction = { kind: 'free'; step: FreeStep } | { kind: 'held' }

/**
 * Each step box's action on the job page (Kevin, 12 Dec): a free step of this
 * job, else my own one to give back. Never the final Done step (sql/213: it is
 * never taken). A step row drawn as more than one box gets it once, on its
 * first box. Keyed by the box's id.
 */
export function stepBoxActions(nodes: readonly FlowNode[], free: readonly FreeStep[], me: string, doneStageKey: string): Map<string, StepBoxAction> {
  const out = new Map<string, StepBoxAction>()
  const rowOf = (n: FlowNode) => n.rowId ?? n.id
  const open = nodes.filter(n => n.stageKey !== doneStageKey)
  const held = new Set(givableBack(open, me).map(rowOf))
  const seen = new Set<string>()
  for (const n of open) {
    const row = rowOf(n)
    if (seen.has(row)) continue
    seen.add(row)
    const step = free.find(s => s.stageId === row && s.stageKey !== doneStageKey)
    if (step) out.set(n.id, { kind: 'free', step })
    else if (held.has(row)) out.set(n.id, { kind: 'held' })
  }
  return out
}

/** Of two people taking a step at once, the second hears this (sql/213, WV005). */
export const isAlreadyTaken = (e: unknown): boolean => (e as { code?: string } | null)?.code === 'WV005'

/** take_job_step: 'taken' (I am its doer) or 'requested' (the owner's OK is asked). */
export async function takeJobStep(stageId: string): Promise<'taken' | 'requested'> {
  const { data, error } = await supabase.rpc('take_job_step', { p_stage: stageId })
  if (error) throw error
  return data === 'requested' ? 'requested' : 'taken'
}
export async function giveBackJobStep(stageId: string): Promise<void> {
  const { error } = await supabase.rpc('give_back_job_step', { p_stage: stageId })
  if (error) throw error
}
export async function answerStepTake(stageId: string, ok: boolean): Promise<void> {
  const { error } = await supabase.rpc('answer_step_take', { p_stage: stageId, p_ok: ok })
  if (error) throw error
}

/** Take, give back or answer, then everything that shows steps looks again. */
export function useStepClaim() {
  const qc = useQueryClient()
  const after = (jobId: string) => {
    void qc.invalidateQueries({ queryKey: FREE_STEPS_KEY })
    void qc.invalidateQueries({ queryKey: ['job_stages'] })
    void qc.invalidateQueries({ queryKey: ['can_move_stage', jobId] })
    void qc.invalidateQueries({ queryKey: ['jobs'] })
  }
  return {
    take: useMutation({ mutationFn: ({ stageId }: { stageId: string; jobId: string }) => takeJobStep(stageId), onSettled: (_d, _e, v) => after(v.jobId) }),
    giveBack: useMutation({ mutationFn: ({ stageId }: { stageId: string; jobId: string }) => giveBackJobStep(stageId), onSettled: (_d, _e, v) => after(v.jobId) }),
    answer: useMutation({ mutationFn: ({ stageId, ok }: { stageId: string; jobId: string; ok: boolean }) => answerStepTake(stageId, ok), onSettled: (_d, _e, v) => after(v.jobId) }),
  }
}

/** The clinic's setting (sql/213): taking a step needs the owner's OK. null: this database does not have it. */
export function useStepTakeNeedsOk(): boolean | null {
  const { user } = useAuth()
  const { data = null } = useQuery<boolean | null>({
    queryKey: ['step_take_needs_ok', user?.id ?? ''],
    enabled: !!user,
    queryFn: async () => {
      const { data: row, error } = await supabase.from('clinic_settings').select('step_take_needs_ok').maybeSingle()
      if (error) return null
      return !!(row as { step_take_needs_ok?: boolean } | null)?.step_take_needs_ok
    },
  })
  return data
}

export async function setStepTakeNeedsOk(on: boolean): Promise<void> {
  const { error } = await supabase.rpc('set_step_take_needs_ok', { p_on: on })
  if (error) throw error
}

// -- The Free steps board (2.5.0, Kevin's hand test 12 Dec) ------------------

export type FreeStepFilter = 'all' | 'ready' | 'later'

/** A step that pays me something: my rate, else the clinic's. */
export const hasMyPay = (s: Pick<FreeStep, 'myPay'>): boolean => s.myPay !== null && s.myPay > 0

/** The steps a filter shows: of one job (the board card's chip), now or later, only those that pay me. */
export function filterFreeSteps(steps: readonly FreeStep[], f: { filter: FreeStepFilter; onlyMyRate: boolean; jobId?: string | null }): FreeStep[] {
  return steps.filter(s => (!f.jobId || s.jobId === f.jobId) && (!f.onlyMyRate || hasMyPay(s))
    && (f.filter === 'all' || (f.filter === 'ready') === s.ready))
}

/** The counts on the filter chips: "All · 5", "Ready now · 2", "Later · 3" (of the other two filters' steps). */
export function freeStepCounts(steps: readonly FreeStep[], f: { onlyMyRate: boolean; jobId?: string | null }): Record<FreeStepFilter, number> {
  const base = filterFreeSteps(steps, { ...f, filter: 'all' })
  return { all: base.length, ready: base.filter(s => s.ready).length, later: base.filter(s => !s.ready).length }
}

/**
 * One column per kind of step, in the clinic's order of steps (a step the
 * order does not know comes last); only kinds with a free step. Each step is
 * its own card in its own step's column, ready ones first, then by job.
 */
export function freeStepColumns(steps: readonly FreeStep[], stageOrder: readonly string[]): { stageKey: string; steps: FreeStep[] }[] {
  const keys = [...new Set(steps.map(s => s.stageKey))]
  const at = (k: string) => { const i = stageOrder.indexOf(k); return i < 0 ? Number.MAX_SAFE_INTEGER : i }
  keys.sort((a, b) => at(a) - at(b) || a.localeCompare(b))
  return keys.map(stageKey => ({
    stageKey,
    // The database's order within a kind: ready first, then by due date and job.
    steps: steps.filter(s => s.stageKey === stageKey),
  }))
}

/** What one free step's card shows. */
export interface FreeStepView {
  /** null: the job is not one I may read (only its code). */
  patient: string | null
  code: string
  /** The remake the step redoes ("Revision #2"); null: the job itself. */
  revision: number | null
  workType: string
  teeth: string[]
  /** "€8.00"; null: no rate pays me for it. */
  pay: string | null
  ready: boolean
  /** The step before it, while its turn has not come. */
  after: string | null
  /** yyyy-MM-dd: the step's own due date, else the job's. */
  due: string | null
  overdue: boolean
}

/**
 * The card: the patient (when I may read the job), the job code, the remake
 * it belongs to, the work types and teeth of the step's items, my pay, and
 * when: ready now, or after which step; by when.
 *
 * `rows`: the job's step rows (lib/jobFlow fetchFlowRows), for the step
 * before it and the step's own due date. Without them, the step the job is
 * at now. `today`: yyyy-MM-dd.
 */
export function freeStepView(step: FreeStep, job: Job | undefined, rows: readonly FlowRow[] | undefined, o: {
  doneStageKey: string; stageLabel: (key: string) => string; today: string
}): FreeStepView {
  const items = job ? jobWorkItems(job).filter(i => !step.itemIds || step.itemIds.includes(i.id)) : []
  const teeth = [...new Set(items.flatMap(i => (i.hambad ?? '').split(',').map(x => x.trim()).filter(Boolean)))]
  const workType = [...new Set(items.map(i => i.too.trim()).filter(Boolean))].join(' + ')
  const revs = job?.revisions ?? []
  let revision: number | null = null
  revs.forEach((r, i) => {
    if ((r.status ?? '') !== o.doneStageKey && (!r.redo_steps || r.redo_steps.includes(step.stageKey))) revision = i + 1
  })
  const shares = (r: FlowRow) => !r.itemIds || !step.itemIds || r.itemIds.some(id => step.itemIds!.includes(id))
  const before = (rows ?? [])
    .filter(r => r.id !== step.stageId && r.position < step.position && !r.skipped && !r.doneAt && shares(r))
    .sort((a, b) => b.position - a.position)[0]
  const after = step.ready ? null
    : before ? o.stageLabel(before.stageKey)
      : job && job.status !== step.stageKey && job.status !== o.doneStageKey ? o.stageLabel(job.status) : null
  const own = rows?.find(r => r.id === step.stageId)?.dueAt ?? null
  const due = (own ?? job?.valmis_aeg ?? null)?.slice(0, 10) ?? null
  return {
    patient: job?.patsient?.trim() || null,
    code: step.jobCode ?? job?.job_code ?? '',
    revision,
    workType,
    teeth,
    pay: hasMyPay(step) ? money(step.myPay!) : null,
    ready: step.ready,
    after,
    due,
    overdue: !!due && due < o.today,
  }
}

/** The take button's words (tooltip, aria-label): asks the owner when the clinic wants their OK. */
export const takeLabel = (step: string, code: string, needsOk: boolean): string =>
  t(needsOk ? 'freeSteps.askOn' : 'freeSteps.takeOn', { step, code })
