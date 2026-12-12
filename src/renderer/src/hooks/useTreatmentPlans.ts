/**
 * Treatment plans from the database (sql/174, 175): the patient price list
 * the builder prices from, a patient's plans with their options and items,
 * and saving a draft. RLS decides who sees what (treatment_plans.read /
 * .write); a database without the migrations answers "not available yet",
 * never an error naming a migration.
 */
import { planJobNeedsSetup } from '@shared/plan'
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query'
import type { PublicService } from '@shared/portal/publicService'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { useLicense } from './useLicense'
import type { NewPayment, PayMode, PaymentSchedule, VisitBoard } from '@shared/plan'
import type { PaymentMethod } from '../types/invoice'
import {
  draftFromRows, rowsOfDraft, type ItemRow, type OptionRow, type PlanDraft, type PlanRow,
} from '../components/TreatmentPlan/planDraft'
import {
  paymentRowsOf, rowsOfBoard, type PlanPaymentRow, type PlanStepRow, type PlanVisitRow,
} from '../components/TreatmentPlan/planBoardRows'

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

const PLAN_COLUMNS = 'id, org_id, patient_id, version, previous_id, status, title, doctor_id, language, prices_valid_until, chosen_option_id, pay_mode, deposit, deposit_invoice_id, payment_plan_id, accepted_at, accepted_hash, note, created_at, updated_at'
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
      const askOptions = (cols: string) => supabase.from('treatment_plan_options').select(cols).in('plan_id', ids)
      const askItems = (cols: string) => supabase.from('treatment_plan_items').select(cols).in('plan_id', ids)
      let [options, items] = await Promise.all([
        askOptions(OPTION_COLUMNS + ', discount_reason'),
        askItems(ITEM_COLUMNS + ', lab_cost, shade_incisal, shade_cervical'),
      ])
      // Before sql/199 there is no discount reason; before sql/203 no lab cost of the plan's own; before 204 no incisal or cervical shade.
      if (noColumn(options.error)) options = await askOptions(OPTION_COLUMNS)
      if (noColumn(items.error)) items = await askItems(ITEM_COLUMNS + ', lab_cost')
      if (noColumn(items.error)) items = await askItems(ITEM_COLUMNS)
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
        let i = await supabase.from('treatment_plan_items').upsert(items, { onConflict: 'id' })
        // A database before sql/204, or 203: everything else.
        const before204 = items.map(({ shade_incisal: _i, shade_cervical: _c, ...rest }) => rest)
        if (noColumn(i.error)) i = await supabase.from('treatment_plan_items').upsert(before204, { onConflict: 'id' })
        if (noColumn(i.error)) i = await supabase.from('treatment_plan_items').upsert(before204.map(({ lab_cost: _l, ...rest }) => rest), { onConflict: 'id' })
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

// ── Release 3: visits, payment and accept (sql/177, 178) ─────────────────────

export interface PlanSnapshotRow { id: string; kind: 'presented' | 'accepted'; sha256: string; created_at: string }

export interface PlanBoardData {
  /** The database has sql/193's columns (visit type, "Paid here" %, the wait's unit). */
  extras: boolean
  visits: PlanVisitRow[]
  steps: PlanStepRow[]
  payments: PlanPaymentRow[]
  snapshots: PlanSnapshotRow[]
}

export const planBoardKey = (planId: string) => ['treatment_plan_board', planId] as const

const VISIT_COLUMNS = 'id, org_id, plan_id, option_id, seq, kind, day, start, chair_min, wait_note, visit_id'
const STEP_COLUMNS = 'id, org_id, plan_id, item_id, step_no, title, kind, chair_min, wait_days, wait_lab, plan_visit_id, bills, job_id'
const PAYMENT_COLUMNS = 'id, org_id, plan_id, seq, kind, plan_visit_id, due, amount, deposit_applied, invoice_id'
/** sql/193's columns: asked for first, and left out on a database before it. */
const VISIT_EXTRAS = ', visit_type'
const STEP_EXTRAS = ', pay_pct, wait_unit, wait_n'
/** sql/198's: the online booking fee credited on a row. */
const PAYMENT_EXTRAS = ', fee_applied'
/** A column the database does not have (a database before the migration that adds it). */
export const noColumn = (e: { code?: string } | null | undefined): boolean => !!e && (e.code === '42703' || e.code === 'PGRST204')

/** A plan's visits, steps, schedule and the dates of its snapshots. */
export function usePlanBoardRows(planId: string | null, enabled = true) {
  return useQuery<PlanBoardData>({
    queryKey: planBoardKey(planId ?? ''),
    enabled: enabled && !!planId,
    queryFn: async () => {
      type Rows = { data: unknown[] | null; error: { code?: string; message: string } | null }
      let extras = true
      const ask = (table: string, columns: string, order?: string): Promise<Rows> => {
        const q = supabase.from(table).select(columns).eq('plan_id', planId!)
        return (order ? q.order(order) : q) as unknown as Promise<Rows>
      }
      let [visits, steps, payments, snapshots] = await Promise.all([
        ask('treatment_plan_visits', VISIT_COLUMNS + VISIT_EXTRAS, 'seq'),
        ask('treatment_plan_steps', STEP_COLUMNS + STEP_EXTRAS),
        ask('treatment_plan_payments', PAYMENT_COLUMNS + PAYMENT_EXTRAS, 'seq'),
        ask('treatment_plan_snapshots', 'id, kind, sha256, created_at', 'created_at'),
      ])
      if (noColumn(payments.error)) payments = await ask('treatment_plan_payments', PAYMENT_COLUMNS, 'seq')
      if (noColumn(visits.error) || noColumn(steps.error)) {
        extras = false
        ;[visits, steps] = await Promise.all([ask('treatment_plan_visits', VISIT_COLUMNS, 'seq'), ask('treatment_plan_steps', STEP_COLUMNS)])
      }
      for (const r of [visits, steps, payments, snapshots]) {
        if (r.error) {
          if (notInstalled(r.error)) throw new PlansNotAvailable()
          throw r.error
        }
      }
      return {
        extras,
        visits: (visits.data ?? []) as unknown as PlanVisitRow[],
        steps: (steps.data ?? []) as unknown as PlanStepRow[],
        payments: (payments.data ?? []) as unknown as PlanPaymentRow[],
        snapshots: (snapshots.data ?? []) as unknown as PlanSnapshotRow[],
      }
    },
  })
}

/**
 * Save draft on Visits & payment: the plan's choice, pay mode and deposit;
 * the option's visits, then its steps, then what was removed; the draft
 * schedule replaced. The database checks each (RLS, the option's plan, the
 * freeze); a step that fails stops the rest.
 */
export function useSavePlanBoard() {
  const qc = useQueryClient()
  const { clinicId } = useAuth()
  return useMutation({
    mutationFn: async (a: {
      planId: string; patientId: string; optionId: string; itemIds: string[]
      board: VisitBoard; schedule: PaymentSchedule; payMode: PayMode
      /** null: the deposit moved from the version before, and is not changed here. */
      deposit: number | null
      saved: PlanBoardData | undefined
      waitNote: (visitId: string) => string | null
    }) => {
      if (!clinicId) throw new Error('no clinic')
      const p = await supabase.from('treatment_plans')
        .update({ chosen_option_id: a.optionId, pay_mode: a.payMode, ...(a.deposit !== null ? { deposit: a.deposit } : {}) }).eq('id', a.planId)
      if (p.error) throw p.error
      const { visits, steps } = rowsOfBoard(a.board, { orgId: clinicId, planId: a.planId, optionId: a.optionId }, a.waitNote, a.saved?.extras ?? false)
      if (visits.length) {
        const v = await supabase.from('treatment_plan_visits').upsert(visits, { onConflict: 'id' })
        if (v.error) {
          if (notInstalled(v.error)) throw new PlansNotAvailable()
          throw v.error
        }
      }
      if (steps.length) {
        const s = await supabase.from('treatment_plan_steps').upsert(steps, { onConflict: 'id' })
        if (s.error) throw s.error
      }
      const items = new Set(a.itemIds)
      const keptSteps = new Set(steps.map(s => s.id))
      const keptVisits = new Set(visits.map(v => v.id))
      const goneSteps = (a.saved?.steps ?? []).filter(s => items.has(s.item_id) && !keptSteps.has(s.id)).map(s => s.id)
      const goneVisits = (a.saved?.visits ?? []).filter(v => v.option_id === a.optionId && !keptVisits.has(v.id)).map(v => v.id)
      if (goneSteps.length) {
        const d = await supabase.from('treatment_plan_steps').delete().in('id', goneSteps)
        if (d.error) throw d.error
      }
      if (goneVisits.length) {
        const d = await supabase.from('treatment_plan_visits').delete().in('id', goneVisits)
        if (d.error) throw d.error
      }
      const old = await supabase.from('treatment_plan_payments').delete().eq('plan_id', a.planId)
      if (old.error) throw old.error
      const rows = paymentRowsOf(a.schedule, a.board, { orgId: clinicId, planId: a.planId })
      if (rows.length) {
        const ins = await supabase.from('treatment_plan_payments').insert(rows)
        if (ins.error) throw ins.error
      }
    },
    onSettled: (_r, _e, a) => {
      void qc.invalidateQueries({ queryKey: planBoardKey(a.planId) })
      void qc.invalidateQueries({ queryKey: patientPlansKey(a.patientId) })
    },
  })
}

export interface AcceptResult {
  sha256: string
  visits_booked: number
  deposit_invoice: string | null
  deposit_number: string | null
  deposit_paid: boolean
  deposit_moved: boolean
  payment_plan: string | null
  old_visits: { id: string; algus: string }[]
  /** sql/198: the online booking fee credited against the first payment; absent before it. */
  booking_fee?: number
}

function afterPlanChange(qc: ReturnType<typeof useQueryClient>, planId: string, patientId: string): void {
  void qc.invalidateQueries({ queryKey: planBoardKey(planId) })
  void qc.invalidateQueries({ queryKey: patientPlansKey(patientId) })
  void qc.invalidateQueries({ queryKey: ['visits'] })
  void qc.invalidateQueries({ queryKey: ['invoices'] })
  void qc.invalidateQueries({ queryKey: ['payments'] })
  void qc.invalidateQueries({ queryKey: ['payment_plans'] })
  void qc.invalidateQueries({ queryKey: ['treatment_plan_invoices'] })
}

/** Accept (sql/178 accept_treatment_plan): called right after a fresh code (FreshCodeDialog). */
export function useAcceptPlan() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (a: { planId: string; patientId: string; optionId: string; payMode: PayMode; depositMethod: PaymentMethod | null; agreed: boolean }) => {
      const { data, error } = await supabase.rpc('accept_treatment_plan', {
        p_plan: a.planId, p_option: a.optionId, p_pay_mode: a.payMode, p_deposit_method: a.depositMethod, p_agreed: a.agreed,
      })
      if (error) {
        if (notInstalled(error)) throw new PlansNotAvailable()
        throw error
      }
      return data as AcceptResult
    },
    onSettled: (_r, _e, a) => afterPlanChange(qc, a.planId, a.patientId),
  })
}

/** "New version" (sql/178 new_treatment_plan_version): the draft's id (an open one is returned again). */
export function useNewPlanVersion() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (a: { planId: string; patientId: string }) => {
      const { data, error } = await supabase.rpc('new_treatment_plan_version', { p_plan: a.planId })
      if (error) {
        if (notInstalled(error)) throw new PlansNotAvailable()
        throw error
      }
      return data as string
    },
    onSettled: (_r, _e, a) => { void qc.invalidateQueries({ queryKey: patientPlansKey(a.patientId) }) },
  })
}

/**
 * The online booking fee (Montonio) this patient paid for visit 1 of one of
 * the option's treatments, not credited to another plan yet (sql/198, D2):
 * accepting credits it against the first payment. Null: none, or a database
 * before 198.
 */
export function usePlanBookingFee(planId: string | null, optionId: string | null, enabled = true) {
  return useQuery<{ amount: number; paidAt: string | null; serviceId: string | null } | null>({
    queryKey: ['plan_booking_fee', planId, optionId],
    enabled: enabled && !!planId && !!optionId,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('plan_booking_fee', { p_plan: planId, p_option: optionId })
      if (error || !data || typeof data !== 'object') return null
      const d = data as { amount?: unknown; paid_at?: unknown; service_id?: unknown }
      const amount = Number(d.amount)
      return Number.isFinite(amount) && amount > 0
        ? { amount, paidAt: typeof d.paid_at === 'string' ? d.paid_at : null, serviceId: typeof d.service_id === 'string' ? d.service_id : null }
        : null
    },
  })
}

/** "Cancel plan" (sql/178 cancel_treatment_plan): its booked visits, listed for the user. */
export function useCancelPlan() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (a: { planId: string; patientId: string; reason: string }) => {
      const { data, error } = await supabase.rpc('cancel_treatment_plan', { p_plan: a.planId, p_reason: a.reason })
      if (error) {
        if (notInstalled(error)) throw new PlansNotAvailable()
        throw error
      }
      return data as { visits: { id: string; algus: string }[]; deposit_invoice: string | null }
    },
    onSettled: (_r, _e, a) => afterPlanChange(qc, a.planId, a.patientId),
  })
}

/** "Invoice this visit" (sql/178 invoice_plan_payment): a draft invoice, the deposit taken off where it was. */
export function useInvoicePlanPayment() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (a: { paymentId: string; planId: string; patientId: string }) => {
      const { data, error } = await supabase.rpc('invoice_plan_payment', { p_payment: a.paymentId })
      if (error) throw error
      return data as string
    },
    onSettled: (_r, _e, a) => afterPlanChange(qc, a.planId, a.patientId),
  })
}

/** D3 (sql/194): what is not invoiced yet of an accepted plan, as new rows that add up to the same. */
export function useReschedulePlan() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (a: { planId: string; patientId: string; rows: readonly NewPayment[]; reason: string | null }) => {
      const { data, error } = await supabase.rpc('reschedule_plan_payments', { p_plan: a.planId, p_rows: a.rows, p_reason: a.reason })
      if (error) {
        if (error.code === 'PGRST202' || error.code === '42883') throw new PlansNotAvailable()
        throw error
      }
      return data as number
    },
    onSettled: (_r, _e, a) => afterPlanChange(qc, a.planId, a.patientId),
  })
}

/** The plan's invoices' numbers and states: only for payments.read (RLS); everyone else gets none. */
export function usePlanInvoices(ids: readonly string[]) {
  const key = [...new Set(ids)].sort()
  return useQuery<{ id: string; number: string; status: string }[]>({
    queryKey: ['treatment_plan_invoices', ...key],
    enabled: key.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase.from('invoices').select('id, number, status').in('id', key)
      if (error) return []
      return (data ?? []) as { id: string; number: string; status: string }[]
    },
  })
}

/** Booked visits the user chose to cancel after a new version or a cancelled plan (visits.write). */
export function useCancelBookedVisits() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (ids: string[]) => {
      const { data, error } = await supabase.from('visits').update({ staatus: 'tuhistatud', updated_at: new Date().toISOString() }).in('id', ids).select('id')
      if (error) throw error
      if ((data ?? []).length !== ids.length) throw new Error('not cancelled')
    },
    onSettled: () => { void qc.invalidateQueries({ queryKey: ['visits'] }) },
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

/**
 * "Make jobs" at the scan visit (8.4): after Add Job has made the job, its id
 * is written to the group's steps (sql/177 link_plan_job: an accepted plan,
 * the plan's own patient's job of the same clinic).
 */
export function useLinkPlanJob() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ stepIds, jobId }: { stepIds: string[]; jobId: string; planId: string }) => {
      const { error } = await supabase.rpc('link_plan_job', { p_step_ids: stepIds, p_job: jobId })
      if (error) {
        if (notInstalled(error)) throw new PlansNotAvailable()
        throw error
      }
    },
    onSettled: (_r, _e, { planId }) => {
      void qc.invalidateQueries({ queryKey: planBoardKey(planId) })
      void qc.invalidateQueries({ queryKey: ['plan_job_codes'] })
    },
  })
}

/** The job numbers of the jobs made from a plan ("-> Job 2026-0142"); a job the person cannot read has none. */
export function usePlanJobCodes(ids: readonly string[]) {
  const key = [...new Set(ids)].sort()
  return useQuery<Map<string, string>>({
    queryKey: ['plan_job_codes', key],
    enabled: key.length > 0,
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('jobs').select('id, job_code').in('id', key)
      if (error) return new Map()
      return new Map((data ?? []).map(j => [j.id as string, (j.job_code as string | null) ?? '']))
    },
  })
}

export interface PlanJobLink { plan_id: string; version: number; patient_id: string }

/**
 * T5 (sql/200): the jobs made from this clinic's treatment plans, by job, for
 * the board's "From treatment plans · needs setup" and the job page's price
 * block. Empty before sql/200, or for someone who may not read jobs.
 */
export function usePlanJobs(enabled = true) {
  // Without the treatment_plans module neither the board's list nor the job page's plan note shows.
  const { moduleOn } = useLicense()
  return useQuery<Map<string, PlanJobLink>>({
    queryKey: ['plan_jobs'],
    enabled: enabled && moduleOn('treatment_plans'),
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('plan_jobs')
      if (error || !Array.isArray(data)) return new Map()
      return new Map((data as (PlanJobLink & { job_id: string })[]).map(r => [r.job_id, { plan_id: r.plan_id, version: Number(r.version), patient_id: r.patient_id }]))
    },
  })
}

export interface PlanJobDetail { id: string; job_code: string | null; too: string | null; hambad: string | null; assigned_to: string | null; valmis_aeg: string | null; varv: string | null; materjal: string | null }

/** T5: the plan's jobs as the Accept screen lists them, with what each still needs. */
export function usePlanJobDetails(ids: readonly string[]) {
  const key = [...new Set(ids)].sort()
  return useQuery<PlanJobDetail[]>({
    queryKey: ['plan_job_details', key],
    enabled: key.length > 0,
    staleTime: 10_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('jobs').select('id, job_code, too, hambad, assigned_to, valmis_aeg, varv, materjal').in('id', key)
      if (error) return []
      return (data ?? []) as PlanJobDetail[]
    },
  })
}

/**
 * T5: how many open jobs made from treatment plans still need setup (no
 * person, due date or shade), for the sidebar's badge on Jobs.
 */
export function usePlanJobsNeedingSetup(doneStage: string | null, enabled = true) {
  const links = usePlanJobs(enabled)
  const ids = [...(links.data?.keys() ?? [])].sort()
  return useQuery<number>({
    queryKey: ['plan_jobs_setup', ids, doneStage],
    enabled: enabled && ids.length > 0,
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('jobs').select('id, status, assigned_to, valmis_aeg, varv, materjal').in('id', ids)
      if (error || !data) return 0
      return (data as { status: string; assigned_to: string | null; valmis_aeg: string | null; varv: string | null; materjal: string | null }[])
        .filter(j => j.status !== doneStage && planJobNeedsSetup(j)).length
    },
  })
}
