/**
 * Treatment plans from the database (sql/174, 175): the patient price list
 * the builder prices from, a patient's plans with their options and items,
 * and saving a draft. RLS decides who sees what (treatment_plans.read /
 * .write); a database without the migrations answers "not available yet",
 * never an error naming a migration.
 */
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query'
import type { PublicService } from '@shared/portal/publicService'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import {
  draftFromRows, rowsOfDraft, type ItemRow, type OptionRow, type PlanDraft, type PlanRow,
} from '../components/TreatmentPlan/planDraft'

/** The function or table is not there yet: the clinic's database has not been updated. */
export const notInstalled = (e: { code?: string } | null | undefined): boolean =>
  !!e && (e.code === 'PGRST202' || e.code === '42883' || e.code === '42P01' || e.code === 'PGRST205')

export class PlansNotAvailable extends Error {
  constructor() { super('treatment plans are not available on this database') }
}

export interface PatientPriceList {
  services: PublicService[]
  /** The clinic's closed days, for the estimate. */
  closed: string[]
}

export function usePatientPriceList(enabled = true) {
  const { clinicId } = useAuth()
  return useQuery<PatientPriceList>({
    queryKey: ['patient_price_list', clinicId],
    enabled: enabled && !!clinicId,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('patient_price_list')
      if (error) {
        if (notInstalled(error)) throw new PlansNotAvailable()
        throw error
      }
      const r = (data ?? {}) as { services?: unknown; closed?: unknown }
      return {
        services: Array.isArray(r.services) ? (r.services as PublicService[]).filter(s => s && typeof s === 'object' && s.id) : [],
        closed: Array.isArray(r.closed) ? (r.closed as unknown[]).filter((d): d is string => typeof d === 'string') : [],
      }
    },
  })
}

export interface PatientPlans {
  plans: PlanRow[]
  options: OptionRow[]
  items: ItemRow[]
}

const PLAN_COLUMNS = 'id, org_id, patient_id, version, previous_id, status, title, doctor_id, language, prices_valid_until, chosen_option_id, deposit, deposit_invoice_id, note, created_at, updated_at'
const OPTION_COLUMNS = 'id, org_id, plan_id, label, title, subtitle, doctor_recommends, discount_pct, discount_amount, sort'
const ITEM_COLUMNS = 'id, org_id, plan_id, option_id, service_id, names, teeth, arch, material_key, material_names, made_by, partner_org, lab_days, extra_days, shade, shade_later, unit_price, qty, price_override, case_item, lab_note, sort'

export const patientPlansKey = (patientId: string) => ['treatment_plans', patientId] as const

/** One patient's plans, newest first, with their options and items. */
export function usePatientPlans(patientId: string, enabled = true) {
  return useQuery<PatientPlans>({
    queryKey: patientPlansKey(patientId),
    enabled,
    queryFn: async () => {
      const plans = await supabase.from('treatment_plans').select(PLAN_COLUMNS).eq('patient_id', patientId).order('created_at', { ascending: false })
      if (plans.error) {
        if (notInstalled(plans.error)) throw new PlansNotAvailable()
        throw plans.error
      }
      const rows = (plans.data ?? []) as unknown as PlanRow[]
      if (rows.length === 0) return { plans: [], options: [], items: [] }
      const ids = rows.map(p => p.id)
      const [options, items] = await Promise.all([
        supabase.from('treatment_plan_options').select(OPTION_COLUMNS).in('plan_id', ids),
        supabase.from('treatment_plan_items').select(ITEM_COLUMNS).in('plan_id', ids),
      ])
      if (options.error) throw options.error
      if (items.error) throw items.error
      return { plans: rows, options: (options.data ?? []) as unknown as OptionRow[], items: (items.data ?? []) as unknown as ItemRow[] }
    },
  })
}

/** The draft of one saved plan. */
export function draftOf(data: PatientPlans | undefined, planId: string): PlanDraft | null {
  const plan = data?.plans.find(p => p.id === planId)
  return plan ? draftFromRows(plan, data!.options, data!.items) : null
}

/**
 * Save draft: the plan, then its options, then its items, then what was
 * removed (items before options). Each step is checked by the database
 * (RLS, the plan's own clinic, the freeze); a step that fails stops the rest.
 */
export function useSavePlanDraft() {
  const qc = useQueryClient()
  const { clinicId } = useAuth()
  return useMutation({
    mutationFn: async ({ draft, saved }: { draft: PlanDraft; saved: PlanDraft | null }) => {
      if (!clinicId) throw new Error('no clinic')
      const { plan, options, items } = rowsOfDraft(draft, clinicId)
      const p = draft.isNew
        ? await supabase.from('treatment_plans').insert(plan)
        : await supabase.from('treatment_plans').update({ title: plan.title, doctor_id: plan.doctor_id, ...(draft.language ? { language: draft.language } : {}) }).eq('id', draft.id)
      if (p.error) {
        if (notInstalled(p.error)) throw new PlansNotAvailable()
        throw p.error
      }
      if (options.length) {
        // "Doctor recommends" moved: the option losing it is written before the one gaining it (one per plan).
        const ordered = [...options].sort((a, b) => Number(a.doctor_recommends) - Number(b.doctor_recommends))
        const o = await supabase.from('treatment_plan_options').upsert(ordered, { onConflict: 'id' })
        if (o.error) throw o.error
      }
      if (items.length) {
        const i = await supabase.from('treatment_plan_items').upsert(items, { onConflict: 'id' })
        if (i.error) throw i.error
      }
      const keptItems = new Set(items.map(i => i.id))
      const keptOptions = new Set(options.map(o => o.id))
      const goneItems = (saved?.options ?? []).flatMap(o => o.items).map(i => i.id).filter(id => !keptItems.has(id))
      const goneOptions = (saved?.options ?? []).map(o => o.id).filter(id => !keptOptions.has(id))
      if (goneItems.length) {
        const d = await supabase.from('treatment_plan_items').delete().in('id', goneItems)
        if (d.error) throw d.error
      }
      if (goneOptions.length) {
        const d = await supabase.from('treatment_plan_options').delete().in('id', goneOptions)
        if (d.error) throw d.error
      }
    },
    onSettled: (_r, _e, { draft }) => { void qc.invalidateQueries({ queryKey: patientPlansKey(draft.patient_id) }) },
  })
}

/** A draft deleted (a presented plan is kept: the database refuses). */
export function useDeletePlanDraft() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id }: { id: string; patientId: string }) => {
      const { data, error } = await supabase.from('treatment_plans').delete().eq('id', id).select('id')
      if (error) throw error
      if (!data?.length) throw new Error('not deleted')
    },
    onSettled: (_r, _e, { patientId }) => { void qc.invalidateQueries({ queryKey: patientPlansKey(patientId) }) },
  })
}

/**
 * Presenting (sql/175 present_treatment_plan): the `presented` snapshot of
 * what the patient is shown (the lines and totals in the plan's language),
 * the status, the prices' validity and the audit entry `plan_present`.
 */
export function usePresentPlan() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ planId, shown }: { planId: string; patientId: string; shown: unknown }) => {
      const { data, error } = await supabase.rpc('present_treatment_plan', { p_plan: planId, p_shown: shown })
      if (error) {
        if (notInstalled(error)) throw new PlansNotAvailable()
        throw error
      }
      return data as { snapshot: string; sha256: string; prices_valid_until: string | null }
    },
    onSettled: (_r, _e, { patientId }) => { void qc.invalidateQueries({ queryKey: patientPlansKey(patientId) }) },
  })
}

/** The plan's language (the patient's), or the option the patient chose: both plain columns of the plan. */
export function useUpdatePlan() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ planId, patch }: { planId: string; patientId: string; patch: { language?: string; chosen_option_id?: string | null } }) => {
      const { error } = await supabase.from('treatment_plans').update(patch).eq('id', planId)
      if (error) {
        if (notInstalled(error)) throw new PlansNotAvailable()
        throw error
      }
    },
    onSettled: (_r, _e, { patientId }) => { void qc.invalidateQueries({ queryKey: patientPlansKey(patientId) }) },
  })
}
