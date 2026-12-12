/**
 * "Export for the patient" (spec, Phase 1 Files: a PDF — patient, jobs,
 * treatment plans — and a ZIP of their files; the download is logged).
 *
 * Only this patient's records, by id (patientExportData: the privacy bug of
 * 2026-12-01, when the PDF listed the clinic's whole job list). It takes no
 * job list from the screen: it fetches its own, filtered by the patient's id,
 * and filters again by id before anything is written.
 *
 * The document is the PATIENT's, so it is written in the clinic's own default
 * language, not whichever language the person at the keyboard reads (spec:
 * language and country rules are separate; DECISIONS.md D8). Treatment plans
 * are in it (docs/PLAN-TREATMENT-PLAN.md 10) for someone with
 * treatment_plans.read: drafts marked, never who makes the work, a lab price
 * or a lab note (the items are fetched without those columns). The health
 * notes (patient_health, sql/179) for someone with patients.health; for anyone
 * else the database gives none, and the copy says they are left out. The
 * consent history (patient_consents, sql/180), the patient's sex, language
 * and preferred doctor (sql/181) and each visit's teeth (sql/182) where the
 * database has them. The patient's own files (patient_files, sql/183): listed
 * in the document and put in the ZIP (files/patient/...), each fetched
 * through file-link like a job's file, so each has its own audit entry under
 * the patient. The tooth history (tooth_history, sql/184): every entry and
 * correction, never who wrote it.
 * sql/test/patientTablesInCopy.test.ts fails for a table about a patient that
 * this copy neither reads nor exempts with a reason.
 *
 * `patient_export` writes the single audit row and grants every file for two
 * minutes; the files are fetched with those grants and zipped with the PDF.
 */
import { useState } from 'react'
import { format } from 'date-fns'
import { PackageOpen, Loader2 } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { makeZip, type ZipEntry } from '../../lib/zip'
import { useAuth } from '../../context/AuthContext'
import type { Patient, PatientHealth } from '../../types/patient'
import { fetchPatientHealth, healthAccess, healthTableMissing, readHealthRow } from '../../lib/patientHealth'
import { CONSENT_COLUMNS, consentsTableMissing, type PatientConsent } from '../../lib/patientConsents'
import { TOOTH_HISTORY_COLUMNS, toothHistoryMissing, type ToothHistoryRow } from '../../lib/toothHistory'
import { patientFilesMissing } from '../../lib/patientFiles'
import type { PermissionKey } from '@shared/permissions'
import type { Job } from '../../types/job'
import type { Visit } from '../../types/visit'
import type { InvoiceFull, Payment } from '../../types/invoice'
import { usePermissions } from '../../hooks/usePermissions'
import { usePipeline } from '../../context/PipelineContext'
import {
  NO_PLANS, exportDocument, ownRecords, type ExportFile, type ExportPatientFile, type ExportPlan, type ExportPlanItem, type ExportPlanOption, type ExportPlanPayment,
  type ExportPlans, type ExportPlanSnapshot, type ExportPlanVisit, type ExportRecords, type ExportShare,
} from './patientExportData'
import { describeError } from './errors'
import { t } from '@/lib/i18n'
import type { Lang } from '@shared/i18n'
import { fileDownloadUrl, patientFileUrl } from '../../lib/fileLink'

export function PatientExport({ patient }: { patient: Patient }) {
  const { clinic } = useAuth()
  const perms = usePermissions()
  const money = perms.can('payments.read')
  const canPlans = perms.can('treatment_plans.read')
  const { stageMap } = usePipeline()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run() {
    setBusy(true)
    setError(null)
    try {
      // The audit row first (patient_export writes it and grants the files), then this patient's records by id.
      const { data, error: err } = await supabase.rpc('patient_export', { p_patient: patient.id })
      if (err) throw err
      const rawFiles = (data ?? []) as ExportFile[]
      const health = await fetchHealth(patient.id, perms.can)
      const consents = await fetchConsents(patient.id)
      const preferredDoctorName = await fetchDoctorName(patient.preferred_doctor_id)
      const patientFiles = await fetchPatientFiles(patient.id)
      const toothHistory = await fetchToothHistory(patient.id)
      const records = ownRecords(patient.id, { ...(await fetchOwn(patient.id, money, canPlans)), files: rawFiles, health: health.health, consents, patientFiles, toothHistory })
      const files = records.files
      const entries: ZipEntry[] = []
      for (const f of files) {
        // Each file through file-link (F6): the server signs, for a minute.
        const res = await fetch(await fileDownloadUrl(f.file_id, f.file_name))
        if (!res.ok) throw new Error(`${res.status}`)
        entries.push({ name: `files/${f.file_name}`, data: new Uint8Array(await res.arrayBuffer()) })
      }
      for (const f of records.patientFiles ?? []) {
        // The patient's own files (sql/183): file-link too, each with its audit entry under the patient.
        const res = await fetch(await patientFileUrl(f.id))
        if (!res.ok) throw new Error(`${res.status}`)
        entries.push({ name: `files/patient/${f.file_name}`, data: new Uint8Array(await res.arrayBuffer()) })
      }
      const lang: Lang = clinic?.default_language ?? 'et'
      const html = exportDocument(patient, records, {
        lang, clinicName: clinic?.name ?? '', money, plans: canPlans, health: health.allowed, preferredDoctorName, stageLabel: k => stageMap[k]?.label ?? k,
      })
      const base = `${patient.nimi} ${format(new Date(), 'yyyy-MM-dd')}`.replace(/[\\/:*?"<>|]/g, '')
      const pdf = await window.wivo?.htmlToPdf?.(html)
      entries.unshift(pdf
        ? { name: `${base}.pdf`, data: pdf }
        : { name: `${base}.html`, data: new TextEncoder().encode(html) }) // no Electron (dev in a browser)

      const zip = makeZip(entries)
      const url = URL.createObjectURL(new Blob([new Uint8Array(zip)], { type: 'application/zip' }))
      const a = document.createElement('a')
      a.href = url
      a.download = `Wivo ${base}.zip`
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
    } catch (e) {
      setError(describeError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="card p-4 flex items-center gap-3">
      <button type="button" onClick={run} disabled={busy}
        className="btn-ghost text-xs border border-ink-faint/30 flex items-center gap-1.5 disabled:opacity-50">
        {busy ? <Loader2 size={12} className="animate-spin" aria-hidden="true" /> : <PackageOpen size={12} aria-hidden="true" />}
        {t('patients.exportForPatient')}
      </button>
      <span className="text-[11px] text-ink-muted">{t('patients.exportHelp')}</span>
      {error && <span role="alert" className="text-xs text-rose-500">{error}</span>}
    </div>
  )
}

/**
 * The patient's own rows, each query filtered by the patient's id on the
 * server (RLS keeps it to the clinic). Prices, invoices and payments only for
 * payments.read. A partner lab's name for the jobs it makes, never its price.
 */
async function fetchOwn(patientId: string, money: boolean, canPlans: boolean): Promise<Omit<ExportRecords, 'files'>> {
  const rows = async <T,>(q: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> => {
    const { data, error } = await q
    if (error) throw error
    return (data ?? []) as T[]
  }
  const [jobs, visits, invoices] = await Promise.all([
    rows<Job>(supabase.from('jobs').select('*').eq('patient_id', patientId)),
    rows<Visit>(supabase.from('visits').select('*').eq('patient_id', patientId)),
    money ? rows<InvoiceFull>(supabase.from('invoices').select('*, lines:invoice_lines(*), payments(*)').eq('patient_id', patientId)) : Promise.resolve([] as InvoiceFull[]),
  ])
  const own = jobs.filter(j => j.patient_id === patientId)
  const ids = own.map(j => j.id)
  const payments = money && ids.length ? await rows<Payment>(supabase.from('payments').select('*').in('job_id', ids)) : []
  let shares: ExportShare[] = []
  if (ids.length) {
    // Not installed, or no partners: every job is the clinic's own.
    const s = await supabase.from('job_share').select('job_id, partner_org').in('job_id', ids)
    const orgs = s.error || !s.data?.length ? null : await supabase.rpc('partner_orgs')
    const name = new Map(((orgs?.data ?? []) as { org_id: string; name: string }[]).map(o => [o.org_id, o.name]))
    shares = ((s.data ?? []) as { job_id: string; partner_org: string }[])
      .flatMap(x => (name.get(x.partner_org) ? [{ job_id: x.job_id, partner_name: name.get(x.partner_org)! }] : []))
  }
  return { jobs: own, visits, invoices, payments, shares, plans: canPlans ? await fetchPlans(patientId) : NO_PLANS }
}

/**
 * The health notes (sql/179), by the patient's id: for patients.health only
 * (the database gives nobody else a row). Before sql/179 they are still on
 * patients, for patients.read, as before.
 */
async function fetchHealth(patientId: string, can: (p: PermissionKey) => boolean): Promise<{ allowed: boolean; health: PatientHealth | null }> {
  // from('patient_health'), with sql/181's anticoagulants and smoker where they exist (lib/patientHealth readHealthRow).
  const { data, error } = await readHealthRow(patientId)
  if (error && !healthTableMissing(error)) throw error
  const legacy = !!error
  if (!healthAccess(can, legacy).see) return { allowed: false, health: null }
  if (!legacy) return { allowed: true, health: (data as PatientHealth | null) ?? null }
  return { allowed: true, health: (await fetchPatientHealth(patientId)).health }
}

/** The patient's consent history (sql/180), by the patient's id; none before 180. */
async function fetchConsents(patientId: string): Promise<PatientConsent[]> {
  const { data, error } = await supabase.from('patient_consents').select(CONSENT_COLUMNS).eq('patient_id', patientId)
  if (error && consentsTableMissing(error)) return []
  if (error) throw error
  return (data ?? []) as PatientConsent[]
}

/** The patient's own stored files (sql/183), by the patient's id; none before 183. Never the storage path. */
async function fetchPatientFiles(patientId: string): Promise<ExportPatientFile[]> {
  const { data, error } = await supabase.from('patient_files').select('id, patient_id, kind, teeth, taken_on, file_name, uploaded_at')
    .eq('patient_id', patientId).is('deleted_at', null).not('completed_at', 'is', null)
  if (error && patientFilesMissing(error)) return []
  if (error) throw error
  return (data ?? []) as ExportPatientFile[]
}

/** The tooth history (sql/184), by the patient's id; none before 184. */
async function fetchToothHistory(patientId: string): Promise<ToothHistoryRow[]> {
  const { data, error } = await supabase.from('tooth_history').select(TOOTH_HISTORY_COLUMNS).eq('patient_id', patientId)
  if (error && toothHistoryMissing(error)) return []
  if (error) throw error
  return (data ?? []) as ToothHistoryRow[]
}

/** The preferred doctor's name (sql/181): a member of the clinic, by id. */
async function fetchDoctorName(id: string | null | undefined): Promise<string | null> {
  if (!id) return null
  const { data } = await supabase.from('profiles').select('id, full_name').eq('id', id).maybeSingle()
  return (data as { full_name: string | null } | null)?.full_name ?? null
}

/** The plan's items, without who makes them, the lab's days, the lab note or the case for the lab. */
export const PLAN_ITEM_EXPORT_COLUMNS = 'id, plan_id, option_id, service_id, names, teeth, arch, material_key, material_names, shade, shade_later, unit_price, qty, price_override, sort'

/**
 * The patient's treatment plans (docs/PLAN-TREATMENT-PLAN.md 10), by the
 * patient's id; their options, items, snapshots (date and hash only) and,
 * once they exist (release 3), visits and payment schedule. A database
 * without plans has none to give.
 */
async function fetchPlans(patientId: string): Promise<ExportPlans> {
  const missing = (e: { code?: string } | null) => !!e && (e.code === 'PGRST205' || e.code === '42P01' || e.code === 'PGRST202')
  const plans = await supabase.from('treatment_plans')
    .select('id, patient_id, version, status, title, doctor_id, prices_valid_until, chosen_option_id, deposit, accepted_at, note, created_at')
    .eq('patient_id', patientId)
  if (missing(plans.error)) return NO_PLANS
  if (plans.error) throw plans.error
  const rows = ((plans.data ?? []) as (Omit<ExportPlan, 'doctor_name'> & { doctor_id: string | null })[]).filter(p => p.patient_id === patientId)
  if (!rows.length) return NO_PLANS
  const ids = rows.map(p => p.id)
  const list = async <T,>(q: PromiseLike<{ data: unknown; error: { code?: string; message: string } | null }>, optional = false): Promise<T[]> => {
    const { data, error } = await q
    if (error && optional && missing(error)) return []
    if (error) throw error
    return (data ?? []) as T[]
  }
  const doctors = [...new Set(rows.map(p => p.doctor_id).filter((x): x is string => !!x))]
  const [options, items, snapshots, visits, payments, names] = await Promise.all([
    list<ExportPlanOption>(supabase.from('treatment_plan_options').select('id, plan_id, label, title, subtitle, doctor_recommends, discount_pct, discount_amount, sort').in('plan_id', ids)),
    list<ExportPlanItem>(supabase.from('treatment_plan_items').select(PLAN_ITEM_EXPORT_COLUMNS).in('plan_id', ids)),
    list<ExportPlanSnapshot>(supabase.from('treatment_plan_snapshots').select('id, plan_id, kind, sha256, created_at').in('plan_id', ids)),
    // Release 3's tables: not there yet on every database.
    list<ExportPlanVisit>(supabase.from('treatment_plan_visits').select('id, plan_id, seq, kind, day, start, chair_min').in('plan_id', ids), true),
    list<ExportPlanPayment>(supabase.from('treatment_plan_payments').select('id, plan_id, seq, kind, due, amount').in('plan_id', ids), true),
    doctors.length ? list<{ id: string; full_name: string | null }>(supabase.from('profiles').select('id, full_name').in('id', doctors)) : Promise.resolve([]),
  ])
  const doctorName = new Map(names.map(n => [n.id, n.full_name]))
  return {
    plans: rows.map(({ doctor_id, ...p }) => ({ ...p, doctor_name: doctor_id ? doctorName.get(doctor_id) ?? null : null })),
    options, items, snapshots, visits, payments,
  }
}
