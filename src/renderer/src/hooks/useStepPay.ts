/**
 * Step pay (sql/155, docs/WORK-STEPS-PLAN.md): the clinic's table of step
 * rates, people's exceptions, "pay again on redo", the lines the database made
 * when steps were marked done, and the payroll manager's corrections.
 *
 * A database without sql/155 answers "no such table / function". Everything
 * here then reads as empty, which is exactly a clinic with no table: nothing
 * is paid by step and every rule pays as before. Any other error is thrown.
 */
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase, getActiveClinicId } from '../lib/supabase'
import { stepPayLineFromRow, type StepPayLine, type StepRate, type StepUnit } from '@shared/workflow/stepPay'

const RATES_KEY = ['step_rate']
const SETTINGS_KEY = ['step_pay_setting']
const LINES_KEY = ['step_pay_lines']

/** The database is older than sql/155. Nothing else counts. */
export function stepPayUnavailable(error: { code?: string | null; message?: string | null } | null | undefined): boolean {
  if (!error) return false
  const code = error.code ?? ''
  if (['PGRST200', 'PGRST202', 'PGRST205', '42P01', '42883'].includes(code)) return true
  return /step_rate|step_pay|my_step_pay_lines/.test(error.message ?? '') && /does not exist|not find|schema cache/i.test(error.message ?? '')
}

export interface StepRateRow extends StepRate { id: string }

interface RateRow {
  id: string; stage_key: string; work_type: string | null; profile_id: string | null; unit: StepUnit; amount: number | string
}
const toRate = (r: RateRow): StepRateRow => ({
  id: r.id, stageKey: r.stage_key, workType: r.work_type, profileId: r.profile_id, unit: r.unit, amount: Number(r.amount),
})

/** The table and every exception the caller may read (a payroll manager: all; anyone else: their own). */
export function useStepRates() {
  return useQuery<StepRateRow[]>({
    queryKey: RATES_KEY,
    queryFn: async () => {
      const { data, error } = await supabase.from('step_rate').select('id, stage_key, work_type, profile_id, unit, amount')
      if (error) {
        if (stepPayUnavailable(error)) return []
        throw error
      }
      return (data as RateRow[]).map(toRate)
    },
  })
}

/**
 * The header that marks one save as part of a bulk add or a copy (sql/187):
 * the database writes it into the rule's audit entry, so the audit log shows
 * the batch as one row. Only a label; a database before sql/187 ignores it.
 */
export const PAY_BATCH_HEADER = 'x-wivo-batch'

export interface StepRateSave {
  id?: string
  stageKey: string
  workType: string | null
  profileId: string | null
  unit: StepUnit
  amount: number
  /** payBatch() in Workers/bulkPayRules: this save is one rule of a bulk add or a copy. */
  batch?: string
}

/** Set one cell (or exception): an amount and a unit. Writes over the same cell if it exists. */
export async function saveStepRate(r: StepRateSave): Promise<void> {
  const write = r.id
    ? supabase.from('step_rate').update({ unit: r.unit, amount: r.amount, updated_at: new Date().toISOString() }).eq('id', r.id)
    : supabase.from('step_rate').insert({
      org_id: getActiveClinicId(), stage_key: r.stageKey, work_type: r.workType, profile_id: r.profileId,
      unit: r.unit, amount: r.amount,
    })
  const { error } = await (r.batch ? write.setHeader(PAY_BATCH_HEADER, r.batch) : write)
  if (error) throw error
}

/** saveStepRate, then the table read again. */
export function useSaveStepRate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: saveStepRate,
    onSettled: () => qc.invalidateQueries({ queryKey: RATES_KEY }),
  })
}

export function useDeleteStepRate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('step_rate').delete().eq('id', id)
      if (error) throw error
    },
    onSettled: () => qc.invalidateQueries({ queryKey: RATES_KEY }),
  })
}

/** Steps that pay again when they are done again after the job went back to them. */
export function useStepPaySettings() {
  return useQuery<Set<string>>({
    queryKey: SETTINGS_KEY,
    queryFn: async () => {
      const { data, error } = await supabase.from('step_pay_setting').select('stage_key, pay_on_redo')
      if (error) {
        if (stepPayUnavailable(error)) return new Set()
        throw error
      }
      return new Set((data as { stage_key: string; pay_on_redo: boolean }[]).filter(r => r.pay_on_redo).map(r => r.stage_key))
    },
  })
}

export function useSetPayOnRedo() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ stageKey, on }: { stageKey: string; on: boolean }) => {
      const { error } = await supabase.from('step_pay_setting').upsert(
        { org_id: getActiveClinicId(), stage_key: stageKey, pay_on_redo: on, updated_at: new Date().toISOString() },
        { onConflict: 'org_id,stage_key' })
      if (error) throw error
    },
    onSettled: () => qc.invalidateQueries({ queryKey: SETTINGS_KEY }),
  })
}

/** Every step line the caller may see: their own, or everyone's for a payroll manager. */
export function useStepPayLines() {
  return useQuery<StepPayLine[]>({
    queryKey: LINES_KEY,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('my_step_pay_lines')
      if (error) {
        if (stepPayUnavailable(error)) return []
        throw error
      }
      return ((data ?? []) as Record<string, unknown>[]).map(stepPayLineFromRow)
    },
  })
}

function useLineMutation<A>(fn: (a: A) => Promise<void>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSettled: () => qc.invalidateQueries({ queryKey: LINES_KEY }),
  })
}

export const useReassignStepPay = () => useLineMutation(async ({ id, profileId }: { id: string; profileId: string }) => {
  const { error } = await supabase.rpc('reassign_step_pay', { p_line: id, p_profile: profileId })
  if (error) throw error
})

export const useVoidStepPay = () => useLineMutation(async ({ id, reason }: { id: string; reason: string }) => {
  const { error } = await supabase.rpc('void_step_pay', { p_line: id, p_reason: reason })
  if (error) throw error
})

export const useAddStepPay = () => useLineMutation(async (a: { jobId: string; stageKey: string; profileId: string; amount: number; reason: string }) => {
  const { error } = await supabase.rpc('add_step_pay', {
    p_job: a.jobId, p_stage: a.stageKey, p_profile: a.profileId, p_amount: a.amount, p_reason: a.reason,
  })
  if (error) throw error
})

/** Convert a work type into a step (sql/155). Settings come back through the clinic settings sync. */
export function useConvertToStep() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (a: { type: string; label: string; templates: string[]; optionTypes: string[]; groupName: string }) => {
      const { data, error } = await supabase.rpc('convert_work_type_to_step', {
        p_type: a.type, p_label: a.label, p_templates: a.templates, p_option_types: a.optionTypes, p_group_name: a.groupName,
      })
      if (error) throw error
      return data as { stage_key: string; rules: number; rates: number; templates: number; option_id: string | null; option_types: number }
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: RATES_KEY })
      qc.invalidateQueries({ queryKey: ['workflow_templates'] })
    },
  })
}
