/**
 * A job's own stages: who is on each, what is done, what is next
 * (docs/WORKFLOW-STAGES.md §3.2, §4, §5), and the database functions that
 * change them (sql/123).
 *
 * Every change goes through a function that asks the database's own rule
 * (can_move_stage, may_edit_job_stages): the buttons only avoid offering what
 * would be refused. A job moves by move_job_stage, not by updating its row: a
 * person on a stage (IT on the intake stage) has no jobs.write.
 *
 * A database without sql/122–123 answers with a missing table or function;
 * that is "no stages", never an error on screen (jobStagesUnavailable).
 */
import { useRealtimeInvalidate } from '../hooks/useRealtimeInvalidate'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from './supabase'

export interface JobStage {
  id: string
  stageKey: string
  position: number
  task: string | null
  skipped: boolean
  startedAt: string | null
  startedBy: string | null
  doneAt: string | null
  doneBy: string | null
  people: string[]
  /** The items this step covers (sql/155, the case flow sql/159); null: every item. */
  itemIds?: string[] | null
  /** Paid by step when marked done (job_stage.step_pay, sql/155, 208); absent on a database without it. */
  stepPay?: boolean
  /** The step's due date (sql/190) and whether it was set by hand; absent on a database without them. */
  dueAt?: string | null
  dueManual?: boolean
}

interface RawJobStage {
  id: string
  stage_key: string
  position: number
  task: string | null
  skipped_at: string | null
  started_at: string | null
  started_by: string | null
  done_at: string | null
  done_by: string | null
  job_stage_person: { profile_id: string }[] | null
  work_item_ids?: string[] | null
  step_pay?: boolean
  due_at?: string | null
  due_manual?: boolean
}

const SELECT_OLD =
  'id, stage_key, position, task, skipped_at, started_at, started_by, done_at, done_by, job_stage_person(profile_id)'
/** With the items each step covers and whether it pays by step (sql/155); a database without them is read with SELECT_OLD. */
const SELECT = `${SELECT_OLD}, work_item_ids, step_pay`
/** With each step's due date (sql/190); a database without it is read with SELECT. */
const SELECT_DUE = `${SELECT}, due_at, due_manual`

/** Rows as read → stages in their order. Pure. */
export function jobStagesFromRows(rows: readonly RawJobStage[] | null | undefined): JobStage[] {
  return [...(rows ?? [])].sort((a, b) => a.position - b.position).map(r => ({
    id: r.id, stageKey: r.stage_key, position: r.position, task: r.task,
    skipped: r.skipped_at !== null,
    startedAt: r.started_at, startedBy: r.started_by, doneAt: r.done_at, doneBy: r.done_by,
    people: (r.job_stage_person ?? []).map(p => p.profile_id),
    itemIds: r.work_item_ids && r.work_item_ids.length > 0 ? r.work_item_ids : null,
    ...(r.step_pay !== undefined ? { stepPay: !!r.step_pay } : {}),
    ...(r.due_at !== undefined ? { dueAt: r.due_at, dueManual: !!r.due_manual } : {}),
  }))
}

/** The database is older than sql/122–123: a missing table, relationship or function. */
export function jobStagesUnavailable(error: { code?: string | null } | null | undefined): boolean {
  const c = error?.code ?? ''
  return c === '42P01' || c === 'PGRST200' || c === 'PGRST205' || c === 'PGRST202' || c === '42883'
}

/** What a stage is, on screen. 'current' is the stage jobs.status names. */
export type StageState = 'done' | 'current' | 'upcoming' | 'skipped'

export interface StageLine extends JobStage {
  state: StageState
  /** Stages that are not skipped, between the current one and this one (0: it is next). Null unless upcoming. */
  stagesAway: number | null
}

/**
 * The stages with their state against the job's current stage. A stage
 * before the current one that was not skipped counts as done, whether or not
 * it carries a done mark: an old job's stages have none (the plan: it looks as
 * it did before).
 */
export function stageLines(stages: readonly JobStage[], currentKey: string): StageLine[] {
  const ordered = [...stages].sort((a, b) => a.position - b.position)
  const current = ordered.find(s => s.stageKey === currentKey)
  let away = 0
  return ordered.map(s => {
    // The stage the job is at stays 'current' even when it is skipped (it keeps
    // `skipped: true`): a job can be moved into a skipped stage (the board), and
    // without a current stage it had no Previous or Next to get out (2.2.6).
    if (current && s.stageKey === current.stageKey) return { ...s, state: 'current' as const, stagesAway: null }
    if (s.skipped) return { ...s, state: 'skipped' as const, stagesAway: null }
    if (current && s.position < current.position) return { ...s, state: 'done' as const, stagesAway: null }
    away += 1
    return { ...s, state: 'upcoming' as const, stagesAway: away - 1 }
  })
}

/** Does anybody stand on any stage? Without, the job runs by today's rules and the panel has little to say. */
export const hasStagePeople = (stages: readonly JobStage[]): boolean => stages.some(s => !s.skipped && s.people.length > 0)

/**
 * The stages before and after the current one that are not skipped: the two
 * moves the buttons offer (the database decides whether this person may).
 */
export function neighbours(lines: readonly StageLine[]): { previous: StageLine | null; next: StageLine | null } {
  const idx = lines.findIndex(l => l.state === 'current')
  if (idx < 0) return { previous: null, next: null }
  const previous = [...lines.slice(0, idx)].reverse().find(l => l.state !== 'skipped') ?? null
  const next = lines.slice(idx + 1).find(l => l.state !== 'skipped') ?? null
  return { previous, next }
}

/**
 * The stages a job's bar shows (2.2.7): every stage but the skipped ones, and
 * always the stage the job is at (its line is 'current' even if skipped).
 * `withSkipped`: the skipped ones too, for whoever takes a skip back.
 */
export const visibleStageLines = (lines: readonly StageLine[], withSkipped = false): StageLine[] =>
  withSkipped ? [...lines] : lines.filter(l => l.state !== 'skipped')

/** The job is at a stage that is skipped on it (moved there from the board, say). */
export const atSkippedStage = (lines: readonly StageLine[]): boolean =>
  lines.some(l => l.state === 'current' && l.skipped)

/**
 * Skipping a stage. The database refuses to skip the stage the job is at
 * ("The stage the job is at cannot be skipped"), so skipping it means moving
 * the job on to the next active stage (2.2.6). Moving on marks the stage left
 * as done, and a done stage cannot be skipped: the skip mark is then not
 * kept, and the job is where it should be. No active stage after it: refused.
 */
export async function skipStage(jobId: string, lines: readonly StageLine[], stageKey: string): Promise<void> {
  const line = lines.find(l => l.stageKey === stageKey)
  if (line?.state !== 'current') return setJobStageSkipped(jobId, stageKey, true)
  const { next } = neighbours(lines)
  if (!next) throw Object.assign(new Error('No active stage after this one'), { code: '22023' })
  await moveJobStage(jobId, next.stageKey)
  try { await setJobStageSkipped(jobId, stageKey, true) } catch { /* done now: see above */ }
}

/** The stage to move a new job to when the form skipped the one it starts at: the first later one not skipped. */
export function firstActiveAfter(
  stages: readonly { stageKey: string; position: number }[], from: string, skipped: ReadonlySet<string>,
): string | null {
  const ordered = [...stages].sort((a, b) => a.position - b.position)
  const at = ordered.findIndex(s => s.stageKey === from)
  if (at < 0) return null
  return ordered.slice(at + 1).find(s => !skipped.has(s.stageKey))?.stageKey ?? null
}

/** For me: how many of the job's stages are between the current one and my first upcoming one. */
export function myTurnIn(lines: readonly StageLine[], me: string | null | undefined): number | null {
  if (!me) return null
  const mine = lines.find(l => l.state === 'upcoming' && l.people.includes(me))
  return mine?.stagesAway ?? null
}

export const jobStagesKey = (jobId: string) => ['job_stages', jobId] as const

/** A job's stages, with their people, read now. Empty for a database without them. */
export async function fetchJobStages(jobId: string): Promise<JobStage[]> {
  let { data, error }: { data: unknown; error: { code?: string } | null } =
    await supabase.from('job_stage').select(SELECT_DUE).eq('job_id', jobId).order('position')
  if (error?.code === '42703' || error?.code === 'PGRST204') {
    ;({ data, error } = await supabase.from('job_stage').select(SELECT).eq('job_id', jobId).order('position'))
  }
  if (error?.code === '42703' || error?.code === 'PGRST204') {
    ;({ data, error } = await supabase.from('job_stage').select(SELECT_OLD).eq('job_id', jobId).order('position'))
  }
  if (error) {
    if (jobStagesUnavailable(error)) return []
    throw error
  }
  return jobStagesFromRows(data as unknown as RawJobStage[])
}

/**
 * The stages a job may not be dropped into on the board: those switched off
 * on it, except the one it is at (dropping it back where it came from is no
 * move at all). Pure.
 */
export function closedStagesFor(skipped: ReadonlySet<string> | undefined, currentKey: string): Set<string> {
  return new Set([...(skipped ?? [])].filter(k => k !== currentKey))
}

/** Switched-off stages per job, from rows { job_id, stage_key }. Pure. */
export function skippedByJob(rows: readonly { job_id: string; stage_key: string }[] | null | undefined): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>()
  for (const r of rows ?? []) {
    const set = out.get(r.job_id) ?? new Set<string>()
    set.add(r.stage_key)
    out.set(r.job_id, set)
  }
  return out
}

/**
 * A board card's ← and →: the clinic's stages before and after the job's,
 * stepping over those switched off on this job. Pure.
 */
export function cardNeighbours<S extends { key: string }>(
  stages: readonly S[], currentKey: string, skipped?: ReadonlySet<string>,
): { prev: S | null; next: S | null } {
  const at = stages.findIndex(s => s.key === currentKey)
  if (at < 0) return { prev: null, next: null }
  const open = (s: S) => !skipped?.has(s.key)
  return {
    prev: [...stages.slice(0, at)].reverse().find(open) ?? null,
    next: stages.slice(at + 1).find(open) ?? null,
  }
}

/** How many job ids one fallback read names (they go in the URL). */
const IDS_PER_READ = 80

/**
 * The switched-off stages of these jobs, read in one call (sql/139). A
 * database without the function: job_stage read directly, a few ids at a
 * time; without job stages at all: none.
 */
export async function fetchSkippedStages(jobIds: readonly string[]): Promise<Map<string, Set<string>>> {
  if (jobIds.length === 0) return new Map()
  const { data, error } = await supabase.rpc('job_skipped_stages', { p_jobs: [...jobIds] })
  if (!error) return skippedByJob(data as { job_id: string; stage_key: string }[])
  if (error.code !== 'PGRST202' && error.code !== '42883') throw error
  const rows: { job_id: string; stage_key: string }[] = []
  for (let i = 0; i < jobIds.length; i += IDS_PER_READ) {
    const { data: part, error: err } = await supabase.from('job_stage').select('job_id, stage_key')
      .in('job_id', jobIds.slice(i, i + IDS_PER_READ)).not('skipped_at', 'is', null)
    if (err) {
      if (jobStagesUnavailable(err)) return new Map()
      throw err
    }
    rows.push(...(part as { job_id: string; stage_key: string }[]))
  }
  return skippedByJob(rows)
}

/**
 * The board's switched-off stages, for every job card on it, in one query;
 * a stage switched off or on anywhere reloads it (job_stage in realtime,
 * sql/139; a moved job too, through the jobs channel's ['job_stages']).
 */
export function useSkippedStages(jobIds: readonly string[]) {
  useRealtimeInvalidate('job_stage', [['job_stages']], jobIds.length > 0)
  const ids = [...jobIds].sort()
  return useQuery<Map<string, Set<string>>>({
    queryKey: ['job_stages', 'skipped', ids.join(',')],
    enabled: ids.length > 0,
    staleTime: 30_000,
    // While the cards change (a search, the week), keep the last answer rather than flash the arrows.
    placeholderData: previous => previous,
    queryFn: () => fetchSkippedStages(ids),
  })
}

/** A job's stages, with their people. Empty for a database without them. */
export function useJobStages(jobId: string | null | undefined) {
  // Who is on a stage, changed on another computer, shows at once (2.2.4);
  // the board's pay stages read the same people, so the jobs list too.
  useRealtimeInvalidate('job_stage_person', [['job_stages'], ['jobs']], !!jobId)
  return useQuery<JobStage[]>({
    queryKey: jobStagesKey(jobId ?? ''),
    enabled: !!jobId,
    staleTime: 15_000,
    queryFn: () => fetchJobStages(jobId!),
  })
}

/**
 * May I move this job to `to`? The database's answer (can_move_stage, §5). A
 * database without the function: false, and the board's own drag keeps
 * working as it did.
 */
export function useCanMove(jobId: string, status: string, targetKey: string | null | undefined) {
  return useQuery<boolean>({
    queryKey: ['can_move_stage', jobId, status, targetKey ?? ''],
    enabled: !!targetKey,
    staleTime: 15_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('can_move_stage', { p_job: jobId, p_to: targetKey })
      if (error) {
        if (jobStagesUnavailable(error)) return false
        throw error
      }
      return data === true
    },
  })
}

/** After any change to a job's stages: what the screens show comes from these. */
export function useRefreshJobStages() {
  const qc = useQueryClient()
  return (jobId: string) => {
    void qc.invalidateQueries({ queryKey: jobStagesKey(jobId) })
    void qc.invalidateQueries({ queryKey: ['can_move_stage', jobId] })
    void qc.invalidateQueries({ queryKey: ['jobs'] })
  }
}

// ─── The database functions (sql/123), one call each ─────────────────────────

async function call(fn: string, args: Record<string, unknown>): Promise<void> {
  const { error } = await supabase.rpc(fn, args)
  if (error) throw error
}

/** §5: move to a stage. */
export const moveJobStage = (jobId: string, to: string) => call('move_job_stage', { p_job: jobId, p_to: to })
/** §4: "I started" on the job's current stage. */
export const startJobStage = (jobId: string) => call('start_job_stage', { p_job: jobId })
/** "Done" (sql/155): the step's doer marks the current step done without moving the job; a later move keeps the mark. */
export const markJobStageDone = (jobId: string) => call('mark_job_stage_done', { p_job: jobId })
/** §2.4: put one of the clinic's stages on a job, right after `after` (null: first). */
export const addJobStage = (jobId: string, stage: string, after: string | null, task?: string | null) =>
  call('add_job_stage', { p_job: jobId, p_stage: stage, p_after: after, p_task: task ?? null })
export const setJobStageSkipped = (jobId: string, stage: string, skipped: boolean) =>
  call('set_job_stage_skipped', { p_job: jobId, p_stage: stage, p_skipped: skipped })
export const setJobStagePeople = (jobId: string, stage: string, people: readonly string[]) =>
  call('set_job_stage_people', { p_job: jobId, p_stage: stage, p_people: [...people] })

/** Do I get e-mails for every stage of jobs I am on? Own setting; null on a database without it. */
export async function fetchNotifyEveryStage(userId: string): Promise<boolean | null> {
  const { data, error } = await supabase.from('profiles').select('notify_every_stage').eq('id', userId).maybeSingle()
  if (error || !data) return null
  return (data as { notify_every_stage: boolean | null }).notify_every_stage ?? false
}
export const setNotifyEveryStage = (on: boolean) => call('set_notify_every_stage', { p_on: on })

/**
 * The people and skips chosen in the new-job form, applied to the job once it
 * exists. Only stages the job really has (an optional one switched off has
 * none). Every change is tried; the first failure is thrown at the end, so one
 * refused change does not hide the others.
 */
export async function applyStageEdits(
  jobId: string,
  edits: { people: Readonly<Record<string, readonly string[]>>; skipped: readonly string[] },
): Promise<void> {
  const { data, error } = await supabase.from('job_stage').select('stage_key, position').eq('job_id', jobId)
  if (error) throw error
  const rows = (data ?? []) as { stage_key: string; position: number }[]
  const have = new Set(rows.map(r => r.stage_key))
  let failure: unknown = null
  const attempt = async (f: () => Promise<void>) => { try { await f() } catch (e) { failure ??= e } }
  for (const [stage, people] of Object.entries(edits.people)) {
    if (have.has(stage)) await attempt(() => setJobStagePeople(jobId, stage, people))
  }
  // The stage the new job starts at, skipped in the form: the job moves on to
  // the first stage after it that is not skipped (the database will not skip
  // the stage a job is at, 2.2.6). The others are skipped as before.
  const { data: job } = await supabase.from('jobs').select('status').eq('id', jobId).maybeSingle()
  const status = (job as { status?: string } | null)?.status ?? ''
  const skipped = new Set(edits.skipped.filter(s => have.has(s)))
  for (const stage of skipped) {
    if (stage !== status) await attempt(() => setJobStageSkipped(jobId, stage, true))
  }
  if (skipped.has(status)) {
    const to = firstActiveAfter(rows.map(r => ({ stageKey: r.stage_key, position: r.position })), status, skipped)
    if (to) await attempt(() => moveJobStage(jobId, to))
  }
  if (failure) throw failure
}
