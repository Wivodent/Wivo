/**
 * The steps (with their people) of the jobs Today and My jobs are about: every
 * open job the person can see, and the ones touched today, for "Done today".
 * Under the ['job_stages'] key, so a step marked done, taken or given back
 * anywhere reads them again like the job page's.
 */
import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { isSameDay } from 'date-fns'
import { supabase } from '../lib/supabase'
import { jobStagesFromRows, jobStagesUnavailable, type JobStage } from '../lib/jobStages'
import { useRealtimeInvalidate } from '../hooks/useRealtimeInvalidate'
import type { Job } from '../types/job'
import type { StagesByJob } from './mySteps'

const SELECT_OLD = 'id, job_id, stage_key, position, task, skipped_at, started_at, started_by, done_at, done_by, job_stage_person(profile_id)'
const SELECT = `${SELECT_OLD}, work_item_ids, step_pay`
const SELECT_DUE = `${SELECT}, due_at, due_manual`
const missingColumn = (e: { code?: string } | null) => e?.code === '42703' || e?.code === 'PGRST204'

async function fetchStages(ids: readonly string[]): Promise<Map<string, JobStage[]>> {
  const out = new Map<string, JobStage[]>()
  for (let i = 0; i < ids.length; i += 80) {
    const chunk = ids.slice(i, i + 80)
    let data: unknown = null
    let error: { code?: string } | null = null
    for (const columns of [SELECT_DUE, SELECT, SELECT_OLD]) {
      ;({ data, error } = await supabase.from('job_stage').select(columns).in('job_id', chunk))
      if (!missingColumn(error)) break
    }
    if (error) {
      if (jobStagesUnavailable(error)) return new Map()
      throw error
    }
    const byJob = new Map<string, unknown[]>()
    for (const row of (data ?? []) as { job_id: string }[]) {
      const list = byJob.get(row.job_id)
      if (list) list.push(row)
      else byJob.set(row.job_id, [row])
    }
    for (const [jobId, rows] of byJob) out.set(jobId, jobStagesFromRows(rows as Parameters<typeof jobStagesFromRows>[0]))
  }
  return out
}

/** The jobs whose steps are read: not finished, or touched today. Pure. */
export function jobsToRead(jobs: readonly Job[], now: Date, doneStageKey: string): string[] {
  return jobs
    .filter(j => j.status !== doneStageKey || (!!j.updated_at && isSameDay(new Date(j.updated_at), now)))
    .map(j => j.id)
    .sort()
}

const NONE: StagesByJob = new Map()

export function useMySteps(jobs: readonly Job[], doneStageKey: string): { stages: StagesByJob; loading: boolean } {
  const key = useMemo(() => jobsToRead(jobs, new Date(), doneStageKey).join(','), [jobs, doneStageKey])
  useRealtimeInvalidate('job_stage', [['job_stages']], key.length > 0)
  const { data, isLoading } = useQuery<StagesByJob>({
    queryKey: ['job_stages', 'phone', key],
    enabled: key.length > 0,
    staleTime: 30_000,
    // Taking a step adds a person to it, which realtime does not carry: look again every minute.
    refetchInterval: 60_000,
    placeholderData: previous => previous,
    queryFn: () => fetchStages(key.split(',')),
  })
  return { stages: data ?? NONE, loading: isLoading }
}
