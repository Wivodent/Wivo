/**
 * Why a job did not move to a stage, said for the move that was tried.
 *
 * The database refuses a move with the same words ("You may not move this job
 * from … to …", 42501) for three different reasons: the target stage is
 * switched off (skipped) on the job, the job has no such stage at all, or the
 * person is not on the job's stages. A step-by-step (flow) job is refused
 * apart (55000, "marked done one by one", sql/159): it is never moved, its
 * steps are marked done. Knowing the job and the target, the screen tells
 * them apart, and "not your stage" is said only when that is the reason
 * (Dentiks 2.4.2: the owner was told to ask the people on the stage).
 *
 * Every other error is told by describeError (lib/refusal for the rest).
 */
import { describeError } from '../components/Patients/errors'
import { refusalOf } from './refusal'
import { supabase } from './supabase'
import { t } from './i18n'

export type StageMoveKind = 'flow' | 'switchedOff' | 'notOnJob' | 'notOnStage' | 'other'

export interface StageMoveProblem {
  message: string
  kind: StageMoveKind
  /** The target stage is switched off on this job. */
  switchedOff: boolean
  /** …and this person may switch it back on: offer "Turn on and move". */
  mayTurnOn: boolean
  /** The way forward is on the job's own page: offer "Open job". */
  openJob: boolean
}

/** The target stage on this job: there and on, there and switched off, not there at all. */
export type TargetState = 'on' | 'off' | 'absent'

export interface StageMoveLookups {
  /** Is this a step-by-step (flow) job? Null when it cannot be told. */
  isFlow: (jobId: string) => Promise<boolean | null>
  /** The target stage's state on this job. Null when it cannot be told. */
  target: (jobId: string, stage: string) => Promise<TargetState | null>
  /** may_edit_job_stages: owner, admin, Manage stages, or who ordered it with Edit jobs. */
  mayEditStages: (jobId: string) => Promise<boolean>
}

/** A stage the job holds once or more (a flow job may hold it twice): off only when every row is. Pure. */
export function targetStateOf(rows: readonly { skipped_at: string | null }[]): TargetState {
  if (rows.length === 0) return 'absent'
  return rows.every(r => r.skipped_at !== null) ? 'off' : 'on'
}

const fromDatabase: StageMoveLookups = {
  isFlow: async jobId => {
    const { data, error } = await supabase.from('job_stage').select('id')
      .eq('job_id', jobId).not('work_item_ids', 'is', null).limit(1)
    if (error) return null
    return (data as unknown[]).length > 0
  },
  target: async (jobId, stage) => {
    const { data, error } = await supabase.from('job_stage').select('skipped_at')
      .eq('job_id', jobId).eq('stage_key', stage)
    if (error) return null
    return targetStateOf(data as { skipped_at: string | null }[])
  },
  mayEditStages: async jobId => {
    const { data, error } = await supabase.rpc('may_edit_job_stages', { p_job: jobId })
    return !error && data === true
  },
}

/** The database's own refusal of a flow job's move (sql/159 guard_stage_change, move_job_stage). Pure. */
export function isFlowRefusal(err: unknown): boolean {
  const e = err as { code?: string; message?: string } | null
  return e?.code === '55000' && /one by one/i.test(e?.message ?? '')
}

const quietly = async <T>(f: () => Promise<T>, fallback: T): Promise<T> => {
  try { return await f() } catch { return fallback }
}

/** Never throws: a lookup that fails leaves the plain explanation. */
export async function explainStageMove(
  err: unknown, jobId: string, to: string, lookups: StageMoveLookups = fromDatabase,
): Promise<StageMoveProblem> {
  const plain: StageMoveProblem = { message: describeError(err), kind: 'other', switchedOff: false, mayTurnOn: false, openJob: false }
  const flow: StageMoveProblem = { message: t('workflow.moveFlowJob'), kind: 'flow', switchedOff: false, mayTurnOn: false, openJob: true }
  if (isFlowRefusal(err)) return flow
  if (refusalOf(err) !== 'stageMoveRefused') return plain
  // A flow job's rows are not one per stage: whatever else is wrong, its
  // steps are marked done on its page.
  if (await quietly(() => lookups.isFlow(jobId), null) === true) return flow
  const state = await quietly(() => lookups.target(jobId, to), null)
  if (state === 'on') return { ...plain, kind: 'notOnStage', message: t('workflow.moveNotOnStage') }
  if (state === 'absent') return { ...plain, kind: 'notOnJob', message: t('workflow.moveStageNotOnJob'), openJob: true }
  if (state !== 'off') return plain
  const mayTurnOn = await quietly(() => lookups.mayEditStages(jobId), false)
  return { message: t('workflow.stageSwitchedOff'), kind: 'switchedOff', switchedOff: true, mayTurnOn, openJob: true }
}
