/**
 * A due date per step (sql/190): what the proposal reads (the lab's typical
 * step times, the clinic's "usually takes" and working hours), the board's
 * and the phone's current step date, and Edit job's first proposal.
 *
 * The plan hours are lab-wide medians with no person in them
 * (step_plan_hours): anyone who may make a job or change its steps reads
 * them. A database without sql/190, or a refusal, is no plan hours: the
 * proposal then uses "usually takes" and spreads the rest evenly
 * (shared/schedule/stepDue).
 */
import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { supabase } from './supabase'
import { useSettings } from '../stores/useSettings'
import { normaliseLabHours, normaliseStepHours } from '@shared/schedule/labHours'
import { currentStepDue, withProposedDues, type PlanHoursRow, type StepPlanInputs } from '@shared/schedule/stepDue'
import type { FlowRow } from '@shared/workflow/flow'
import { nodesFromRows } from '@shared/workflow/flow'
import { jobStagesUnavailable, fetchJobStages } from './jobStages'
import { jobNodes, setJobStepDues } from './jobFlow'
import { useRealtimeInvalidate } from '../hooks/useRealtimeInvalidate'

/** The lab's typical step times (sql/190 step_plan_hours). Empty when there are none, the database is older or it says no. */
export async function fetchPlanHours(): Promise<PlanHoursRow[]> {
  const { data, error } = await supabase.rpc('step_plan_hours')
  if (error) return []
  return ((data ?? []) as Record<string, unknown>[]).map(r => ({
    stage_key: String(r.stage_key ?? ''), kind: String(r.kind ?? ''), item_count: Number(r.item_count ?? 1),
    plan_hours: Number(r.plan_hours ?? 0), source: String(r.source ?? ''),
  }))
}

/** What a proposal needs besides the flow: the plan hours, "usually takes" and the working hours. */
export function useStepPlan(enabled = true): StepPlanInputs {
  const { settings } = useSettings()
  const { data: rows = [] } = useQuery<PlanHoursRow[]>({
    queryKey: ['step_plan_hours'],
    enabled,
    staleTime: 10 * 60_000,
    queryFn: fetchPlanHours,
  })
  const labHours = settings.labHours
  const stepHours = settings.stepHours
  return useMemo(() => ({
    rows, usual: normaliseStepHours(stepHours), hours: normaliseLabHours(labHours),
  }), [rows, stepHours, labHours])
}

/** The job's due date as a moment, from Add Job's date and time (17:00 when no time is given, as the job's). */
export function wizardDue(deadline: string | null | undefined, time: string | null | undefined): Date | null {
  if (!deadline) return null
  const d = new Date(`${deadline}T${time || '17:00'}`)
  return Number.isNaN(d.getTime()) ? null : d
}

/**
 * Edit job set the job's due date: when none of the job's open steps has a
 * date yet, they get the proposal (a job whose steps already have dates
 * follows the new due date in the database, sql/190). Whoever may not change
 * the job's steps is refused by the database: nothing happens. Never throws.
 */
export async function proposeStepDuesAfterDueSet(
  job: { id: string; status: string; valmis_aeg: string | null },
  items: readonly { id: string; too?: string | null }[],
  plan: StepPlanInputs,
): Promise<boolean> {
  try {
    if (!job.valmis_aeg) return false
    const stages = await fetchJobStages(job.id)
    if (stages.length === 0 || stages.some(s => s.dueAt === undefined)) return false
    const flow = stages.some(s => s.itemIds)
    const nodes = jobNodes(stages, items.map(i => i.id), job.status, flow)
    const open = nodes.filter(n => !n.doneAt && !n.skipped)
    if (open.length === 0 || open.some(n => n.dueAt)) return false
    const planned = withProposedDues(nodes, items, new Date(job.valmis_aeg), plan, new Date())
    const dues = planned.filter(n => !n.doneAt && !n.skipped && n.dueAt && n.rowId)
      .map(n => ({ id: n.rowId!, due_at: n.dueAt!, due_manual: false }))
    if (dues.length === 0) return false
    await setJobStepDues(job.id, dues)
    return true
  } catch {
    return false
  }
}

// ─── The board and the phone: the current step's date ──────────────────────

interface RawDueRow { id: string; job_id: string; stage_key: string; position: number; due_at: string | null; done_at: string | null; skipped_at: string | null }

/**
 * The step rows with a due date of jobs made before the flow (their rows
 * cover every item): the board's flow rows (lib/jobFlow) hold the flow jobs'.
 */
export async function fetchOldJobDues(jobIds: readonly string[]): Promise<Map<string, FlowRow[]>> {
  const out = new Map<string, FlowRow[]>()
  for (let i = 0; i < jobIds.length; i += 80) {
    const { data, error } = await supabase.from('job_stage')
      .select('id, job_id, stage_key, position, due_at, done_at, skipped_at')
      .in('job_id', jobIds.slice(i, i + 80)).is('work_item_ids', null).not('due_at', 'is', null)
    if (error) {
      if (jobStagesUnavailable(error) || error.code === '42703' || error.code === 'PGRST204') return new Map()
      throw error
    }
    for (const r of (data ?? []) as RawDueRow[]) {
      const list = out.get(r.job_id) ?? []
      list.push({ id: r.id, stageKey: r.stage_key, position: r.position, itemIds: null, people: [],
        skipped: r.skipped_at !== null, doneAt: r.done_at, dueAt: r.due_at })
      out.set(r.job_id, list)
    }
  }
  return out
}

/** The board's and the phone's old jobs' step dates, live. */
export function useOldJobDues(jobIds: readonly string[]) {
  useRealtimeInvalidate('job_stage', [['job_stages']], jobIds.length > 0)
  const ids = [...jobIds].sort()
  return useQuery<Map<string, FlowRow[]>>({
    queryKey: ['job_stages', 'dues', ids.join(',')],
    enabled: ids.length > 0,
    staleTime: 30_000,
    placeholderData: previous => previous,
    queryFn: () => fetchOldJobDues(ids),
  })
}

/**
 * A job's current step date: a flow job, the earliest date of its steps now
 * (currentStepDue); a job made before the flow, the date of the step it is at.
 * Pure.
 */
export function jobStepDue(status: string, flowRows: readonly FlowRow[] | undefined, oldRows: readonly FlowRow[] | undefined): { stageKey: string; at: string } | null {
  if (flowRows && flowRows.length > 0) return currentStepDue(nodesFromRows(flowRows, []))
  const at = (oldRows ?? []).find(r => r.stageKey === status && !r.doneAt && !r.skipped && r.dueAt)
  return at ? { stageKey: at.stageKey, at: at.dueAt! } : null
}
