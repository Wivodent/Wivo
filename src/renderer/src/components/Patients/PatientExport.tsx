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
 * arrive in Phase 4; until then the PDF covers the record and the jobs.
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
import type { Patient } from '../../types/patient'
import type { Job } from '../../types/job'
import type { Visit } from '../../types/visit'
import type { InvoiceFull, Payment } from '../../types/invoice'
import { usePermissions } from '../../hooks/usePermissions'
import { usePipeline } from '../../context/PipelineContext'
import { exportDocument, ownRecords, type ExportFile, type ExportRecords, type ExportShare } from './patientExportData'
import { describeError } from './errors'
import { t } from '@/lib/i18n'
import type { Lang } from '@shared/i18n'
import { fileDownloadUrl } from '../../lib/fileLink'

export function PatientExport({ patient }: { patient: Patient }) {
  const { clinic } = useAuth()
  const money = usePermissions().can('payments.read')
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
      const records = ownRecords(patient.id, { ...(await fetchOwn(patient.id, money)), files: rawFiles })
      const files = records.files
      const entries: ZipEntry[] = []
      for (const f of files) {
        // Each file through file-link (F6): the server signs, for a minute.
        const res = await fetch(await fileDownloadUrl(f.file_id, f.file_name))
        if (!res.ok) throw new Error(`${res.status}`)
        entries.push({ name: `files/${f.file_name}`, data: new Uint8Array(await res.arrayBuffer()) })
      }
      const lang: Lang = clinic?.default_language ?? 'et'
      const html = exportDocument(patient, records, { lang, clinicName: clinic?.name ?? '', money, stageLabel: k => stageMap[k]?.label ?? k })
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
async function fetchOwn(patientId: string, money: boolean): Promise<Omit<ExportRecords, 'files'>> {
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
  return { jobs: own, visits, invoices, payments, shares }
}
