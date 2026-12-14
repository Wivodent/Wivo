import { useMemo, useState } from 'react'
import {
  Search, Loader2, Wand2, ShieldAlert, X, SlidersHorizontal, ChevronRight, Download
} from 'lucide-react'
import { format, parseISO, isValid } from 'date-fns'
import type { Job } from '../../types/job'
import type { Patient } from '../../types/patient'
import { jobsForPatient, patientStats } from './derive'
import { usePayments, useInvoices } from '../../hooks/useInvoices'
import { usePermissions } from '../../hooks/usePermissions'
import { PATIENT_MARKETING_COLUMNS } from '../../lib/exports'
import { auditedCsvExport } from '../../lib/exportAudit'
import { mayMarket } from '../../types/patient'
import { PageHeader } from '../ui/PageHeader'
import { t } from '@/lib/i18n'

export type SortKey = 'nimi' | 'tood' | 'viimane' | 'tasumata'

interface PatientSearchPageProps {
  patients: Patient[]
  jobs: Job[]
  loading: boolean
  search: string
  onSearchChange: (v: string) => void
  onSelect: (id: string) => void
  /** A new patient is being made (the top bar's New patient). */
  creating: boolean
  unlinkedCount: number
  onBackfill: () => void
  backfilling: boolean
  backfillMsg: string | null
  actionError: string | null
  onDismissError: () => void
}

// Row shape the table renders — stats are computed once per patient here rather
// than inside the row, so sorting and filtering read the same numbers the row shows.
interface Row {
  patient: Patient
  jobCount: number
  totalTeeth: number
  totalInvoiced: number
  unpaidTotal: number
  latestJobDate: string | null
}

export function PatientSearchPage({
  patients, jobs, loading, search, onSearchChange, onSelect, creating,
  unlinkedCount, onBackfill, backfilling, backfillMsg, actionError, onDismissError
}: PatientSearchPageProps) {
  // The "tasumata" column and the "only unpaid" filter used to go by the legacy
  // `makstud` flag alone — patientStats was called with no payments at all — so
  // a patient who had paid in instalments, or through an invoice, still showed
  // the full price owed and stayed in the unpaid filter.
  const { data: payments = [] } = usePayments()
  const { data: invoices = [] } = useInvoices()
  // Who may lawfully be sent marketing: consent given AND an address to send to.
  // One predicate (`mayMarket`), so the count on the button and the rows in the
  // file can never be two different answers.
  const marketable = useMemo(() => patients.filter(mayMarket), [patients])
  const [arstFilter, setArstFilter] = useState('')
  const [kliinikFilter, setKliinikFilter] = useState('')
  const [onlyUnpaid, setOnlyUnpaid] = useState(false)
  // Invoiced and unpaid: payments.read only (sql/102).
  const money = usePermissions().can('payments.read')
  const [onlyWithoutJobs, setOnlyWithoutJobs] = useState(false)
  const [sortKey, setSortKey] = useState<SortKey>('nimi')

  const rows = useMemo<Row[]>(() => patients.map(p => {
    const pj = jobsForPatient(jobs, p)
    const s = patientStats(pj, payments, invoices)
    return {
      patient: p,
      jobCount: s.jobCount,
      totalTeeth: s.totalTeeth,
      totalInvoiced: s.totalInvoiced,
      unpaidTotal: s.unpaidTotal,
      latestJobDate: s.latestJobDate
    }
  }), [patients, jobs, payments, invoices])

  // Filter dropdown options come from the data itself — there is no doctor or
  // clinic registry, they are free text on the patient record.
  const arstOptions = useMemo(
    () => [...new Set(patients.map(p => p.arst?.trim()).filter(Boolean) as string[])].sort(),
    [patients]
  )
  const kliinikOptions = useMemo(
    () => [...new Set(patients.map(p => p.kliinik?.trim()).filter(Boolean) as string[])].sort(),
    [patients]
  )

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    let out = rows.filter(r => {
      const p = r.patient
      if (q && !(
        p.nimi.toLowerCase().includes(q) ||
        (p.arst ?? '').toLowerCase().includes(q) ||
        (p.kliinik ?? '').toLowerCase().includes(q) ||
        (p.telefon ?? '').toLowerCase().includes(q) ||
        (p.email ?? '').toLowerCase().includes(q)
      )) return false
      if (arstFilter && (p.arst ?? '').trim() !== arstFilter) return false
      if (kliinikFilter && (p.kliinik ?? '').trim() !== kliinikFilter) return false
      if (onlyUnpaid && r.unpaidTotal <= 0) return false
      if (onlyWithoutJobs && r.jobCount > 0) return false
      return true
    })
    out = [...out].sort((a, b) => {
      switch (sortKey) {
        case 'tood':     return b.jobCount - a.jobCount
        case 'tasumata': return b.unpaidTotal - a.unpaidTotal
        // Nulls last — a patient with no jobs has no "latest" to compare
        case 'viimane':  return (b.latestJobDate ?? '').localeCompare(a.latestJobDate ?? '')
        default:         return a.patient.nimi.localeCompare(b.patient.nimi, 'et')
      }
    })
    return out
  }, [rows, search, arstFilter, kliinikFilter, onlyUnpaid, onlyWithoutJobs, sortKey])

  const filtersActive =
    !!arstFilter || !!kliinikFilter || onlyUnpaid || onlyWithoutJobs || !!search.trim()

  function clearFilters() {
    setArstFilter(''); setKliinikFilter(''); setOnlyUnpaid(false); setOnlyWithoutJobs(false)
    onSearchChange('')
  }

  return (
    <div className="flex-1 overflow-y-auto px-7 pt-6 pb-7 space-y-4">
      {/* ─── The page's header (the 2026 look, 06): the count; New patient is in the top bar ── */}
      <PageHeader
        title={t('sidebar.patients')}
        subtitle={<>
          {t('patients.patientPatients', { visible, visibleCount: visible.length })}
          {visible.length !== patients.length && t('patients.total', { patientsCount: patients.length })}
        </>}
        actions={<>
          {creating && <Loader2 size={18} className="animate-spin text-page-ink" aria-label={t('patients.newPatient')} />}
          {/* Only those who may be contacted, and it says how many it left out.
              A button that quietly exported everyone would hand the clinic a list
              it is not allowed to use, with nothing on screen saying so. */}
          <button
            onClick={() => void auditedCsvExport('patient_contacts', 'turunduskontaktid', marketable, PATIENT_MARKETING_COLUMNS)}
            disabled={marketable.length === 0}
            title={
              marketable.length === 0
                ? t('patients.noPatientHasGivenMarketingConsent')
                : t('patients.leftOutContactContacts', { marketable, patients, marketableCount: marketable.length, value: patients.length - marketable.length })
            }
            className="btn-on-page h-11 rounded-xl px-4 flex-shrink-0 disabled:opacity-40"
          >
            <Download size={15} />
            {t('patients.marketingContacts')} ({marketable.length})
          </button>
        </>}
      />

      {unlinkedCount > 0 && (
        <button
          onClick={onBackfill}
          disabled={backfilling}
          className="btn-on-page text-xs border-dashed"
          title={t('patients.oldJobsHelp')}
        >
          {backfilling ? <Loader2 size={13} className="animate-spin" /> : <Wand2 size={13} />}
          {t('patients.oldJobsButton', { n: unlinkedCount })}
        </button>
      )}
      {backfillMsg && <p className="text-xs text-page-ink font-medium">{backfillMsg}</p>}

      {actionError && (
        <div className="flex items-start gap-2 rounded-lg bg-red-50 border border-red-200 p-3">
          <ShieldAlert size={14} className="text-red-500 flex-shrink-0 mt-0.5" />
          <div className="min-w-0 flex-1">
            <p className="text-xs text-red-800 font-medium break-words">{actionError}</p>
          </div>
          <button onClick={onDismissError} className="text-[10px] text-red-600 underline flex-shrink-0">{t('patients.close')}</button>
        </div>
      )}

      {/* ─── Results: the search and the filters in the card's top row (06) ─ */}
      <div className="card rounded-panel overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 px-4 py-3">
          <div className="relative flex-1 min-w-[240px] max-w-xl">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
            <input
              value={search}
              onChange={e => onSearchChange(e.target.value)}
              placeholder={t('patients.searchByNameDentistClinicPhone')}
              autoFocus
              className="input pl-10 py-2.5 text-sm rounded-xl"
            />
            {search.trim() && (
              <button
                onClick={() => onSearchChange('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink"
                title={t('patients.clear')}
              >
                <X size={14} />
              </button>
            )}
          </div>

          <span className="sr-only">{t('patients.filters')}</span>
          <select value={arstFilter} onChange={e => setArstFilter(e.target.value)} className="input py-2 text-sm w-auto rounded-xl" aria-label={t('patients.allDentists')}>
            <option value="">{t('patients.allDentists')}</option>
            {arstOptions.map(a => <option key={a} value={a}>{a}</option>)}
          </select>

          <select value={kliinikFilter} onChange={e => setKliinikFilter(e.target.value)} className="input py-2 text-sm w-auto rounded-xl" aria-label={t('patients.allClinics')}>
            <option value="">{t('patients.allClinics')}</option>
            {kliinikOptions.map(k => <option key={k} value={k}>{k}</option>)}
          </select>

          {money && <Toggle active={onlyUnpaid} onClick={() => setOnlyUnpaid(v => !v)} label={t('patients.unpaidOnly')} />}
          <Toggle active={onlyWithoutJobs} onClick={() => setOnlyWithoutJobs(v => !v)} label={t('patients.withoutJobs')} />

          <div className="ml-auto flex items-center gap-2">
            <SlidersHorizontal size={14} className="text-ink-muted" aria-hidden="true" />
            <select value={sortKey} onChange={e => setSortKey(e.target.value as SortKey)} className="input py-2 text-sm w-auto rounded-xl">
              <option value="nimi">{t('patients.sortName')}</option>
              <option value="tood">{t('patients.sortTotalJobs')}</option>
              <option value="viimane">{t('patients.sortLatestJob')}</option>
              {money && <option value="tasumata">{t('patients.sortUnpaid')}</option>}
            </select>
            {filtersActive && (
              <button onClick={clearFilters} className="btn-ghost text-xs">
                <X size={12} />
                {t('patients.clear')}
              </button>
            )}
          </div>
        </div>

        {loading && <p className="p-6 text-sm text-ink-muted">{t('patients.loading')}</p>}

        {!loading && visible.length === 0 && (
          <div className="p-6 space-y-2">
            <p className="text-sm text-ink-muted">
              {patients.length === 0 ? t('patients.noPatientsYet') : t('patients.noPatientsMatchTheFilters')}
            </p>
            {patients.length === 0 && unlinkedCount > 0 && (
              <p className="text-xs text-ink-faint leading-relaxed">
                {t('patients.youHaveWithPatientNamesClick', { unlinkedCount })}
              </p>
            )}
          </div>
        )}

        {!loading && visible.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="tbl-head text-left">
                  <th className="px-4 py-2.5">{t('patients.patient2')}</th>
                  <th className="px-4 py-2.5">{t('patients.dentistClinic')}</th>
                  <th className="px-4 py-2.5 text-right">{t('patients.jobs')}</th>
                  <th className="px-4 py-2.5 text-right">{t('patients.teeth')}</th>
                  <th className="px-4 py-2.5">{t('patients.latestJob')}</th>
                  {money && <th className="px-4 py-2 text-right">{t('patients.invoiced')}</th>}
                  {money && <th className="px-4 py-2 text-right">{t('patients.unpaid')}</th>}
                  <th className="px-4 py-2 w-8" />
                </tr>
              </thead>
              <tbody>
                {visible.map(r => {
                  const d = r.latestJobDate ? parseISO(r.latestJobDate) : null
                  return (
                    <tr
                      key={r.patient.id}
                      onClick={() => onSelect(r.patient.id)}
                      className="tbl-row cursor-pointer transition-colors"
                    >
                      <td className="px-4 py-3.5 text-[15px] font-semibold text-ink">{r.patient.nimi}</td>
                      <td className="px-4 py-3.5 text-ink-muted text-xs">
                        {[r.patient.arst, r.patient.kliinik].filter(Boolean).join(' · ') || '—'}
                      </td>
                      <td className="px-4 py-3.5 text-right text-ink-soft">{r.jobCount}</td>
                      <td className="px-4 py-3.5 text-right text-ink-soft">{r.totalTeeth}</td>
                      <td className="px-4 py-3.5 text-ink-muted text-xs">
                        {d && isValid(d) ? format(d, 'dd.MM.yyyy') : '—'}
                      </td>
                      {money && <td className="px-4 py-3.5 text-right text-ink-soft">{r.totalInvoiced.toFixed(2)} €</td>}
                      {money && <td className={`px-4 py-2.5 text-right font-medium ${r.unpaidTotal > 0 ? 'text-orange-600' : 'text-ink-faint'}`}>
                        {r.unpaidTotal.toFixed(2)} €
                      </td>}
                      <td className="px-4 py-3.5 text-ink-faint"><ChevronRight size={14} /></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

function Toggle({ active, onClick, label }: { active: boolean; onClick: () => void; label: string }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`h-9 px-3.5 rounded-full text-[13px] font-semibold transition-colors ${
        active ? 'chip-active' : 'text-ink hover:bg-bg-sidebar border border-ink-soft/60'
      }`}
    >
      {label}
    </button>
  )
}
