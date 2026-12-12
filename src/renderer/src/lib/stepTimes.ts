/**
 * Step times and the ready-date estimate from the database (docs/PLAN-STATS.md;
 * sql/185 step_durations, waiting_steps; sql/186 ready_estimates,
 * job_ready_estimate). All read only, worked out when asked: nothing stored.
 *
 * A database without the migration answers "not there" (PGRST202 / 42883):
 * the screens then say "not available yet" (Reports) or show nothing (the job
 * page, the board). A refusal (42501) is the same as nothing to show.
 */
import { useQuery } from '@tanstack/react-query'
import { supabase } from './supabase'
import type { StepDurationRow, WaitingStepRow } from '@shared/stats/stepTimes'
import type { ReadyEstimate } from '@shared/schedule/readyEstimate'

const isMissing = (e: { code?: string } | null): boolean => !!e && (e.code === 'PGRST202' || e.code === '42883')

export type Loaded<T> = { state: 'ok'; rows: T[] } | { state: 'missing' } | { state: 'refused' }

async function load<T>(fn: string, args: Record<string, unknown>): Promise<Loaded<T>> {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) {
    if (isMissing(error)) return { state: 'missing' }
    if (error.code === '42501') return { state: 'refused' }
    throw error
  }
  return { state: 'ok', rows: (data ?? []) as T[] }
}

const numOrNull = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v))

/** Numbers as numbers (PostgREST may send a numeric as text). */
export function toDurationRow(r: Record<string, unknown>): StepDurationRow {
  return {
    ...(r as unknown as StepDurationRow),
    item_count: Number(r.item_count ?? 1),
    teeth: Number(r.teeth ?? 0),
    work_hours: numOrNull(r.work_hours),
    wait_hours: numOrNull(r.wait_hours),
    lead_hours: numOrNull(r.lead_hours),
  }
}

/** step_durations for the clinic's days from .. to (both included; null = open). */
export function useStepDurations(from: string | null, to: string | null, enabled = true) {
  return useQuery<Loaded<StepDurationRow>>({
    queryKey: ['step_durations', from ?? '', to ?? ''],
    enabled,
    staleTime: 60_000,
    queryFn: async () => {
      const r = await load<Record<string, unknown>>('step_durations', { p_from: from, p_to: to })
      return r.state === 'ok' ? { state: 'ok', rows: r.rows.map(toDurationRow) } : r
    },
  })
}

/** The steps waiting now, the longest first. */
export function useWaitingSteps(enabled = true) {
  return useQuery<Loaded<WaitingStepRow>>({
    queryKey: ['waiting_steps'],
    enabled,
    staleTime: 60_000,
    queryFn: async () => {
      const r = await load<Record<string, unknown>>('waiting_steps', {})
      return r.state === 'ok'
        ? { state: 'ok', rows: r.rows.map(x => ({ ...(x as unknown as WaitingStepRow), waiting_hours: numOrNull(x.waiting_hours), item_count: Number(x.item_count ?? 1) })) }
        : r
    },
  })
}

/** One job's estimate (owners and admins: `enabled`). null: nothing to show. */
export function useReadyEstimate(jobId: string | null | undefined, enabled: boolean) {
  return useQuery<ReadyEstimate | null>({
    queryKey: ['ready_estimate', jobId ?? ''],
    enabled: enabled && !!jobId,
    staleTime: 60_000,
    queryFn: async () => {
      const r = await load<ReadyEstimate>('job_ready_estimate', { p_job: jobId })
      return r.state === 'ok' ? r.rows[0] ?? null : null
    },
  })
}

/** The board's estimates, by job id, in one call (at most 500 jobs). */
export function useReadyEstimates(jobIds: readonly string[], enabled: boolean) {
  const ids = [...new Set(jobIds)].sort().slice(0, 500)
  return useQuery<Map<string, ReadyEstimate>>({
    queryKey: ['ready_estimate', 'board', ids.join(',')],
    enabled: enabled && ids.length > 0,
    staleTime: 60_000,
    placeholderData: previous => previous,
    queryFn: async () => {
      const r = await load<ReadyEstimate>('ready_estimates', { p_jobs: ids })
      return new Map(r.state === 'ok' ? r.rows.map(e => [e.job_id, e]) : [])
    },
  })
}
