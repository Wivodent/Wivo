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
import type { FlowNode } from '@shared/workflow/flow'

export interface FreeStep {
  stageId: string
  jobId: string
  jobCode: string | null
  stageKey: string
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
  my_pay: number | string | null; requested_by: string | null; to_answer: boolean
}

export const freeStepOf = (r: Row): FreeStep => ({
  stageId: r.stage_id, jobId: r.job_id, jobCode: r.job_code, stageKey: r.stage_key, teeth: Number(r.teeth ?? 0),
  ready: !!r.ready, myPay: r.my_pay === null || r.my_pay === undefined ? null : Number(r.my_pay),
  requestedBy: r.requested_by ?? null, toAnswer: !!r.to_answer,
})

export const FREE_STEPS_KEY = ['free_job_steps'] as const

/** The open steps I may take (and requests I may answer). Empty on a database without sql/213. */
export function useFreeSteps(): FreeStep[] {
  const { user } = useAuth()
  useRealtimeInvalidate('job_stage', [FREE_STEPS_KEY], !!user)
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

const money = (n: number) => new Intl.NumberFormat(intlLocale, { style: 'currency', currency: 'EUR' }).format(n)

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
